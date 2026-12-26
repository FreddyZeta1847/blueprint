/*
 * The reader's input: which project we are in, the language of its words, and the files its page is
 * made from (their dates say when the page is old; what they hold is read by store/).
 *
 * - findProject climbs from any folder to the project, never past a repository; in a worktree with
 *   no blueprint/ of its own it goes to the main checkout.
 * Used by reader/build.js, reader/cli.js and reader/state.js.
 */
const fs = require('fs');
const path = require('path');
const { SIGNS, isProject, configDir, worktreeOf, readJson } = require('../hooks/lib/common');
const { isLink, isOwn } = require('../store/files');

// ---------------------------------------------------------------- the project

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
  return wt && isProject(wt.main) ? wt.main : null;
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

/** The build plans the child sessions tick in their own copies: their steps count on the page too. */
function childPlans(root) {
  if ([path.dirname(root), root].some(isLink)) return [];
  const inside = (dir, isWanted) => (isOwn(path.join(root, dir)) ? entriesOf(path.join(root, dir)).filter(isWanted).map((e) => path.join(dir, e.name)) : []);
  const below = (e) => {
    const top = path.join(e.name, 'blueprint');
    const stages = inside(path.join(top, 'stages'), (s) => s.isDirectory());
    return [...stages.flatMap((s) => inside(s, (f) => f.isFile() && f.name === 'plan.json')), ...inside(path.join(top, 'plans'), (f) => f.isFile())]; // plans/: an old copy, in Markdown
  };
  return entriesOf(root).filter((e) => e.isDirectory()).flatMap(below);
}

/** What the «File» page shows of the folder: the files of its data, and the folders the page is not made from by name only. */
function treeOf(dir) {
  const top = entriesOf(dir);
  const aside = top.filter((e) => e.isDirectory() && LEFT_OUT.has(e.name)).map((e) => `${e.name}/`);
  // the page's own folder is always told: on the first time it is about to be made
  return [...new Set([...dataFiles(dir), ...(top.some((e) => e.isFile() && e.name === '.gitignore') ? ['.gitignore'] : []), 'reader/', ...aside])].sort();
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

module.exports = { findProject, nearestProject, langOf, dataFiles, treeOf, childPlans, SIGNS };
