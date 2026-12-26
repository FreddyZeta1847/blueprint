/*
 * Reads and writes the JSON files of a project's `blueprint/` folder. Nothing else touches them, but
 * for the panel, which writes notes, test counts and findings. Which file holds what: store/layout.js.
 *
 *   isStore(projectDir)   the project keeps its data in JSON (plan.json version 4, or a file of project/)
 *   load(projectDir)      everything in memory: { dir, context, plan, stages, plans, decisions,
 *                         architecture, contracts, documents, reviews, checks, notes, folders, broken }
 *   sound(data)           the same, for who only shows it: every value is of the type the schema says;
 *                         what was not is left out and told in `broken`
 *   textsOf(data)         { file: text }, every file as it is to be written
 *   save(projectDir, data, before)   writes the files whose text is no longer the one of `before`
 *                         (textsOf at the reading), with the folders of the stages in their place
 *   saveTicks(projectDir, folder, stage, plan)   the readable plan alone: the copy of a child session
 *   copyOf(projectDir, stage) → { folder, plan } | null   a stage in such a copy
 *   readFile(file) → { value } | { broken: why } | { missing }   a JSON file, and
 *   textOf(file)          the text of a file under blueprint/, or null: links are never followed
 *   writeWhole(projectDir, rel, text)   any file of blueprint/, never one outside it
 *   locked(projectDir, work)        two sessions never write at the same moment
 *   fullPlan(data)        the plan as the rules of hooks/lib/plan.js read it: each stage with what
 *                         its own file adds to the short list
 *   log(projectDir, entry) / readLog(projectDir)   decisions-history.jsonl, one change per line
 *
 * A file that cannot be read is listed in `broken`: until it is mended nothing is written, or what it
 * holds would be lost.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { FILES, KIND } = require('./schema');
const { ordered, fitting, oneLine, isRecord, ID } = require('./rules');
const layout = require('./layout');
const { byLetter } = require('./letters');

const VERSION = 4;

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
    if (name === 'blueprint' && !/^(stages|removed)$/.test(path.basename(path.dirname(at)))) return isOwnCopy(path.dirname(at));
    if ((name.startsWith('vault-') && !inBlueprint(at)) || path.dirname(at) === at) return true;
  }
  return false;
}

// a hook reads everything at every turn: no real project is near this
const MOST = 8 * 1024 * 1024;
const MOST_STAGES = 500;
const MOST_IN_ALL = 64 * 1024 * 1024;
const isHuge = (file) => { const s = fs.statSync(file, { throwIfNoEntry: false }); return Boolean(s && s.size > MOST); };

function textOf(file) {
  try { return isOwn(file) && !isHuge(file) ? fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '') : null; } catch { return null; }
}

const LINKED = 'it is a link, or inside one: only files that are really here are read and written';

const hasHole = (v) => (Array.isArray(v) ? v.some((x) => x === null || hasHole(x)) : isRecord(v) && Object.values(v).some(hasHole));

function readFile(file) {
  if (!isOwn(file)) return { broken: LINKED };
  if (isHuge(file)) return { broken: `it is over ${MOST / 1024 / 1024} MB` };
  const text = textOf(file);
  if (text === null) return { missing: true };
  try {
    const value = JSON.parse(text);
    if (text.includes('null') && hasHole(value)) return { broken: 'a list in it has an empty item (null)' };
    return isRecord(value) ? { value } : { broken: 'it does not hold a JSON object' };
  } catch (e) {
    return { broken: e.message };
  }
}

const PROJECT = layout.GLOBALS.filter((f) => /(?:context|behaviour|architecture|contracts)\.json$/.test(f));

function isStore(projectDir) {
  const plan = readFile(path.join(root(projectDir), 'plan.json'));
  if (plan.value) return Number(plan.value.version) >= VERSION;
  return PROJECT.some((f) => !readFile(path.join(root(projectDir), f)).missing);
}

const namesIn = (dir, isWanted) => { try { return !isOwn(dir) ? [] : fs.readdirSync(dir, { withFileTypes: true }).filter(isWanted).map((e) => e.name).sort(); } catch { return []; } };
const jsonIn = (dir) => namesIn(dir, (e) => e.name.endsWith('.json'));
const foldersIn = (dir) => namesIn(dir, (e) => e.isDirectory() || e.isSymbolicLink()); // a link too, so that it is told

/** The fields of a file; the counts of a child session are as the main one's. */
const fieldsOf = (rel) => FILES[rel] || FILES[rel.replace(/^stages\/.*\/(?:tests--[^/]+(?=\.json$))?/, (m) => (m.includes('/tests--') ? 'stages/*/tests' : 'stages/*/'))] || {};

/** An empty list is never written, and who reads it finds it there all the same. */
function withLists(rel, value) {
  const each = (list, work) => (Array.isArray(list) ? list.filter(isRecord).forEach(work) : null);
  const list = (item, name) => { if (item[name] === undefined) item[name] = []; return item[name]; };
  if (rel === 'plan.json') list(value, 'stages');
  else if (rel.endsWith('/context.json')) list(value, 'answers');
  else if (rel.endsWith('/plan.json')) each(list(value, 'letters'), (l) => each(list(l, 'tasks'), (t) => list(t, 'steps')));
  else if (rel.endsWith('/review.json')) list(value, 'findings');
  else if (/\/tests(?:--[^/]+)?\.json$/.test(rel)) value.groups = byLetter(value.groups);
  return value;
}

function load(projectDir) {
  const dir = root(projectDir);
  const data = { projectDir, dir, broken: [], folders: {}, stages: {}, plans: {}, documents: {}, reviews: {}, checks: {} };
  let size = 0;
  const take = (rel) => {
    const file = path.join(dir, rel);
    size += (fs.statSync(file, { throwIfNoEntry: false }) || { size: 0 }).size;
    const got = size > MOST_IN_ALL ? { broken: `the files of blueprint/ are over ${MOST_IN_ALL / 1024 / 1024} MB together` } : readFile(file);
    if (got.broken) data.broken.push({ file: rel, why: got.broken, ...(layout.isLocal(rel) && { local: true }) });
    return got.value && withLists(rel, oneLine(fieldsOf(rel), got.value));
  };
  const globals = Object.fromEntries(layout.GLOBALS.map((rel) => [rel, take(rel)]));
  data.broken.push(...layout.twinsIn(globals));
  layout.takeGlobals(data, globals);
  // before version 4 the conversion mends the ids by itself
  const odd = ((data.plan && Number(data.plan.version) >= VERSION && data.plan.stages) || []).find((s) => isRecord(s) && s.id !== undefined && !(typeof s.id === 'string' && ID.test(s.id)));
  if (odd) data.broken.push({ file: 'plan.json', why: 'a stage has an "id" that is not made of lowercase words with dashes' });
  for (const at of ['stages', 'stages/removed']) if (!isOwn(path.join(dir, at))) data.broken.push({ file: at, why: LINKED });
  const folders = [...foldersIn(path.join(dir, 'stages')).filter((f) => f !== 'removed'), ...foldersIn(path.join(dir, 'stages', 'removed')).map((f) => `removed/${f}`)];
  if (folders.length > MOST_STAGES) data.broken.push({ file: 'stages', why: `there are over ${MOST_STAGES} stages` });
  else for (const folder of folders) takeFolder(data, folder, take);
  return data;
}

/** The folder of a stage says whose it is inside: its name follows the plan, and may be behind. */
function takeFolder(data, folder, take) {
  const at = `stages/${folder}`;
  const main = take(`${at}/stage.json`);
  const names = jsonIn(path.join(data.dir, at)).filter((f) => f !== 'stage.json' && !layout.isCopy(`${at}/${f}`));
  if (!main) {
    // counts and findings of this computer may be left behind by a folder that git renamed
    if (!data.broken.some((b) => b.file === `${at}/stage.json`) && names.some((f) => !layout.isLocal(`${at}/${f}`))) data.broken.push({ file: `${at}/stage.json`, why: 'it is missing, and the other files of its folder are there' });
    return;
  }
  const { id } = main;
  if (typeof id !== 'string' || !ID.test(id)) { data.broken.push({ file: `${at}/stage.json`, why: 'it does not say which stage it is ("id")' }); return; }
  if (data.folders[id]) { data.broken.push({ file: `${at}/stage.json`, why: `stages/${data.folders[id]}/ is the same stage, «${id}»: keep one of the two` }); return; }
  data.folders[id] = folder;
  const wrong = layout.takeStage(data, id, { 'stage.json': main, ...Object.fromEntries(names.map((f) => [f, take(`${at}/${f}`)]).filter(([, v]) => v)) });
  data.broken.push(...wrong.map((w) => ({ ...w, file: `${at}/${w.file}` })));
}

/** Lists of things found by their id or name: one without it cannot be shown, nor linked. */
const NAMED = { plan: ['stages'], decisions: ['areas', 'decisions'], architecture: ['groups', 'elements'], contracts: ['contracts', 'paths'] };

function sound(data) {
  const out = { ...data, broken: [...data.broken] };
  const fit = (fields, value, rel) => {
    const { value: good, wrong } = fitting(fields, value);
    if (wrong.length) out.broken.push({ file: rel, why: wrong.slice(0, 3).join('; ') + (wrong.length > 3 ? `; and ${wrong.length - 3} more` : '') });
    return good;
  };
  const inFolder = (id, file) => `stages/${(data.folders || {})[id] || layout.folderOf(data, id)}/${file}`;
  const all = (map, fields, relOf) => Object.fromEntries(Object.entries(map).map(([id, v]) => [id, fit(fields, v, relOf(id, v))]));
  const globals = Object.entries(layout.globalsOf(data)).filter(([rel]) => !rel.endsWith('/analysis.json'));
  layout.takeGlobals(out, Object.fromEntries(globals.map(([rel, value]) => [rel, fit(fieldsOf(rel), value, rel)])));
  for (const [name, lists] of Object.entries(NAMED)) for (const list of lists) if (out[name]) out[name][list] = (out[name][list] || []).filter((x) => x.id);
  out.stages = all(data.stages, KIND.stage, (id) => inFolder(id, 'stage.json'));
  out.plans = all(data.plans, KIND.plan, (id) => inFolder(id, 'plan.json'));
  out.reviews = all(data.reviews, KIND.review, (id) => inFolder(id, 'review.json'));
  out.documents = all(data.documents, KIND.document, (id, d) => (d.stage && data.stages[d.stage] ? inFolder(d.stage, 'analysis.json') : 'project/analysis.json'));
  // the rounds before are kept whole inside the last one
  for (const [id, r] of Object.entries(out.reviews)) if (r.history) r.history = [].concat(r.history).filter(isRecord).map((old) => fit(KIND.review, old, inFolder(id, 'review.json')));
  out.checks = Object.fromEntries(Object.entries(data.checks).map(([name, file]) => [name, counts(file)]));
  for (const s of out.plan ? out.plan.stages : []) { s.type = s.type || 'quick_task'; s.status = s.status || 'todo'; }
  return out;
}

/** The counts of the tests, written by the panel or by hand: only what is a count. */
function counts(file) {
  const good = Object.entries(file.groups || {}).filter(([, r]) => r && Number.isFinite(r.passed) && Number.isFinite(r.total));
  return { ...file, groups: Object.fromEntries(good.map(([name, r]) => [name, { ...r, failed: Array.isArray(r.failed) ? r.failed.map(String) : [] }])) };
}

/** Where a file of blueprint/ is: never outside it, nor through a link. */
function placeOf(projectDir, rel) {
  const dir = path.resolve(root(projectDir));
  const file = path.resolve(dir, rel);
  if (!file.startsWith(dir + path.sep) || !isOwn(file)) throw new Error(`blueprint/${rel} is not written: it leads out of blueprint/, or it is a link.`);
  return file;
}

/**
 * [rel, text] each, a null text takes the file away: all of them or none, since what leaves a file may
 * be on its way to another one. Each is written beside and moved over, so that nobody reads half a file.
 */
function writeAll(projectDir, changes, made = []) {
  const all = changes.map(([rel, text]) => {
    const file = placeOf(projectDir, rel);
    return { rel, text, file, old: fs.existsSync(file) ? fs.readFileSync(file) : null, temp: `${file}.${crypto.randomBytes(6).toString('hex')}.tmp` };
  });
  const done = [];
  try {
    for (const { file, text, temp } of all) if (text !== null) { fs.mkdirSync(path.dirname(file), { recursive: true }); fs.writeFileSync(temp, text, { encoding: 'utf8', flag: 'wx' }); }
    for (const one of all) { done.push(one); takePlace(one); }
  } catch (e) {
    for (const { file, old } of done) try { if (old) fs.writeFileSync(file, old); else fs.rmSync(file, { force: true }); } catch { /* the one that is held: it was not changed */ }
    throw e;
  } finally {
    for (const { temp } of all) fs.rmSync(temp, { force: true });
  }
  made.push(...all.filter((one) => one.old === null).map((one) => one.rel));
}

function takePlace({ file, text, temp }) {
  if (text === null) return fs.rmSync(file, { force: true });
  // Windows refuses to rename over a file somebody is reading
  try { fs.renameSync(temp, file); } catch { fs.writeFileSync(file, text, 'utf8'); }
}

const writeWhole = (projectDir, rel, text) => writeAll(projectDir, [[rel, text]]);

const written = (value) => JSON.stringify(value, null, 2) + '\n';

function textsOf(data) {
  const shape = (rel, value) => ordered(fieldsOf(rel), rel === 'plan.json' ? { ...value, version: VERSION } : value);
  return Object.fromEntries(Object.entries(layout.filesOf(data, shape)).map(([rel, value]) => [rel, written(value)]));
}

/** Only the files of the folder: an id read from a project never becomes a path elsewhere. */
const isOurs = (rel) => { const [folder, id, name, ...more] = rel.split('/'); return folder !== 'stages' || (ID.test(id) && /^[\w.-]+\.json$/.test(name) && !more.length); };

/**
 * Where git took a stage away and left only this computer's results: they go with their stage, or
 * aside, in stages/removed/: git does not have them, so nobody could bring them back.
 */
function clearLeftovers(from, to, id) {
  const aside = path.join(path.dirname(from), 'removed', path.basename(from));
  try {
    const names = isOwn(from) && isOwn(to) && isOwn(aside) ? fs.readdirSync(from) : [''];
    if (!names.every((n) => layout.isLocal(`stages/x/${n}`))) return;
    for (const n of names) {
      const isIts = (readFile(path.join(from, n)).value || {}).stage === id && !fs.existsSync(path.join(to, n));
      if (!isIts) fs.mkdirSync(aside, { recursive: true });
      fs.renameSync(path.join(from, n), path.join(isIts ? to : aside, n));
    }
    fs.rmdirSync(from);
  } catch { /* it is not there, or it is held: the next save does it */ }
}

/**
 * The folders of the stages get today's number and name. One that Windows will not rename (a program
 * keeps a file of it open) stays as it is until the next save: who reads goes by the id inside.
 * shortcut: two stages with the same name that change places keep each other's number.
 */
function placeFolders(dir, data) {
  const now = { ...data.folders };
  const ids = Object.keys({ ...now, ...data.stages, ...Object.fromEntries(((data.plan && data.plan.stages) || []).map((s) => [s.id, true])) });
  const want = Object.fromEntries(ids.map((id) => [id, layout.folderOf(data, id)]));
  const at = (folder) => path.join(dir, 'stages', folder);
  for (const id of Object.keys(now)) if (want[id] !== now[id]) clearLeftovers(at(want[id]), at(now[id]), id);
  let left = Object.keys(now).filter((id) => want[id] !== now[id]);
  for (let count = -1; left.length && left.length !== count;) {
    count = left.length;
    left = left.filter((id) => {
      if (fs.existsSync(at(want[id])) || !isOwn(at(now[id]))) return true;
      try { fs.mkdirSync(path.dirname(at(want[id])), { recursive: true }); fs.renameSync(at(now[id]), at(want[id])); now[id] = want[id]; return false; } catch { return true; }
    });
  }
  const taken = new Set(Object.values(now));
  for (const id of ids) if (!now[id]) now[id] = taken.has(want[id]) ? `${want[id]}-${id}` : want[id];
  return now;
}

/** `made` gets the name of every file that was not there, for who has to take them away if it fails. */
function save(projectDir, data, before = {}, made = []) {
  const dir = root(projectDir);
  const after = textsOf(data);
  const odd = [...Object.keys(after), ...Object.keys(before)].find((rel) => !isOurs(rel));
  if (odd) throw new Error(`${odd} is no file of blueprint/: an id is made of lowercase words with dashes`);
  const folders = placeFolders(dir, data);
  const real = (rel) => rel.replace(/^stages\/([^/]+)/, (_, id) => `stages/${folders[id]}`);
  const unread = new Set(data.broken.map((b) => b.file));
  const isSame = (rel) => (layout.isCopy(rel) ? textOf(path.join(dir, real(rel))) === after[rel] : before[rel] === after[rel]);
  // the list of the stages last: if a write fails, no stage is called done without the rest
  const rels = Object.keys(after).filter((rel) => !isSame(rel)).sort((a, b) => (a === 'plan.json') - (b === 'plan.json'));
  const lost = rels.map(real).find((rel) => unread.has(rel));
  if (lost) throw new Error(`Not saved: blueprint/${lost} cannot be read, and it is not written over. Mend it by hand, or take it away; then again.`);
  // what was in one of them is by now in another one
  const gone = Object.keys(before).filter((rel) => !(rel in after));
  writeAll(projectDir, [...(rels.length ? ignoreLocal(projectDir) : []), ...rels.map((rel) => [real(rel), after[rel]]), ...gone.map((rel) => [real(rel), null])], made);
}

/** Git leaves out this computer's results. A line that is there stays as the person wants it, a `#` before it too. */
function ignoreLocal(projectDir) {
  const text = textOf(path.join(root(projectDir), '.gitignore')) || '';
  const lines = layout.LOCAL.filter((l) => !text.includes(l));
  return lines.length ? [['.gitignore', `${text}${text && !text.endsWith('\n') ? '\n' : ''}${lines.join('\n')}\n`]] : [];
}

/** In a copy of the folder (a child's worktree) the stage may have another number: the id inside says it. */
function copyOf(projectDir, stage) {
  const at = path.join(root(projectDir), 'stages');
  for (const folder of foldersIn(at)) {
    const { value } = readFile(path.join(at, folder, 'plan.json'));
    if (value && value.stage === stage) return { folder, plan: value };
  }
  return null;
}

function saveTicks(projectDir, folder, stage, plan) {
  writeWhole(projectDir, `stages/${folder}/plan.json`, written(ordered(fieldsOf('stages/*/plan.json'), { stage, ...layout.halvesOf(plan).plain })));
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

const LOG = 'project/decisions-history.jsonl';
function log(projectDir, entry) {
  const file = path.join(root(projectDir), LOG);
  if (!isOwn(file)) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, JSON.stringify(entry) + '\n', 'utf8');
}
function readLog(projectDir) {
  return (textOf(path.join(root(projectDir), LOG)) || '').split('\n').filter(Boolean).flatMap((l) => { try { return [JSON.parse(l)]; } catch { return []; } }).filter((e) => isRecord(e) && typeof e.at === 'string');
}

module.exports = { VERSION, root, readFile, isStore, load, sound, textsOf, save, saveTicks, copyOf, isOwn, textOf, writeWhole, locked, fullPlan, log, readLog, isLink };
