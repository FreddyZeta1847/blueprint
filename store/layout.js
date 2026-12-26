/*
 * In which file each piece of the data goes: the folders of `blueprint/`, from the data in memory and
 * back. Pure: it touches no file (store/files.js does).
 *
 *   filesOf(data) → { rel: value }   every file, whole. In `rel` a stage goes by its id
 *                                    («stages/site/stage.json»): its real folder has a number and a name
 *   folderOf(data, id)               that folder: «05-the-site», or «removed/<id>» once out of the plan
 *   globalsOf(data) / takeGlobals(data, files)      the files of the whole project, and back
 *   takeStage(data, id, files) → [what does not fit]   the files of one stage put in the data
 *   copiesOf(data) → { stage id: { file: [decisions] } }   each stage's decisions as it left them
 *   isCopy(rel) / isLocal(rel)       made again at every save / of this computer only, out of git
 *
 * A decision lives once, in the project's file of its type, with every change it had. What a stage's
 * folder holds of it is a copy: how it was when that stage took it, or changed it.
 */
const { TECHNICAL } = require('./schema');
const { isEmpty, isRecord } = require('./rules');
const { slug, asShown } = require('../hooks/lib/common');

/** The file of each type of decision, in project/ and in a stage. One with no type yet stays in the first. */
const FILE_OF = { behaviour: 'behaviour.json', architecture: 'architecture.json', contract: 'contracts.json' };
const DECISION_FILES = Object.values(FILE_OF);
const GLOBALS = ['plan.json', 'project/context.json', ...DECISION_FILES.map((f) => `project/${f}`), 'project/notes.json', 'project/analysis.json'];
const FULL = 'full-plan.json';
const SHORT = ['id', 'name', 'type', 'status', 'phase', 'deadline'];

const isCopy = (rel) => rel === FULL || (rel.startsWith('stages/') && DECISION_FILES.includes(rel.split('/').pop()));
const isLocal = (rel) => /^stages\/.*\/(?:review|tests(?:--[^/]+)?)\.json$/.test(rel);
/** What of the folder git leaves out: this computer's results, and the file made from all the others. */
const LOCAL = [FULL, 'stages/**/tests.json', 'stages/**/tests--*.json', 'stages/**/review.json'];

const pick = (o, names) => Object.fromEntries(names.filter((n) => o[n] !== undefined).map((n) => [n, o[n]]));
const without = (o, names) => Object.fromEntries(Object.entries(o).filter(([n]) => !names.includes(n)));
const says = (o) => Object.values(o).some((v) => !isEmpty(v));
const byId = (a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);

// ---------------------------------------------------------------- the folder of a stage

const LONGEST = 48; // Windows still has programs that stop at 260 characters for a whole path

function folderOf(data, id) {
  const stages = (data.plan && data.plan.stages) || [];
  const at = stages.findIndex((s) => s.id === id);
  if (at < 0) return (data.stages[id] || {}).removed ? `removed/${id}` : (data.folders || {})[id] || id;
  const name = slug(stages[at].name || '') || id;
  const short = name.length > LONGEST ? name.slice(0, LONGEST).replace(/-[^-]*$/, '') : name;
  return `${String(at + 1).padStart(2, '0')}-${short}`;
}

// ---------------------------------------------------------------- the plan, in two halves

const isTold = (o) => says(without(o, ['id', 'title', 'tasks'])) || (o.tasks || []).length > 0;

function halvesOf(plan) {
  const letters = plan.letters || [];
  const task = (t) => pick(t, ['id', 'title', ...TECHNICAL.task]);
  const technical = {
    ...pick(plan, TECHNICAL.plan),
    letters: letters.map((l) => ({ ...pick(l, ['id', 'title', ...TECHNICAL.letter]), tasks: (l.tasks || []).map(task).filter(isTold) })).filter(isTold),
  };
  const plain = { ...without(plan, TECHNICAL.plan), letters: letters.map((l) => ({ ...without(l, TECHNICAL.letter), tasks: (l.tasks || []).map((t) => without(t, TECHNICAL.task)) })) };
  return { plain, technical: says(technical) ? technical : null };
}

/** The two halves together again. A letter or a task the readable half has not is told: nothing is lost in silence. */
function wholePlan(plain, technical) {
  const lost = [];
  const join = (list, more, inner) => {
    const extra = new Map((more || []).filter(isRecord).map((x) => [x.id, x]));
    const out = (list || []).map((x) => { const y = extra.get(x.id); extra.delete(x.id); return y ? inner(x, without(y, ['id', 'title'])) : x; });
    lost.push(...extra.keys());
    return out;
  };
  const { letters, ...top } = without(technical || {}, ['stage']);
  const plan = { ...without(plain || {}, ['stage']), ...top };
  plan.letters = join(plan.letters, letters, (l, { tasks, ...more }) => ({ ...l, ...more, tasks: join(l.tasks, tasks, (t, x) => ({ ...t, ...x })) }));
  return { plan, lost };
}

// ---------------------------------------------------------------- the decisions of each stage

const FIXED = ['id', 'title', 'question', 'about'];
const PAST = { before: 'choice', before_why: 'why', before_words: 'words', before_rejected: 'rejected', before_by: 'by', before_date: 'date', before_hard: 'hard' };

/** Every value a decision had, oldest first, each with the stage that gave it. */
function versionsOf(d) {
  const changes = d.changes || [];
  const topicAt = (i) => { const topic = (i && changes[i - 1].topic) || d.topic; return topic ? { topic } : {}; };
  const old = changes.map((c, i) => ({
    stage: i ? changes[i - 1].stage : d.stage,
    // of what it said then only what was kept is written: never today's words as if they were those
    says: { ...pick(d, FIXED), ...topicAt(i), ...Object.fromEntries(Object.entries(PAST).filter(([k]) => !isEmpty(c[k])).map(([k, name]) => [name, c[k]])) },
  }));
  return [...old, { stage: changes.length ? changes[changes.length - 1].stage : d.stage, says: { ...without(d, ['stage', 'type', 'changes', 'retired']), ...topicAt(changes.length) } }];
}

/** What each stage did to one decision: the last value it gave it, and what was there before. */
function eventsOf(d) {
  const versions = versionsOf(d);
  const changes = d.changes || [];
  const out = new Map();
  versions.forEach(({ stage, says: said }, i) => {
    if (!stage) return;
    const first = out.has(stage) ? out.get(stage).first : i;
    const from = first || (i ? 1 : 0); // born and changed in the same stage: it had a value before all the same
    const next = changes[i];
    out.set(stage, { first, copy: {
      ...said, event: first ? 'changed' : 'new',
      ...(from && i ? { before: changes[from - 1].before, ...(first && { before_stage: versions[from - 1].stage }), because: changes[i - 1].why } : {}),
      ...(next ? next.stage && { changed_later_in: next.stage } : d.retired && d.retired.stage !== stage && { changed_later_in: d.retired.stage }),
    } });
  });
  const { retired } = d;
  if (retired && retired.stage) out.set(retired.stage, { copy: { ...((out.get(retired.stage) || {}).copy || versions[versions.length - 1].says), event: 'retired', retired } });
  return [...out].map(([stage, { copy }]) => [stage, copy]);
}

function copiesOf(data) {
  const out = Object.create(null); // by names read from a file, «__proto__» too
  for (const d of data.decisions.decisions) {
    const file = FILE_OF[d.type] || FILE_OF.behaviour;
    for (const [stage, copy] of eventsOf(d)) ((out[stage] = out[stage] || {})[file] = out[stage][file] || []).push(copy);
  }
  return out;
}

// ---------------------------------------------------------------- the files of the whole project

const documentsOf = (data, isHere) => Object.entries(data.documents).filter(([, d]) => isHere(d.stage)).map(([id, d]) => ({ id, ...d })).sort(byId);
const isKnown = (data, id) => Boolean(id) && ((data.plan && data.plan.stages) || []).some((s) => s.id === id) || Boolean(data.stages[id]);

function globalsOf(data) {
  const { decisions, ...rest } = data.decisions;
  const typed = (file) => decisions.filter((d) => (FILE_OF[d.type] || FILE_OF.behaviour) === file);
  const all = {
    'plan.json': data.plan, 'project/context.json': data.context,
    'project/behaviour.json': { ...rest, decisions: typed(FILE_OF.behaviour) },
    'project/architecture.json': { ...data.architecture, decisions: typed(FILE_OF.architecture) },
    'project/contracts.json': { ...data.contracts, decisions: typed(FILE_OF.contract) },
    'project/notes.json': data.notes,
    'project/analysis.json': { documents: documentsOf(data, (stage) => !isKnown(data, stage)) },
  };
  return Object.fromEntries(Object.entries(all).filter(([rel, v]) => v && (rel === 'plan.json' || says(v))));
}

const EMPTY = { decisions: () => ({ areas: [], decisions: [], dismissed: [] }), architecture: () => ({ groups: [], elements: [] }), contracts: () => ({ contracts: [], paths: [] }), notes: () => ({ notes: [] }) };
const listOf = (value, name) => (value && Array.isArray(value[name]) ? value[name] : []);

function takeGlobals(data, files) {
  const [behaviour, architecture, contracts] = DECISION_FILES.map((f) => files[`project/${f}`] || {});
  data.plan = files['plan.json'] || null;
  data.context = files['project/context.json'] || null;
  data.decisions = { ...EMPTY.decisions(), ...behaviour, decisions: [behaviour, architecture, contracts].flatMap((f) => listOf(f, 'decisions')) };
  data.architecture = { ...EMPTY.architecture(), ...without(architecture, ['decisions']) };
  data.contracts = { ...EMPTY.contracts(), ...without(contracts, ['decisions']) };
  data.notes = { ...EMPTY.notes(), ...files['project/notes.json'] };
  takeDocuments(data, files['project/analysis.json']);
}

/** One decision in two files, as a merge may leave it: which of the two holds, only a person can tell. */
function twinsIn(files) {
  const at = new Map();
  const out = [];
  for (const rel of DECISION_FILES.map((f) => `project/${f}`)) {
    for (const { id } of listOf(files[rel], 'decisions').filter(isRecord)) {
      if (id && at.has(id)) for (const [file, other] of [[rel, at.get(id)], [at.get(id), rel]]) out.push({ file, why: `the decision «${asShown(id, 60)}» is in ${other} too: keep one` });
      at.set(id, rel);
    }
  }
  return [...out, ...wrongDocuments({}, files['project/analysis.json']).map((why) => ({ file: 'project/analysis.json', why }))];
}

function wrongDocuments(taken, file) {
  const ids = listOf(file, 'documents').map((d) => d.id);
  const twin = ids.find((id, i) => id && (Object.hasOwn(taken, id) || ids.indexOf(id) < i));
  const odd = Object.keys(without(file || {}, ['stage', 'documents']));
  return [ids.some((id) => !id) && 'a document in it has no "id"', twin && `another document has the id «${asShown(twin, 60)}»: keep one, or give it another id`,
    odd.length && `it has fields that are not its own: ${asShown(odd.join(', '), 80)}`].filter(Boolean);
}

function takeDocuments(data, file, stage) {
  for (const { id, ...doc } of listOf(file, 'documents')) if (id) data.documents[id] = { ...doc, ...(stage && !doc.stage && { stage }) };
}

// ---------------------------------------------------------------- the files of a stage

function stageFiles(data, id, copies) {
  const short = ((data.plan && data.plan.stages) || []).find((s) => s.id === id);
  const at = (name) => `stages/${id}/${name}`;
  const out = { [at('stage.json')]: { ...(short ? pick(short, SHORT) : { id }), ...data.stages[id] } };
  for (const file of DECISION_FILES) if ((copies || {})[file]) out[at(file)] = { stage: id, copy_of: `project/${file}`, decisions: copies[file] };
  if (data.plans[id]) {
    const { plain, technical } = halvesOf(data.plans[id]);
    out[at('plan.json')] = { stage: id, ...plain };
    if (technical) out[at('technical-plan.json')] = { stage: id, ...technical };
  }
  if (data.reviews[id]) out[at('review.json')] = { stage: id, ...data.reviews[id] };
  for (const [name, counts] of Object.entries(data.checks)) if (name.startsWith(`${id}--`)) out[at(testsFile(name.slice(id.length + 2)))] = { stage: id, ...counts };
  const documents = documentsOf(data, (stage) => stage === id);
  if (documents.length) out[at('analysis.json')] = { stage: id, documents };
  return out;
}

/** The main session's counts, and those of a session that builds one part. */
const testsFile = (session) => (session === 'main' ? 'tests.json' : `tests--${session.replace(/[^\w.-]+/g, '-')}.json`);
const sessionOf = (file) => (file === 'tests.json' ? 'main' : (/^tests--([\w.-]+)\.json$/.exec(file) || [])[1]);

function takeStage(data, id, files) {
  const wrong = [];
  data.stages[id] = without(files['stage.json'], SHORT);
  if (files['plan.json'] || files['technical-plan.json']) {
    const { plan, lost } = wholePlan(files['plan.json'], files['technical-plan.json']);
    data.plans[id] = plan;
    if (lost.length) wrong.push({ file: 'technical-plan.json', why: `it speaks of ${lost.slice(0, 5).map((id) => asShown(id, 20)).join(', ')}${lost.length > 5 ? '…' : ''}, which plan.json does not have` });
  }
  // out of git, they stay in the folder when the stage changes with the branch
  const isIts = (value) => !value.stage || value.stage === id;
  if (files['review.json'] && isIts(files['review.json'])) data.reviews[id] = without(files['review.json'], ['stage']);
  for (const [file, value] of Object.entries(files)) if (sessionOf(file) && isIts(value)) data.checks[`${id}--${sessionOf(file)}`] = without(value, ['stage']);
  wrong.push(...wrongDocuments(data.documents, files['analysis.json']).map((why) => ({ file: 'analysis.json', why })));
  takeDocuments(data, files['analysis.json'], id);
  return wrong;
}

// ---------------------------------------------------------------- everything

/** The stages one after the other, each with what its folder holds but the results of this computer. */
function fullPlan(data, files) {
  const stages = data.plan.stages.map((s) => {
    const mine = `stages/${s.id}/`;
    const held = Object.entries(files).filter(([rel]) => rel.startsWith(mine) && !isLocal(rel));
    return { folder: `stages/${folderOf(data, s.id)}`, ...Object.fromEntries(held.map(([rel, value]) => [rel.slice(mine.length), value])) };
  });
  return { project: data.plan.project, made_from: 'the files of each stage: written by the tools, never by hand', stages };
}

/** `shape(rel, value)` puts the fields in order before full-plan.json is made from them. */
function filesOf(data, shape = (rel, value) => value) {
  const files = globalsOf(data);
  const copies = copiesOf(data);
  const ids = new Set([...((data.plan && data.plan.stages) || []).map((s) => s.id), ...Object.keys(data.stages)]);
  for (const id of ids) Object.assign(files, stageFiles(data, id, copies[id]));
  for (const rel of Object.keys(files)) files[rel] = shape(rel, files[rel]);
  if (data.plan) files[FULL] = fullPlan(data, files);
  return files;
}

module.exports = { FILE_OF, GLOBALS, LOCAL, FULL, filesOf, folderOf, globalsOf, takeGlobals, twinsIn, takeStage, copiesOf, halvesOf, isCopy, isLocal, testsFile };
