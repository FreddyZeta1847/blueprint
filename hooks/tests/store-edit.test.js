/*
 * Tests of a decision corrected by the person's own hand (`edit` in store/ops.js, `edit` of
 * store/cli.js): the words take the place of the ones there, with no change told in the decision and
 * one line in the history; what is refused; what happens when somebody rewrote it meanwhile.
 *
 * Run: node --test hooks/tests/store-edit.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { cleanup, read } = require('./helpers');
const { makeStore, makeOld, refused, at, AREA, DECISION } = require('./store.helpers');
const { save } = require('../../store/ops');
const { byHand: edit, HAND } = require('../../store/hand');
const { problems } = require('../../store/rules');
const { HISTORY, KIND } = require('../../store/schema');
const files = require('../../store/files');

test.after(cleanup);

const REJECTED = [{ what: 'Two weeks', why: 'too short' }];
const id = DECISION.id;

/** The library with one decision of Claude's, taken in «The rules» some time ago. */
function withDecision(more = {}) {
  const s = makeStore();
  save(s.home, 'area', AREA);
  save(s.home, 'decision', { ...DECISION, rejected: REJECTED, stage: 'rules', date: '2026-01-03', ...more });
  return { ...s, one: () => s.load().decisions.decisions[0], log: () => files.readLog(s.home.dir) };
}

test('the new words take the place of the old ones: no change is told, the history has one line', () => {
  const { home, one, log } = withDecision();
  const before = one();
  const lines = log().length;
  edit(home, { id, fields: { short: 'A loan lasts a month.' } });
  assert.deepEqual(one(), { ...before, short: 'A loan lasts a month.' }, 'only that field');
  assert.equal(one().changes, undefined);
  assert.equal(log().length, lines + 1);
  const last = log().at(-1);
  assert.deepEqual([last.what, last.id, last.by, last.before, last.choice], ['edited', id, 'claude', 'short: A loan lasts three weeks.', 'short: A loan lasts a month.']);
  assert.deepEqual(problems(HISTORY, last), []);
});

test('the copy in the stage it was taken in says the same', () => {
  const { dir, home } = withDecision();
  edit(home, { id, fields: { choice: 'A month' } });
  const stage = fs.readdirSync(at(dir, 'stages')).find((n) => n.endsWith('rules'));
  assert.equal(JSON.parse(read(at(dir, `stages/${stage}/behaviour.json`))).decisions[0].choice, 'A month');
});

test('a choice they rewrite is theirs from today; other words leave who decided as it was', () => {
  const { home, one } = withDecision();
  edit(home, { id, fields: { why: 'Readers know it.', title: 'Loans' } });
  assert.deepEqual([one().by, one().date], ['claude', '2026-01-03']);
  edit(home, { id, fields: { choice: '- Three weeks' } });
  assert.equal(one().by, 'claude', 'the same words, put in a list');
  edit(home, { id, fields: { choice: 'A month' } });
  assert.equal(one().by, 'user');
  assert.notEqual(one().date, '2026-01-03');
});

test('hard to change, said by hand: it is theirs, and Claude does not change it alone any more', () => {
  const { home, one } = withDecision();
  edit(home, { id, fields: { hard: true } });
  assert.deepEqual([one().hard, one().by], [true, 'user']);
  assert.match(refused(() => save(home, 'change', { id, choice: 'A month', because: 'x', by: 'claude' })), /hard to change and decided by Claude/);
});

test('a field left empty goes away; lists and lines of text are kept as written', () => {
  const { home, one } = withDecision({ facts: 'ten loans a day' });
  edit(home, { id, fields: { facts: '', rejected: [{ what: 'A month', why: 'books come back late' }, { what: 'Two weeks' }], choice: '- Three weeks\n- One more on request' } });
  assert.equal(Object.hasOwn(one(), 'facts'), false);
  assert.deepEqual(one().rejected, [{ what: 'A month', why: 'books come back late' }, { what: 'Two weeks' }]);
  assert.equal(one().choice, '- Three weeks\n- One more on request');
});

test('the same words again write nothing', () => {
  const { dir, home, log } = withDecision();
  const [was, lines] = [read(at(dir, 'project/behaviour.json')), log().length];
  assert.match(edit(home, { id, fields: { title: ` ${DECISION.title} `, important: false } }).text, /already says so/);
  assert.deepEqual([read(at(dir, 'project/behaviour.json')), log().length], [was, lines]);
});

test('refused, and nothing is written: too long, empty, not theirs to rewrite, not there', () => {
  const { dir, home } = withDecision();
  const was = read(at(dir, 'project/behaviour.json'));
  const no = (input) => refused(() => edit(home, input));
  assert.match(no({ id, fields: { title: 'x'.repeat(KIND.decision.title.max + 1) } }), /title/);
  assert.match(no({ id, fields: { choice: '  ' } }), /choice/);
  assert.match(no({ id, fields: { by: 'user' } }), /by cannot be rewritten by hand/);
  assert.match(no({ id, fields: { changes: [] } }), /cannot be rewritten by hand/);
  assert.match(no({ id: 'nothing', fields: { title: 'x' } }), /no decision «nothing»/);
  for (const odd of [null, {}, { id }, { id, fields: {} }, { id, fields: [] }]) assert.match(no(odd), /nothing was given/);
  assert.equal(read(at(dir, 'project/behaviour.json')), was);
  assert.ok(HAND.decision.every((f) => KIND.decision[f]));
});

test('rewritten by somebody else meanwhile: nothing is written and what it says now comes back; asked again, the person\'s stays', () => {
  const { home, one } = withDecision();
  const mine = { id, fields: { short: 'Mine.' } };
  save(home, 'decision', { id, short: 'Of Claude.' });
  const { now } = edit(home, { ...mine, was: { short: DECISION.short } });
  assert.deepEqual(now, { short: 'Of Claude.' });
  assert.equal(one().short, 'Of Claude.');
  assert.equal(edit(home, { ...mine, was: now }).now, undefined);
  assert.equal(one().short, 'Mine.');
  // another field that changed is no reason to stop
  save(home, 'decision', { id, title: 'Loans' });
  assert.equal(edit(home, { id, fields: { short: 'Mine again.' }, was: { short: 'Mine.' } }).now, undefined);
  assert.deepEqual([one().title, one().short], ['Loans', 'Mine again.']);
});

test('from the panel: one line of JSON, and a project in Markdown is refused', () => {
  const { dir, one } = withDecision();
  const run = (project, input) => JSON.parse(spawnSync(process.execPath, [path.join(__dirname, '..', '..', 'store', 'cli.js'), 'edit', '--project', project], { encoding: 'utf8', input: JSON.stringify(input) }).stdout);
  assert.equal(run(dir, { id, fields: { title: 'Loans' }, was: { title: DECISION.title } }).ok, true);
  assert.equal(one().title, 'Loans');
  assert.deepEqual(run(dir, { id, fields: { title: 'Mine' }, was: { title: 'x' } }).now, { title: 'Loans' });
  assert.equal(run(dir, { id, fields: { by: 'user' } }).ok, false);
  assert.equal(run(makeOld().dir, { id, fields: { title: 'x' } }).ok, false);
});
