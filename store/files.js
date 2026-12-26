/*
 * Reads and writes the JSON files of a project's `blueprint/` folder. Nothing else touches them.
 *
 *   isStore(projectDir)   the project keeps its data in JSON (plan.json version 4, or a JSON card)
 *   load(projectDir)      everything in memory: { dir, context, plan, stages, plans, decisions,
 *                         architecture, contracts, documents, reviews, checks, notes, broken }
 *   sound(data)           the same, for who only shows it: every value is of the type the schema says;
 *                         what was not is left out and told in `broken`
 *   textOf(file)          the text of a file under blueprint/, or null: links are never followed
 *   write(projectDir, rel, value)   one file, fields in the schema's order, whole or not at all
 *   writeWhole(projectDir, rel, text)   any file of blueprint/, never one outside it
 *   locked(projectDir, work)        two sessions never write at the same moment
 *   fullPlan(data)        the plan as the rules of hooks/lib/plan.js read it: each stage with what
 *                         stages/<id>.json adds to the short list
 *   log(projectDir, entry) / readLog(projectDir)   history.jsonl, one change of a decision per line
 *
 * A file that cannot be read is listed in `broken` and never written over.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { FILES } = require('./schema');
const { ordered, fitting, oneLine, isRecord, ID } = require('./rules');

const VERSION = 4;
const FOLDERS = ['stages', 'plans', 'documents', 'reviews', 'checks'];
const SINGLE = { context: 'context.json', plan: 'plan.json', decisions: 'decisions.json', architecture: 'architecture.json', contracts: 'contracts.json', notes: 'notes.json' };
const EMPTY = {
  decisions: () => ({ areas: [], decisions: [], dismissed: [] }),
  architecture: () => ({ groups: [], elements: [] }),
  contracts: () => ({ contracts: [], paths: [] }),
  notes: () => ({ notes: [] }),
};

const root = (projectDir) => path.join(projectDir, 'blueprint');

const isLink = (p) => { const s = fs.lstatSync(p, { throwIfNoEntry: false }); return Boolean(s && s.isSymbolicLink()); };

const inBlueprint = (at) => path.dirname(at).split(path.sep).includes('blueprint');

/** The copy of a child session (`.claude/worktrees/<part>`) that is really in the project. */
function isOwnCopy(dir) {
  const [all, claude] = [path.dirname(dir), path.dirname(path.dirname(dir))];
  return path.basename(all) !== 'worktrees' || path.basename(claude) !== '.claude' || ![dir, all, claude].some(isLink);
}

/**
 * From the file up to blueprint/ (or to a vault-* of the old days, outside it), nothing is a link: a
 * downloaded project may hold some to files elsewhere, or on the network.
 */
function isOwn(file) {
  for (let at = path.resolve(file); !isLink(at); at = path.dirname(at)) {
    const name = path.basename(at);
    if (name === 'blueprint') return isOwnCopy(path.dirname(at));
    if ((name.startsWith('vault-') && !inBlueprint(at)) || path.dirname(at) === at) return true;
  }
  return false;
}

// a hook reads everything at every turn: no real project is near this
const MOST = 8 * 1024 * 1024;
const isHuge = (file) => { const s = fs.statSync(file, { throwIfNoEntry: false }); return Boolean(s && s.size > MOST); };

function textOf(file) {
  try { return isOwn(file) && !isHuge(file) ? fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '') : null; } catch { return null; }
}

function readFile(file) {
  if (!isOwn(file)) return { broken: 'it is a link, or inside one: only files that are really here are read and written' };
  if (isHuge(file)) return { broken: `it is over ${MOST / 1024 / 1024} MB` };
  const text = textOf(file);
  if (text === null) return { missing: true };
  try {
    const value = JSON.parse(text);
    return isRecord(value) ? { value } : { broken: 'it does not hold a JSON object' };
  } catch (e) {
    return { broken: e.message };
  }
}

function isStore(projectDir) {
  const plan = readFile(path.join(root(projectDir), 'plan.json'));
  if (plan.value) return Number(plan.value.version) >= VERSION;
  return ['context.json', 'decisions.json', 'architecture.json'].some((f) => !readFile(path.join(root(projectDir), f)).missing)
    || ['stages', 'plans', 'documents'].some((f) => jsonIn(path.join(root(projectDir), f)).length);
}

const jsonIn = (dir) => { try { return !isOwn(dir) ? [] : fs.readdirSync(dir).filter((n) => n.endsWith('.json')).sort(); } catch { return []; } };

/** An empty list is never written, and who reads it finds it there all the same. */
function withLists(rel, value) {
  const each = (list, work) => (Array.isArray(list) ? list.filter(isRecord).forEach(work) : null);
  const list = (item, name) => { if (item[name] === undefined) item[name] = []; return item[name]; };
  if (rel === 'plan.json') list(value, 'stages');
  if (rel === 'context.json') list(value, 'answers');
  if (rel.startsWith('plans/')) each(list(value, 'letters'), (l) => each(list(l, 'tasks'), (t) => list(t, 'steps')));
  if (rel.startsWith('reviews/')) list(value, 'findings');
  return value;
}

function load(projectDir) {
  const dir = root(projectDir);
  const data = { projectDir, dir, broken: [] };
  const take = (rel, fallback) => {
    const got = readFile(path.join(dir, rel));
    if (got.broken) data.broken.push({ file: rel, why: got.broken });
    return got.value ? withLists(rel, oneLine(fieldsOf(rel) || {}, got.value)) : fallback;
  };
  for (const [name, rel] of Object.entries(SINGLE)) {
    const empty = EMPTY[name] ? EMPTY[name]() : null;
    const value = take(rel, null);
    data[name] = value && empty ? { ...empty, ...value } : value || empty;
  }
  for (const folder of FOLDERS) {
    data[folder] = {};
    for (const file of jsonIn(path.join(dir, folder))) {
      const value = take(`${folder}/${file}`, null);
      if (value) data[folder][file.slice(0, -5)] = value;
    }
  }
  return data;
}

/** Lists of things found by their id or name: one without it cannot be shown, nor linked. */
const NAMED = { plan: ['stages'], decisions: ['areas', 'decisions'], architecture: ['groups', 'elements'], contracts: ['contracts', 'paths'] };

function sound(data) {
  const out = { ...data, broken: [...data.broken] };
  const fit = (rel, value) => {
    const { value: good, wrong } = fitting(fieldsOf(rel), value);
    if (wrong.length) out.broken.push({ file: rel, why: wrong.slice(0, 3).join('; ') + (wrong.length > 3 ? `; and ${wrong.length - 3} more` : '') });
    return good;
  };
  for (const [name, rel] of Object.entries(SINGLE)) if (data[name] && fieldsOf(rel)) out[name] = { ...(EMPTY[name] ? EMPTY[name]() : {}), ...fit(rel, data[name]) };
  for (const [name, lists] of Object.entries(NAMED)) for (const list of lists) if (out[name]) out[name][list] = (out[name][list] || []).filter((x) => x.id);
  for (const name of ['stages', 'plans', 'documents', 'reviews']) out[name] = Object.fromEntries(Object.entries(data[name]).map(([id, v]) => [id, fit(`${name}/${id}.json`, v)]));
  // the rounds before are kept whole inside the last one
  for (const [id, r] of Object.entries(out.reviews)) if (r.history) r.history = [].concat(r.history).filter(isRecord).map((old) => fit(`reviews/${id}.json`, old));
  out.checks = Object.fromEntries(Object.entries(data.checks).map(([name, file]) => [name, counts(file)]));
  for (const s of out.plan ? out.plan.stages : []) { s.type = s.type || 'quick_task'; s.status = s.status || 'todo'; }
  return out;
}

/** The counts of the tests, written by the panel or by hand: only what is a count. */
function counts(file) {
  const good = Object.entries(file.groups || {}).filter(([, r]) => r && Number.isFinite(r.passed) && Number.isFinite(r.total));
  return { ...file, groups: Object.fromEntries(good.map(([name, r]) => [name, { ...r, failed: Array.isArray(r.failed) ? r.failed.map(String) : [] }])) };
}

const fieldsOf = (rel) => FILES[rel] || FILES[rel.replace(/\/[^/]+$/, '/*.json')] || null;

/** Written beside and moved over, so that nobody ever reads half a file. Never outside blueprint/, nor through a link. */
function writeWhole(projectDir, rel, text) {
  const dir = path.resolve(root(projectDir));
  const file = path.resolve(dir, rel);
  if (!file.startsWith(dir + path.sep) || !isOwn(file)) throw new Error(`blueprint/${rel} is not written: it leads out of blueprint/, or it is a link.`);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const temp = `${file}.${crypto.randomBytes(6).toString('hex')}.tmp`;
  fs.writeFileSync(temp, text, { encoding: 'utf8', flag: 'wx' });
  try {
    fs.renameSync(temp, file);
  } catch {
    // Windows refuses to rename over a file somebody is reading
    try { fs.writeFileSync(file, text, 'utf8'); } finally { fs.rmSync(temp, { force: true }); }
  }
}

/** Only the files of the folder: a stage id read from a project never becomes a path elsewhere. */
function isOurs(rel) {
  const [folder, name, ...more] = rel.split('/');
  if (name === undefined) return Object.values(SINGLE).includes(folder);
  return !more.length && FOLDERS.includes(folder) && name.endsWith('.json') && ID.test(name.slice(0, -5));
}

function write(projectDir, rel, value) {
  if (!isOurs(rel)) throw new Error(`${rel} is no file of blueprint/: an id is made of lowercase words with dashes`);
  const file = path.join(root(projectDir), rel);
  const broken = readFile(file).broken;
  if (broken) throw new Error(`blueprint/${rel} cannot be read (${broken}): it is not written over. Fix it or restore it from git first.`);
  const fields = fieldsOf(rel);
  const whole = fields ? ordered(fields, value) : value;
  if (rel === 'plan.json') whole.version = VERSION;
  if (rel === 'decisions.json') for (const name of ['areas', 'decisions']) if (whole[name]) whole[name].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  writeWhole(projectDir, rel, JSON.stringify(whole, null, 2) + '\n');
  // the findings and the test counts are this computer's: out of git (`wx`: never over one that is there)
  if (/^(reviews|checks)\//.test(rel)) try { fs.writeFileSync(path.join(path.dirname(file), '.gitignore'), '*\n', { flag: 'wx' }); } catch { /* it is there */ }
  return whole;
}

const wait = (ms) => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, ms);

/** A folder is made by one process only: it is the lock. An old one was left by a crash: it goes aside, whatever it holds. */
function dropOldLock(lock) {
  try {
    if (Date.now() - fs.lstatSync(lock).mtimeMs <= 15000) return;
    const aside = `${lock}-${crypto.randomBytes(6).toString('hex')}`;
    fs.renameSync(lock, aside);
    fs.rmdirSync(aside);
  } catch { /* someone else took it away, or it is not empty and stays aside */ }
}

function locked(projectDir, work) {
  const lock = path.join(root(projectDir), '.lock');
  fs.mkdirSync(root(projectDir), { recursive: true });
  for (let tries = 0; ; tries++) {
    // Windows says EPERM or EBUSY while the other session is taking its folder away
    try { fs.mkdirSync(lock); break; } catch (e) {
      if (!['EEXIST', 'EPERM', 'EBUSY'].includes(e.code)) throw e;
      if (tries > 100) throw new Error(`another session is writing in blueprint/ (${e.code}): try again in a moment (if none is, remove ${lock})`);
    }
    wait(50);
    dropOldLock(lock);
  }
  try { return work(); } finally { try { fs.rmdirSync(lock); } catch { /* already gone */ } }
}

function fullPlan(data) {
  if (!data.plan) return null;
  const stages = (Array.isArray(data.plan.stages) ? data.plan.stages : []).filter(isRecord).map((short) => {
    const more = data.stages[short.id] || {};
    const stage = { ...short };
    if (more.how) stage.how = more.how;
    if (more.topics) stage.topics = more.topics.map((t) => ({ ...t, done: t.done === true }));
    if (more.skipped) stage.skipped = more.skipped;
    if (more.parts) stage.independent_parts = more.parts;
    return stage;
  });
  return { version: 3, project: data.plan.project, stages };
}

const LOG = 'history.jsonl';
function log(projectDir, entry) {
  const file = path.join(root(projectDir), LOG);
  if (isOwn(file)) fs.appendFileSync(file, JSON.stringify(entry) + '\n', 'utf8');
}
function readLog(projectDir) {
  return (textOf(path.join(root(projectDir), LOG)) || '').split('\n').filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } }).filter((e) => isRecord(e) && typeof e.at === 'string');
}

module.exports = { VERSION, SINGLE, root, isStore, load, sound, isOwn, textOf, write, writeWhole, locked, fullPlan, log, readLog, isLink };
