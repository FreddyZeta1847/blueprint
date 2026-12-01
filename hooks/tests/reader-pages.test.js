/*
 * Tests of the pages the reader makes by itself (reader/plan-pages.js): «The stages», with the same
 * phase rules as the panel, and «Hard to change», from the decisions folder, the single file and
 * the card.
 *
 * Run: node --test hooks/tests/reader-pages.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { stagesOf, hardOf, HARD, NOT_HARD } = require('../../reader/plan-pages');
const { loadLoops } = require('../lib/plan');

const LOOPS = loadLoops();
const one = (stage, pages = []) => stagesOf({ stages: [{ id: 's', name: 'S', ...stage }] }, LOOPS, pages)[0];
const page = (p, text) => ({ path: p, label: p, text });

// ---------------------------------------------------------------- the stages

test('a stage done, running, to do, postponed', () => {
  assert.deepEqual(one({ type: 'quick_task', status: 'done', phase: 'report' }).segments, ['done', 'done', 'done', 'done']);
  const running = one({ type: 'implementation', status: 'in_progress', phase: 'build' });
  assert.deepEqual(running.segments, ['done', 'done', 'now', 'todo', 'todo', 'todo', 'todo']);
  assert.equal(running.phase, 'build');
  assert.deepEqual(one({ type: 'quick_task', status: 'todo' }).segments, ['todo', 'todo', 'todo', 'todo']);
  assert.equal(one({ type: 'quick_task', status: 'postponed' }).status, 'postponed');
});

test('a skipped phase, and the phases after the one a done stage closed at', () => {
  assert.deepEqual(one({ type: 'delivery', status: 'done', phase: 'feedback', skipped: [{ id: 'rehearse', reason: 'x' }] }).segments, ['done', 'done', 'skipped', 'done', 'done']);
  assert.deepEqual(one({ type: 'implementation', status: 'done', phase: 'first_use' }).segments.at(-1), 'skipped');
});

test('a discussion shows the phases of the topic being discussed', () => {
  const s = one({ type: 'discussion', status: 'in_progress', topics: [{ name: 'A', done: true, phase: 'recap' }, { name: 'B', done: false, phase: 'proposal' }, { name: 'C', done: false, postponed: 'dopo' }] });
  assert.deepEqual(s.segments, ['done', 'now', 'todo', 'todo', 'todo']);
  assert.equal(s.phase, 'proposal');
  assert.deepEqual(s.topics, [{ name: 'A', done: true, postponed: '' }, { name: 'B', done: false, postponed: '' }, { name: 'C', done: false, postponed: 'dopo' }]);
});

test('the deadline and the plain plan, when there is one', () => {
  const s = one({ type: 'quick_task', status: 'todo', deadline: '2026-11-20' }, [page('plans/s.md', '')]);
  assert.equal(s.deadline, '2026-11-20');
  assert.equal(s.plan, 'plans/s.md');
  assert.equal(one({ type: 'quick_task', status: 'todo' }).plan, '');
});

test('no plan, a broken one, odd stages: never an error', () => {
  for (const bad of [null, undefined, { unreadable: true }, {}, { stages: 'x' }, { stages: [null, 3] }]) assert.deepEqual(stagesOf(bad, LOOPS, []), []);
  assert.equal(stagesOf({ stages: [{ id: 'x', topics: 'no', skipped: 'no' }] }, LOOPS, [])[0].name, 'x');
  assert.deepEqual(one({ type: 'unknown', status: 'todo' }).segments, []);
  assert.deepEqual(stagesOf({ stages: [{ id: 's', type: 'quick_task' }] }, null, [])[0].segments, []);
});

// ---------------------------------------------------------------- hard to change

const BLOCK = (id, rev, by = 'utente (2026-11-04)') => `### ${id} — Quale ${id}?\n- **Scelta:** la ${id}\n- **Reversibilità:** ${rev}\n- **Deciso da:** ${by}\n- **Alternative scartate:** x — y\n- **Perché:** z\n`;

test('from the decisions folder: the one-way blocks, with their line', () => {
  const text = `---\ntags: [foundation]\n---\n# DB\n\n${BLOCK('db-engine', 'one-way')}\n${BLOCK('db-pool', 'two-way')}`;
  assert.deepEqual(hardOf([page('decisions/foundations/DB/DB.md', text)]), [
    { path: 'decisions/foundations/DB/DB.md', line: 6, title: 'Quale db-engine?', choice: 'la db-engine', by: 'user', date: '2026-11-04' },
  ]);
});

test('blocks are read only in the decisions folder; a block in a fence is an example', () => {
  assert.deepEqual(hardOf([page('appunti.md', BLOCK('a-b', 'one-way'))]), []);
  assert.deepEqual(hardOf([page('decisions/contracts/A.md', `\`\`\`\n${BLOCK('a-b', 'one-way')}\`\`\``)]), []);
});

test('from the single file: bold bullets that say it, not those that say two-way', () => {
  const text = '# D\n\n## Tappa\n- **Dati in Italia** — vicini; one-way: i dati vivono lì; Federico; 2026-11-07\n- **Porta 3000** — two-way, non one-way\n- **Colore** — facile da cambiare\n- **Dominio** — Difficile da cambiare. Federico; 2026-11-08\n- ~~**Vecchia** — one-way~~\nuna riga one-way\n```\n- **Esempio** — one-way\n```\n';
  assert.deepEqual(hardOf([page('decisions.md', text)]).map((d) => [d.line, d.title, d.date]), [[4, 'Dati in Italia', '2026-11-07'], [7, 'Dominio', '2026-11-08']]);
});

test('from the card: only under its decisions title', () => {
  const text = '# Context\n- **fuori** — one-way\n## Decisioni\n- **dentro** — one-way\n### Sotto\n- **anche** — hard to change\n## Altro\n- **no** — one-way\n';
  assert.deepEqual(hardOf([page('context.md', text)]).map((d) => d.title), ['dentro', 'anche']);
});

test('the title keeps its words and loses its marks', () => {
  assert.equal(hardOf([page('decisions.md', '- **Il `db` è [[X]]** — one-way')])[0].title, 'Il db è X');
});

test('the rule for a bullet is the panel\'s, word by word', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'panel', 'plan-extras.ts'), 'utf8');
  const [, hard, not] = /const hardToChange = .*? => (\/.+?\/i)\.test\(line\) && !(\/.+?\/i)\.test\(line\)/.exec(source);
  assert.equal(String(HARD), hard);
  assert.equal(String(NOT_HARD), not);
});
