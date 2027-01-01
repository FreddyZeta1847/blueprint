/*
 * What the person writes with their own hand, on the page or in the panel: never Claude. What is given
 * takes the place of what is there, at once: no change is told in it, no reason is asked, and nobody but
 * them is needed. One line of the history keeps what it said (`was`), so that each can be put back.
 *
 *   byHand(home, { do, … })   one of the works below, by its name; `edit` when it says none
 *   edit     { kind, id, fields, was }   the words of a decision, an area, an element, a contract, the context
 *   add      { type, about, fields }     a decision nobody asked Claude for
 *   retire   { id, why }                 a decision no longer holds; the reason may be left out
 *   revive   { id }                      it holds again
 *   restore  { line, at, was }           what a line of the history changed goes back as it was
 *
 * Each gives { text, id?, now? }. `was`: what those fields said when they were opened. If one says something
 * else by now nothing is written, and `now` gives back what it says.
 * HAND: what can be rewritten of each kind. What a thing is about, where it was born, who a contract
 * goes from and to are not words: another answer there is another thing.
 */
const { KIND } = require('./schema');
const { oneLine, ordered, problems, isEmpty, isRecord, ID } = require('./rules');
const files = require('./files');
const { TARGET, WORDS, change, check, checkRefs, decisionOf, putDecision, saying, same, today, refuse, quoted, lostMessages, idsOf, runningOf } = require('./ops');
const { asShown, slug } = require('../hooks/lib/common');

const HAND = {
  decision: WORDS,
  area: ['name', 'words', 'elements'],
  element: ['name', 'words', 'kind', 'group', 'state', 'made_with', 'to_choose', 'where', 'tests', 'unknowns', 'ask'],
  contract: ['title', 'words', 'messages'],
  context: ['size', 'size_why', 'difficulty', 'pace', 'answers'],
};
const LISTS = { decision: (d) => d.decisions.decisions, area: (d) => d.decisions.areas, element: (d) => d.architecture.elements, contract: (d) => d.contracts.contracts };
/** What may not be emptied: the fields a new one needs, and the conclusions of a context card. */
const isNeeded = (kind, name) => Boolean(KIND[kind][name].need) || (kind === 'context' && ['size', 'difficulty', 'pace'].includes(name));

// ---------------------------------------------------------------- telling two values apart

/** One value as it is compared: the page and the panel show it with its spaces in order, and no `false`. */
const plainValue = (kind, name, value) => (isEmpty(value) || value === false ? '' : JSON.stringify(ordered({ [name]: KIND[kind][name] }, { [name]: value })[name]).replace(/(?:\\[nrt]|\s)+/g, ' '));
/** Its breaks of line count too: a choice put in a list is another text. */
const isRewritten = (kind, name, a, b) => plainValue(kind, name, a) !== plainValue(kind, name, b) || (typeof b === 'string' && b.replace(/\r\n?/g, '\n').trim() !== String(a || '').trim());

const keyOf = (x) => x.title || x.name || x.id || x.what || '';
/** One item of a list in a line: its name, then what it says. */
const itemText = (x) => (isRecord(x) ? [keyOf(x), ...Object.entries(x).filter(([k, v]) => v !== keyOf(x) && !['id', 'source'].includes(k) && !isEmpty(v)).map(([, v]) => (Array.isArray(v) ? v.map(keyOf).join(', ') : typeof v === 'string' ? v : JSON.stringify(v)))].join(': ') : String(x));
/** Those fields as text for the history, each after its name; of a long list only what is not in the `other` one. */
function told(kind, item, names, other) {
  if (kind === 'decision') return saying(item, names);
  return names.map((f) => {
    const v = item[f];
    const others = Array.isArray(other[f]) ? other[f].map((x) => JSON.stringify(x)) : [];
    const value = Array.isArray(v) ? v.filter((x) => !others.includes(JSON.stringify(x))).map((x) => `- ${itemText(x).replace(/\s*\n\s*/g, ' ')}`).join('\n') : String(v ?? (KIND[kind][f].type === 'bool' ? false : ''));
    return `${f}:${/\n|^- /.test(value) ? '\n' : ' '}${value}`;
  }).join('\n');
}

const wasOf = (item, names) => Object.fromEntries(names.map((f) => [f, item[f] === undefined ? null : item[f]]));

// ---------------------------------------------------------------- rewriting

const missing = (kind, id) => refuse(`There is no ${kind} «${asShown(id || '', 80)}».`);
const itemOf = (data, kind, id) => (kind === 'context' ? data.context : kind === 'decision' ? decisionOf(data, id) : LISTS[kind](data).find((x) => x.id === id)) || missing(kind, id);

/** A message called another way is called so by the paths that travel on it too; one taken out may not be travelled on. */
function followNames(data, old, whole) {
  const [before, after] = [old, whole].map((c) => (c.messages || []).map((m) => m.name));
  const lost = () => data.contracts.paths.flatMap((p) => lostMessages(data, p).map((text) => `${p.id}: ${text.split('; it has')[0]}`));
  const already = lost();
  const renamed = before.length === after.length ? new Map(before.map((name, i) => [name, after[i]]).filter(([a, b]) => a !== b && !after.includes(a) && !before.includes(b))) : new Map();
  const walk = (steps) => (steps || []).forEach((s) => { if (s.contract === old.id && renamed.has(s.message)) s.message = renamed.get(s.message); walk(s.steps); });
  data.contracts.paths.forEach((p) => walk(p.steps));
  LISTS.contract(data).splice(LISTS.contract(data).indexOf(old), 1, whole);
  const now = lost().filter((text) => !already.includes(text));
  if (now.length) refuse([`Not saved: contract ${old.id}. These paths travel on a message that would go:`, ...now]);
}

/** The thing with the new words, in the place of the old one. */
function put(data, kind, old, whole) {
  if (kind === 'context') data.context = whole;
  else if (kind === 'contract') followNames(data, old, whole);
  else LISTS[kind](data).splice(LISTS[kind](data).indexOf(old), 1, whole);
}

/** What is given and was not there: an old item with a hole in it does not stop the others. */
const fresh = (old, value) => (Array.isArray(value) && Array.isArray(old) ? value.filter((x) => !old.some((o) => JSON.stringify(o) === JSON.stringify(x))) : value);

/** The work of `edit` and of `restore`, inside one write: { text, log?, now? }. */
function rewrite(data, { kind, id, fields, was }, entry) {
  const old = itemOf(data, kind, id);
  const spec = KIND[kind];
  const given = Object.fromEntries(Object.entries(oneLine(spec, fields)).map(([f, v]) => [f, typeof v === 'string' ? v.trim() : v ?? ''])); // only spaces is empty
  const moved = Object.keys(given).filter((f) => isRecord(was) && f in was && plainValue(kind, f, was[f]) !== plainValue(kind, f, old[f]) && isRewritten(kind, f, old[f], given[f]));
  if (moved.length) return { text: `Not saved: ${moved.join(', ')} changed meanwhile.`, now: wasOf(old, moved) };
  const names = Object.keys(given).filter((f) => isRewritten(kind, f, old[f], given[f]));
  if (!names.length) return { text: 'Nothing to save: it already says so.' };
  const whole = { ...old, ...Object.fromEntries(names.map((f) => [f, given[f]])) };
  names.filter((f) => isEmpty(whole[f])).forEach((f) => { delete whole[f]; });
  const empty = names.filter((f) => isNeeded(kind, f) && isEmpty(whole[f]));
  if (empty.length) refuse(`Not saved: ${quoted(empty)} cannot be left empty.`);
  const news = Object.fromEntries(names.map((f) => [f, fresh(old[f], given[f])]));
  check(kind, spec, news, whole, false);
  checkRefs(kind, spec, news, data, id);
  const log = { ...entry, hand: true, before: told(kind, old, names, whole), choice: told(kind, whole, names, old), was: wasOf(old, names) };
  const text = `Rewritten: ${kind}${kind === 'context' ? '' : ` ${id}`} (${names.join(', ')}).`;
  if (kind !== 'decision') {
    put(data, kind, old, whole);
    return { text, log: [{ ...log, kind, id: kind === 'context' ? kind : id, by: 'user' }] };
  }
  // a choice they rewrote is theirs from now on: Claude does not change it again by itself
  const isTheirs = names.includes('choice') && !same(old.choice, whole.choice);
  if (isTheirs) whole.date = today();
  if (isTheirs || (whole.hard && whole.by === 'claude')) whole.by = 'user';
  return putDecision(data, old, whole, text, log);
}

function edit(home, { kind = 'decision', id, fields, was }) {
  if (!Object.hasOwn(HAND, kind)) refuse(`Not saved: «${asShown(kind, 40)}» is not rewritten by hand. What is: ${Object.keys(HAND).join(', ')}.`);
  if (!isRecord(fields) || !Object.keys(fields).length) refuse('Not saved: nothing was given to rewrite.');
  const odd = Object.keys(fields).filter((f) => !HAND[kind].includes(f));
  if (odd.length) refuse(`Not saved: ${quoted(odd)} cannot be rewritten by hand. What can: ${HAND[kind].join(', ')}.`);
  return write(home, (data) => rewrite(data, { kind, id, fields, was }, { what: 'edited' }));
}

// ---------------------------------------------------------------- a decision that comes, goes, comes back

/** What a new one cannot do without: the rest may be written later, by them or by Claude (store/missing.js says it). */
const TO_ADD = ['title', 'short'];

function add(home, { type, about, fields }) {
  if (!isRecord(fields)) refuse('Not saved: nothing was given to write.');
  const odd = Object.keys(fields).filter((f) => !WORDS.includes(f));
  if (odd.length) refuse(`Not saved: ${quoted(odd)} is not written by hand.`);
  return write(home, (data) => {
    const given = Object.fromEntries(Object.entries(ordered(KIND.decision, oneLine(KIND.decision, fields))).filter(([, v]) => !isEmpty(v)));
    const empty = TO_ADD.filter((f) => isEmpty(given[f]));
    if (empty.length) refuse(`Not saved: ${quoted(empty)} cannot be left empty.`);
    const wrong = problems(KIND.decision, given, { outside: true });
    if (wrong.length) refuse(['Not saved.', ...wrong]);
    const target = Object.hasOwn(TARGET, type || '') ? TARGET[type] : refuse('Not saved: say what the decision is about.');
    if (!idsOf[target](data).includes(about)) refuse(`Not saved: there is no ${target} «${asShown(about || '', 80)}».`);
    const name = slug(given.title).slice(0, 60).replace(/-+$/, '');
    const first = ID.test(name) ? name : 'decision';
    let id = first;
    for (let n = 2; idsOf.decision(data).includes(id); n += 1) id = `${first}-${n}`;
    const running = runningOf(data);
    const whole = { id, type, about, ...given, choice: given.choice || given.short, hard: given.hard === true, by: 'user', date: today(), ...(running.length === 1 && { stage: running[0].id }) };
    return { ...putDecision(data, null, whole, `Added: decision ${id}.`, { what: 'added', hand: true, choice: whole.choice, why: whole.why, stage: whole.stage }), id };
  });
}

const entryOf = (d, what, more) => ({ what, hand: true, id: d.id, choice: d.choice, by: 'user', hard: d.hard, ...more });

function retire(home, { id, why = '' }) {
  return write(home, (data) => {
    const d = itemOf(data, 'decision', id);
    if (d.retired) return { text: 'Nothing to save: it already no longer holds.' };
    const running = runningOf(data);
    const reason = String(why).trim();
    d.retired = { ...(running.length === 1 && { stage: running[0].id }), date: today(), ...(reason && { why: reason }) };
    return { text: `Retired: ${id}.`, log: [entryOf(d, 'retired', reason && { why: reason })] };
  });
}

const revived = (d) => { delete d.retired; return { text: `It holds again: ${d.id}.`, log: [entryOf(d, 'restored')] }; };
function revive(home, { id }) {
  return write(home, (data) => {
    const d = itemOf(data, 'decision', id);
    return d.retired ? revived(d) : { text: 'Nothing to save: it holds already.' };
  });
}

/** A change of the choice that is taken back was no change: the last one told in the decision goes with it. */
function forget(data, entry) {
  const d = decisionOf(data, entry.id);
  const last = d && (d.changes || []).slice(-1)[0];
  if (entry.what !== 'changed' || !last || last.before !== entry.before) return;
  d.changes = d.changes.slice(0, -1);
  if (!d.changes.length) delete d.changes;
}

function restore(home, { line, at, was }) {
  const entry = files.readLog(home.dir)[line];
  if (!entry || entry.at !== at || !isRecord(entry.was)) refuse('Not put back: the history changed meanwhile. Look at it again.');
  const kind = entry.kind || 'decision';
  const fields = Object.fromEntries(Object.entries(entry.was).filter(([f]) => Object.hasOwn(HAND, kind) && HAND[kind].includes(f)));
  if (!Object.keys(fields).length) refuse('Not put back: this line does not say what was there.');
  return write(home, (data) => {
    const out = rewrite(data, { kind, id: entry.id, fields, was }, { what: 'restored' });
    if (out.log) forget(data, entry);
    return out;
  });
}

// ---------------------------------------------------------------- all of them

function write(home, work) {
  const { results } = change(home, (data) => [work(data)]);
  const [{ text, id, now }] = results;
  return { text, ...(id && { id }), ...(now && { now }) };
}

const WORK = { edit, add, retire, revive, restore };
function byHand(home, input) {
  const { do: name = 'edit', ...given } = isRecord(input) ? input : {};
  if (!Object.hasOwn(WORK, name)) refuse(`Nothing is called «${asShown(name, 40)}». By hand: ${Object.keys(WORK).join(', ')}.`);
  return WORK[name](home, given);
}

module.exports = { byHand, HAND, LISTS, TO_ADD, isNeeded };
