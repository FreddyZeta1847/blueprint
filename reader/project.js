/*
 * The reader's input: which project we are in, the language of its words, and the files its page is
 * made from (their dates say when the page is old; what they hold is read by store/).
 *
 * - findProject climbs from any folder to the project, never past a repository; in a worktree with
 *   no blueprint/ of its own it goes to the main checkout (never to one on the network: the `.git`
 *   file of a downloaded folder may name any place).
 * Used by reader/build.js, reader/cli.js and reader/state.js.
 */
const fs = require('fs');
const path = require('path');
const { configDir, worktreeOf, readJson } = require('../hooks/lib/common');

const SIGNS = ['plan.json', 'context.json', 'context.md', 'decisions.json', 'architecture.json', 'decisions.md', 'decisions'];

// ---------------------------------------------------------------- the project

/** A bare `blueprint/` is not enough: a repository may be called so (Projects/blueprint). */
const isProject = (dir) => SIGNS.some((sign) => fs.existsSync(path.join(dir, 'blueprint', sign)));

/** «\\server\share», for a path on the network; nothing for the others. */
const shareOf = (p) => (/^[\\/]{2}[^\\/]+[\\/]+[^\\/]+/.exec(p) || [''])[0].replace(/[\\/]+/g, '/').toLowerCase();

/** The nearest project, and the repository where the climb stopped. */
function climb(start) {
  for (let at = path.resolve(start); ; at = path.dirname(at)) {
    if (isProject(at)) return { project: at, repo: null };
    if (fs.existsSync(path.join(at, '.git'))) return { project: null, repo: at };
    if (path.dirname(at) === at) return { project: null, repo: null };
  }
}
const nearestProject = (start) => climb(start).project;

function findProject(start) {
  const { project, repo } = climb(start);
  if (project || !repo) return project;
  const wt = worktreeOf(repo);
  return wt && shareOf(wt.main) === shareOf(repo) && isProject(wt.main) ? wt.main : null;
}

function langOf(projectDir, config = configDir()) {
  const files = [path.join(projectDir, '.claude', 'settings.local.json'), path.join(projectDir, '.claude', 'settings.json'), path.join(config, 'settings.json')];
  const set = files.map((f) => (readJson(f, null) || {}).language).find((v) => typeof v === 'string' && v.trim());
  return set && set.trim().toLowerCase().startsWith('it') ? 'it' : 'en';
}

// ---------------------------------------------------------------- the files

const MOST = 2000; // shortcut: files past these many do not make the page old, when a project really has them
const FOLDERS = 500; // shortcut: nor those past these many folders, for the same reason
const LEFT_OUT = new Set(['reader', 'archive', 'sessions']); // the page itself, what it does not show, and what changes every few seconds

function entriesOf(dir) {
  try { return fs.readdirSync(dir, { withFileTypes: true }); } catch { return []; }
}

/** The files the page is made from, nearest to the top first. */
function dataFiles(dir) {
  const found = [];
  const folders = [''];
  for (let n = 0; n < FOLDERS && found.length < MOST && folders.length; n++) {
    const at = folders.shift();
    for (const e of entriesOf(path.join(dir, at))) {
      const rel = at ? `${at}/${e.name}` : e.name;
      if (e.isDirectory()) { if (!LEFT_OUT.has(rel)) folders.push(rel); } else if (e.isFile() && /\.(?:json|jsonl|md)$/i.test(e.name) && found.length < MOST) found.push(rel);
    }
  }
  return found;
}

module.exports = { findProject, nearestProject, langOf, dataFiles, SIGNS };
