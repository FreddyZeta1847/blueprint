/*
 * The reader's input: which project we are in, the Markdown files of its blueprint/ folder with a
 * readable name and a group, and the language of the words.
 *
 * - findProject climbs from any folder to the project, never past a repository; in a worktree with
 *   no blueprint/ of its own it goes to the main checkout (unless `worktrees` is false: a hook in a
 *   child session must not write outside the child's folder).
 * - collect reads only blueprint/**\/*.md (and the stage names of plan.json); blueprint/reader/ is the
 *   page's own folder. Symbolic links are not followed.
 * Used by reader/build.js, reader/cli.js and hooks/lib/reader-refresh.js.
 */
const fs = require('fs');
const os = require('os');
const path = require('path');
const { worktreeOf, readPlan, readText, readJson, toPosix } = require('../hooks/lib/common');
const { word } = require('./words');

const SIGNS = ['plan.json', 'context.md', 'decisions.md', 'decisions'];
const GROUPS = ['gProject', 'gPlans', 'gFoundations', 'gContracts', 'gSections'];
const FOLDER_GROUP = { plans: 'gPlans', foundations: 'gFoundations', contracts: 'gContracts', sections: 'gSections' };
const TECH_PLAN = /^(.+?)(?:-piano-tecnico|--tecnico|-tecnico)$/;

// ---------------------------------------------------------------- the project

/** A bare `blueprint/` is not enough: a repository may be called so (Projects/blueprint). */
const isProject = (dir) => SIGNS.some((sign) => fs.existsSync(path.join(dir, 'blueprint', sign)));

function findProject(start, { worktrees = true } = {}) {
  for (let at = path.resolve(start); ; at = path.dirname(at)) {
    if (isProject(at)) return at;
    if (fs.existsSync(path.join(at, '.git'))) {
      const wt = worktrees ? worktreeOf(at) : null;
      return wt && isProject(wt.main) ? wt.main : null;
    }
    if (path.dirname(at) === at) return null;
  }
}

function langOf(projectDir, home = os.homedir()) {
  const files = [path.join(projectDir, '.claude', 'settings.local.json'), path.join(projectDir, '.claude', 'settings.json'), path.join(home, '.claude', 'settings.json')];
  const set = files.map((f) => (readJson(f, null) || {}).language).find((v) => typeof v === 'string' && v.trim());
  return set && set.trim().toLowerCase().startsWith('it') ? 'it' : 'en';
}

// ---------------------------------------------------------------- the files

function markdownFiles(dir, base = dir) {
  let entries = [];
  try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return []; }
  return entries.flatMap((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return dir === base && e.name === 'reader' ? [] : markdownFiles(full, base);
    return e.isFile() && /\.md$/i.test(e.name) ? [toPosix(path.relative(base, full))] : [];
  });
}

const stageNames = (plan) => new Map(((plan && plan.stages) || []).filter((s) => s && s.id).map((s) => [s.id, String(s.name || s.id)]));

function spaced(name) {
  const text = name.replace(/[-_]+/g, ' ').trim() || name;
  return text[0].toUpperCase() + text.slice(1);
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
  const title = /^#\s+(.+?)\s*#*\s*$/m.exec(text);
  return title ? title[1].replace(/[*`]/g, '') : spaced(stem);
}

function groupOf(rel, stages, lang) {
  const parts = rel.split('/');
  const stem = parts[parts.length - 1].replace(/\.md$/i, '');
  if (stem.startsWith('_')) return { rank: 99, name: word(lang, 'gService') };
  const tech = TECH_PLAN.exec(stem);
  const folder = parts[0] === 'decisions' && parts.length > 2 ? parts[1] : parts.length > 1 ? parts[0] : '';
  const key = tech && stages.has(tech[1]) ? 'gPlans' : folder ? FOLDER_GROUP[folder] : 'gProject';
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

function readPage(dir, rel, stages, lang) {
  const file = path.join(dir, rel);
  const text = readText(file);
  if (text === null) return []; // deleted or locked between the listing and the reading
  const clean = text.replace(/\r\n?/g, '\n');
  const group = groupOf(rel, stages, lang);
  let date = '';
  try { date = fs.statSync(file).mtime.toISOString(); } catch { /* the date is only shown */ }
  return [{ path: rel, label: labelOf(rel, clean, stages, lang), group: group.name, key: sortKey(rel, group, stages), date, text: clean }];
}

function collect(projectDir, lang) {
  const dir = path.join(projectDir, 'blueprint');
  const stages = stageNames(readPlan(projectDir));
  return markdownFiles(dir).flatMap((rel) => readPage(dir, rel, stages, lang)).sort(compare)
    .map(({ key, ...page }) => page);
}

module.exports = { findProject, collect, langOf };
