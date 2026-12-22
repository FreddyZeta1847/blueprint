/*
 * The reader's input: which project we are in, the Markdown files of its blueprint/ folder with a
 * readable name and a group, and the language of the words.
 *
 * - findProject climbs from any folder to the project, never past a repository; in a worktree with
 *   no blueprint/ of its own it goes to the main checkout (never to one on the network: the `.git`
 *   file of a downloaded folder may name any place).
 * - collect reads only blueprint/**\/*.md (and the stage names of plan.json). Symbolic links are not
 *   followed, nor names that hold a backslash.
 * - str: a value of plan.json as text; anything that is not text is none.
 * Used by reader/build.js, reader/cli.js and reader/state.js.
 */
const fs = require('fs');
const path = require('path');
const { configDir, worktreeOf, readPlan, readText, readJson } = require('../hooks/lib/common');
const { lines, headingOf, plain } = require('./page/markdown');
const { word } = require('./words');

const SIGNS = ['plan.json', 'context.md', 'decisions.md', 'decisions'];
const GROUPS = ['gProject', 'gFoundations', 'gContracts', 'gSections', 'gPlans']; // the decisions before the many plans
const FOLDER_GROUP = new Map([['plans', 'gPlans'], ['foundations', 'gFoundations'], ['contracts', 'gContracts'], ['sections', 'gSections']]);
const TECH_PLAN = /^(.+?)(?:--technical|-piano-tecnico|--tecnico|-tecnico)$/;
const str = (v) => (typeof v === 'string' ? v : '');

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

/** A name the page cannot carry, or that is a path in disguise on Mac and Linux. */
function isOddName(name) {
  try { return name.includes('\\') || !encodeURIComponent(name); } catch { return true; }
}

const MOST = 2000; // shortcut: more files than this are not shown, when a project really has them
const FOLDERS = 500; // shortcut: nor more folders than this, for the same reason

const isOwn = (e) => Number(SIGNS.includes(e.name));
function entriesOf(dir) {
  try { return fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => isOwn(b) - isOwn(a)); } catch { return []; }
}

/** Blueprint's own names before any other, then the files nearest to the top: the limits never leave those out. */
function markdownFiles(dir) {
  const found = [];
  const own = [];
  const others = [''];
  for (let n = 0; n < FOLDERS && found.length < MOST && own.length + others.length; n++) {
    const at = own.length ? own.shift() : others.shift();
    for (const e of entriesOf(path.join(dir, at))) {
      if (isOddName(e.name)) continue;
      const rel = at ? `${at}/${e.name}` : e.name;
      if (e.isDirectory()) (/^(?:decisions|plans)(?:\/|$)/.test(rel) ? own : others).push(rel);
      else if (e.isFile() && /\.md$/i.test(e.name) && found.length < MOST) found.push(rel);
    }
  }
  return found;
}

const stageNames = (plan) => new Map(((plan && plan.stages) || []).filter((s) => s && str(s.id)).map((s) => [s.id, str(s.name) || s.id]));

function spaced(name) {
  const text = name.replace(/[-_]+/g, ' ').trim() || name || '.md';
  return text[0].toUpperCase() + text.slice(1);
}

/** The first real title of a text: not one in a fence, in a comment or in the frontmatter. */
function titleOf(text) {
  for (const { t, code } of lines(text)) {
    const title = code ? null : headingOf(t);
    if (title && title.level === 1) return plain(title.body);
  }
  return '';
}

function labelOf(rel, text, stages, lang) {
  const stem = path.posix.basename(rel).replace(/\.md$/i, '');
  if (rel === 'context.md') return word(lang, 'context');
  if (rel === 'decisions.md') return word(lang, 'decisions');
  if (stem.startsWith('_') && word(lang, stem) !== stem) return word(lang, stem);
  if (stages.has(stem) && path.posix.dirname(rel) === 'plans') return stages.get(stem);
  const tech = TECH_PLAN.exec(stem);
  if (tech && stages.has(tech[1])) return word(lang, 'techPlan', { name: stages.get(tech[1]) });
  if (stem.endsWith('--details')) return word(lang, 'details', { name: stem.slice(0, -'--details'.length) });
  return titleOf(text) || spaced(stem);
}

function groupOf(rel, stages, lang) {
  const parts = rel.split('/');
  const stem = parts[parts.length - 1].replace(/\.md$/i, '');
  if (stem.startsWith('_')) return { rank: 99, name: word(lang, 'gService') };
  const tech = TECH_PLAN.exec(stem);
  const folder = parts[0] === 'decisions' && parts.length > 2 ? parts[1] : parts.length > 1 ? parts[0] : '';
  const key = tech && stages.has(tech[1]) ? 'gPlans' : folder ? FOLDER_GROUP.get(folder) : 'gProject';
  if (key) return { rank: GROUPS.indexOf(key), name: word(lang, key) };
  return { rank: 50, name: spaced(folder) };
}

/** A plan's place is its stage's; any other file has none. */
function stageIndex(rel, stages) {
  const stem = path.posix.basename(rel).replace(/\.md$/i, '');
  const tech = TECH_PLAN.exec(stem);
  const at = [...stages.keys()].indexOf(tech ? tech[1] : stem);
  return at < 0 ? stages.size : at;
}

/** Groups first, then the card and the single decisions file, the stages' order, the main file before its details. */
function sortKey(rel, group, stages) {
  const tech = TECH_PLAN.test(rel.replace(/\.md$/i, ''));
  const isPlan = group.rank === GROUPS.indexOf('gPlans');
  const first = rel === 'context.md' ? 0 : rel === 'decisions.md' ? 1 : 2;
  return [group.rank, group.name, first, isPlan ? stageIndex(rel, stages) : 0, Number(isPlan && tech), rel.split('/').length, rel.replace(/--details(?=\.md$)/i, ''), Number(/--details\.md$/i.test(rel))];
}

function compare(a, b) {
  const i = a.key.findIndex((v, k) => v !== b.key[k]);
  return i < 0 ? 0 : a.key[i] < b.key[i] ? -1 : 1;
}

/** The technical plan of a stage: next to its plain one, or (older) loose in blueprint/. */
function isTechnical(rel, stages) {
  const tech = TECH_PLAN.exec(path.posix.basename(rel).replace(/\.md$/i, ''));
  return Boolean(tech) && stages.has(tech[1]);
}

function readPage(dir, rel, stages, lang) {
  const file = path.join(dir, rel);
  const text = readText(file);
  if (text === null) return []; // deleted or locked between the listing and the reading
  const clean = text.replace(/\r\n?/g, '\n');
  const group = groupOf(rel, stages, lang);
  let date = '';
  try { date = fs.statSync(file).mtime.toISOString(); } catch { /* the date is only shown */ }
  return [{ path: rel, label: labelOf(rel, clean, stages, lang), group: group.name, key: sortKey(rel, group, stages), date, text: clean, ...(isTechnical(rel, stages) ? { technical: true } : {}) }];
}

function collect(projectDir, lang) {
  const dir = path.join(projectDir, 'blueprint');
  const stages = stageNames(readPlan(projectDir));
  return markdownFiles(dir).flatMap((rel) => readPage(dir, rel, stages, lang)).sort(compare)
    .map(({ key, ...page }) => page);
}

module.exports = { findProject, nearestProject, collect, langOf, markdownFiles, str };
