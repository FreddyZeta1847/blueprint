/*
 * What can be done to the data of a project, with the rules that hold whoever asks. The command
 * line (store/cli.js) and the tools of the mod (hooks/panel/tools.ts) both come here.
 *
 *   save(home, kind, input, opts)   adds or changes one thing, or a list of the same kind
 *   move(home, input)               a stage or a topic goes on, back, is opened or closed
 *   tick(home, input)               sub-tasks done, by the main session or by one that builds a part
 *   homeOf(cwd)                     which project a session works on: { dir, child, copy }
 *
 * Each returns { text } to tell Claude, or throws Refusal with what to do instead: then nothing was
 * written. `ok: true` says the user has just agreed to it: it is needed to change what is finished.
 *
 * The rules: the fields of store/schema.js; the plan's of hooks/lib/plan.js; a decision that is hard
 * to change is never Claude's; a choice that changes keeps the old one; what a thing points at exists.
 */
const fs = require('fs');
const path = require('path');
const { KIND, FILL, KINDS } = require('./schema');
const { problems, isEmpty, isRecord, ID } = require('./rules');
const files = require('./files');
const T = require('./plan-text');
const { loadLoops, validatePlan } = require('../hooks/lib/plan');
const { projectDirOf, worktreeOf, slug, auditWho } = require('../hooks/lib/common');

class Refusal extends Error {}
const refuse = (lines) => { throw new Refusal([].concat(lines).join('\n')); };
const now = () => new Date().toISOString().slice(0, 19) + 'Z';
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const quoted = (list, max = 12) => (list.length ? list.slice(0, max).join(', ') + (list.length > max ? ` (+${list.length - max} more)` : '') : 'none yet');

// ---------------------------------------------------------------- where the session works

/** `child`: this session builds one part of a stage, in a worktree: it only ticks its own copy. */
function homeOf(cwd) {
  const start = path.resolve(cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd());
  const own = worktreeOf(start);
  const near = projectDirOf({ cwd: start });
  const dir = files.isStore(near) ? near : own && files.isStore(own.main) ? own.main : near;
  const plan = own && files.isStore(own.main) ? files.fullPlan(files.load(own.main)) : null;
  const isPart = plan && plan.stages.some((s) => s.status === 'in_progress' && (s.independent_parts || []).some((p) => slug(p) === own.name));
  return { dir, ...(isPart && { child: own.name, copy: own.root }) };
}

function open(home) {
  if (home.child) refuse(`This session builds the part «${home.child}»: it only ticks its own sub-tasks (tick). Tell the main session what else must be written.`);
  const old = ['plan.json', 'context.md', 'decisions.md', 'decisions'].some((f) => fs.existsSync(path.join(files.root(home.dir), f)));
  if (!files.isStore(home.dir) && old) refuse('This project still keeps its data in Markdown. Propose to the user to move it to the new format (command `convert`): nothing is lost, the old files are kept in blueprint/archive/.');
  return files.load(home.dir);
}

// ---------------------------------------------------------------- merging

/**
 * What is there with what is given: a field given takes the place of the old one, null takes it
 * away. A list whose items have a key is merged item by item, and `{ <key>, remove: true }` takes
 * one out; any other list is replaced whole.
 */
function merge(fields, old, given) {
  const out = { ...old };
  for (const [name, value] of Object.entries(given)) {
    const spec = fields[name];
    if (value === null) delete out[name];
    else if (spec && spec.type === 'list' && spec.key && Array.isArray(value) && Array.isArray(out[name])) out[name] = mergeList(spec, out[name], value);
    else if (spec && spec.type === 'list' && spec.key && Array.isArray(value)) out[name] = value.filter((v) => !(v && v.remove)).map(({ remove, ...v }) => v);
    else if (spec && spec.type === 'record' && isRecord(value) && isRecord(out[name])) out[name] = merge(spec.fields, out[name], value);
    else out[name] = value;
  }
  return out;
}

function mergeList(spec, old, given) {
  const out = [...old];
  for (const item of given) {
    const at = isRecord(item) ? out.findIndex((o) => o[spec.key] === item[spec.key]) : -1;
    if (at < 0) { if (!(item && item.remove)) out.push(item); } else if (item.remove) out.splice(at, 1);
    else out[at] = merge(spec.of.fields, out[at], item);
  }
  return out;
}

/** The given fields are right, and nothing needed is missing from the whole. */
function check(kind, fields, given, whole, isNew, type) {
  const bare = JSON.parse(JSON.stringify(given, (k, v) => (v === null || k === 'remove' ? undefined : v)));
  const wrong = problems(fields, bare, { outside: true, type });
  const missing = Object.keys(fields).filter((n) => fields[n].need && isEmpty(whole[n]) && (isNew || n in given)).map((n) => `"${n}" is missing: ${fields[n].words}`);
  if (wrong.length || missing.length) refuse([`Not saved: ${kind}${whole.id ? ` ${whole.id}` : ''}.`, ...wrong, ...missing, `(all the fields: read fields ${kind})`]);
}

// ---------------------------------------------------------------- what a thing points at

const elementsOf = (data) => data.architecture.elements;
const idsOf = {
  stage: (d) => (d.plan ? d.plan.stages.map((s) => s.id) : []),
  decision: (d) => d.decisions.decisions.map((x) => x.id),
  element: (d) => elementsOf(d).map((x) => x.id),
  area: (d) => d.decisions.areas.map((x) => x.id),
  group: (d) => d.architecture.groups.map((x) => x.id),
  contract: (d) => d.contracts.contracts.map((x) => x.id),
};
idsOf.about = (d) => [...idsOf.area(d), ...idsOf.element(d), ...idsOf.contract(d)];

/** Every id written in a value where the schema says there is one: [{ to, id, at }]. */
function refsIn(fields, value, at = '') {
  return Object.entries(fields).flatMap(([name, spec]) => {
    const v = value[name];
    if (isEmpty(v)) return [];
    const where = `${at}${name}`;
    if (spec.type === 'ref') return [{ to: spec.to, id: v, at: where }];
    if (spec.type === 'record') return refsIn(spec.fields, v, `${where}.`);
    if (spec.type !== 'list' || !Array.isArray(v)) return [];
    if (spec.of.type === 'ref') return v.map((id) => ({ to: spec.of.to, id, at: where }));
    return spec.of.type === 'record' ? v.filter(isRecord).flatMap((item) => refsIn(spec.of.fields, item, `${where}.`)) : [];
  });
}

const HOW_TO_ADD = { area: 'save area {id, name, words}', element: 'save element {id, name, group, kind, words}', group: 'save group {id, name}', contract: 'save contract {id, title, from, to}', decision: 'save decision', stage: 'save stage' };

function checkRefs(kind, fields, given, data, self) {
  const lost = refsIn(fields, given).filter((r) => r.id !== self && !idsOf[r.to](data).includes(r.id));
  if (lost.length) refuse([`Not saved: ${kind}${self ? ` ${self}` : ''}.`, ...lost.map((r) => `${r.at}: there is no ${r.to === 'about' ? 'area, element or contract' : r.to} «${r.id}». There are: ${quoted(idsOf[r.to](data), 40)}.${HOW_TO_ADD[r.to] ? ` To add it first: ${HOW_TO_ADD[r.to]}.` : ''}`)]);
}

/** What a decision of each type is about. */
const TARGET = { behaviour: 'area', architecture: 'element', contract: 'contract' };

/** Where an id is used, before it is taken out. */
function usesOf(data, to, id) {
  const uses = [];
  // an area, an element and a contract may share an id: a decision's type says which one it is about
  const shared = Object.values(TARGET).filter((k) => idsOf[k](data).includes(id)).length > 1;
  const isIt = (r, x) => r.id === id && (r.to === to || (r.to === 'about' && (r.at === 'about' && x.type ? TARGET[x.type] === to : !shared)));
  const look = (kind, items) => items.forEach((x) => { if (refsIn(KIND[kind], x).some((r) => isIt(r, x))) uses.push(`${kind} ${x.id}`); });
  look('decision', data.decisions.decisions);
  look('area', data.decisions.areas);
  look('element', elementsOf(data));
  look('contract', data.contracts.contracts);
  look('path', data.contracts.paths);
  return uses.filter((u) => u !== `${to} ${id}`);
}

// ---------------------------------------------------------------- the plan's rules

const LOOPS = loadLoops();

function checkPlan(next, before, ok, home) {
  const plan = files.fullPlan(next);
  const { deny, ask } = validatePlan(plan, files.fullPlan(before), LOOPS);
  const words = (l) => l.replace(/^rule \d+: /, '');
  if (deny.length) refuse(['Not saved.', ...deny.map(words)]);
  if (ask.length && !ok) refuse(['Not saved: it needs the user\'s yes.', ...ask.map(words), 'Ask them in plain words; with their yes, do it again with ok: true.']);
  return plan;
}

const stageOf = (data, id) => (data.plan ? data.plan.stages.find((s) => s.id === id) : null);

function needStage(data, id) {
  const stage = stageOf(data, id);
  if (!stage) refuse(`There is no stage «${id || ''}». There are: ${quoted(idsOf.stage(data), 60)}.`);
  return stage;
}

/** The stage being worked on, when the caller names none. */
function currentOf(data) {
  const stages = data.plan ? data.plan.stages : [];
  return stages.find((s) => s.status === 'in_progress') || null;
}

// ---------------------------------------------------------------- saving, one function for each kind

const DONE = 'Saved';

function upsert(list, kind, input, data, { allowRemove = true } = {}) {
  if (!ID.test(input.id || '')) refuse(`Not saved: ${kind} needs an "id" in lowercase words with dashes.`);
  const at = list.findIndex((x) => x.id === input.id);
  if (input.remove) {
    if (!allowRemove || at < 0) refuse(`There is no ${kind} «${input.id}» to take out.`);
    const uses = usesOf(data, kind, input.id);
    if (uses.length) refuse(`Not removed: ${kind} «${input.id}» is used by ${quoted(uses)}. Change those first.`);
    list.splice(at, 1);
    return { removed: true };
  }
  const old = at < 0 ? null : list[at];
  const whole = merge(KIND[kind], old || {}, input);
  check(kind, KIND[kind], input, whole, !old);
  checkRefs(kind, KIND[kind], input, data, input.id);
  if (old) list[at] = whole; else list.push(whole);
  return { old, whole };
}

const simple = (kind, rel, listOf) => (data, input) => {
  const { old, removed } = upsert(listOf(data), kind, input, data);
  return { write: [rel], text: `${removed ? 'Removed' : old ? 'Changed' : 'Added'}: ${kind} ${input.id}.` };
};

function saveContext(data, input) {
  const old = data.context || {};
  const whole = merge(KIND.context, old, input);
  check('context', KIND.context, input, whole, !data.context);
  const open_ = (whole.answers || []).filter((a) => a.source === 'open').map((a) => a.id);
  const bare = ['size', 'difficulty', 'pace'].filter((k) => isEmpty(whole[k]));
  if (input.confirmed && (open_.length || bare.length)) refuse(`Not confirmed: ${open_.length ? `still open: ${open_.join(', ')}. ` : ''}${bare.length ? `Still to be drawn: ${bare.join(', ')}.` : ''}`);
  data.context = whole;
  return { write: ['context.json'], text: `${DONE}: the context card.${open_.length ? ` Still open: ${open_.join(', ')}.` : ''}${whole.confirmed ? '' : ' It is a draft until the user confirms it (confirmed: "YYYY-MM-DD").'}` };
}

const INDEX = ['id', 'name', 'type', 'status', 'deadline'];
const STAGE_FIELDS = { ...KIND.stage, id: KIND.stages.id, name: KIND.stages.name, type: KIND.stages.type, deadline: KIND.stages.deadline, postponed: { type: 'line', words: 'why the whole stage was left for later' } };

/** One stage: what the list holds goes to plan.json, the rest to its file. */
function putStage(data, input, ok) {
  if (!data.plan) data.plan = { version: files.VERSION, project: (data.context && data.context.project) || path.basename(data.projectDir), stages: [] };
  if (!ID.test(input.id || '')) refuse('Not saved: a stage needs an "id" in lowercase words with dashes.');
  const old = stageOf(data, input.id);
  if (input.remove) {
    if (!old) refuse(`There is no stage «${input.id}» to take out.`);
    if (old.status !== 'todo' && old.status !== 'postponed' && !ok) refuse(`Not removed: «${old.name}» was already worked on. Ask the user; with their yes, do it again with ok: true.`);
    data.plan.stages = data.plan.stages.filter((s) => s !== old);
    data.stages[input.id] = { ...data.stages[input.id], removed: { name: old.name, type: old.type, date: today(), ...(input.because && { why: input.because }) } };
    return `Removed from the plan: ${input.id}. Its file and its decisions stay.`;
  }
  const { before, after, ...given } = input;
  const type = given.type || (old && old.type);
  const more = data.stages[input.id] || {};
  const whole = merge(STAGE_FIELDS, { ...more, ...old }, given);
  check('stage', STAGE_FIELDS, given, whole, !old, type);
  checkRefs('stage', STAGE_FIELDS, given, data, input.id);
  if (old && given.topics && !ok) {
    const gone = (more.topics || []).filter((t) => t.done && !(whole.topics || []).some((x) => x.name === t.name)).map((t) => t.name);
    if (gone.length) refuse(`Not saved: these topics are already done and would go: ${gone.join(', ')}. Ask the user; with their yes, do it again with ok: true.`);
  }
  const short = Object.fromEntries(INDEX.map((k) => [k, whole[k]]).filter(([, v]) => v !== undefined));
  short.status = old ? old.status : 'todo';
  if (old && old.phase) short.phase = old.phase;
  if (given.postponed) short.status = 'postponed';
  const list = data.plan.stages;
  if (old) list[list.indexOf(old)] = short; else list.push(short);
  if (before || after) {
    const to = needStage(data, before || after);
    list.splice(list.indexOf(short), 1);
    list.splice(list.indexOf(to) + (after ? 1 : 0), 0, short);
  }
  data.stages[input.id] = Object.fromEntries(Object.entries(whole).filter(([k]) => !INDEX.includes(k) && k !== 'phase'));
  return `${old ? 'Changed' : 'Added'}: stage ${input.id}.`;
}

function saveStage(data, input, opts) {
  const text = putStage(data, input, opts.ok);
  return { write: ['plan.json', `stages/${input.id}.json`], text, plan: true };
}

/** The first plan, or its new order: every stage in one write. */
function saveStages(data, input, opts) {
  if (!Array.isArray(input.stages) || !input.stages.length) refuse('Not saved: give {project, stages: [{id, name, type, goal, topics: [{name, title, text}]}]}, in order.');
  if (input.project) data.plan = { ...(data.plan || { version: files.VERSION, stages: [] }), project: input.project };
  input.stages.forEach((s) => putStage(data, s, opts.ok));
  const named = input.stages.filter((s) => !s.remove).map((s) => s.id);
  const rest = data.plan.stages.filter((s) => !named.includes(s.id));
  if (opts.order) data.plan.stages = [...rest, ...named.map((n) => stageOf(data, n))];
  return { write: ['plan.json', ...named.map((n) => `stages/${n}.json`)], text: `${DONE}: ${named.length} stages.`, plan: true };
}

// ---- decisions

const same = (a, b) => String(a || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim() === String(b || '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

function saveDecision(data, input, opts) {
  const { because, retire, ...given } = input;
  if (given.type === 'behavior') given.type = 'behaviour';
  const list = data.decisions.decisions;
  const at = list.findIndex((d) => d.id === given.id);
  const old = at < 0 ? null : list[at];
  const stage = given.stage || (currentOf(data) || {}).id;
  if (retire) {
    if (!old) refuse(`There is no decision «${given.id}» to retire.`);
    old.retired = { ...(stage && { stage }), date: today(), why: retire };
    return { write: ['decisions.json'], text: `Retired: ${given.id}. It stays in the history of its stage.`, log: [{ what: 'retired', id: old.id, choice: old.choice, why: retire, by: old.by, hard: old.hard }] };
  }
  if (old && given.stage && given.stage !== old.stage && old.stage && !opts.ok) refuse(`Not saved: «${given.id}» was born in ${old.stage}, and that never changes. Leave "stage" out: the change takes the stage in progress.`);
  const whole = merge(KIND.decision, old || { ...(stage && { stage }), date: given.date || today() }, given);
  if (old) { whole.stage = old.stage || whole.stage; whole.date = old.date || whole.date; }
  check('decision', KIND.decision, given, whole, !old);
  checkRefs('decision', KIND.decision, given, data, given.id);
  const target = TARGET[whole.type];
  if (target && !idsOf[target](data).includes(whole.about)) refuse(`Not saved: a decision of type ${whole.type} is about ${target === 'area' ? 'an area' : `a${target === 'element' ? 'n element' : ' contract'}`}, and there is no ${target} «${whole.about}». There are: ${quoted(idsOf[target](data), 40)}. To add it first: ${HOW_TO_ADD[target]}.`);
  checkHard(old, whole, given);
  const isChange = old && !same(old.choice, whole.choice);
  if (isChange) {
    if (!because) refuse(`Not saved: the choice of «${given.id}» changes. Say why in "because"; the old one is kept by itself.`);
    whole.changes = [...(old.changes || []), { ...(stage && { stage }), date: today(), by: whole.by, before: old.choice, ...(old.by && { before_by: old.by }), ...(old.date && { before_date: old.date }), ...(!same(old.why, whole.why) && !isEmpty(old.why) && { before_why: old.why }), why: because }];
    whole.date = given.date || today();
    delete whole.retired;
  }
  const notes = notesOn(data, whole, old);
  if (old) list[at] = whole; else list.push(whole);
  const entry = !old ? { what: 'added' } : isChange ? { what: 'changed', before: old.choice } : null;
  return {
    write: ['decisions.json'],
    text: [`${old ? (isChange ? 'Changed (the old choice is kept)' : 'Updated') : 'Added'}: decision ${whole.id}.`, ...notes].join('\n'),
    log: entry ? [{ ...entry, id: whole.id, choice: whole.choice, why: because || whole.why, by: whole.by, hard: whole.hard, about: whole.about, stage }] : [],
  };
}

/** The floor: what is hard to change is the user's, whatever the area and the permission mode. */
function checkHard(old, whole, given) {
  if (whole.hard && whole.by === 'claude') {
    const e = new Refusal([`Not saved: «${whole.id}» is hard to change and decided by Claude. It always needs the user's clear yes.`,
      'Ask them in plain words: what it is, why it is hard to undo, what you recommend. With their yes save it with by: "user".',
      'If it is really easy to change, say why in "change_cost": never relabel it just to get past this.'].join('\n'));
    e.log = [{ what: 'refused', id: whole.id, choice: whole.choice, why: whole.why, by: 'claude', hard: true, about: whole.about }];
    throw e;
  }
  if (whole.hard && isEmpty(whole.rejected) && (!old || 'hard' in given || 'choice' in given || 'rejected' in given)) refuse(`Not saved: «${whole.id}» is hard to change: "rejected" must hold the options it beat, each with its why.`);
  if (old && old.hard && !whole.hard && 'hard' in given && isEmpty(given.change_cost)) refuse(`Not saved: «${whole.id}» was hard to change. Say in "change_cost" why it no longer is.`);
  if (old && old.hard && given.by === 'claude') refuse(`Not saved: «${whole.id}» was the user's, and hard to change: only the user changes it.`);
}

function notesOn(data, whole, old) {
  const notes = [];
  const twin = data.decisions.decisions.find((d) => d.id !== whole.id && !d.retired && same(d.question, whole.question));
  if (twin) notes.push(`The same question is already answered by «${twin.id}» (${twin.choice}): keep one of the two, or make the questions different.`);
  if (whole.important && !(old && old.important)) {
    const many = data.decisions.decisions.filter((d) => d.important && d.stage && d.stage === whole.stage && d.id !== whole.id).length;
    if (many >= 3) notes.push(`This is the ${many + 1}th important decision of its stage: keep at most three, the ones that change what the user sees or that others rest on.`);
  }
  return notes;
}

// ---- contracts and paths

/** The steps of a path name real contracts, messages and elements, and the last one ends it. */
function checkPath(data, whole) {
  const wrong = [];
  const walk = (steps) => steps.forEach((s, i) => {
    const c = s.contract && data.contracts.contracts.find((x) => x.id === s.contract);
    if (s.kind === 'message' && !s.contract) wrong.push(`step ${i + 1}: a message needs its "contract"`);
    if (c && s.message && !(c.messages || []).some((m) => m.name === s.message)) wrong.push(`step ${i + 1}: contract ${c.id} has no message «${s.message}»; it has ${quoted((c.messages || []).map((m) => m.name))}`);
    if (Array.isArray(s.steps)) walk(s.steps);
  });
  walk(whole.steps || []);
  if (wrong.length) refuse([`Not saved: path ${whole.id}.`, ...wrong]);
  const last = (whole.steps || [])[whole.steps.length - 1];
  return last && last.kind === 'end' ? '' : ' The last step should be an `end`: how the story finishes.';
}

function savePath(data, input) {
  const { old, whole, removed } = upsert(data.contracts.paths, 'path', input, data);
  const note = removed ? '' : checkPath(data, whole);
  return { write: ['contracts.json'], text: `${removed ? 'Removed' : old ? 'Changed' : 'Added'}: path ${input.id}.${note}` };
}

function saveArchitecture(data, input) {
  const { elements, groups, ...given } = input;
  if (elements || groups) refuse('Not saved: elements and groups are saved one by one (save element, save group).');
  const whole = merge(KIND.architecture, data.architecture, given);
  check('architecture', KIND.architecture, given, whole, false);
  data.architecture = whole;
  return { write: ['architecture.json'], text: `${DONE}: the architecture.` };
}

// ---- documents, notes, reviews

function saveDocument(data, input) {
  const { id, ...given } = input;
  if (!ID.test(id || '')) refuse('Not saved: a document needs an "id" in lowercase words with dashes.');
  const old = data.documents[id];
  const whole = merge(KIND.document, old || { date: today() }, given);
  check('document', KIND.document, given, whole, !old);
  checkRefs('document', KIND.document, given, data);
  data.documents[id] = whole;
  return { write: [`documents/${id}.json`], text: `${old ? 'Changed' : 'Added'}: document ${id}.` };
}

const NOTE = KIND.stage.notes.of.fields;

/** A note goes on what it speaks of: on: "stage x" | "area x" | "element x" | "contract x" | "context" | "architecture" | "plan x". */
function saveNote(data, input) {
  const { on = '', ...given } = input;
  const [kind, id] = on.trim().split(/\s+/);
  const places = {
    stage: () => { needStage(data, id); return [`stages/${id}.json`, (data.stages[id] = data.stages[id] || {})]; },
    plan: () => [`plans/${id}.json`, data.plans[id]],
    area: () => ['decisions.json', data.decisions.areas.find((x) => x.id === id)],
    element: () => ['architecture.json', elementsOf(data).find((x) => x.id === id)],
    contract: () => ['contracts.json', data.contracts.contracts.find((x) => x.id === id)],
    context: () => ['context.json', data.context],
    architecture: () => ['architecture.json', data.architecture],
  };
  if (!places[kind]) refuse(`Not saved: say in "on" what the note is about: ${Object.keys(places).join(', ')}, followed by its id.`);
  const [rel, place] = places[kind]();
  if (!place) refuse(`Not saved: there is no ${kind} «${id}».`);
  const note = { date: today(), ...given };
  check('note', NOTE, given, note, true);
  place.notes = [...(place.notes || []), note];
  return { write: [rel], text: `${DONE}: a note on ${on}.` };
}

/** A round of the review, or what became of its findings. */
function saveReview(data, input) {
  const { stage, new_round: isNew, ...given } = input;
  needStage(data, stage);
  const old = data.reviews[stage];
  const starts = !old || isNew;
  let whole;
  if (starts) {
    const last = old ? old.round || 1 : 0;
    whole = { v: 1, round: last + 1, foundAt: now(), tools: given.tools, findings: given.findings || [], history: old ? [...(old.history || []), { round: old.round, foundAt: old.foundAt, tools: old.tools, findings: old.findings }] : [] };
  } else whole = merge(KIND.review, old, given);
  check('review', KIND.review, given, whole, starts);
  data.reviews[stage] = whole;
  const count = (s) => whole.findings.filter((f) => f.status === s).length;
  return { write: [`reviews/${stage}.json`], text: `${DONE}: review of ${stage}, round ${whole.round}: ${count('open')} open, ${count('sent')} being fixed, ${count('fixed')} fixed.` };
}

// ---- the build plan

const TECH = ['files', 'uses', 'gives', 'work', 'more'];

/** A text is the plain plan, or the technical one when it says how: files, rules, numbered steps. */
const isTechnical = (text) => /^\s*\*\*(?:Files?|Uses|Usa|Gives|Dà|Interfaces|Interfacce|Goal|Obiettivo)\b/im.test(text) || /^#{2,3} (?:Rules for every task|Review focus|Regole per ogni task|Punti da sorvegliare)/im.test(text);

function saveBuildPlan(data, input) {
  const { stage, text, remove, ...given } = input;
  const at = needStage(data, stage);
  if (at.type !== 'implementation') refuse(`Not saved: only a building stage has a plan of letters; «${at.name}» is ${at.type}.`);
  const old = data.plans[stage] || { letters: [] };
  const incoming = text ? (isTechnical(text) ? T.readTechnical(text) : T.readPlain(text)) : given;
  let plan = old;
  if (text && isTechnical(text)) {
    plan = T.merge({ ...old, letters: old.letters || [], notes: old.notes || [] }, incoming);
    if (plan.decisionsText) { plan.decisions = plan.decisionsText.split(/[,;]\s*/).map((d) => d.replace(/`/g, '').trim()).filter(Boolean); delete plan.decisionsText; }
  } else {
    const { title, notes, ...rest } = incoming;
    plan = merge(KIND.plan, old, { ...rest, ...(notes && notes.length && { notes: [...(old.notes || []), ...notes] }), letters: (rest.letters || []).map(noEmpty) });
  }
  for (const id of [].concat(remove || [])) takeOut(plan, id);
  plan = T.number(clean(plan));
  plan.letters.sort((a, b) => a.id.length - b.id.length || (a.id < b.id ? -1 : 1));
  const wrong = problems(KIND.plan, plan, { fresh: true });
  if (wrong.length) refuse([`Not saved: the plan of ${stage}.`, ...wrong]);
  checkRefs('plan', KIND.plan, plan, data);
  data.plans[stage] = plan;
  const steps = plan.letters.flatMap((l) => l.tasks.flatMap((t) => t.steps));
  return { write: [`plans/${stage}.json`], text: [`${DONE}: the plan of ${stage}: ${plan.letters.length} letters, ${plan.letters.flatMap((l) => l.tasks).length} tasks, ${steps.length} sub-tasks.`, ...holesOf(plan, data.stages[stage])].join('\n') };
}

/** An empty list read from a text says nothing: it must not wipe what is there. */
const noEmpty = (letter) => Object.fromEntries(Object.entries(letter).filter(([, v]) => !isEmpty(v)));
const clean = (plan) => ({ ...plan, letters: (plan.letters || []).map((l) => ({ tests: [], done_when: [], ...l, tasks: (l.tasks || []).map((t) => ({ steps: [], ...t })) })) });

function takeOut(plan, id) {
  for (const letter of plan.letters) {
    for (const task of letter.tasks || []) task.steps = (task.steps || []).filter((s) => s.id !== id);
    letter.tasks = (letter.tasks || []).filter((t) => t.id !== id);
  }
  plan.letters = plan.letters.filter((l) => l.id !== id);
}

/** What a plan still lacks before it can be built. */
function holesOf(plan, stage) {
  const holes = [];
  const parts = new Map(((stage && stage.parts) || []).map((p) => [slug(p), p]));
  for (const l of plan.letters) {
    if (!(l.tests || []).length) holes.push(`${l.id}: no line on how it is tested`);
    if (!(l.done_when || []).length) holes.push(`${l.id}: no «done when»`);
    if (l.session && !parts.has(slug(l.session))) holes.push(`${l.id}: «${l.session}» is no part of the stage (${quoted([...parts.values()])})`);
    for (const t of l.tasks) if (t.steps.length && !t.words) holes.push(`${t.id}: no plain words`);
  }
  return holes.length ? [`Still to write: ${holes.slice(0, 8).join('; ')}${holes.length > 8 ? '…' : ''}.`] : [];
}

const SAVE = {
  context: saveContext,
  stages: saveStages,
  stage: saveStage,
  plan: saveBuildPlan,
  decision: saveDecision,
  area: simple('area', 'decisions.json', (d) => d.decisions.areas),
  element: simple('element', 'architecture.json', elementsOf),
  group: simple('group', 'architecture.json', (d) => d.architecture.groups),
  architecture: saveArchitecture,
  contract: simple('contract', 'contracts.json', (d) => d.contracts.contracts),
  path: savePath,
  document: saveDocument,
  note: saveNote,
  review: saveReview,
};

// ---------------------------------------------------------------- writing

const VALUE = { 'context.json': 'context', 'plan.json': 'plan', 'decisions.json': 'decisions', 'architecture.json': 'architecture', 'contracts.json': 'contracts', 'notes.json': 'notes' };
function valueOf(data, rel) {
  if (VALUE[rel]) return data[VALUE[rel]];
  const [folder, file] = rel.split('/');
  return data[folder][file.slice(0, -5)];
}

function commit(home, data, results, session) {
  const rels = [...new Set(results.flatMap((r) => r.write))];
  const broken = data.broken.filter((b) => rels.includes(b.file));
  if (broken.length) refuse(broken.map((b) => `blueprint/${b.file} cannot be read (${b.why}): it is not written over. Restore it from git, or fix it by hand.`));
  for (const rel of rels) files.write(home.dir, rel, valueOf(data, rel) || {});
  record(home, results.flatMap((r) => r.log || []), session);
}

function record(home, entries, session) {
  if (!entries.length) return;
  const who = auditWho(home.dir);
  for (const e of entries) files.log(home.dir, { at: now(), ...e, who, ...(session && { session }) });
}

const copyOf = (value) => JSON.parse(JSON.stringify(value));

/** Reads, does the work, checks the plan when it was touched, writes. Nothing is written on a refusal. */
function change(home, work, { ok, session } = {}) {
  const run = () => {
    const data = open(home);
    const before = copyOf({ plan: data.plan, stages: data.stages });
    let results;
    try { results = work(data); } catch (e) { if (e.log) record(home, e.log, session); throw e; }
    if (results.some((r) => r.plan)) checkPlan(data, before, ok, home);
    commit(home, data, results, session);
    return { results, data };
  };
  return files.locked(home.dir, run);
}

function save(home, kind, input, opts = {}) {
  const work = SAVE[kind];
  if (!work) refuse(`Nothing is called «${kind}». You can save: ${Object.keys(SAVE).join(', ')}.`);
  const items = Array.isArray(input) ? input : [input];
  if (!items.length || !items.every(isRecord)) refuse(`Not saved: give the fields of one ${kind}, or a list of them. (read fields ${kind})`);
  const { results } = change(home, (data) => items.map((item) => work(data, item, opts)), opts);
  return { text: results.map((r) => r.text).join('\n') };
}

// ---------------------------------------------------------------- moving

const phasesOf = (type) => LOOPS.types[type].phases;
const isTopical = (type) => LOOPS.types[type].cycle === 'per_step';
const stamp = (thing, phase) => { if ((thing.phases || []).slice(-1)[0]?.id !== phase) thing.phases = [...(thing.phases || []), { id: phase, at: now() }]; };

function openStage(data, short, more) {
  if (short.status === 'done') refuse(`«${short.name}» is done. To add to it make a new stage; to correct what it said, save the stage with ok: true after the user's yes.`);
  short.status = 'in_progress';
  if (!more.opened) more.opened = now();
  if (!isTopical(short.type) && !short.phase) { short.phase = 'clarify'; stamp(more, 'clarify'); }
}

function topicOf(short, more, name) {
  const topic = (more.topics || []).find((t, i) => t.name === name || t.title === name || String(i + 1) === String(name));
  if (!topic) refuse(`«${short.name}» has no topic «${name || ''}». It has: ${quoted((more.topics || []).map((t, i) => `${i + 1}. ${t.name}`), 20)}.`);
  return topic;
}

/** A topic closes only when each of its questions became a decision: they are taken away with it. */
function checkAnswered(data, topic) {
  const lost = (topic.questions || []).filter((q) => !data.decisions.decisions.some((d) => d.id === q.id)).map((q) => q.id);
  if (lost.length) refuse(`Not closed: «${topic.name}» has questions with no decision: ${quoted(lost)}. Save each with that id (save decision); a question dropped, or saved under another id, is taken out with questions: [{id, remove: true}].`);
}

function moveTopic(data, short, more, name, to, outcome) {
  const topic = topicOf(short, more, name);
  if (to === 'done') checkAnswered(data, topic);
  if (outcome) topic.text = outcome;
  const phase = to === 'done' ? phasesOf(short.type).slice(-1)[0].id : to;
  topic.phase = phase;
  stamp(topic, phase);
  topic.done = to === 'done';
  if (topic.done) delete topic.questions;
  if (to === 'done') delete topic.postponed;
}

function closeStage(data, short, more, outcome) {
  if (outcome) more.outcome = outcome;
  if (!more.outcome) refuse(`Not closed: say in "outcome" how «${short.name}» ended, in one or two sentences for someone who did not follow it.`);
  if (!isTopical(short.type)) (more.topics || []).forEach((t) => { t.done = true; });
  short.status = 'done';
  more.closed = now();
}

const childCopy = (dir, part, stage) => path.join(dir, '.claude', 'worktrees', slug(part), 'blueprint', 'plans', `${stage}.json`);
const readJson = (file) => { try { return JSON.parse(files.textOf(file)); } catch { return null; } };
const stepsOf = (plan) => ((plan && plan.letters) || []).flatMap((l) => (l.tasks || []).flatMap((t) => (t.steps || []).map((s) => ({ ...s, step: s, letter: l, task: t }))));

/** The build is left only when every sub-task is ticked, the ones a child session did included. */
function checkBuilt(data, short, more, home) {
  const open_ = stepsOf(data.plans[short.id]).filter((s) => !s.done).map((s) => s.id);
  if (!open_.length) return;
  const lines = [];
  for (const part of more.parts || []) {
    const did = new Set(stepsOf(readJson(childCopy(home.dir, part, short.id))).filter((s) => s.done).map((s) => s.id));
    const missing = open_.filter((id) => did.has(id));
    if (missing.length) lines.push(`The session of «${part}» ticked ${quoted(missing)}: check its work, then tick {stage: "${short.id}", from: "${part}"}.`);
  }
  refuse([`Not moved: «${short.name}» cannot leave the build, not ticked: ${quoted(open_)}.`, ...lines, 'Tick a sub-task when its work is done. If the work was dropped, take it out with the user\'s OK (save plan {stage, remove: ["A1.2"]}).']);
}

function move(home, input) {
  const { stage: id, to, topic, skip, outcome, reason, ok, session } = input;
  let told = [];
  const { data } = change(home, (all) => {
    const short = id ? needStage(all, id) : currentOf(all) || refuse('Say which stage.');
    const more = (all.stages[short.id] = all.stages[short.id] || {});
    const wasPhase = short.phase;
    if (!to) refuse('Say where: open, a phase, done, or postponed.');
    if (skip) more.skipped = [...(more.skipped || []).filter((s) => ![].concat(skip).some((k) => k.id === s.id)), ...[].concat(skip)];
    if (to === 'postponed') {
      if (!reason) refuse('Say in "reason" why it is left for later.');
      if (topic) topicOf(short, more, topic).postponed = reason; else { short.status = 'postponed'; more.postponed = reason; }
      return [{ write: ['plan.json', `stages/${short.id}.json`], plan: true }];
    }
    if (to === 'done' && !topic) {
      if (short.type === 'implementation') checkBuilt(all, short, more, home);
      closeStage(all, short, more, outcome);
    } else {
      const opens = short.status !== 'in_progress';
      if (opens) { openStage(all, short, more); told = notesFor(all, short.id); }
      if (to !== 'open') {
        if (isTopical(short.type)) moveTopic(all, short, more, topic, to, outcome);
        else {
          if (!phasesOf(short.type).some((p) => p.id === to)) refuse(`«${to}» is no phase of ${short.type}: ${phasesOf(short.type).map((p) => p.id).join(', ')}.`);
          if (wasPhase === 'build' && phasesOf(short.type).findIndex((p) => p.id === to) > phasesOf(short.type).findIndex((p) => p.id === 'build')) checkBuilt(all, short, more, home);
          short.phase = to;
          stamp(more, to);
        }
      }
    }
    return [{ write: ['plan.json', `stages/${short.id}.json`, ...(told.length ? ['notes.json'] : [])], plan: true }];
  }, { ok, session });
  const short = id ? stageOf(data, id) : currentOf(data) || data.plan.stages.find((s) => s.status === 'done');
  return { text: moved(data, short, topic, to, told), stage: files.fullPlan(data).stages.find((s) => s.id === short.id) };
}

/** What the user wrote for a stage: told once, at its opening. */
function notesFor(data, stage) {
  const list = (data.notes && data.notes.notes) || [];
  const due = list.filter((n) => n.stage === stage && !n.read);
  due.forEach((n) => { n.read = true; });
  return due.map((n) => n.text);
}

function moved(data, short, topic, to, told) {
  const more = data.stages[short.id] || {};
  const lines = [];
  const phase = isTopical(short.type) ? to : short.phase;
  if (short.status === 'done') {
    lines.push(`Closed: ${short.id} «${short.name}».`, `Make sure of: ${FILL.close.join(' · ')}.`);
    const next = data.plan.stages.find((s) => s.status === 'in_progress') || data.plan.stages.find((s) => s.status === 'todo');
    if (next) lines.push(`Next: ${next.id} «${next.name}» (${next.type}).`);
    return lines.join('\n');
  }
  lines.push(`${short.id} «${short.name}»${topic ? ` · ${topic}` : ''}: ${short.status === 'postponed' ? 'left for later' : to === 'open' ? 'opened' : phase}.`);
  if (told.length) lines.push(`The user wrote for this stage: ${told.map((t) => `«${t}»`).join(' ')}`);
  const bare = (more.topics || []).filter((t) => !t.text).map((t) => `«${t.title || t.name}»`);
  if (bare.length && !topic) lines.push(`Topics with no sentence: ${quoted(bare)}. Give each a "text", in plain words, for someone who did not follow the work (save stage); nothing to ask the user.`);
  const spec = phasesOf(short.type).find((p) => p.id === phase);
  if (spec) lines.push(`This phase leaves: ${spec.produces}.${spec.user ? ' The user takes part in it.' : ''}`);
  const fill = (FILL[short.type] || {})[phase];
  if (fill) lines.push(`To write in it: ${fill.join(' · ')}.`);
  if (isTopical(short.type) && to === 'done') {
    const left = (more.topics || []).filter((t) => !t.done && !t.postponed);
    lines.push(left.length ? `Next topic: «${left[0].title || left[0].name}».` : 'Every topic is done: close the stage (move to: "done", with its outcome).');
  }
  return lines.join('\n');
}

// ---------------------------------------------------------------- ticking

/** Marks sub-tasks. A task or a letter by name means all of its own. */
function mark(plan, names, done) {
  const all = stepsOf(plan);
  const hit = new Set();
  for (const name of names) {
    const found = all.filter((s) => s.id === name || s.task.id === name || s.letter.id === name);
    if (!found.length) refuse(`There is no sub-task «${name}». Still open: ${quoted(all.filter((s) => !s.done).map((s) => s.id), 30)}.`);
    found.forEach((s) => hit.add(s.step));
  }
  for (const step of hit) { if (done) { if (!step.done) step.at = now(); step.done = true; } else { delete step.done; delete step.at; } }
  return hit.size;
}

function told(plan) {
  const all = stepsOf(plan);
  const next = all.find((s) => !s.done);
  return `${all.filter((s) => s.done).length} of ${all.length} done.${next ? ` Next: ${next.id} ${next.title}.` : ' All ticked.'}`;
}

/** A short job or a delivery has no plan: what it is about is ticked, one thing at a time. */
function tickTopics(more, short, names, done) {
  const topics = more.topics || [];
  if (!names.length) refuse(`Say which: steps: ["${topics.length ? topics[0].title || topics[0].name : 'the name of a topic'}"].`);
  for (const name of names) {
    const topic = topics.find((t) => t.name === name || t.title === name);
    if (!topic) refuse(`«${short.name}» has no topic «${name}»: ${quoted(topics.map((t) => t.title || t.name))}.`);
    if (done) topic.done = true; else delete topic.done;
  }
  const next = topics.find((t) => !t.done && !t.postponed);
  return `${topics.filter((t) => t.done).length} of ${topics.length} done.${next ? ` Next: ${next.title || next.name}.` : ' All ticked.'}`;
}

function tick(home, input) {
  const { stage: id, steps, from, undo = false, session } = input;
  if (home.child) return tickOwn(home, id, [].concat(steps || []), undo);
  let text = '';
  change(home, (data) => {
    const short = id ? needStage(data, id) : currentOf(data) || refuse('Say which stage.');
    const plan = data.plans[short.id];
    if (!plan && !isTopical(short.type) && short.type !== 'implementation') {
      text = tickTopics(data.stages[short.id] || {}, short, [].concat(steps || []), !undo);
      return [{ write: [`stages/${short.id}.json`] }];
    }
    if (!plan) refuse(`«${short.name}» has no plan yet (save plan).`);
    if (from) {
      const copy = readJson(childCopy(home.dir, from, short.id));
      if (!copy) refuse(`The session of «${from}» has ticked nothing yet: ${childCopy('.', from, short.id).replace(/\\/g, '/')} is not there.`);
      const known = new Set(stepsOf(plan).filter((s) => !s.done).map((s) => s.id));
      const did = stepsOf(copy).filter((s) => s.done && known.has(s.id)).map((s) => s.id);
      if (did.length) mark(plan, did, true);
      text = `Carried from «${from}»: ${did.length} sub-tasks. `;
    } else {
      if (!steps || !steps.length) refuse('Say which: steps: ["A1.1"].');
      mark(plan, [].concat(steps), !undo);
    }
    text += told(plan);
    return [{ write: [`plans/${short.id}.json`] }];
  }, { session });
  return { text };
}

/** A session that builds one part keeps its ticks in its own folder: the main one carries them over. */
function tickOwn(home, id, steps, undo) {
  const main = files.load(home.dir);
  const short = id ? needStage(main, id) : currentOf(main) || refuse('Say which stage.');
  if (!steps.length) refuse('Say which: steps: ["A1.1"].');
  return files.locked(home.copy, () => {
    const rel = `plans/${short.id}.json`;
    const plan = readJson(path.join(files.root(home.copy), rel)) || main.plans[short.id] || refuse(`«${short.name}» has no plan.`);
    const mine = { ...plan, letters: plan.letters.filter((l) => slug(l.session || '') === home.child) };
    mark(mine, steps, !undo);
    files.write(home.copy, rel, plan);
    return { text: told(mine) };
  });
}

module.exports = { TARGET, save, move, tick, homeOf, Refusal, SAVE, KINDS, refsIn, idsOf, usesOf, stepsOf, holesOf, currentOf, childCopy, phasesOf, isTopical, STAGE_FIELDS };
