/*
 * Where the reader's page of a project is, and what is remembered of it.
 * - pageDir: <project>/blueprint/reader/, with index.html, stamp.svg, go.html, a .gitignore that keeps them all
 *   out of git, and .id. A cloned project could hold anything there: what is there is written again
 *   before it is opened, and a link is never followed (dropLinks, oddPlace); files that are not the reader's stop it (foreign).
 * - readerDir: a folder of the person's, <Claude Code's folder>/blueprint/reader/<key>/. It holds
 *   state.json: that the person asked for this page, the id, and a fingerprint of what the page was
 *   made from and of what was written. A project cannot give itself this consent, and one put later
 *   in the same folder does not have its id (issue 21).
 *
 * - isStale(projectDir): asked for, and something is different from the last time (a file of
 *   blueprint/, the page itself, the reader's version). False when nobody asked. Dates and sizes
 *   only: no file is read but the id, and a blueprint/ that is a link is not walked (isLinked).
 * - saveTried: the hook is about to try; if it fails, the same files are not tried again.
 * - writeWhole: writes a file through a temporary one, so nobody ever reads half of it.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { configDir } = require('../hooks/lib/common');
const { dataFiles, childPlans } = require('./project');
const pkg = require('../package.json');

const sha = (text) => crypto.createHash('sha1').update(text).digest('hex');

function readerDir(projectDir) {
  let real = path.resolve(projectDir);
  try { real = fs.realpathSync.native(real); } catch { /* the path as it is */ }
  return path.join(configDir(), 'blueprint', 'reader', sha(process.platform === 'win32' ? real.toLowerCase() : real).slice(0, 16));
}
const stateFile = (projectDir) => path.join(readerDir(projectDir), 'state.json');
const pageDir = (projectDir) => path.join(projectDir, 'blueprint', 'reader');
const PAGE = ['index.html', 'stamp.svg'];
const JUMP = 'go.html'; // where the page was last asked to open: no part of its fingerprint
const isLinked = (projectDir) => fs.lstatSync(path.join(projectDir, 'blueprint')).isSymbolicLink();

/** What blueprint/reader is, when it is not a folder of the project's own; nothing when it is fine or missing. */
function oddPlace(projectDir) {
  const stat = fs.lstatSync(pageDir(projectDir), { throwIfNoEntry: false });
  if (!stat || (stat.isDirectory() && !stat.isSymbolicLink())) return '';
  return stat.isSymbolicLink() ? 'blueprint/reader is a link' : 'blueprint/reader is not a folder';
}

const SYSTEM = ['.DS_Store', 'Thumbs.db', 'desktop.ini']; // what the system puts in any folder
const MARK = "<!-- The reader's page, made by Blueprint";
const STAMP = /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="\d+" height="\d+"\/>\s*$/;

/** What in blueprint/reader is not the reader's, before the person asked here: it is never written over. */
function foreign(projectDir) {
  if (sharedId(projectDir)) return '';
  const dir = pageDir(projectDir);
  const text = (name) => { try { return fs.readFileSync(path.join(dir, name), 'utf8'); } catch { return null; } };
  const names = (() => { try { return fs.readdirSync(dir); } catch { return []; } })();
  const odd = names.find((n) => !['.gitignore', '.id', ...PAGE, JUMP, ...SYSTEM].includes(n) && !n.endsWith('.tmp'))
    || ['index.html', JUMP].find((n) => text(n) !== null && !text(n).slice(0, 400).includes(MARK))
    || (text('.gitignore') !== null && text('.gitignore').trim() !== '*' && '.gitignore')
    || (text('stamp.svg') !== null && !STAMP.test(text('stamp.svg')) && 'stamp.svg');
  return odd ? `blueprint/reader holds files that are not the reader's (${odd}): move them, then ask again` : '';
}

/** A file of the page that is a link would send what is written somewhere else. */
function dropLinks(projectDir) {
  for (const name of ['.gitignore', '.id', ...PAGE, JUMP]) {
    const file = path.join(pageDir(projectDir), name);
    const stat = fs.lstatSync(file, { throwIfNoEntry: false });
    if (stat && stat.isSymbolicLink()) fs.unlinkSync(file);
  }
}

/** Until 3.7.0 the page was in the person's folder. */
function dropOldPage(projectDir) {
  for (const name of PAGE) {
    try { fs.unlinkSync(path.join(readerDir(projectDir), name)); } catch { /* not there */ }
  }
}

/** Windows may refuse to rename over a file that is being read. */
function writeWhole(file, text) {
  const temp = `${file}.${process.pid}.tmp`;
  fs.rmSync(temp, { force: true });
  fs.writeFileSync(temp, text, { encoding: 'utf8', flag: 'wx' });
  try {
    fs.renameSync(temp, file);
  } catch {
    try { fs.writeFileSync(file, text, 'utf8'); } finally { fs.rmSync(temp, { force: true }); }
  }
}

// ---------------------------------------------------------------- the fingerprint

function mark(file) {
  try { const s = fs.statSync(file); return `${s.mtimeMs} ${s.size}`; } catch { return '-'; }
}
const marksOf = (dir, names) => sha(names.map((n) => `${n} ${mark(path.join(dir, n))}`).join('\n'));

/** What the page is made from. */
function sourceMark(projectDir) {
  const dir = path.join(projectDir, 'blueprint');
  const worktrees = path.join(projectDir, '.claude', 'worktrees');
  return `${pkg.version} ${marksOf(dir, dataFiles(dir).sort())} ${marksOf(worktrees, childPlans(worktrees).sort())}`;
}
const withPage = (projectDir, source) => `${source} ${marksOf(pageDir(projectDir), PAGE)}`;

// ---------------------------------------------------------------- the note

function readState(file) {
  try {
    const state = JSON.parse(fs.readFileSync(file, 'utf8'));
    return state && typeof state.seen === 'string' ? state : null;
  } catch {
    return null;
  }
}

const ID = /^[0-9a-f]{32}$/;
const idFile = (projectDir) => path.join(pageDir(projectDir), '.id');

/** The id the project and the person's note share, or nothing. */
function sharedId(projectDir) {
  const state = readState(stateFile(projectDir));
  if (!state || !ID.test(state.id) || oddPlace(projectDir)) return '';
  try {
    const stat = fs.lstatSync(idFile(projectDir));
    return stat.isFile() && stat.size < 100 && fs.readFileSync(idFile(projectDir), 'utf8').trim() === state.id ? state.id : '';
  } catch {
    return '';
  }
}

/** The page has just been written from the files `source` tells of (taken before reading them). */
function saveMade(projectDir, source, id = sharedId(projectDir)) {
  try {
    fs.mkdirSync(readerDir(projectDir), { recursive: true });
    writeWhole(stateFile(projectDir), JSON.stringify({ id, seen: withPage(projectDir, source) }));
  } catch { /* without it the page is still there: it only stops keeping itself up to date */ }
}

/** The person asked for the page: the project and their note share an id from now on. */
function saveAsked(projectDir, source) {
  const id = sharedId(projectDir) || crypto.randomBytes(16).toString('hex');
  writeWhole(idFile(projectDir), `${id}\n`);
  saveMade(projectDir, source, id);
}

const saveTried = (projectDir) => saveMade(projectDir, sourceMark(projectDir));

function isStale(projectDir) {
  if (!readState(stateFile(projectDir)) || isLinked(projectDir) || !sharedId(projectDir)) return false;
  return readState(stateFile(projectDir)).seen !== withPage(projectDir, sourceMark(projectDir));
}

module.exports = { MARK, foreign, isStale, saveMade, saveAsked, saveTried, sourceMark, stateFile, pageDir, readerDir, isLinked, oddPlace, dropLinks, dropOldPage, writeWhole };
