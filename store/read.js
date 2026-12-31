/*
 * What Claude reads: one piece of the data at a time, as short text. Nothing here writes.
 *
 *   read(home, { what, id, ...filters }) -> string
 *
 *   now (default)      where the work is, in a few lines
 *   stages             the plan, one line per stage
 *   stage <id>         one stage, whole; of its topics only the running one shows its questions
 *   plan <stage>       the plain plan of a building stage; part: "A" or "A1" (with how it is done),
 *                      "technical" for the whole technical part, "open" for what is left
 *   decisions          one line each; filters: stage, topic, type, about, by, hard, important, text
 *   decision <id>      one decision, whole, with its history · area, element, contract, path, document…
 *   architecture, contracts, context, documents, review <stage>, checks <stage>, history <id>
 *   search <words>     where they are, in everything
 *   fields <kind>      what can be written, field by field · rules <phase>  the rules of a phase
 *   missing            what is not written yet, or points at nothing (store/missing.js)
 */
const fs = require('fs');
const path = require('path');
const { KIND } = require('./schema');
const { describe, isEmpty, isRecord } = require('./rules');
const files = require('./files');
const T = require('./plan-text');
const { missing } = require('./missing');
const { loadAny } = require('./convert');
const { stepsOf, currentOf, withOwnTicks, phasesOf, isTopical, usesOf, quoted, Refusal, SAVE, STAGE_FIELDS } = require('./ops');
const { indent: pad } = require('./to-md');
const { langOf } = require('./labels');
const { asShown } = require('../hooks/lib/common');

const no = (text) => { throw new Refusal(text); };
const find = (list, id, kind) => list.find((x) => x.id === id) || no(`There is no ${kind} «${id || ''}». There are: ${quoted(list.map((x) => x.id))}.`);

// ---------------------------------------------------------------- any value, as text

/** `field: value`, one line each; a list of records as bullets led by its first field. */
function toText(value, by = '') {
  return Object.entries(value).filter(([, v]) => !isEmpty(v)).map(([name, v]) => {
    if (!Array.isArray(v) && !isRecord(v)) return `${by}${name}: ${pad(String(v), `${by}  `)}`;
    if (isRecord(v)) return `${by}${name}:\n${toText(v, `${by}  `)}`;
    if (!v.some(isRecord)) return v.join('').length < 90 && !v.some((x) => /\n/.test(x)) ? `${by}${name}: ${v.join('; ')}` : `${by}${name}:\n${v.map((x) => `${by}- ${pad(String(x), `${by}  `)}`).join('\n')}`;
    return `${by}${name}:\n${v.map((item) => bullet(item, by)).join('\n')}`;
  }).join('\n');
}

function bullet(item, by) {
  const lines = toText(item, `${by}  `).split('\n');
  return `${by}- ${lines[0].trimStart()}${lines.length > 1 ? `\n${lines.slice(1).join('\n')}` : ''}`;
}

// ---------------------------------------------------------------- the plan

const topicsLeft = (more) => (more.topics || []).filter((t) => !t.done && !t.postponed);

/** «topic 2 of 5 «Names», at convergence», or «at build: 7 of 12 sub-tasks». */
function placeOf(data, short) {
  const more = data.stages[short.id] || {};
  if (short.status !== 'in_progress') return short.status.replace('_', ' ');
  if (isTopical(short.type)) {
    const topic = topicsLeft(more).find((t) => t.phase) || topicsLeft(more)[0];
    return topic ? `topic ${more.topics.indexOf(topic) + 1} of ${more.topics.length} «${asShown(topic.title || topic.name, 80)}», at ${topic.phase || 'the start'}` : 'every topic done, to be closed';
  }
  const steps = stepsOf(data.plans[short.id]);
  return `at ${short.phase || 'the start'}${steps.length && short.phase === 'build' ? `: ${steps.filter((s) => s.done).length} of ${steps.length} sub-tasks` : ''}`;
}

const stageLine = (data, s) => `${s.id} · «${asShown(s.name, 120)}» · ${s.type} · ${placeOf(data, s)}${s.deadline ? ` · by ${s.deadline}` : ''}`;

function readNow(data) {
  const stages = data.plan ? data.plan.stages : [];
  const now = currentOf(data);
  const next = stages.filter((s) => s.status === 'todo');
  const holes = missing(data);
  const open = data.context && (data.context.answers || []).filter((a) => a.source === 'open').map((a) => a.id);
  const lines = [`${(data.plan && data.plan.project) || (data.context && data.context.project) || 'Project'}: ${stages.filter((s) => s.status === 'done').length} of ${stages.length} stages done, ${data.decisions.decisions.length} decisions.`];
  if (data.context && !data.context.confirmed) lines.push(`The context card is a draft${open.length ? `, open: ${open.join(', ')}` : ', to be confirmed by the user'}.`);
  if (now) lines.push(`Now: ${stageLine(data, now)}`);
  if (next.length) lines.push(`Next: ${next.slice(0, 3).map((s) => stageLine(data, s)).join('\n      ')}`);
  if (holes.length) lines.push(`Not written yet or to be fixed: ${holes.length} (read missing).`);
  lines.push('More: read stage <id> · plan <stage> · decisions · decision <id> · architecture · contracts · search <words>');
  return lines.join('\n');
}

function readStage(data, { id }) {
  const short = id ? find(data.plan ? data.plan.stages : [], id, 'stage') : currentOf(data) || no('No stage is in progress: say which.');
  const { topics, notes, phases, ...more } = data.stages[short.id] || {};
  const lines = [stageLine(data, short)];
  if (phasesOf(short.type)) lines.push(`phases: ${phasesOf(short.type).map((p) => p.id).join(' → ')}`);
  lines.push(toText(more));
  if (topics) lines.push('topics:', ...topics.map((t, i) => {
    const state = t.done ? 'done' : t.postponed ? `left for later: ${t.postponed}` : t.phase || 'to do';
    return `${i + 1}. ${t.title && t.title !== t.name ? `${t.title} (${t.name})` : t.name} — ${state}${t.text ? `\n   ${t.text}` : ''}${t.questions && !t.done ? `\n${toText({ questions: t.questions }, '   ')}` : ''}`;
  }));
  if (notes) lines.push(toText({ notes }));
  const taken = data.decisions.decisions.filter((d) => d.stage === short.id || (d.changes || []).some((c) => c.stage === short.id));
  if (taken.length) lines.push(`decisions (${taken.length}): read decisions, stage: "${short.id}"`);
  if (data.plans[short.id]) lines.push(`plan: read plan ${short.id}`);
  return lines.filter(Boolean).join('\n');
}

function readPlan(data, { id, part }, lang) {
  if (!part && !data.plans[id] && (['technical', 'open'].includes(id) || /^[A-Z]{1,2}\d*$/.test(id || ''))) return readPlan(data, { part: id }, lang);
  const stage = id || (currentOf(data) || {}).id;
  const plan = data.plans[stage] || no(`«${stage || ''}» has no plan. There are plans for: ${quoted(Object.keys(data.plans))}.`);
  if (!part) return T.writePlain(plan, { lang });
  if (part === 'technical') return T.writeTechnical(plan, { lang });
  if (part === 'open') {
    const left = stepsOf(plan).filter((s) => !s.done);
    return left.length ? left.map((s) => `${s.id} ${s.title}`).join('\n') : 'Every sub-task is ticked.';
  }
  const letter = plan.letters.find((l) => l.id === part);
  if (letter) return [T.writeLetter(letter, lang), ...(letter.more ? [letter.more] : [])].join('\n\n');
  const task = plan.letters.flatMap((l) => l.tasks).find((t) => t.id === part) || no(`The plan has no «${part}». It has: ${quoted(plan.letters.flatMap((l) => [l.id, ...l.tasks.map((t) => t.id)]), 60)}.`);
  const rules = plan.rules && plan.rules.length ? `\n\nRules for every task:\n${plan.rules.map((r) => `- ${r}`).join('\n')}` : '';
  return `${T.writeTask(task, lang)}\n\n${T.writeLetter({ title: 'Sub-tasks', tasks: [{ ...task, words: '' }] }, lang).split('\n').slice(3).join('\n')}${rules}`.trim();
}

// ---------------------------------------------------------------- decisions

const low = (s) => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const decisionLine = (d) => `${d.id} · ${d.type || 'type?'}/${d.about || '?'}${d.hard ? ' · hard' : ''}${d.important ? ' · important' : ''}${d.retired ? ' · retired' : ''}${d.changes ? ' · changed' : ''} — ${d.title}: ${d.short || d.choice}`;

/** For the recap of a topic: what was chosen, by whom, why, and the closest option left out. */
const decisionRecap = (d) => [decisionLine(d), `  chosen by ${d.by}: ${d.choice}`, d.why && `  why: ${d.why}`, d.rejected && d.rejected[0] && `  left out: ${d.rejected[0].what}${d.rejected[0].why ? ` — ${d.rejected[0].why}` : ''}`].filter(Boolean).join('\n');

const countOf = (all) => { const gone = all.filter((d) => d.retired).length; return `${all.length - gone} decisions${gone ? `, ${gone} retired` : ''}`; };

function readDecisions(data, f) {
  const words = low(f.text).split(/\s+/).filter(Boolean);
  // a topic has a name and a title, and a decision may have been saved with either
  const named = Object.values(data.stages).flatMap((s) => s.topics || []).filter((t) => f.topic && [t.name, t.title].some((n) => low(n) === low(f.topic)));
  const topics = [f.topic, ...named.flatMap((t) => [t.name, t.title])].filter(Boolean).map(low);
  const found = data.decisions.decisions.filter((d) => (!f.stage || d.stage === f.stage || (d.changes || []).some((c) => c.stage === f.stage))
    && (!f.topic || [d, ...(d.changes || [])].some((x) => topics.includes(low(x.topic)))) && (!f.type || d.type === f.type) && (!f.about || d.about === f.about || (d.affects || []).includes(f.about))
    && (!f.by || d.by === f.by) && (f.hard === undefined || Boolean(d.hard) === f.hard) && (f.important === undefined || Boolean(d.important) === f.important)
    && words.every((w) => low(JSON.stringify(d)).includes(w)));
  if (!found.length) return 'No decision matches.';
  // with no filter the list is long: only how many there are, and where
  const isFiltered = ['stage', 'topic', 'type', 'about', 'by', 'hard', 'important', 'text'].some((k) => f[k] !== undefined);
  if (f.topic && found.length <= 10) return found.map(decisionRecap).join('\n');
  if (isFiltered || found.length <= 15) return found.map(decisionLine).join('\n');
  const groups = new Map();
  for (const d of found.filter((x) => !x.retired)) { const k = `${d.type || 'no type'} / ${d.about || '?'}`; groups.set(k, (groups.get(k) || 0) + 1); }
  return [`${countOf(found)}. Narrow them with stage, type, about, by, hard, important or text.`, ...[...groups].sort().map(([k, n]) => `${k}: ${n}`)].join('\n');
}

function readDecision(data, { id }) {
  if (/,/.test(id || '')) return id.split(',').map((one) => readDecision(data, { id: one.trim() })).join('\n\n');
  const d = data.decisions.decisions.find((x) => x.id === id);
  if (!d) {
    const near = data.decisions.decisions.filter((x) => low(id).split('-').some((w) => w.length > 3 && x.id.includes(w))).map((x) => x.id);
    no(`There is no decision «${id || ''}».${near.length ? ` Near it: ${quoted(near, 8)}.` : ''} Look for it: read decisions, text: "…".`);
  }
  const rests = data.decisions.decisions.filter((x) => (x.depends_on || []).includes(d.id)).map((x) => x.id);
  return [toText(d), ...(rests.length ? [`resting on it: ${rests.join(', ')}`] : [])].join('\n');
}

// ---------------------------------------------------------------- the other pieces

function readPlace(data, kind, list, id) {
  const thing = find(list, id, kind);
  const about = data.decisions.decisions.filter((d) => d.about === id || (d.affects || []).includes(id));
  const uses = usesOf(data, kind, id).filter((u) => !u.startsWith('decision '));
  return [toText(thing), ...(uses.length ? [`used by: ${uses.join(', ')}`] : []), ...(about.length ? [`decisions:\n${about.map((d) => `- ${d.id}: ${d.choice}`).join('\n')}`] : [])].join('\n');
}

function readArchitecture(data) {
  const { goal, defaults, groups, elements, baseline } = data.architecture;
  const talks = data.contracts.contracts.map((c) => `${c.from || '?'} → ${c.to || '?'}: ${c.title} (${c.id})`);
  return [toText({ goal, defaults, baseline }), ...groups.map((g) => `${g.name} (${g.id}): ${elements.filter((e) => e.group === g.id).map((e) => `${e.id}${e.to_choose ? ' [to choose]' : ''}${e.made_with ? ` (${e.made_with})` : ''} — ${e.words}`).map((l) => `\n- ${l}`).join('')}`),
    ...(talks.length ? [`who talks to whom:\n${talks.map((t) => `- ${t}`).join('\n')}`] : [])].filter(Boolean).join('\n') || 'Nothing is written yet about the architecture.';
}

function readContracts(data) {
  const { contracts, paths } = data.contracts;
  if (!contracts.length) return 'No contract yet.';
  return [...contracts.map((c) => `${c.id} · ${c.from || '?'} → ${c.to || '?'} — ${c.title}: ${(c.messages || []).map((m) => m.name).join(', ') || 'no message yet'}`),
    ...(paths.length ? ['paths:', ...paths.map((p) => `${p.id} — ${p.name} (${(p.steps || []).length} steps)`)] : [])].join('\n');
}

function readChecks(data, { id }) {
  const of = Object.entries(data.checks).filter(([name]) => !id || name.startsWith(`${id}--`) || name === id);
  if (!of.length) return 'No test was recorded.';
  return of.map(([name, c]) => `${name}\n${Object.entries(c.groups || {}).map(([g, r]) => `- ${g === 'all' ? 'every test together' : g}: ${r.passed}/${r.total}${(r.failed || []).length ? `, failing: ${r.failed.join('; ')}` : ''}`).join('\n')}`).join('\n');
}

const readHistory = (entries, { id }) => entries.filter((e) => !id || e.id === id).slice(-40)
  .map((e) => `${e.at.slice(0, 10)} ${e.what} ${e.id}${e.before ? `: ${e.before} → ${e.choice}` : e.choice ? `: ${e.choice}` : ''}${e.why ? `\n  ${e.why}` : ''}`).join('\n') || 'Nothing recorded.';

// ---------------------------------------------------------------- search

/** Every text of a value, with where it is. */
function textsOf(value, at = '') {
  if (typeof value === 'string') return [{ at, text: value }];
  if (Array.isArray(value)) return value.flatMap((v, i) => textsOf(v, `${at}[${(isRecord(v) && (v.id || v.name || v.title)) || i + 1}]`));
  return isRecord(value) ? Object.entries(value).flatMap(([k, v]) => textsOf(v, at ? `${at}.${k}` : k)) : [];
}

function search(data, words) {
  const want = low(words).split(/\s+/).filter(Boolean);
  if (!want.length) no('Say what to look for: read search, id: "words".');
  const where = [
    ...data.decisions.decisions.map((d) => [`decision ${d.id}`, d]), ...data.decisions.areas.map((a) => [`area ${a.id}`, a]),
    ...data.architecture.elements.map((e) => [`element ${e.id}`, e]), ...data.contracts.contracts.map((c) => [`contract ${c.id}`, c]), ...data.contracts.paths.map((p) => [`path ${p.id}`, p]),
    ...(data.plan ? data.plan.stages : []).map((s) => [`stage ${s.id}`, { ...s, ...data.stages[s.id] }]), ...Object.entries(data.plans).map(([id, p]) => [`plan ${id}`, p]),
    ...Object.entries(data.documents).map(([id, d]) => [`document ${id}`, d]), ['context', data.context || {}],
  ];
  const hits = where.map(([name, value]) => {
    const texts = textsOf(value);
    if (!want.every((w) => texts.some((t) => low(t.text).includes(w)))) return null;
    const best = texts.map((t) => ({ ...t, n: want.filter((w) => low(t.text).includes(w)).length })).sort((a, b) => b.n - a.n)[0];
    const i = Math.max(0, low(best.text).indexOf(want.find((w) => low(best.text).includes(w))) - 40);
    return { name, n: best.n, line: `${name} (${best.at}): …${best.text.slice(i, i + 140).replace(/\s+/g, ' ')}…` };
  }).filter(Boolean).sort((a, b) => b.n - a.n);
  return hits.length ? [...hits.slice(0, 20).map((h) => h.line), ...(hits.length > 20 ? [`(+${hits.length - 20} more: use more words)`] : [])].join('\n') : 'Nothing found.';
}

// ---------------------------------------------------------------- what can be written

const EXTRA = {
  decision: 'retire (text): why it no longer holds. A choice that changes: kind "change". seen: the code that the list of known decisions gives, beside data, when a new one is saved outside a discussion.',
  change: 'the id of a decision that is there, its new choice, because (text): why it changes, by: who decides it now (needed unless it was Claude\'s), and the words that change with it (short, more, why, rejected). stage: where it changes, the one in progress if you leave it out. What it was before is kept by itself.',
  stage: 'id, name, type, deadline as in the plan; before / after: the id of the stage to put it next to; remove: true.',
  stages: 'project, and stages: a list of `stage`. When every stage is in it, its order is the new one.',
  plan: 'stage, then text: the plan as text (plain or technical: blueprint:implementation-planning), or the fields. remove: ["A1.2"].',
  note: 'on: "stage <id>", "decision <id>", "area <id>", "element <id>", "contract <id>", "plan <id>", "context" or "architecture".',
  review: 'stage; each finding names its "letter"; new_round: true for the round after a correction.',
  tests: 'only for counts the panel could not read by itself: it takes those of the commands you run.',
  context: 'answers are merged by id: send only the ones that change.',
};

const { stage: _, ...OF_CHANGE } = KIND.decision; // there, «stage» is where it changes: said in EXTRA
function readFields({ id, type }) {
  const kind = id || no(`Say of what: ${Object.keys(SAVE).join(', ')}.`);
  const fields = kind === 'stage' || kind === 'stages' ? STAGE_FIELDS : kind === 'note' ? KIND.stage.notes.of.fields : kind === 'change' ? OF_CHANGE : KIND[kind];
  if (!fields) no(`Nothing is called «${kind}»${kind === 'retire' ? ', it is a field: save decision {id, retire: "why"}' : ''}: ${Object.keys(SAVE).join(', ')}.`);
  return [describe(fields, { type }), ...(EXTRA[kind] ? [`+ ${EXTRA[kind]}`] : []), 'A field given replaces the old one, null takes it away. In a list «matched by» a field send only the items that change; {<that field>, remove: true} takes one out. A list «given whole» is replaced.'].join('\n');
}

const PHASES = path.join(__dirname, '..', 'skills', 'create-plan', 'phases');
function readRules({ id }) {
  const names = fs.readdirSync(PHASES).filter((f) => f.endsWith('.md')).map((f) => f.slice(0, -3));
  if (!names.includes(id)) no(`The rules are for: ${names.join(', ')}.`);
  return fs.readFileSync(path.join(PHASES, `${id}.md`), 'utf8');
}

function read(home, input = {}) {
  const { what = 'now', id } = input;
  if (what === 'fields') return readFields(input);
  if (what === 'rules') return readRules(input);
  const data = withOwnTicks(home, loadAny(home.dir));
  const old = data.converted && ['now', 'missing'].includes(what) && (data.plan || data.context) ? 'This project still keeps its data in Markdown: it can be read, not written. Propose to the user to move it to the new format (`/blueprint:update`): nothing is lost, the old files are kept in blueprint/archive/.\n' : '';
  const broken = data.broken.length ? `These files cannot be read and were left out: ${data.broken.map((b) => `blueprint/${asShown(b.file, 200)} (${asShown(b.why)})`).join('; ')}.\n` : '';
  const parts = {
    now: () => readNow(data),
    stages: () => (data.plan ? data.plan.stages.map((s) => stageLine(data, s)).join('\n') : 'There is no plan yet.'),
    stage: () => readStage(data, input),
    plan: () => readPlan(data, input, langOf(data)),
    decisions: () => readDecisions(data, input),
    decision: () => readDecision(data, input),
    areas: () => data.decisions.areas.map((a) => `${a.id} — ${a.name}: ${a.words || ''} (${countOf(data.decisions.decisions.filter((d) => d.about === a.id))})`).join('\n') || 'No area yet.',
    area: () => readPlace(data, 'area', data.decisions.areas, id),
    element: () => readPlace(data, 'element', data.architecture.elements, id),
    contract: () => readPlace(data, 'contract', data.contracts.contracts, id),
    path: () => toText(find(data.contracts.paths, id, 'path')),
    architecture: () => readArchitecture(data),
    contracts: () => readContracts(data),
    context: () => (data.context ? toText(data.context) : 'There is no context card yet.'),
    documents: () => Object.entries(data.documents).map(([k, d]) => `${k} — ${d.title}${d.words ? `: ${d.words}` : ''}`).join('\n') || 'No document yet.',
    document: () => (data.documents[id] ? [`# ${data.documents[id].title}`, data.documents[id].words, ...(data.documents[id].sections || []).map((s) => `${s.title ? `## ${s.title}\n` : ''}${s.text || ''}`)].filter(Boolean).join('\n\n') : no(`There is no document «${id || ''}». There are: ${quoted(Object.keys(data.documents))}.`)),
    review: () => (data.reviews[id || (currentOf(data) || {}).id] ? toText(data.reviews[id || currentOf(data).id]) : 'No review yet.'),
    checks: () => readChecks(data, input),
    history: () => readHistory(data.converted ? data.history : files.readLog(home.dir), input),
    missing: () => missing(data).map((m) => `- ${m.text}`).join('\n') || 'Nothing is missing.',
    search: () => search(data, id || input.text),
  };
  if (!Object.hasOwn(parts, what)) no(`Nothing is called «${what}». You can read: ${[...Object.keys(parts), 'fields', 'rules'].join(', ')}.`);
  return broken + old + parts[what]();
}

module.exports = { read };
