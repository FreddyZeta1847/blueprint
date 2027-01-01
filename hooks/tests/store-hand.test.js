/*
 * Tests of what else the person does by hand (store/hand.js): an area, an element, a contract and the
 * context rewritten; a decision added, retired, put back in force; a line of the history put back; and
 * what rests on a thing (store/impact.js). A decision rewritten: store-edit.test.js.
 *
 * Run: node --test hooks/tests/store-hand.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { cleanup } = require('./helpers');
const { makeStore, refused, saveNew, AREA, DECISION } = require('./store.helpers');
const { save } = require('../../store/ops');
const { byHand, HAND } = require('../../store/hand');
const { impactOf, impacts } = require('../../store/impact');
const { panelData } = require('../../store/panel');
const { problems } = require('../../store/rules');
const { HISTORY, KIND } = require('../../store/schema');
const files = require('../../store/files');

test.after(cleanup);

const id = DECISION.id;
const MESSAGE = { name: 'list', when: 'The page opens', channel: 'HTTP', fields: [{ name: 'copies', example: 3, words: 'How many' }] };

/** The library, with two elements, what they tell each other, a path on it and two decisions. */
function library() {
  const s = makeStore();
  const { home } = s;
  save(home, 'group', { id: 'site', name: 'The site' });
  save(home, 'element', { id: 'page', name: 'Page', group: 'site', kind: 'ours', words: 'What the reader sees.', where: ['src/page/'], unknowns: ['how many books'] });
  save(home, 'element', { id: 'server', name: 'Server', group: 'site', kind: 'ours', words: 'It gives the books.' });
  save(home, 'contract', { id: 'books', title: 'The list', from: 'server', to: 'page', words: 'The books.', messages: [MESSAGE, { name: 'search', when: 'They search' }] });
  save(home, 'path', { id: 'open', name: 'Opening', steps: [{ kind: 'message', contract: 'books', message: 'list' }] });
  save(home, 'area', AREA);
  save(home, 'decision', { ...DECISION, stage: 'rules' });
  saveNew(home, { ...DECISION, id: 'reminder', title: 'Reminder', question: 'Is there a reminder?', choice: 'By mail', short: 'A mail the day before.', depends_on: [id], by: 'user' });
  const all = { element: (d) => d.architecture.elements, contract: (d) => d.contracts.contracts, area: (d) => d.decisions.areas, decision: (d) => d.decisions.decisions };
  return { ...s, one: (kind, name) => all[kind](s.load()).find((x) => x.id === name), log: () => files.readLog(home.dir), last: () => files.readLog(home.dir).at(-1) };
}
/** The last line of the history put back, as the page asks for it. */
const undo = ({ home, log }, line = log().length - 1, more = {}) => byHand(home, { do: 'restore', line, at: log()[line].at, ...more });

test('an element, an area and the context are rewritten where they are; the history says what they said', () => {
  const { home, one, last, load } = library();
  byHand(home, { kind: 'element', id: 'page', fields: { words: 'All the books.', where: ['src/a/', 'src/b/'], unknowns: [] }, was: { words: 'What the reader sees.' } });
  assert.deepEqual([one('element', 'page').words, one('element', 'page').where, one('element', 'page').unknowns], ['All the books.', ['src/a/', 'src/b/'], undefined]);
  assert.deepEqual([last().what, last().kind, last().id, last().hand, last().by], ['edited', 'element', 'page', true, 'user']);
  assert.deepEqual(last().was, { words: 'What the reader sees.', where: ['src/page/'], unknowns: ['how many books'] });
  assert.deepEqual(problems(HISTORY, last()), []);
  byHand(home, { kind: 'area', id: 'loans', fields: { name: 'Lending', elements: ['page'] } });
  assert.deepEqual([one('area', 'loans').name, one('area', 'loans').elements], ['Lending', ['page']]);
  const answers = load().context.answers.map((a) => (a.id === 'goal' ? { ...a, text: 'Lend more books' } : a));
  byHand(home, { kind: 'context', fields: { size: 'small', answers } });
  assert.deepEqual([load().context.size, load().context.answers.find((a) => a.id === 'goal').text, last().id], ['small', 'Lend more books', 'context']);
  assert.equal(last().before.split('\n').filter((l) => l.startsWith('- ')).length, 1, 'of the answers only the one that changed is told');
});

test('refused, and nothing is written: another kind, a field that is no word, an id that is not there, an empty name', () => {
  const { home, log } = library();
  const lines = log().length;
  const no = (input) => refused(() => byHand(home, input));
  assert.match(no({ kind: 'path', id: 'open', fields: { name: 'x' } }), /not rewritten by hand/);
  assert.match(no({ kind: 'contract', id: 'books', fields: { from: 'page' } }), /cannot be rewritten by hand/);
  assert.match(no({ kind: 'element', id: 'nothing', fields: { words: 'x' } }), /no element «nothing»/);
  assert.match(no({ kind: 'element', id: 'page', fields: { name: ' ' } }), /cannot be left empty/);
  assert.match(no({ kind: 'element', id: 'page', fields: { group: 'nowhere' } }), /nowhere/);
  assert.match(no({ kind: 'area', id: 'loans', fields: { elements: ['nowhere'] } }), /nowhere/);
  assert.match(no({ kind: 'context', fields: { size: '' } }), /cannot be left empty/);
  assert.match(no({ do: 'burn' }), /Nothing is called «burn»/);
  assert.match(no({ kind: 'constructor', fields: { a: 1 } }), /not rewritten by hand/);
  assert.equal(log().length, lines);
  for (const [kind, names] of Object.entries(HAND)) assert.ok(names.every((f) => KIND[kind][f]), kind);
});

test('a message called another way is called so by its paths too; one a path travels on is not taken out', () => {
  const { home, one, load } = library();
  const renamed = one('contract', 'books').messages.map((m) => (m.name === 'list' ? { ...m, name: 'all-books' } : m));
  byHand(home, { kind: 'contract', id: 'books', fields: { messages: renamed } });
  assert.equal(load().contracts.paths[0].steps[0].message, 'all-books');
  assert.equal(one('contract', 'books').messages[0].fields[0].example, 3, 'what was a number stays one');
  assert.match(refused(() => byHand(home, { kind: 'contract', id: 'books', fields: { messages: [renamed[1]] } })), /travel on a message that would go/);
  byHand(home, { kind: 'contract', id: 'books', fields: { messages: [renamed[0]] } });
  assert.equal(one('contract', 'books').messages.length, 1);
});

test('a decision added by hand: a title and a sentence are enough, it is theirs, and its name is free', () => {
  const { home, one, last } = library();
  const add = (fields, about = 'loans') => byHand(home, { do: 'add', type: 'behaviour', about, fields });
  assert.equal(add({ title: 'Città e prestiti', short: 'Only who lives here.' }).id, 'citta-e-prestiti');
  const d = one('decision', 'citta-e-prestiti');
  assert.deepEqual([d.by, d.choice, d.hard, d.about, d.type], ['user', 'Only who lives here.', false, 'loans', 'behaviour']);
  assert.deepEqual([last().what, last().hand], ['added', true]);
  assert.equal(add({ title: 'Città e prestiti', short: 'Again.' }).id, 'citta-e-prestiti-2');
  assert.equal(add({ title: '???', short: 'A name with no letters.' }).id, 'decision');
  assert.match(refused(() => add({ title: 'Only a title' })), /short cannot be left empty/);
  assert.match(refused(() => add({ title: 'x'.repeat(200), short: 'x' })), /at most/);
  assert.match(refused(() => add({ title: 'x', short: 'x' }, 'nowhere')), /no area «nowhere»/);
  assert.match(refused(() => add({ title: 'x', short: 'x', by: 'claude' })), /not written by hand/);
  assert.match(refused(() => byHand(home, { do: 'add', type: 'toString', about: 'loans', fields: { title: 'x', short: 'x' } })), /what the decision is about/);
});

test('a decision no longer holds, with no reason asked, and holds again', () => {
  const { home, one, last } = library();
  byHand(home, { do: 'retire', id });
  assert.ok(one('decision', id).retired.date);
  assert.equal(one('decision', id).retired.why, undefined);
  assert.deepEqual([last().what, last().hand], ['retired', true]);
  assert.match(byHand(home, { do: 'retire', id }).text, /already no longer holds/);
  byHand(home, { do: 'revive', id });
  assert.equal(one('decision', id).retired, undefined);
  assert.deepEqual([last().what, last().was], ['restored', undefined]);
  byHand(home, { do: 'retire', id, why: 'no books' });
  assert.equal(one('decision', id).retired.why, 'no books');
});

test('a line of the history put back: what was corrected by hand, and by Claude', () => {
  const s = library();
  const { home, one, last, log } = s;
  const before = one('decision', 'reminder');
  byHand(home, { id: 'reminder', fields: { short: 'Never.', facts: 'ten a day' } });
  undo(s);
  assert.deepEqual(one('decision', 'reminder'), before, 'a field that was not there goes');
  assert.equal(last().what, 'restored');
  undo(s); // putting back can be taken back too
  assert.equal(one('decision', 'reminder').facts, 'ten a day');
  // Claude changed the choice: put back, it is no longer told as a change
  save(home, 'change', { id, choice: 'A month', because: 'too short', by: 'user' });
  assert.equal(one('decision', id).changes.length, 1);
  undo(s);
  assert.deepEqual([one('decision', id).choice, one('decision', id).why, one('decision', id).changes, one('decision', id).by], [DECISION.choice, DECISION.why, undefined, 'user']);
  byHand(home, { kind: 'element', id: 'page', fields: { words: 'x' } });
  undo(s);
  assert.equal(one('element', 'page').words, 'What the reader sees.');
  // the line must be the one that was seen, and say what was there
  const added = log().findIndex((e) => e.what === 'added');
  assert.match(refused(() => undo(s, added)), /history changed meanwhile/);
  assert.match(refused(() => byHand(home, { do: 'restore', line: log().length - 1, at: '2020-01-01T00:00:00Z' })), /history changed meanwhile/);
  assert.match(refused(() => byHand(home, { do: 'restore', line: '__proto__', at: 'x' })), /history changed meanwhile/);
});

test('put back after somebody rewrote it again: nothing is written unless the person saw what it says now', () => {
  const s = library();
  const { home, one, log } = s;
  byHand(home, { id: 'reminder', fields: { short: 'One.' } });
  const line = log().length - 1;
  save(home, 'decision', { id: 'reminder', short: 'Two.', by: 'user' });
  assert.deepEqual(undo(s, line, { was: { short: 'One.' } }).now, { short: 'Two.' });
  assert.equal(one('decision', 'reminder').short, 'Two.');
  undo(s, line, { was: { short: 'Two.' } });
  assert.equal(one('decision', 'reminder').short, 'A mail the day before.');
});

test('what rests on a thing: decisions, stages not finished, contracts and paths; what is retired does not', () => {
  const { home, load, dir } = library();
  const on = (kind, name) => impactOf(load(), kind, name).map((x) => `${x.kind} ${x.id}`);
  assert.deepEqual(on('decision', id), ['decision reminder']);
  const data = load();
  data.plans.site = { decisions: ['reminder'] };
  assert.deepEqual(impactOf(data, 'decision', 'reminder'), [{ kind: 'stage', id: 'site' }]);
  assert.ok(impactOf(data, 'area', 'loans').some((x) => x.kind === 'stage'), 'by the decisions about it');
  data.plan.stages.find((x) => x.id === 'site').status = 'done';
  assert.deepEqual(impactOf(data, 'decision', 'reminder'), []);
  assert.deepEqual([on('contract', 'books'), on('element', 'page'), on('area', 'loans')], [['path open'], ['contract books'], [`decision ${id}`, 'decision reminder']]);
  assert.deepEqual(on('context', undefined), []);
  assert.deepEqual(panelData(dir).impact, { [id]: ['Reminder'] });
  byHand(home, { do: 'retire', id: 'reminder' });
  assert.deepEqual(on('decision', id), []);
  assert.equal(impacts(load())[`decision/${id}`], undefined);
});
