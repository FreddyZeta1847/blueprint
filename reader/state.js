/*
 * Where the reader's page of a project is, and what is remembered of it: a folder of the person's,
 * <Claude Code's folder>/blueprint/reader/<key>/, never in the project (a cloned project could hold
 * anything there, and a pull could change it while the page is open). It holds index.html, stamp.svg
 * and state.json: that the person asked for this page, and a fingerprint of what it was made from
 * and of what was written.
 *
 * - isStale(projectDir): asked for, and something is different from the last time (a file of
 *   blueprint/, the page itself, the reader's version). False when nobody asked. Dates and sizes
 *   only: no file is read, and a blueprint/ that is a link is not walked (isLinked).
 * - saveTried: the hook is about to try; if it fails, the same files are not tried again.
 * - writeWhole: writes a file through a temporary one, so nobody ever reads half of it.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { configDir } = require('../hooks/lib/common');
const { markdownFiles } = require('./project');
const pkg = require('../package.json');

const sha = (text) => crypto.createHash('sha1').update(text).digest('hex');

function readerDir(projectDir) {
  let real = path.resolve(projectDir);
  try { real = fs.realpathSync.native(real); } catch { /* the path as it is */ }
  return path.join(configDir(), 'blueprint', 'reader', sha(process.platform === 'win32' ? real.toLowerCase() : real).slice(0, 16));
}
const stateFile = (projectDir) => path.join(readerDir(projectDir), 'state.json');
const isLinked = (projectDir) => fs.lstatSync(path.join(projectDir, 'blueprint')).isSymbolicLink();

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
  return `${pkg.version} ${marksOf(dir, ['plan.json', ...markdownFiles(dir).sort()])}`;
}
const withPage = (projectDir, source) => `${source} ${marksOf(readerDir(projectDir), ['index.html', 'stamp.svg'])}`;

// ---------------------------------------------------------------- the note

function readState(file) {
  try {
    const state = JSON.parse(fs.readFileSync(file, 'utf8'));
    return state && typeof state.seen === 'string' ? state : null;
  } catch {
    return null;
  }
}

/** The page has just been written from the files `source` tells of (taken before reading them). */
function saveMade(projectDir, source) {
  try {
    writeWhole(stateFile(projectDir), JSON.stringify({ seen: withPage(projectDir, source) }));
  } catch { /* without it the page is still there: it only stops keeping itself up to date */ }
}

const saveTried = (projectDir) => saveMade(projectDir, sourceMark(projectDir));

function isStale(projectDir) {
  const state = readState(stateFile(projectDir));
  return Boolean(state) && !isLinked(projectDir) && state.seen !== withPage(projectDir, sourceMark(projectDir));
}

module.exports = { isStale, saveMade, saveTried, sourceMark, stateFile, readerDir, isLinked, writeWhole };
