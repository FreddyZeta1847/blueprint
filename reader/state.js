/*
 * What the reader remembers of a project, outside it: <Claude Code's folder>/blueprint/reader/<key>.json,
 * written when the person asks for the page. It is their consent (a page that came with a cloned
 * project is none) and a fingerprint: which files the page was made from, and which page was written.
 *
 * - isStale(projectDir): asked for, and something is different from the last page (a file of
 *   blueprint/, the page itself, the reader's version). False when nobody asked. Dates and sizes
 *   only: no file is read.
 * - saveTried: the hook is about to try; the same files are not tried again if it fails.
 * - writeWhole: writes a file through a temporary one, so nobody ever reads half of it.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { markdownFiles, configDir } = require('./project');
const { version } = require('../package.json');

const sha = (text) => crypto.createHash('sha1').update(text).digest('hex');
const readerDir = (projectDir) => path.join(projectDir, 'blueprint', 'reader');

function stateFile(projectDir) {
  let real = path.resolve(projectDir);
  try { real = fs.realpathSync.native(real); } catch { /* the path as it is */ }
  return path.join(configDir(), 'blueprint', 'reader', `${sha(process.platform === 'win32' ? real.toLowerCase() : real).slice(0, 16)}.json`);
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
const marksOf = (dir, names) => names.map((n) => `${n} ${mark(path.join(dir, n))}`).join('\n');

/** What the page is made from. */
const sourceMark = (projectDir) => { const dir = path.join(projectDir, 'blueprint'); return sha(`${version}\n${marksOf(dir, ['plan.json', ...markdownFiles(dir).sort()])}`); };
/** What was written. */
const pageMark = (projectDir) => sha(marksOf(readerDir(projectDir), ['index.html', 'stamp.svg']));

// ---------------------------------------------------------------- the note

function readState(projectDir) {
  try {
    const state = JSON.parse(fs.readFileSync(stateFile(projectDir), 'utf8'));
    return state && typeof state.seen === 'string' ? state : null;
  } catch {
    return null;
  }
}

function save(projectDir, state) {
  const file = stateFile(projectDir);
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    writeWhole(file, JSON.stringify({ project: path.resolve(projectDir), ...state }));
  } catch { /* without it the page is still there: it only stops keeping itself up to date */ }
}

/** The page has just been written from the files `source` tells of (taken before reading them). */
const saveMade = (projectDir, source) => save(projectDir, { seen: `${source} ${pageMark(projectDir)}` });
const now = (projectDir) => `${sourceMark(projectDir)} ${pageMark(projectDir)}`;
function saveTried(projectDir) {
  const state = readState(projectDir);
  if (state) save(projectDir, { seen: state.seen, tried: now(projectDir) });
}

function isStale(projectDir) {
  const state = readState(projectDir);
  if (!state) return false;
  const current = now(projectDir);
  return current !== state.seen && current !== state.tried;
}

module.exports = { isStale, saveMade, saveTried, sourceMark, stateFile, readerDir, writeWhole };
