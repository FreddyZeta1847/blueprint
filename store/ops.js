/*
 * What can be done to the data of a project, with the rules that hold whoever asks. The command
 * line (store/cli.js) and the tools of the mod (hooks/panel/tools.ts) both come here.
 *
 *   save(home, kind, input, opts)   adds or changes one thing, or a list of the same kind
 *   move(home, input)               a stage or a topic goes on, back, is opened or closed
 *   tick(home, input)               sub-tasks done, by the main session or by one that builds a part
 *   edit(home, input)               the person rewrites a decision, on the page or in the panel: never Claude
 *   homeOf(cwd)                     which project a session works on: { dir, child, copy }
 *   withOwnTicks(home, data)        the data as a session that builds a part sees it
 *
 * Each returns { text } to tell Claude, or throws Refusal with what to do instead: then nothing was
 * written. `ok: true` says the user has just agreed to it: it is needed to change what is finished.
 *
 * The rules: the fields of store/schema.js; the plan's of hooks/lib/plan.js; a decision that is hard
 * to change is never Claude's; a choice that changes keeps the old one; what a thing points at exists.
 */
const path = require('path');
const { KIND, FILL } = require('./schema');
const { spelled, problems, oneLine, ordered, isEmpty, isRecord, ID } = require('./rules');
const files = require('./files');
const T = require('./plan-text');
const { atOpening, askFirst } = require('./known');
const { ALL, countsOf, runsOf, sharedCommands, untested, notRun, red, builtAt, isBefore } = require('./letters');
const { readPlanFile } = require('./convert');
const { loadLoops, validatePlan } = require('../hooks/lib/plan');
const { projectDirOf, worktreeOf, formatOf, slug, auditWho, asShown, runGit } = require('../hooks/lib/common');
const QUESTIONS = require('../data/context-questions.json').questions;

class Refusal extends Error {}
const refuse = (lines) => { throw new Refusal([].concat(lines).join('\n')); };
const now = () => new Date().toISOString().slice(0, 19) + 'Z';
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const quoted = (list, max = 40) => (list.length ? list.slice(0, max).map((x) => asShown(x, 80)).join(', ') + (list.length > max ? ` (+${list.length - max} more)` : '') : 'none yet');
const named = (thing) => `«${asShown(thing.title || thing.name || thing.id, 80)}»`;

// ---------------------------------------------------------------- where the session works

/** `child`: this session builds one part of a stage, in a worktree: it only ticks its own copy. */
function homeOf(cwd) {
  const start = path.resolve(cwd || process.env.CLAUDE_PROJECT_DIR || process.cwd());
  const own = worktreeOf(start);
  const plan = own && files.isStore(own.main) ? files.fullPlan(files.load(own.main)) : null;
  const isPart = plan && plan.stages.some((s) => s.status === 'in_progress' && (s.independent_parts || []).some((p) => slug(p) === own.name));
  // the copy of blueprint/ that git put in the worktree stopped the day it was made: the plan is the main folder's
  if (isPart) return { dir: own.main, child: own.name, copy: own.root };
  const near = projectDirOf({ cwd: start });
  return { dir: !files.isStore(near) && own && files.isStore(own.main) ? own.main : near };
}

/** Words of the project inside a message: quoted, on one line, never whole pages. */
const shown = (text) => `«${asShown(text, 200)}»`;
const unread = (b) => `blueprint/${asShown(b.file, 200)} cannot be read (${asShown(b.why)}): nothing is written until it is mended. Restore it from git, or fix it by hand.`;

function open(home) {
  if (home.child) refuse(`This session builds the part «${home.child}»: it only ticks its own sub-tasks (tick). Tell the main session what else must be written.`);
  const data = files.load(home.dir);
  // with one file unread its content is not in memory: nothing at all is written until it is mended
  const bad = data.broken.find((b) => !b.local);
  if (formatOf(home.dir) !== 'markdown') return bad ? refuse(unread(bad)) : data;
  return refuse(bad ? unread(bad) : 'This project still keeps its data in Markdown. Propose to the user to move it to the new format (`/blueprint:update`): nothing is lost, the old files are kept in blueprint/archive/.');
}

// ---------------------------------------------------------------- merging

/**
 * What is there with what is given: a field given takes the place of the old one, null takes it
 * away. A list whose items have a key is merged item by item, and `{ <key>, remove: true }` takes
 * one out; what has no key yet is added; any other list is replaced whole.
 */
function merge(fields, old, given) {
  const out = { ...old };
  for (const [name, value] of Object.entries(given)) {
    const spec = fields[name];
    if (value === null) delete out[name];
    else if (spec && spec.type === 'list' && spec.key && Array.isArray(value)) out[name] = mergeList(spec, out[name] || [], value);
    else if (spec && spec.type === 'record' && isRecord(value) && isRecord(out[name])) out[name] = merge(spec.fields, out[name], value);
    else out[name] = value;
  }
  return out;
}

function mergeList(spec, old, given) {
  const out = [...old];
  for (const item of given) {
    const key = isRecord(item) ? item[spec.key] : undefined;
    const at = key === undefined ? -1 : out.findIndex((o) => o[spec.key] === key);
    if (at < 0) { if (!(item && item.remove)) out.push(item); } else if (item.remove) out.splice(at, 1);
    else out[at] = merge(spec.of.fields, out[at], item);
  }
  return out;
}

const recordsOf = (fields, name, value) => (fields[name] && fields[name].type === 'list' && fields[name].of.type === 'record' && Array.isArray(value) ? fields[name].of.fields : null);

/** What is given, without the items to take out: `remove` anywhere else is an unknown field. */
function kept(fields, given) {
  return Object.fromEntries(Object.entries(given).map(([name, value]) => {
    const inner = recordsOf(fields, name, value);
    return [name, inner ? value.filter((x) => !(fields[name].key && isRecord(x) && x.remove)).map((x) => (isRecord(x) ? kept(inner, x) : x)) : value];
  }));
}

/** What is needed and missing in the items given, once put together with what was there. */
function holesIn(fields, given, whole, at = '') {
  return Object.entries(given).flatMap(([name, value]) => {
    const inner = recordsOf(fields, name, value);
    const { key } = fields[name] || {};
    return !inner ? [] : value.filter(isRecord).flatMap((x, i) => {
      const item = (key && x[key] !== undefined && (whole[name] || []).find((o) => o[key] === x[key])) || x;
      const where = `${at}${name}[${(key && x[key]) || i + 1}]`;
      return [...Object.keys(inner).filter((n) => inner[n].need && isEmpty(item[n])).map((n) => `${where}: "${n}" is missing: ${inner[n].words}`), ...holesIn(inner, x, item, `${where}.`)];
    });
  });
}

/** The given fields are right, and nothing needed is missing from the whole. */
function check(kind, fields, given, whole, isNew, type) {
  const bare = kept(fields, given);
  const wrong = problems(fields, bare, { outside: true, type });
  const missing = [...Object.keys(fields).filter((n) => fields[n].need && isEmpty(whole[n]) && (isNew || n in given)).map((n) => `"${n}" is missing: ${fields[n].words}`), ...holesIn(fields, bare, whole)];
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

function checkPlan(next, before, ok) {
  const plan = files.fullPlan(next);
  const { deny, ask } = validatePlan(plan, files.fullPlan(before), LOOPS);
  const words = (l) => l.replace(/^rule \d+: /, '');
  if (deny.length) refuse(['Not saved.', ...deny.map(words)]);
  if (ask.length && !ok) refuse(['Not saved: it needs the user\'s yes.', ...ask.map(words), 'Ask them in plain words; with their yes, do it again with ok: true.']);
}

const stageOf = (data, id) => (data.plan ? data.plan.stages.find((s) => s.id === id) : null);

function needStage(data, id) {
  const stage = stageOf(data, id);
  if (!stage) refuse(`There is no stage «${id || ''}». There are: ${quoted(idsOf.stage(data), 60)}.`);
  return stage;
}

/** The stage being worked on: for who only looks, the first one. */
const runningOf = (data) => (data.plan ? data.plan.stages : []).filter((s) => s.status === 'in_progress');
const currentOf = (data) => runningOf(data)[0] || null;

/** The same for who writes and names none: with two at once, they have to say it. */
function theOne(data) {
  const running = runningOf(data);
  if (running.length > 1) refuse(`Say which stage: ${quoted(running.map((s) => s.id))} are both in progress.`);
  return running[0] || null;
}

// ---------------------------------------------------------------- saving, one function for each kind

const DONE = 'Saved';

function upsert(list, kind, input, data) {
  if (!ID.test(input.id || '')) refuse(`Not saved: ${kind} needs an "id" in lowercase words with dashes.`);
  const at = list.findIndex((x) => x.id === input.id);
  if (input.remove) {
    if (at < 0) refuse(`There is no ${kind} «${input.id}» to take out.`);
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

const simple = (kind, listOf) => (data, input) => {
  const { old, removed } = upsert(listOf(data), kind, input, data);
  return { text: `${removed ? 'Removed' : old ? 'Changed' : 'Added'}: ${kind} ${input.id}.` };
};

function saveContext(data, input) {
  const old = data.context || {};
  const whole = merge(KIND.context, old, input);
  check('context', KIND.context, input, whole, !data.context);
  const open_ = (whole.answers || []).filter((a) => a.source === 'open').map((a) => a.id);
  const bare = ['size', 'difficulty', 'pace'].filter((k) => isEmpty(whole[k]));
  const unsaid = QUESTIONS.map((q) => q.id).filter((q) => !(whole.answers || []).some((a) => a.id === q));
  if (input.confirmed && (open_.length || bare.length || unsaid.length)) refuse(['Not confirmed.', ...(open_.length ? [`Still open: ${quoted(open_)}.`] : []), ...(unsaid.length ? [`With no answer yet: ${unsaid.join(', ')} (one that does not apply: source not_needed, and why).`] : []), ...(bare.length ? [`Still to be drawn: ${bare.join(', ')}.`] : [])]);
  data.context = whole;
  return { text: `${DONE}: the context card.${open_.length ? ` Still open: ${open_.join(', ')}.` : ''}${whole.confirmed ? '' : ' It is a draft until the user confirms it (confirmed: "YYYY-MM-DD").'}` };
}

const INDEX = ['id', 'name', 'type', 'status', 'deadline'];
const STAGE_FIELDS = { ...KIND.stage, id: KIND.stages.id, name: KIND.stages.name, type: KIND.stages.type, deadline: KIND.stages.deadline, postponed: { type: 'line', words: 'why the whole stage was left for later' } };

/** The plan, or the first one: it comes after the user's yes to the card. */
function startPlan(data) {
  if (data.plan) return;
  if (!data.context || !data.context.confirmed) refuse('Not saved: the plan comes after the context card, once the user has said yes to it (save context, then confirmed: "YYYY-MM-DD").');
  data.plan = { version: files.VERSION, project: data.context.project, stages: [] };
}

/** One stage: what the list holds goes to plan.json, the rest to its file. */
function putStage(data, input, ok) {
  startPlan(data);
  if (!ID.test(input.id || '')) refuse('Not saved: a stage needs an "id" in lowercase words with dashes.');
  const old = stageOf(data, input.id);
  if (input.remove) {
    if (!old) refuse(`There is no stage «${input.id}» to take out.`);
    if (old.status !== 'todo' && old.status !== 'postponed' && !ok) refuse(`Not removed: ${named(old)} was already worked on. Ask the user; with their yes, do it again with ok: true.`);
    data.plan.stages = data.plan.stages.filter((s) => s !== old);
    data.stages[input.id] = { ...data.stages[input.id], removed: { name: old.name, type: old.type, date: today(), ...(input.because && { why: input.because }) } };
    return `Removed from the plan: ${input.id}. Its file and its decisions stay.`;
  }
  const { before, after, ...given } = input;
  const type = given.type || (old && old.type);
  const more = data.stages[input.id] || {};
  if (!old && more.removed) {
    if (!ok) refuse(`Not saved: a stage «${input.id}» was taken out of the plan, and its file keeps what it held. Give the new one another id. To put that one back as it was, after the user's yes: ok: true.`);
    delete more.removed;
  }
  const whole = merge(STAGE_FIELDS, { ...more, ...old }, given);
  check('stage', STAGE_FIELDS, given, whole, !old, type);
  checkRefs('stage', STAGE_FIELDS, given, data, input.id);
  if (old && given.topics && !ok) {
    const gone = (more.topics || []).filter((t) => t.done && !(whole.topics || []).some((x) => x.name === t.name)).map((t) => t.name);
    if (gone.length) refuse(`Not saved: these topics are already done and would go: ${quoted(gone)}. Ask the user; with their yes, do it again with ok: true.`);
  }
  if (old && old.status === 'done' && !ok) {
    const told = ['goal', 'outcome', 'how', 'topics'].filter((k) => k in given && !isEmpty(more[k]) && JSON.stringify(whole[k]) !== JSON.stringify(more[k]));
    if (told.length) refuse(`Not saved: ${named(old)} is done, and this changes its ${told.join(', ')}. Ask the user; with their yes, do it again with ok: true.`);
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
  return { text, plan: true };
}

/** The first plan, or a new one: every stage in one write. When all of them are named, theirs is the new order. */
function saveStages(data, input, opts) {
  if (!Array.isArray(input.stages) || !input.stages.length) refuse('Not saved: give {project, stages: [{id, name, type, goal, topics: [{name, title, text}]}]}, in order.');
  startPlan(data);
  if (input.project) data.plan.project = input.project;
  input.stages.forEach((s) => putStage(data, s, opts.ok));
  const ids = [...new Set(input.stages.filter((s) => !s.remove).map((s) => s.id))];
  if (data.plan.stages.every((s) => ids.includes(s.id))) data.plan.stages = ids.map((n) => stageOf(data, n));
  return { text: `${DONE}: ${ids.length} stages, in this order: ${quoted(data.plan.stages.map((s) => s.id), 60)}.`, plan: true };
}

// ---- decisions

/** The same words, whatever the spaces, the capitals and the punctuation; a sign («<», «€», «-») is a word, the mark of a list is not. */
const bareWords = (s) => String(s || '').toLowerCase().replace(/^[ \t]*[-*+][ \t]+(?=\S)/gm, '').replace(/[\s.,;:!?"'’«»“”`()]+/g, ' ').trim();
const same = (a, b) => bareWords(a) === bareWords(b);

/** Who changes a decision is written down; when it is hard to change, only the user does. */
function checkWho(old, given, what) {
  if (old.hard && !['user', 'rule'].includes(given.by)) refuse(`Not saved: «${old.id}» is hard to change, and this ${what}. Ask the user in plain words: what changes, and what it costs. With their yes, do it again with by: "user".`);
  if (!given.by && old.by !== 'claude') refuse(`Not saved: «${old.id}» was decided by ${old.by || 'nobody we know'}, and this ${what}. Say in "by" who decides it now.`);
}

// what a decision says besides its choice: other words may turn it into another one
const SAYS = ['choice', 'question', 'title', 'type', 'about', 'short', 'more', 'why', 'rejected', 'change_cost', 'facts'];
/** What of it is said in another way; a field that was empty is only filled. */
const reworded = (old, whole) => {
  const said = (v) => (typeof v === 'string' ? v : JSON.stringify(v ?? ''));
  return SAYS.filter((f) => !isEmpty(old[f]) && !same(said(old[f]), said(whole[f])));
};
/** Those fields as text, each after its name; what has many lines, a list too, starts under it. */
const saying = (d, names) => names.map((f) => {
  const v = f === 'rejected' ? (d[f] || []).map((r) => `- ${r.what}${r.why ? `: ${r.why}` : ''}`).join('\n') : typeof d[f] === 'string' ? d[f] : String(d[f] ?? (KIND.decision[f].type === 'bool' ? false : ''));
  return `${f}:${/\n|^- /.test(v) ? '\n' : ' '}${v}`;
}).join('\n');

/** One from the old files gets its type, once: in that call its words go to their own fields, and nobody decides anything again. */
const isSorting = (old, given) => Boolean(old) && !old.type && !isEmpty(given.type);
/** Its words, but those of what was left out: an option nobody took never passes for the choice. */
const wordsOf = (d) => ['choice', 'question', 'title', 'short', 'more', 'why', 'change_cost', 'facts'].map((f) => d[f] || '').join(' ');
/** What was chosen may be put in order then: in words it had, and with none of its own lost. */
function checkSorting(old, given) {
  const whole = { ...old, ...given };
  const wordsIn = (said) => bareWords(said).replace(/\*+/g, '').split(' ').filter((w) => /[^—–-]/.test(w)); // a dash on its own only separates
  const missingFrom = (had, said) => { const words = new Set(wordsIn(had)); return wordsIn(said).filter((w) => !words.has(w)); };
  const [added, lost] = [missingFrom(wordsOf(old), whole.choice), missingFrom(wordsOf(whole), old.choice)];
  const wrong = [[added, 'new'], [lost, 'lost']].filter(([words]) => words.length).map(([words, how]) => `${quoted(words)} ${words.length > 1 ? 'are' : 'is'} ${how}`);
  if (wrong.length) refuse(`Not saved: the choice of «${old.id}» is put in order with the words it already had, each kept there or in another field (not in "rejected"): ${wrong.join('; ')}. If the choice itself changes: first its type, then save, kind "change".`);
  if (!isEmpty(old.question) && !same(old.question, whole.question)) checkWho(old, given, 'changes what it asks');
}

const decisionOf = (data, id) => data.decisions.decisions.find((d) => d.id === id);
const inStage = (data, given) => given.stage || (theOne(data) || {}).id;

/** A new one, or other words, a type, a link for one that is there. Its choice changes with saveChange. */
function saveDecision(data, input, opts) {
  const { because, retire, remove, ...given } = input;
  if (remove) refuse(`Not removed: a decision stays in the history of its stage. If it no longer holds: {id: "${given.id}", retire: "why"}.`);
  const old = decisionOf(data, given.id);
  if (retire) return retireDecision(data, old, given, retire);
  const sorting = isSorting(old, given);
  if (sorting) checkSorting(old, given);
  if (old && !old.hard && given.by === 'claude' && ['user', 'rule'].includes(old.by) && !opts.ok) refuse(`Not saved: «${old.id}» was decided by ${old.by}: it becomes yours only with the user's yes, then ok: true.`);
  if (old && !sorting && 'choice' in given && !same(old.choice, given.choice ?? '')) refuse(`Not saved: «${old.id}» is already there, and its choice is ${shown(old.choice)}. If it changes: save, kind "change", with the new choice and "because". If this is another decision, give it another id.`);
  const stage = inStage(data, given);
  const ask = old ? '' : askFirst(data, stage, given.id, opts.seen);
  if (ask) refuse(ask);
  const whole = wholeDecision(data, old, given, opts);
  // Claude's own easy ones aside, the words that were there are kept in the history
  const other = old && (old.hard || old.by !== 'claude') ? reworded(old, whole) : [];
  if (other.length && !sorting) checkWho(old, given, `changes what it says (${other.join(', ')})`);
  const entry = !old ? { what: 'added', choice: whole.choice, why: because || whole.why, stage } : other.length ? { what: 'reworded', before: saying(old, other), choice: saying(whole, other), why: because, stage } : null;
  return putDecision(data, old, whole, `${old ? 'Updated' : 'Added'}: decision ${whole.id}.`, entry);
}

/** Another answer to the same question: the decision keeps its name, and what it was before. */
function saveChange(data, input, opts) {
  const { because, stage: here, topic, ...given } = input; // «stage» and «topic», here, are where it changes
  const old = decisionOf(data, given.id) || refuse(`There is no decision «${given.id}» to change. They are in: read decisions. If it is a new one: save, kind "decision".`);
  if (isEmpty(given.choice) || same(old.choice, given.choice)) refuse(`Not saved: say the new "choice" of «${old.id}» (now it is ${shown(old.choice)}). To correct its words and not what it chose: save, kind "decision".`);
  if (!because) refuse(`Not saved: the choice of «${old.id}» changes. Say why in "because"; the old one is kept by itself.`);
  const stage = here ? needStage(data, here).id : (theOne(data) || {}).id;
  // what had been left out goes with the old choice: what is given now takes its place
  const left = given.rejected ? [] : (old.rejected || []).filter((r) => !same(r.what, given.choice));
  const whole = wholeDecision(data, { ...old, rejected: left.length ? left : undefined }, given, opts);
  checkWho(old, given, 'changes its choice');
  whole.changes = [...(old.changes || []), { ...(stage && { stage }), ...(topic && { topic }), date: given.date || today(), by: whole.by, ...asItWas(old, whole), why: because }];
  whole.date = given.date || today();
  delete whole.retired;
  const kept = ['short', 'more', 'why', 'rejected'].filter((f) => !(f in given) && !isEmpty(old[f]));
  return putDecision(data, old, whole, [`Changed: decision ${old.id}. Before: ${shown(old.choice)}. Now: ${shown(whole.choice)}.`,
    ...(kept.length ? [`Its ${kept.join(', ')} ${kept.length > 1 ? 'are' : 'is'} still what it said before: correct what no longer holds (save, kind "decision").`] : [])].join('\n'), { what: 'changed', before: old.choice, choice: whole.choice, why: because, stage });
}

/** Everything the old choice came with, also what stays the same: later nobody could tell. */
function asItWas(old, whole) {
  const words = [!same(old.title, whole.title) && `«${old.title}».`, old.short, old.more].filter(Boolean).join(' ');
  const all = { before: old.choice, before_by: old.by, before_date: old.date, before_why: old.why, before_words: words, before_rejected: old.rejected, before_hard: old.hard };
  return Object.fromEntries(Object.entries(all).filter(([, v]) => !isEmpty(v)));
}

function retireDecision(data, old, given, why) {
  if (!old) refuse(`There is no decision «${given.id}» to retire.`);
  const others = Object.keys(given).filter((f) => !['id', 'by', 'stage'].includes(f));
  if (others.length) refuse(`Not saved: with "retire" go only "by" and "stage", and ${quoted(others)} would be lost. Save that first, then retire.`);
  checkWho(old, given, 'says it no longer holds');
  const stage = inStage(data, given);
  old.retired = { ...(stage && { stage }), date: today(), why };
  return { text: `Retired: ${given.id}${stage ? `, in ${stage}` : ''}. It is kept, with why.${stage ? '' : ' To have it in the folder of a stage too, say its "stage".'}`, log: [{ what: 'retired', id: old.id, choice: old.choice, why, by: given.by || old.by, hard: old.hard }] };
}

/** What the person may rewrite with their own hand. What it is about, where it was born and its past are not words. */
const BY_HAND = ['title', 'short', 'choice', 'more', 'question', 'why', 'rejected', 'change_cost', 'facts', 'important', 'hard'];
/** One value as it is compared: the page and the panel show it with its spaces in order, and no `false`. */
const plainValue = (name, value) => (isEmpty(value) || value === false ? '' : JSON.stringify(ordered({ [name]: KIND.decision[name] }, { [name]: value })[name]).replace(/(?:\\[nrt]|\s)+/g, ' '));
/** Its breaks of line count too: a choice put in a list is another text. */
const isRewritten = (name, a, b) => plainValue(name, a) !== plainValue(name, b) || (typeof b === 'string' && b.replace(/\r\n?/g, '\n').trim() !== String(a || '').trim());

/**
 * The person corrects a decision with their own hand: { id, fields, was }. The words given take the place
 * of the ones there, at once: no change is told in it, no reason is asked, and nobody but them is needed.
 * One line of the history keeps what it said, as for every rewording.
 * `was`: what those fields said when they were opened. If one says something else by now nothing is
 * written, and `now` gives back what it says: { text, now }.
 */
function edit(home, input) {
  const { id, fields, was } = isRecord(input) ? input : {};
  if (!isRecord(fields) || !Object.keys(fields).length) refuse('Not saved: nothing was given to rewrite.');
  const odd = Object.keys(fields).filter((f) => !BY_HAND.includes(f));
  if (odd.length) refuse(`Not saved: ${quoted(odd)} cannot be rewritten by hand. What can: ${BY_HAND.join(', ')}.`);
  let now = null;
  const { results } = change(home, (data) => {
    const old = decisionOf(data, id);
    if (!old) refuse(`There is no decision «${asShown(id || '', 80)}».`);
    const given = Object.fromEntries(Object.entries(oneLine(KIND.decision, fields)).map(([f, v]) => [f, typeof v === 'string' ? v.trim() : v])); // only spaces is empty
    const moved = Object.keys(given).filter((f) => isRecord(was) && f in was && plainValue(f, was[f]) !== plainValue(f, old[f]) && isRewritten(f, old[f], given[f]));
    if (moved.length) { now = Object.fromEntries(moved.map((f) => [f, old[f] === undefined ? null : old[f]])); return [{ text: `Not saved: ${moved.join(', ')} changed meanwhile.` }]; }
    const names = Object.keys(given).filter((f) => isRewritten(f, old[f], given[f]));
    if (!names.length) return [{ text: 'Nothing to save: it already says so.' }];
    const whole = { ...old, ...Object.fromEntries(names.map((f) => [f, given[f]])) };
    names.filter((f) => isEmpty(whole[f])).forEach((f) => { delete whole[f]; });
    check('decision', KIND.decision, Object.fromEntries(names.map((f) => [f, given[f]])), whole, false);
    // a choice they rewrote is theirs from now on: Claude does not change it again by itself
    const isTheirs = names.includes('choice') && !same(old.choice, whole.choice);
    if (isTheirs) whole.date = today();
    if (isTheirs || (whole.hard && whole.by === 'claude')) whole.by = 'user';
    return [putDecision(data, old, whole, `Rewritten: decision ${id} (${names.join(', ')}).`, { what: 'edited', before: saying(old, names), choice: saying(whole, names) })];
  });
  return { text: results.map((r) => r.text).join('\n'), ...(now && { now }) };
}

/** The decision with what is given put in it, once it is sure that it may be. */
function wholeDecision(data, old, given, opts) {
  if (given.type) given.type = spelled(given.type);
  const stage = old ? '' : inStage(data, given);
  if (old && given.stage && given.stage !== old.stage && old.stage && !opts.ok) refuse(`Not saved: «${given.id}» was born in ${old.stage}. Leave "stage" out: a change takes the stage in progress. If that was wrong, ask the user; with their yes: ok: true.`);
  const whole = merge(KIND.decision, old || { ...(stage && { stage }), date: given.date || today() }, given);
  if (old && !opts.ok) { whole.stage = old.stage || whole.stage; whole.date = old.date || whole.date; }
  check('decision', KIND.decision, given, whole, !old);
  const target = TARGET[whole.type];
  if (target && !idsOf[target](data).includes(whole.about)) refuse(`Not saved: a decision of type ${whole.type} is about ${target === 'area' ? 'an area' : `a${target === 'element' ? 'n element' : ' contract'}`}, and there is no ${target} «${whole.about}». There are: ${quoted(idsOf[target](data), 40)}. To add it first: ${HOW_TO_ADD[target]}.`);
  checkRefs('decision', KIND.decision, given, data, given.id);
  checkHard(old, whole, given);
  return whole;
}

function putDecision(data, old, whole, text, entry) {
  const list = data.decisions.decisions;
  const notes = notesOn(data, whole, old);
  if (old) list[list.indexOf(old)] = whole; else list.push(whole);
  return { text: [text, ...notes].join('\n'), log: entry ? [{ ...entry, id: whole.id, by: whole.by, hard: whole.hard, about: whole.about }] : [] };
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
  if (whole.hard && isEmpty(whole.rejected) && !isSorting(old, given) && (!old || 'hard' in given || 'choice' in given || 'rejected' in given)) refuse(`Not saved: «${whole.id}» is hard to change: "rejected" must hold the options it beat, each with its why.`);
  if (old && old.hard && !whole.hard) {
    checkWho(old, given, 'says it is easy to change');
    if (isEmpty(given.change_cost)) refuse(`Not saved: «${whole.id}» was hard to change. Say in "change_cost" why it no longer is.`);
  }
}

function notesOn(data, whole, old) {
  const notes = [];
  const twin = data.decisions.decisions.find((d) => d.id !== whole.id && !d.retired && !isEmpty(whole.question) && same(d.question, whole.question));
  if (twin) notes.push(`The same question is already answered by «${twin.id}» (${twin.choice}): keep one of the two, or make the questions different.`);
  if (whole.important && !(old && old.important)) {
    const many = data.decisions.decisions.filter((d) => d.important && d.stage && d.stage === whole.stage && d.id !== whole.id).length;
    if (many >= 3) notes.push(`This is the ${many + 1}th important decision of its stage: keep at most three, the ones that change what the user sees or that others rest on.`);
  }
  return notes;
}

// ---- contracts and paths

/** The steps of a path that name a message their contract does not have. */
function lostMessages(data, whole) {
  const wrong = [];
  const walk = (steps) => steps.forEach((s, i) => {
    const c = s.contract && data.contracts.contracts.find((x) => x.id === s.contract);
    if (s.kind === 'message' && !s.contract) wrong.push(`step ${i + 1}: a message needs its "contract"`);
    if (c && s.message && !(c.messages || []).some((m) => m.name === s.message)) wrong.push(`step ${i + 1}: contract ${c.id} has no message «${s.message}»; it has ${quoted((c.messages || []).map((m) => m.name))}`);
    if (Array.isArray(s.steps)) walk(s.steps);
  });
  walk(whole.steps || []);
  return wrong;
}

function checkPath(data, whole) {
  const wrong = lostMessages(data, whole);
  if (wrong.length) refuse([`Not saved: path ${whole.id}.`, ...wrong]);
  const last = (whole.steps || []).slice(-1)[0];
  return last && last.kind === 'end' ? '' : ' The last step should be an `end`: how the story finishes.';
}

/** A message a path travels on is not taken out, nor called another name, under its feet. */
function saveContract(data, input) {
  const lostNow = () => data.contracts.paths.flatMap((p) => lostMessages(data, p).map((w) => `${p.id}: ${w.split('; it has')[0]}`));
  const before = lostNow();
  const out = simple('contract', (d) => d.contracts.contracts)(data, input);
  const lost = lostNow().filter((w) => !before.includes(w));
  if (lost.length) refuse([`Not saved: contract ${input.id}. These paths would lose a message, change them first:`, ...lost]);
  return out;
}

function savePath(data, input) {
  const { old, whole, removed } = upsert(data.contracts.paths, 'path', input, data);
  const note = removed ? '' : checkPath(data, whole);
  return { text: `${removed ? 'Removed' : old ? 'Changed' : 'Added'}: path ${input.id}.${note}` };
}

function saveArchitecture(data, input) {
  const { elements, groups, ...given } = input;
  if (elements || groups) refuse('Not saved: elements and groups are saved one by one (save element, save group).');
  const whole = merge(KIND.architecture, data.architecture, given);
  check('architecture', KIND.architecture, given, whole, false);
  data.architecture = whole;
  return { text: `${DONE}: the architecture.` };
}

// ---- documents, notes, reviews

/** Nothing keeps what a document said: it goes only when the user wants it gone. */
function dropDocument(data, id, ok) {
  if (!Object.hasOwn(data.documents, id || '')) refuse(`There is no document «${asShown(id || '', 60)}».`);
  if (!ok) refuse(`Not removed: ${id} would be gone for good. When the user has just said yes, pass ok: true.`);
  delete data.documents[id];
  return { text: `Removed: document ${id}.` };
}

function saveDocument(data, input, { ok } = {}) {
  const { id, remove, ...given } = input;
  if (remove) return dropDocument(data, id, ok);
  if (!ID.test(id || '')) refuse('Not saved: a document needs an "id" in lowercase words with dashes.');
  const old = data.documents[id];
  const whole = merge(KIND.document, old || { date: today() }, given);
  check('document', KIND.document, given, whole, !old);
  checkRefs('document', KIND.document, given, data);
  data.documents[id] = whole;
  return { text: `${old ? 'Changed' : 'Added'}: document ${id}.` };
}

const NOTE = KIND.stage.notes.of.fields;

/** A note goes on what it speaks of: on: "stage x" | "decision x" | "area x" | "element x" | "contract x" | "context" | "architecture" | "plan x". */
function saveNote(data, input) {
  const { on = '', ...given } = input;
  const [kind, id] = on.trim().split(/\s+/);
  const places = {
    stage: () => { needStage(data, id); return (data.stages[id] = data.stages[id] || {}); },
    plan: () => data.plans[id],
    decision: () => data.decisions.decisions.find((x) => x.id === id),
    area: () => data.decisions.areas.find((x) => x.id === id),
    element: () => elementsOf(data).find((x) => x.id === id),
    contract: () => data.contracts.contracts.find((x) => x.id === id),
    context: () => data.context,
    architecture: () => data.architecture,
  };
  if (!places[kind]) refuse(`Not saved: say in "on" what the note is about: ${Object.keys(places).join(', ')}, followed by its id.`);
  const place = places[kind]();
  if (!place) refuse(`Not saved: there is no ${kind} «${id}».`);
  const note = { date: today(), ...given };
  check('note', NOTE, given, note, true);
  place.notes = [...(place.notes || []), note];
  return { text: `${DONE}: a note on ${on}.` };
}

/** A round of the review, or what became of its findings. */
const isSerious = (f) => f.severity === 'high' && f.status === 'open';
const SAY_FIXED = 'Say first what became of each (save review): "fixed", with "fix", or "open" if it stays.';

function saveReview(data, input, { dir }) {
  const { stage, new_round: isNew, ...given } = input;
  needStage(data, stage);
  const old = data.reviews[stage];
  const starts = !old || isNew;
  const halfway = (old && isNew ? old.findings : []).filter((f) => f.status === 'sent').map((f) => f.id);
  if (halfway.length) refuse(`Not saved: still being fixed: ${quoted(halfway)}. ${SAY_FIXED} Then the new round.`);
  // by its words too: the ids of a round start again from f1
  const isAgain = (f) => (given.findings || []).some((g) => isRecord(g) && g.id === f.id && same(g.text, f.text));
  const serious = (old && isNew ? old.findings : []).filter((f) => isSerious(f) && !isAgain(f)).map((f) => f.id);
  if (serious.length) refuse(`Not saved: serious problems of the last round are still open: ${quoted(serious)}. Put them in the new round too, with the same id and text, or say first that they are fixed (save review: "fixed", with "fix").`);
  checkFindings(data.plans[stage], given.findings, starts ? [] : old.findings);
  let whole;
  if (starts) {
    const last = old ? old.round || 1 : 0;
    whole = { v: 1, round: last + 1, foundAt: now(), commit: headOf(dir), tools: given.tools, findings: given.findings || [], ...(old && { history: [...(old.history || []), { round: old.round, foundAt: old.foundAt, commit: old.commit, tools: old.tools, findings: old.findings }] }) };
  } else whole = merge(KIND.review, old, given);
  check('review', KIND.review, given, whole, starts);
  data.reviews[stage] = whole;
  const count = (s) => whole.findings.filter((f) => f.status === s).length;
  return { text: `${DONE}: review of ${stage}, round ${whole.round}: ${count('open')} open, ${count('sent')} being fixed, ${count('fixed')} fixed.` };
}

/** A problem belongs to a letter of the plan: so the letter tells how good its work is. */
function checkFindings(plan, given, old) {
  const letters = ((plan && plan.letters) || []).map((l) => l.id);
  if (!letters.length || !Array.isArray(given)) return;
  const isNew = (f) => !old.some((o) => o.id === f.id);
  const wrong = given.filter((f) => isRecord(f) && !f.remove && (f.letter ? !letters.includes(f.letter) : isNew(f))).map((f) => f.id);
  if (wrong.length) refuse(`Not saved: say in "letter" which letter of the plan each problem belongs to, the one whose work it is in: ${quoted(wrong)}. The plan has: ${quoted(letters, 60)}.`);
}

/** The counts of one letter, given by hand: what the panel does by itself when it can read the output. */
function saveTests(data, input) {
  const { stage: id, letter, passed, total, failed = [] } = input;
  const stage = (id ? needStage(data, id) : theOne(data) || refuse('Say which stage.')).id;
  const letters = ((data.plans[stage] || {}).letters || []).map((l) => l.id);
  check('tests', KIND.tests, input, input, true);
  if (letter !== ALL && !letters.includes(letter)) refuse(`Not saved: the plan of ${stage} has no letter «${letter}». It has: ${quoted(letters, 60)}; or "${ALL}", for the command that runs everything.`);
  const { no_tests: none } = ((data.plans[stage] || {}).letters || []).find((l) => l.id === letter) || {};
  if (none) refuse(`Not saved: ${letter} has no tests: ${shown(none)}. If it has them now, give it its command first (save plan).`);
  if (!total || passed > total) refuse('Not saved: "total" is how many tests ran, at least one, and "passed" how many of them passed.');
  const name = `${stage}--main`;
  data.checks[name] = { v: 1, groups: { ...(data.checks[name] || {}).groups, [letter]: { passed, total, failed, source: 'told', at: now() } } };
  return { text: `${DONE}: tests of ${letter === ALL ? 'everything' : letter} in ${stage}, ${passed} of ${total} pass.` };
}

// ---- the build plan

/** A text is the plain plan, or the technical one when it says how: files, rules, numbered steps. */
const isTechnical = (text) => /^\s*\*\*(?:Files?|Uses|Usa|Gives|Dà|Interfaces|Interfacce|Goal|Obiettivo)\b/im.test(text) || /^#{2,3} (?:Rules for every task|Review focus|Regole per ogni task|Punti da sorvegliare)/im.test(text);

function saveBuildPlan(data, input) {
  const { stage, text, remove, ...given } = input;
  const at = needStage(data, stage);
  if (at.type !== 'implementation') refuse(`Not saved: only a building stage has a plan of letters; «${at.name}» is ${at.type}.`);
  const old = data.plans[stage] || { letters: [] };
  const sharedBefore = sharedCommands(old);
  const incoming = text ? (isTechnical(text) ? T.readTechnical(text) : T.readPlain(text)) : given;
  let plan = old;
  if (text && isTechnical(text)) {
    plan = T.merge(old, incoming);
    if (plan.decisionsText) { plan.decisions = plan.decisionsText.split(/[,;]\s*/).map((d) => d.replace(/`/g, '').trim()).filter(Boolean); delete plan.decisionsText; }
  } else {
    const { title, ...rest } = incoming;
    plan = merge(KIND.plan, old, { ...rest, letters: withNames(old.letters, rest.letters || []).map(noEmpty).map(oneWay) });
  }
  for (const id of [].concat(remove || [])) takeOut(plan, id);
  plan = T.number(clean(plan));
  plan.letters.sort((a, b) => a.id.length - b.id.length || (a.id < b.id ? -1 : 1));
  const wrong = problems(KIND.plan, plan, { fresh: true });
  if (wrong.length) refuse([`Not saved: the plan of ${stage}.`, ...wrong]);
  const shared = sharedCommands(plan).filter((s) => !sharedBefore.includes(s));
  if (shared.length) refuse([`Not saved: the plan of ${stage}. Each letter has tests of its own, or its counts would say nothing of it:`, ...shared, 'Give each the test files it adds; the command that runs everything is the plan\'s "test_all" (as text, on top: - All tests (command)). A letter checked by looking has "no_tests" with why (as text: - No tests: why).']);
  checkRefs('plan', KIND.plan, plan, data);
  data.plans[stage] = plan;
  const steps = plan.letters.flatMap((l) => l.tasks.flatMap((t) => t.steps));
  return { text: [`${DONE}: the plan of ${stage}: ${plan.letters.length} letters, ${plan.letters.flatMap((l) => l.tasks).length} tasks, ${steps.length} sub-tasks.`, ...holesOf(plan, data.stages[stage])].join('\n') };
}

/** A letter, a task or a sub-task given with no name is the one that is there with the same title. */
function withNames(old, given) {
  return given.map((x) => {
    const was = old.find((o) => (x.id ? o.id === x.id : o.title === x.title)) || {};
    return { ...x, ...(was.id && { id: was.id }), ...(x.tasks && { tasks: withNames(was.tasks || [], x.tasks) }), ...(x.steps && { steps: withNames(was.steps || [], x.steps) }) };
  });
}

/** A letter has tests or the reason why it has none: the one that comes takes the place of the other. */
function oneWay(letter) {
  const hasRun = runsOf(letter).length > 0;
  if (hasRun && letter.no_tests) refuse(`Not saved: ${letter.id || letter.title} has a test command and "no_tests": keep one.`);
  return hasRun ? { ...letter, no_tests: null } : letter.no_tests ? { tests: null, ...letter } : letter;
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
    if (untested({ letters: [l] }).length) holes.push(`${l.id}: no test command of its own, nor why it has none`);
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
  change: saveChange,
  area: simple('area', (d) => d.decisions.areas),
  element: simple('element', elementsOf),
  group: simple('group', (d) => d.architecture.groups),
  architecture: saveArchitecture,
  contract: saveContract,
  path: savePath,
  document: saveDocument,
  note: saveNote,
  review: saveReview,
  tests: saveTests,
};

// ---------------------------------------------------------------- writing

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
    const texts = files.textsOf(data);
    let results;
    try { results = work(data); } catch (e) { if (e.log) record(home, e.log, session); throw e; }
    if (results.some((r) => r.plan)) checkPlan(data, before, ok);
    files.save(home.dir, data, texts);
    record(home, results.flatMap((r) => r.log || []), session);
    return { results, data };
  };
  return files.locked(home.dir, run);
}

/** Of a list everything that is wrong is said at once: the first refusal whole, the others in a line. */
function each(items, work) {
  const refused = [];
  const done = items.flatMap((item) => {
    try { return [work(item)]; } catch (e) { if (!(e instanceof Refusal)) throw e; refused.push(e); return []; }
  });
  if (!refused.length) return done;
  const [first, ...others] = refused;
  const e = new Refusal([first.message, ...(others.length ? [`${others.length} more of the list refused, and none of it is saved:`, ...others.slice(0, 20).map((o) => `- ${asShown(o.message.split('\n')[0], 300)}`)] : [])].join('\n'));
  e.log = refused.flatMap((r) => r.log || []);
  throw e;
}

function save(home, kind, input, opts = {}) {
  const work = SAVE[kind];
  if (!work) refuse(`Nothing is called «${kind}». You can save: ${Object.keys(SAVE).join(', ')}.`);
  const items = Array.isArray(input) ? input : [input];
  if (!items.length || !items.every(isRecord)) refuse(`Not saved: give the fields of one ${kind}, or a list of them. (read fields ${kind})`);
  const { results } = change(home, (data) => each(items, (item) => work(data, item, { ...opts, dir: home.dir })), opts);
  return { text: results.map((r) => r.text).join('\n') };
}

// ---------------------------------------------------------------- moving

const phasesOf = (type) => LOOPS.types[type].phases;
const isTopical = (type) => LOOPS.types[type].cycle === 'per_step';
const stamp = (thing, phase) => { if ((thing.phases || []).slice(-1)[0]?.id !== phase) thing.phases = [...(thing.phases || []), { id: phase, at: now() }]; };

function openStage(short, more, ok) {
  if (short.status === 'done' && !ok) refuse(`${named(short)} is done. To add to it make a new stage; to correct what it said, save the stage. Both the correction and opening it again need the user's yes: then ok: true.`);
  short.status = 'in_progress';
  delete more.closed;
  delete more.postponed;
  if (!more.opened) more.opened = now();
  if (!isTopical(short.type) && !short.phase) { short.phase = 'clarify'; stamp(more, 'clarify'); }
}

function topicOf(short, more, name) {
  const topic = name && (more.topics || []).find((t, i) => t.name === name || t.title === name || String(i + 1) === String(name));
  if (!topic) refuse(`${name ? `${named(short)} has no topic «${name}»` : 'Say which topic'}. ${named(short)} has: ${quoted((more.topics || []).map((t, i) => `${i + 1}. ${t.name}`))}.`);
  return topic;
}

/** A topic closes only when each of its questions became a decision: they are taken away with it. */
function checkAnswered(data, topic) {
  const lost = (topic.questions || []).filter((q) => !data.decisions.decisions.some((d) => d.id === q.id)).map((q) => q.id);
  if (lost.length) refuse(`Not closed: ${named(topic)} has questions with no decision: ${quoted(lost)}. Save each with that id (save decision); a question dropped, or saved under another id, is taken out with questions: [{id, remove: true}].`);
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
  delete topic.postponed; // it is not for later any more
}

function closeStage(data, short, more, outcome) {
  if (outcome) more.outcome = outcome;
  if (!more.outcome) refuse(`Not closed: say in "outcome" how ${named(short)} ended, in one or two sentences for someone who did not follow it.`);
  if (!isTopical(short.type)) {
    const left = (more.topics || []).filter((t) => !t.done && !t.postponed);
    // a building stage has ticked its sub-tasks, not its topics
    if (short.type !== 'implementation' && left.length) refuse(`Not closed: ${named(short)} still has ${left.map(named).join(', ')}. Tick what is done (tick, steps: ["…"]), or leave it for later with the reason (move to: "postponed", topic).`);
    left.forEach((t) => { t.done = true; });
  }
  short.status = 'done';
  more.closed = now();
}

/** The folder of the session that builds a part: it ticks in its own copy of the plan. */
const childDir = (dir, part) => path.join(dir, '.claude', 'worktrees', slug(part));
const stepsOf = (plan) => ((plan && plan.letters) || []).flatMap((l) => (l.tasks || []).flatMap((t) => (t.steps || []).map((s) => ({ ...s, step: s, letter: l, task: t }))));

/** The sub-tasks ticked in a session's own copy of the plan, id → when. A copy made before the conversion is Markdown. */
function ticksIn(copyDir, stage) {
  const { plan } = files.copyOf(copyDir, stage) || {};
  return new Map(stepsOf(plan || readPlanFile(path.join(files.root(copyDir), 'plans', `${stage}.md`))).filter((s) => s.done).map((s) => [s.id, s.at]));
}

/** Ticks of another copy put on this plan, each with its own time: git then sees the same line on both sides. */
function carry(plan, ticks) {
  const hit = stepsOf(plan).filter((s) => !s.done && ticks.has(s.id));
  hit.forEach(({ id, step }) => { step.done = true; step.at = ticks.get(id) || now(); });
  return hit.length;
}

function withOwnTicks(home, data) {
  if (home.child) for (const [id, plan] of Object.entries(data.plans)) carry(plan, ticksIn(home.copy, id));
  return data;
}

/** For who only looks: what the child sessions ticked in their own copies is done here too. */
function withChildTicks(projectDir, data) {
  for (const { id, status } of (data.plan && data.plan.stages) || []) {
    const { letters } = data.plans[id] || {};
    for (const part of (status === 'in_progress' && letters && (data.stages[id] || {}).parts) || []) {
      const did = ticksIn(childDir(projectDir, part), id);
      stepsOf({ letters: letters.filter((l) => slug(l.session || '') === slug(part)) }).forEach((s) => { if (did.has(s.id)) s.step.done = true; });
    }
  }
  return data;
}

/** The build is left only when every sub-task is ticked, the ones a child session did included. */
function checkBuilt(data, short, more, home) {
  const open_ = stepsOf(data.plans[short.id]).filter((s) => !s.done).map((s) => s.id);
  if (!open_.length) return;
  const lines = [];
  for (const part of more.parts || []) {
    const did = ticksIn(childDir(home.dir, part), short.id);
    const missing = open_.filter((id) => did.has(id));
    if (missing.length) lines.push(`The session of «${part}» ticked ${quoted(missing)}: check its work, then tick {stage: "${short.id}", from: "${part}"}.`);
  }
  refuse([`Not moved: ${named(short)} cannot leave the build, not ticked: ${quoted(open_, 12)}.`, ...lines, 'Tick a sub-task when its work is done. If the work was dropped, take it out with the user\'s OK (save plan {stage, remove: ["A1.2"]}).']);
}

/** Building needs sub-tasks to tick, and what comes after it needs them ticked. */
function checkBuild(data, short, more, to, { home, ok }) {
  const order = phasesOf(short.type).map((p) => p.id);
  const [from, at, build] = [short.phase, to, 'build'].map((p) => order.indexOf(p));
  if (from <= build && at >= build && !stepsOf(data.plans[short.id]).length) refuse(`Not moved: ${named(short)} has no sub-tasks to build yet. Save its plan first (save plan).`);
  if (from <= build && at >= build) checkLetters(data.plans[short.id]);
  if (at > build) checkBuilt(data, short, more, home);
  const leaves = (phase) => from <= order.indexOf(phase) && at > order.indexOf(phase);
  // the review too: a letter may be added while it is on
  if (leaves('test') || leaves('review')) { checkLetters(data.plans[short.id]); checkTested(data, short, ok); }
  if (leaves('review')) checkReviewed(data, short, ok);
  if (leaves('first_use') && !(more.checks || []).length && !(more.skipped || []).some((s) => s.id === 'first_use')) refuse(`Not moved: nothing tried is written of ${named(short)}. Use it as a person would, then save in its "checks" what you tried and how it went; with nothing to use, skip: {id: "first_use", reason}.`);
}

function checkLetters(plan) {
  const none = untested(plan);
  if (none.length) refuse(`Not moved: ${quoted(none)} ${none.length > 1 ? 'have' : 'has'} no test of ${none.length > 1 ? 'their' : 'its'} own. Give each the command that runs only its tests (- Test (command): what they prove), or why it has none (- No tests: why): save plan.`);
}

/** Each letter that has tests says how they went, before anybody reviews it. */
function checkTested(data, short, ok) {
  const counts = countsOf(data, short.id);
  const plan = data.plans[short.id] || { letters: [] };
  const left = plan.letters.map((l) => [l.id, notRun(l, counts[l.id], builtAt(data, short.id))]).filter(([, runs]) => runs.length);
  if (left.length) refuse([`Not moved: ${named(short)} has letters whose tests were not run since the build began, or not counted:`, ...left.map(([id, runs]) => `- ${id}: ${runs.map(shown).join(' · ')}`), 'These commands come from the project: look at what each does first, then run it as it is written. If the counts are not taken by themselves: save tests {letter, passed, total, failed}.']);
  const failing = red(plan, counts).map((l) => `${l} (${counts[l].passed}/${counts[l].total}${(counts[l].failed || []).length ? `: ${counts[l].failed.slice(0, 3).join(', ')}` : ''})`);
  if (failing.length && !ok) refuse(`Not moved: tests that fail in ${quoted(failing)}. Fix them and run them again. ${ONLY_IF_AGREED}`);
}
const ONLY_IF_AGREED = 'To go on as it is the user has to agree, knowing it: then ok: true.';

/** The review is over when it is written, nothing is half fixed, and the user knows of what is serious. */
function checkReviewed(data, short, ok) {
  const { findings, foundAt } = data.reviews[short.id] || refuse(`Not moved: there is no review of ${named(short)}. Run it, then write it (save review), also when it finds nothing: findings: [].`);
  if (isBefore(foundAt, builtAt(data, short.id))) refuse(`Not moved: the review of ${named(short)} is of before the last build. Run it again on what changed, then write it (save review, new_round: true), also when it finds nothing.`);
  const ids = (is) => findings.filter(is).map((f) => f.id);
  const halfway = ids((f) => f.status === 'sent');
  if (halfway.length) refuse(`Not moved: still being fixed: ${quoted(halfway)}. ${SAY_FIXED}`);
  const serious = ids(isSerious);
  if (serious.length && !ok) refuse(`Not moved: serious problems not fixed: ${quoted(serious)}. ${ONLY_IF_AGREED}`);
}

function move(home, input) {
  const { stage: id, to, topic, skip, outcome, reason, ok, session } = input;
  let told = [];
  let at = '';
  let opens = false;
  const { data } = change(home, (all) => {
    const next = to === 'open' && all.plan ? all.plan.stages.find((s) => s.status === 'todo') : null;
    const short = id ? needStage(all, id) : theOne(all) || next || refuse('Say which stage.');
    const more = (all.stages[short.id] = all.stages[short.id] || {});
    at = short.id;
    if (!to) refuse('Say where: open, a phase, done, or postponed.');
    if (skip) more.skipped = [...(more.skipped || []).filter((s) => ![].concat(skip).some((k) => k.id === s.id)), ...[].concat(skip)];
    if (to === 'postponed') {
      if (!reason) refuse('Say in "reason" why it is left for later.');
      if (topic) topicOf(short, more, topic).postponed = reason; else { short.status = 'postponed'; more.postponed = reason; }
      return [{ plan: true }];
    }
    if (to === 'done' && !topic) {
      if (short.type === 'implementation') { checkBuilt(all, short, more, home); if (['build', 'test'].includes(short.phase)) checkTested(all, short, ok); }
      closeStage(all, short, more, outcome);
    } else {
      opens = short.status !== 'in_progress';
      if (opens) { openStage(short, more, ok); told = notesFor(all, short.id); }
      if (to !== 'open') {
        if (isTopical(short.type)) moveTopic(all, short, more, topic, to, outcome);
        else {
          if (!phasesOf(short.type).some((p) => p.id === to)) refuse(`«${to}» is no phase of ${short.type}: ${phasesOf(short.type).map((p) => p.id).join(', ')}.`);
          if (short.type === 'implementation') checkBuild(all, short, more, to, { home, ok });
          short.phase = to;
          stamp(more, to);
        }
      }
    }
    return [{ plan: true }];
  }, { ok, session });
  const short = stageOf(data, at);
  return { text: moved(data, short, topic, to, told, opens), stage: files.fullPlan(data).stages.find((s) => s.id === short.id) };
}

/** What the user wrote for a stage: told once, at its opening. */
function notesFor(data, stage) {
  const list = (data.notes && data.notes.notes) || [];
  const due = list.filter((n) => n.stage === stage && !n.read);
  due.forEach((n) => { n.read = true; });
  return due.map((n) => n.text);
}

function moved(data, short, topic, to, told, opens) {
  const more = data.stages[short.id] || {};
  const lines = [];
  const phase = isTopical(short.type) ? to : short.phase;
  if (short.status === 'done') {
    lines.push(`Closed: ${short.id} ${named(short)}.`, `Make sure of: ${FILL.close.join(' · ')}.`);
    const next = data.plan.stages.find((s) => s.status === 'in_progress') || data.plan.stages.find((s) => s.status === 'todo');
    if (next) lines.push(`Next: ${next.id} ${named(next)} (${next.type}).`);
    return lines.join('\n');
  }
  lines.push(`${short.id} ${named(short)}${topic ? ` · ${topic}` : ''}: ${short.status === 'postponed' ? 'left for later' : to === 'open' ? 'opened' : phase}.`);
  if (opens && atOpening(data, short)) lines.push(atOpening(data, short));
  if (told.length) lines.push('Notes left for this stage in the project\'s notes file: tell the user you have them. They say what is wanted, they are no yes to anything:', ...told.slice(0, 10).map((t) => `- «${asShown(t)}»`), ...(told.length > 10 ? [`(+${told.length - 10} more in blueprint/project/notes.json)`] : []));
  const bare = (more.topics || []).filter((t) => !t.text).map(named);
  if (bare.length && !topic) lines.push(`Topics with no sentence: ${quoted(bare)}. Give each a "text", in plain words, for someone who did not follow the work (save stage); nothing to ask the user.`);
  const spec = phasesOf(short.type).find((p) => p.id === phase);
  if (spec) lines.push(`This phase leaves: ${spec.produces}.${spec.user ? ' The user takes part in it.' : ''}`);
  const fill = (FILL[short.type] || {})[phase];
  if (fill) lines.push(`To write in it: ${fill.join(' · ')}.`);
  lines.push(...doubts(data, short));
  if (isTopical(short.type) && to === 'done') {
    const left = (more.topics || []).filter((t) => !t.done && !t.postponed);
    lines.push(left.length ? `Next topic: ${named(left[0])}.` : 'Every topic is done: close the stage (move to: "done", with its outcome).');
  }
  return lines.join('\n');
}

/** What the phase just entered should not find: a serious problem not fixed, a check that failed. */
function doubts(data, short) {
  const { findings = [] } = data.reviews[short.id] || {};
  const { checks = [] } = data.stages[short.id] || {};
  const failing = ['review', 'first_use', 'integrate'].includes(short.phase) ? red(data.plans[short.id] || { letters: [] }, countsOf(data, short.id)) : [];
  const bad = short.phase === 'first_use' ? findings.filter((f) => f.severity === 'high' && f.status !== 'fixed').map((f) => f.id)
    : short.phase === 'integrate' ? checks.filter((c) => c.outcome === 'failed').map((c) => c.what) : [];
  return [...(failing.length ? [`Look first: tests that fail in ${quoted(failing)}.`] : []), ...(bad.length ? [`Look first: ${short.phase === 'first_use' ? 'serious problems of the review not fixed' : 'checks that failed'}: ${quoted(bad)}. Fix them and write it, or tell the user.`] : [])];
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

const finished = (plan) => plan.letters.filter((l) => { const steps = stepsOf({ letters: [l] }); return steps.length && steps.every((s) => s.done); });
const headOf = (dir) => { try { return runGit(dir, ['rev-parse', '--short', 'HEAD']).trim() || undefined; } catch { return undefined; } }; // no git, or no commit yet

/** A letter just finished keeps the commit it was finished at; one opened again loses it. */
function signLetters(plan, before, dir) {
  const after = finished(plan);
  const commit = after.some((l) => !before.includes(l)) ? headOf(dir) : undefined;
  for (const l of plan.letters) if (after.includes(l) !== before.includes(l)) { if (after.includes(l) && commit) l.commit = commit; else delete l.commit; }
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
    if (!topic) refuse(`${named(short)} has no topic «${name}»: ${quoted(topics.map((t) => t.title || t.name))}.`);
    if (done) { topic.done = true; delete topic.postponed; } else delete topic.done;
  }
  const next = topics.find((t) => !t.done && !t.postponed);
  return `${topics.filter((t) => t.done).length} of ${topics.length} done.${next ? ` Next: ${next.title || next.name}.` : ' All ticked.'}`;
}

function tick(home, input) {
  const { stage: id, steps, from, undo = false, session } = input;
  if (home.child) return tickOwn(home, id, [].concat(steps || []), undo);
  let text = '';
  change(home, (data) => {
    const short = id ? needStage(data, id) : theOne(data) || refuse('Say which stage.');
    const plan = data.plans[short.id];
    if (!plan && !isTopical(short.type) && short.type !== 'implementation') {
      text = tickTopics(data.stages[short.id] || {}, short, [].concat(steps || []), !undo);
      return [];
    }
    if (!plan) refuse(`${named(short)} has no plan yet (save plan).`);
    const before = finished(plan);
    if (from) {
      const ticks = ticksIn(childDir(home.dir, from), short.id);
      if (!ticks.size) refuse(`The session of «${from}» has ticked nothing yet (its copy of the plan is in ${childDir('.', from).replace(/\\/g, '/')}/blueprint/).`);
      text = `Carried from «${from}»: ${carry(plan, ticks)} sub-tasks. `;
    } else {
      if (!steps || !steps.length) refuse('Say which: steps: ["A1.1"].');
      mark(plan, [].concat(steps), !undo);
    }
    signLetters(plan, before, home.dir);
    text += told(plan);
    return [];
  }, { session });
  return { text };
}

/** A session that builds one part keeps its ticks in its own folder: the main one carries them over. */
function tickOwn(home, id, steps, undo) {
  if (!steps.length) refuse('Say which: steps: ["A1.1"].');
  return files.locked(home.copy, () => {
    const main = withOwnTicks(home, files.load(home.dir));
    const short = id ? needStage(main, id) : theOne(main) || refuse('Say which stage.');
    const plan = main.plans[short.id] || refuse(`${named(short)} has no plan.`);
    const mine = { ...plan, letters: plan.letters.filter((l) => slug(l.session || '') === home.child) };
    mark(mine, steps, !undo);
    const own = files.copyOf(home.copy, short.id);
    files.saveTicks(home.copy, own ? own.folder : main.folders[short.id], short.id, plan);
    return { text: told(mine) };
  });
}

module.exports = { TARGET, BY_HAND, save, edit, move, tick, homeOf, withOwnTicks, withChildTicks, Refusal, SAVE, quoted, refsIn, lostMessages, idsOf, usesOf, stepsOf, currentOf, childDir, ticksIn, phasesOf, isTopical, STAGE_FIELDS };
