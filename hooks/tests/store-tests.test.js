/*
 * Tests of what binds a letter of the plan to its own tests (store/letters.js and the rules of
 * store/ops.js): a command of its own or a reason why not, its counts before the test phase is left,
 * the letter of every problem found, and the commit each was finished or reviewed at.
 *
 * Run: node --test hooks/tests/store-tests.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { cleanup, write } = require('./helpers');
const { makeStore, refused, at, PLAN } = require('./store.helpers');
const { save, move, tick } = require('../../store/ops');
const { read } = require('../../store/read');
const { panelData } = require('../../store/panel');
const { convert } = require('../../store/convert');
const { groupOf } = require('../../store/letters');
const { readPlain, writePlain } = require('../../store/plan-text');

test.after(cleanup);

function planned(text = PLAN) {
  const s = makeStore();
  save(s.home, 'plan', { stage: 'site', text });
  move(s.home, { stage: 'site', to: 'open' });
  move(s.home, { to: 'plan' });
  return s;
}

/** Every sub-task done, in the test phase. */
function testing(text) {
  const s = planned(text);
  move(s.home, { to: 'build' });
  tick(s.home, { steps: ['A', 'B'] });
  move(s.home, { to: 'test' });
  return s;
}
const count = (letter, passed = 3, total = 3) => ({ letter, passed, total });

test('the build does not start while a letter has neither a test of its own nor a reason', () => {
  const { home } = planned(PLAN.replace('- Test (node --test b.test.js): a book is read\n', '- Test: we look at it\n'));
  assert.match(refused(() => move(home, { to: 'build' })), /B has no test of its own/);
  save(home, 'plan', { stage: 'site', letters: [{ id: 'B', no_tests: 'It is a drawing: looked at with the user.' }] });
  move(home, { to: 'build' });
});

test('two letters never have the same command, nor one that of every test; the old pairs stay', () => {
  const { home, dir, load } = makeStore();
  const said = refused(() => save(home, 'plan', { stage: 'site', text: PLAN.replace('b.test.js', 'a.test.js') }));
  assert.match(said, /«node --test a\.test\.js» is the command of A and B/);
  assert.match(refused(() => save(home, 'plan', { stage: 'site', text: PLAN.replace('Two pages', '- All tests (rtk node  --test b.test.js)\nTwo pages') })), /is the command of B and the whole plan/);
  save(home, 'plan', { stage: 'site', text: PLAN });
  const file = at(dir, 'stages/02-the-site/plan.json');
  write(file, fs.readFileSync(file, 'utf8').replace('b.test.js', 'a.test.js'));
  save(home, 'plan', { stage: 'site', letters: [{ id: 'A', words: 'Every book.' }] });
  assert.equal(load().plans.site.letters[0].words, 'Every book.');
});

test('a test and a reason take each other\'s place, and are never both there', () => {
  const { home, load } = planned();
  const b = () => load().plans.site.letters[1];
  save(home, 'plan', { stage: 'site', text: '## Server\n### B. The books\n- No tests: it is looked at\n' });
  assert.deepEqual([b().tests, b().no_tests], [undefined, 'it is looked at']);
  save(home, 'plan', { stage: 'site', text: '## Server\n### B. The books\n- Test (node --test c.test.js): read\n' });
  assert.deepEqual([b().tests[0].run, b().no_tests], ['node --test c.test.js', undefined]);
  assert.match(refused(() => save(home, 'plan', { stage: 'site', letters: [{ id: 'B', no_tests: 'x', tests: [{ run: 'y' }] }] })), /keep one/);
});

test('the reason and the command for everything are in the text, both ways', () => {
  for (const [lang, all, none] of [['en', 'All tests', 'No tests'], ['it', 'Tutti i test', 'Senza test']]) {
    const text = `Words.\n\n- ${all} (npm test)\n\n### A. One\n- ${none}: looked at\n`;
    const plan = readPlain(text);
    assert.deepEqual([plan.words, plan.test_all, plan.letters[0].no_tests], ['Words.', 'npm test', 'looked at'], lang);
    assert.equal(writePlain(plan, { lang }).trim(), text.trim());
  }
});

test('the test phase is not left while a letter with tests has no counts', () => {
  const { home, dir } = testing();
  const said = refused(() => move(home, { to: 'review' }));
  assert.match(said, /- A: «node --test a\.test\.js»\n- B: «node --test b\.test\.js»\n[^]*look at what each does first/);
  assert.match(refused(() => move(home, { to: 'done', outcome: 'It opens.' })), /were not run/);
  save(home, 'tests', count('A'));
  // the panel writes them too, and the session of a part in a file of its own
  write(at(dir, 'stages/02-the-site/tests--server.json'), JSON.stringify({ v: 1, groups: { 'B. The books': { passed: 1, total: 2, failed: ['reads'], source: 'seen', at: new Date().toISOString() } } }));
  assert.match(refused(() => move(home, { to: 'review' })), /tests that fail in B \(1\/2: reads\)[^]*ok: true/);
  assert.match(move(home, { to: 'review', ok: true }).text, /Look first: tests that fail in B\./, 'the user may go on with them');
});

/** Every letter green, in the review phase. */
function reviewing() {
  const s = testing();
  save(s.home, 'tests', [count('A'), count('B')]);
  move(s.home, { to: 'review' });
  return { ...s, review: (findings, more) => save(s.home, 'review', { stage: 'site', tools: ['one'], findings, ...more }) };
}
const FOUND = { id: 'f1', letter: 'A', tool: 'one', severity: 'low', text: 'it breaks', status: 'sent' };

test('the review is not left before it is written, nor with a problem half fixed, nor with a serious one', () => {
  const { home, review } = reviewing();
  assert.match(refused(() => move(home, { to: 'first_use' })), /no review of «The site»[^]*also when it finds nothing/);
  review([FOUND]);
  assert.match(refused(() => move(home, { to: 'first_use' })), /still being fixed: f1/);
  review([{ id: 'f1', status: 'open', severity: 'high' }]);
  assert.match(refused(() => move(home, { to: 'first_use' })), /serious problems not fixed: f1[^]*ok: true/);
  move(home, { to: 'first_use', ok: true });
});

test('a letter added while reviewing is tested before the review is left', () => {
  const { home, review } = reviewing();
  review([]);
  const added = (tests) => save(home, 'plan', { stage: 'site', text: `## Server\n### C. The search\n${tests}\n#### C1. Find\n- [x] C1.1 By title\n` });
  added('- Test: looked at');
  assert.match(refused(() => move(home, { to: 'first_use' })), /C has no test of its own/);
  added('- Test (node --test c.test.js): a title is found');
  assert.match(refused(() => move(home, { to: 'first_use' })), /- C: «node --test c\.test\.js»/);
  save(home, 'tests', count('C'));
  move(home, { to: 'first_use' });
});

test('a serious problem still open goes in the new round too: it is not lost with the old one', () => {
  const { home, review } = reviewing();
  const serious = { ...FOUND, severity: 'high', status: 'open' };
  review([serious]);
  assert.match(refused(() => review([], { new_round: true })), /serious[^]*f1/);
  assert.match(refused(() => review([{ ...FOUND, text: 'a typo' }], { new_round: true })), /serious[^]*f1/, 'another problem with its id is not it');
  review([serious], { new_round: true });
  assert.match(refused(() => move(home, { to: 'first_use' })), /serious problems not fixed: f1/);
});

test('a new round says first what became of the problems being fixed', () => {
  const { review, load } = reviewing();
  review([FOUND]);
  assert.match(refused(() => review([], { new_round: true })), /still being fixed: f1/);
  review([{ id: 'f1', status: 'fixed', fix: 'a check' }]);
  review([], { new_round: true });
  assert.equal(load().reviews.site.round, 2);
});

test('the first use is not left with nothing tried, unless it is skipped with a reason', () => {
  const inUse = () => { const s = reviewing(); s.review([]); move(s.home, { to: 'first_use' }); return s.home; };
  const home = inUse();
  assert.match(refused(() => move(home, { to: 'integrate' })), /nothing tried is written[^]*checks/);
  save(home, 'stage', { id: 'site', checks: [{ what: 'the list opens', how: 'opened it', outcome: 'ok' }] });
  move(home, { to: 'integrate' });
  const other = reviewing();
  other.review([]);
  move(other.home, { to: 'integrate', skip: { id: 'first_use', reason: 'only documents' } });
  assert.match(refused(() => move(inUse(), { to: 'review' })), /can go back only to "build"[^]*a new letter of its plan/);
});

test('a letter with a reason needs no counts', () => {
  const { home } = testing(PLAN.replace('- Test (node --test b.test.js): a book is read', '- No tests: looked at'));
  save(home, 'tests', count('A'));
  assert.match(refused(() => save(home, 'tests', count('B'))), /B has no tests: «looked at»/);
  move(home, { to: 'review' });
});

test('counts given by hand: of a letter that is there, or of everything, and possible', () => {
  const { home, load } = testing();
  assert.match(refused(() => save(home, 'tests', count('C'))), /no letter «C»\. It has: A, B; or "all"/);
  assert.match(refused(() => save(home, 'tests', count('A', 4, 3))), /"total" is how many tests ran/);
  assert.match(refused(() => save(home, 'tests', count('A', 0, 0))), /at least one/);
  assert.match(refused(() => save(home, 'tests', { letter: 'A', passed: '3', total: 3 })), /must be a whole number/);
  save(home, 'tests', [count('A'), { ...count('all', 9, 10), failed: ['the search'] }]);
  const { groups } = load().checks['site--main'];
  assert.deepEqual([groups.A.passed, groups.A.source, groups.all.failed], [3, 'told', ['the search']]);
  assert.match(read(home, { what: 'checks', id: 'site' }), /every test together: 9\/10, failing: the search/);
  assert.match(read(home, { what: 'fields', id: 'tests' }), /passed \(count; needed\)/);
});

test('names of before are read as the letter they begin with, the newest first', () => {
  assert.deepEqual(['A', 'A. The list', 'AB. X', 'all', 'The list', 'A1. X'].map(groupOf), ['A', 'A', 'AB', 'all', 'The list', 'A1. X']);
  const { dir, load } = testing();
  const r = (passed, at_) => ({ passed, total: 5, failed: [], at: at_ });
  write(at(dir, 'stages/02-the-site/tests.json'), JSON.stringify({ groups: { A: r(5, '2026-01-06T10:00:00Z'), 'A. The list of books': r(1, '2026-01-05T10:00:00Z') } }));
  assert.deepEqual(Object.entries(load().checks['site--main'].groups).map(([k, x]) => [k, x.passed]), [['A', 5]]);
});

test('counts and findings of a project in Markdown go under their letter, or stay as they were', () => {
  const { dir } = require('./store.helpers').makeOld();
  write(at(dir, 'checks/site--main.json'), JSON.stringify({ v: 1, groups: { 'A. The list of books': { passed: 1, total: 1, failed: [] }, 'Everything': { passed: 2, total: 2, failed: [] } } }));
  assert.deepEqual(Object.keys(convert(dir).checks['site--main'].groups), ['A', 'Everything']);
});

test('a problem found says its letter; the old ones that do not are not asked', () => {
  const { home, dir, load } = planned();
  const finding = { id: 'f1', tool: 'one', severity: 'high', text: 'it breaks', status: 'open' };
  const review = (findings, more) => save(home, 'review', { stage: 'site', tools: ['one'], findings, ...more });
  assert.match(refused(() => review([finding])), /which letter of the plan each problem belongs to[^]*f1\. The plan has: A, B/);
  assert.match(refused(() => review([{ ...finding, letter: 'C' }])), /f1/);
  write(at(dir, 'stages/02-the-site/review.json'), JSON.stringify({ stage: 'site', v: 1, round: 1, tools: ['one'], findings: [finding] }));
  review([{ id: 'f1', status: 'fixed' }]);
  assert.match(refused(() => review([{ ...finding, id: 'f2' }])), /f2/);
  review([{ ...finding, id: 'f2', letter: 'B' }]);
  assert.deepEqual(load().reviews.site.findings.map((f) => [f.id, f.status, f.letter]), [['f1', 'fixed', undefined], ['f2', 'open', 'B']]);
  // a stage with no plan has no letters to name
  save(home, 'review', { stage: 'demo', tools: ['one'], findings: [finding] });
});

test('a letter keeps the commit it was finished at, and a review the one it looked at', () => {
  const { home, dir, load } = planned();
  move(home, { to: 'build' });
  tick(home, { steps: ['A1.1'] });
  tick(home, { steps: ['B1.1'] }); // no git yet: nothing to say
  assert.equal(load().plans.site.letters[1].commit, undefined);
  const git = (...args) => execFileSync('git', ['-C', dir, '-c', 'user.name=x', '-c', 'user.email=x@example.com', ...args], { encoding: 'utf8' }).trim();
  git('init', '-q');
  write(path.join(dir, 'a.txt'), 'x');
  git('add', 'a.txt');
  git('commit', '-qm', 'x');
  const head = git('rev-parse', '--short', 'HEAD');
  tick(home, { steps: ['A1.2'] });
  const letters = () => load().plans.site.letters.map((l) => l.commit);
  assert.deepEqual(letters(), [head, undefined], 'only the one finished now');
  tick(home, { steps: ['A1.2'], undo: true });
  assert.deepEqual(letters(), [undefined, undefined]);
  save(home, 'review', { stage: 'site', tools: ['one'], findings: [] });
  assert.equal(load().reviews.site.commit, head);
});

test('the panel is told the command for everything and why a letter has no tests', () => {
  const { dir } = planned(PLAN.replace('Two pages', '- All tests (npm test)\nTwo pages').replace('- Test (node --test b.test.js): a book is read', '- No tests: looked at'));
  const { site } = panelData(dir).plans;
  assert.deepEqual([site.test_all, site.letters[1].no_tests], ['npm test', 'looked at']);
});
test('after a correction the tests and the review of before the build count no more', () => {
  const { home, dir, review } = reviewing();
  review([]);
  move(home, { to: 'first_use' });
  const early = at(dir, 'stages/02-the-site/stage.json');
  move(home, { to: 'build' });
  // the build was entered later than all that: a test does not wait a second
  write(early, fs.readFileSync(early, 'utf8').replace(/("id": "build",\s*"at": ")[^"]+("\s*}\s*\])/, '$12999-01-01T00:00:00Z$2'));
  move(home, { to: 'test' });
  assert.match(refused(() => move(home, { to: 'review' })), /not run since the build began[^]*- A: [^]*- B: /);
  const late = at(dir, 'stages/02-the-site/tests.json');
  write(late, fs.readFileSync(late, 'utf8').replace(/"at": "[^"]+"/g, '"at": "2999-01-02T00:00:00Z"'));
  move(home, { to: 'review' });
  assert.match(refused(() => move(home, { to: 'first_use' })), /is of before the last build[^]*new_round: true/);
});

test('the red tests of a letter taken out of the plan stop nothing', () => {
  const { home } = testing();
  save(home, 'tests', [count('A'), count('B', 0, 2)]);
  save(home, 'plan', { stage: 'site', remove: ['B'] }, { ok: true });
  move(home, { to: 'review' });
});

test('of a letter with two commands both are run', () => {
  const { home, dir } = testing(PLAN.replace('- Test (node --test b.test.js): a book is read', '- Test (node --test b.test.js): a book is read\n- Test (node --test c.test.js): a book is written'));
  save(home, 'tests', count('A'));
  const at_ = new Date().toISOString();
  const b = (runs) => write(at(dir, 'stages/02-the-site/tests--b.json'), JSON.stringify({ stage: 'site', v: 1, groups: { B: { passed: 1, total: 1, failed: [], source: 'seen', at: at_, runs } } }));
  const one = { passed: 1, total: 1, failed: [], at: at_ };
  b({ 'node --test b.test.js': one });
  assert.match(refused(() => move(home, { to: 'review' })), /- B: «node --test c\.test\.js»\n/);
  b(undefined);
  assert.match(refused(() => move(home, { to: 'review' })), /- B: «node --test b\.test\.js» · «node --test c\.test\.js»\n/, 'counted when it had one command: of which, nobody knows');
  b({ 'node --test b.test.js': one, 'node --test c.test.js': one });
  move(home, { to: 'review' });
});
