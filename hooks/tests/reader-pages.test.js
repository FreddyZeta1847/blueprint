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
const { parseDecisionBlocks } = require('../lib/decisions');

const LOOPS = loadLoops();
const one = (stage, pages = []) => stagesOf({ stages: [{ id: 's', name: 'S', ...stage }] }, LOOPS, pages)[0];
const page = (p, text) => ({ path: p, label: p, text });

// ---------------------------------------------------------------- the decisions of each stage (3.8.0)

const fixture = () => import('./decisions-by-stage.fixture.mjs').then((m) => m.default);
const noLines = (groups) => groups.map((g) => ({ ...g, items: g.items.map(({ line, ...rest }) => rest) }));

test('each stage holds its decisions by topic, with where they changed: the same as the panel finds', async () => {
  const FIXTURE = await fixture();
  const stages = stagesOf({ stages: FIXTURE.stages.map((s) => ({ ...s, type: 'discussion', status: 'done' })) }, LOOPS, FIXTURE.files.map((f) => page(f.path, f.text)));
  for (const s of FIXTURE.stages) assert.deepEqual(noLines(stages.find((x) => x.name === s.name).decisions), FIXTURE.expected[s.id], s.id);
});

test('a decision knows its line, so a click opens the file there', async () => {
  const FIXTURE = await fixture();
  const stages = stagesOf({ stages: FIXTURE.stages }, LOOPS, FIXTURE.files.map((f) => page(f.path, f.text)));
  const [single, , block] = stages[0].decisions;
  assert.equal(single.items[0].line, 7);
  assert.equal(block.items[0].line, 6);
  assert.deepEqual(stagesOf({ stages: [{ id: 'x', name: 'X' }] }, LOOPS, [])[0].decisions, []);
});

// ---------------------------------------------------------------- the stages

test('a stage done, running, to do, postponed', () => {
  assert.deepEqual(one({ type: 'quick_task', status: 'done', phase: 'report' }).segments, ['done', 'done', 'done']);
  const running = one({ type: 'implementation', status: 'in_progress', phase: 'build' });
  assert.deepEqual(running.segments, ['done', 'now', 'todo', 'todo', 'todo', 'todo']);
  assert.equal(running.phase, 'build');
  const inContext = one({ type: 'implementation', status: 'in_progress', phase: 'clarify' }); // Claude's own phase, never shown
  assert.deepEqual([inContext.phase, inContext.segments[0]], ['plan', 'now']);
  assert.deepEqual(one({ type: 'quick_task', status: 'todo' }).segments, ['todo', 'todo', 'todo']);
  assert.equal(one({ type: 'quick_task', status: 'postponed' }).status, 'postponed');
});

test('a skipped phase, and the phases after the one a done stage closed at', () => {
  assert.deepEqual(one({ type: 'delivery', status: 'done', phase: 'feedback', skipped: [{ id: 'rehearse', reason: 'x' }] }).segments, ['done', 'skipped', 'done', 'done']);
  assert.deepEqual(one({ type: 'implementation', status: 'done', phase: 'first_use' }).segments.at(-1), 'skipped');
});

test('a discussion shows the phases of the topic being discussed', () => {
  const s = one({ type: 'discussion', status: 'in_progress', topics: [{ name: 'A', done: true, phase: 'recap' }, { name: 'B', done: false, phase: 'proposal' }, { name: 'C', done: false, postponed: 'dopo' }] });
  assert.deepEqual(s.segments, ['now', 'todo', 'todo', 'todo']);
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

test('a one-way dressed in backticks or stars is one-way, as for the checks (review round 2)', () => {
  for (const rev of ['`one-way`', '**one-way**', '*one-way*']) assert.equal(hardOf([page('decisions/contracts/A.md', BLOCK('a-b', rev))]).length, 1, rev);
});

test('from the decisions folder: the one-way blocks, with their line', () => {
  const text = `---\ntags: [foundation]\n---\n# DB\n\n${BLOCK('db-engine', 'one-way')}\n${BLOCK('db-pool', 'two-way')}`;
  assert.deepEqual(hardOf([page('decisions/foundations/DB/DB.md', text)]), [
    { path: 'decisions/foundations/DB/DB.md', line: 6, title: 'Quale db-engine?', choice: 'la db-engine', date: '2026-11-04' },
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

test('one-way with a note after it counts, as in the panel', () => {
  assert.equal(hardOf([page('decisions/contracts/A.md', BLOCK('a-b', 'one-way (nota)'))]).length, 1);
});

test('fences of every kind: the example is left out, the real one after it stays', () => {
  const text = '```\n```js\n- **Esempio** — one-way\n```\n- **Vera** — one-way\n';
  assert.deepEqual(hardOf([page('decisions.md', text)]).map((d) => d.title), ['Vera']);
});

test('a decision in a comment is not one; two with the same id have each its line', () => {
  assert.deepEqual(hardOf([page('decisions/contracts/A.md', `<!--\n${BLOCK('a-b', 'one-way')}-->\n`)]), []);
  const two = hardOf([page('decisions/contracts/A.md', `${BLOCK('a-b', 'one-way')}\n${BLOCK('a-b', 'one-way')}`)]);
  assert.deepEqual(two.map((d) => d.line), [1, 8]);
});

test('in the single file a «Reversibility: one-way» row gives its decision, under its title', () => {
  const text = '## Tappa\n### Il database\n- **Scelta:** PostgreSQL\n- **Reversibilità:** one-way — i dati\n';
  assert.deepEqual(hardOf([page('decisions.md', text)]).map((d) => [d.line, d.title]), [[4, 'Il database']]);
});

test('a discussion never has skipped phases, as in the panel; a skipped phase before the running one does', () => {
  const d = one({ type: 'discussion', status: 'done', skipped: [{ id: 'recap', reason: 'x' }], topics: [{ name: 'A', done: true, phase: 'decision' }] });
  assert.deepEqual(d.segments, ['done', 'done', 'done', 'done']);
  assert.deepEqual(one({ type: 'delivery', status: 'in_progress', phase: 'deliver', skipped: [{ id: 'rehearse', reason: 'x' }] }).segments, ['done', 'skipped', 'now', 'todo']);
});

test('types and names that are objects, or keys every object has, never throw', () => {
  for (const type of ['constructor', '__proto__', 'toString', { a: 1 }]) assert.deepEqual(one({ type, status: 'todo' }).segments, []);
  const odd = { toString: 1, valueOf: 1 };
  const s = stagesOf({ stages: [{ id: 's', name: odd, type: odd, status: odd, deadline: odd, topics: [{ name: odd, postponed: odd }] }] }, LOOPS, [])[0];
  assert.equal(s.name, 's');
  assert.deepEqual(s.topics, [{ name: '', done: false, postponed: '' }]);
});

test('the line of a decision is its own, whatever stands before it', () => {
  const at = (text) => hardOf([page('decisions/contracts/A.md', text)]).map((d) => [d.line, d.title]);
  assert.deepEqual(at(`### a-b — introduzione\n\ntesto\n${BLOCK('a-b', 'one-way')}`), [[4, 'Quale a-b?']]);
  assert.equal(at(BLOCK('a-b', 'one-way').repeat(60)).at(-1)[0], 59 * 6 + 1);
  assert.deepEqual(at(`\`\`\`npm i\`\`\` x\n${BLOCK('a-b', 'one-way')}`), [[2, 'Quale a-b?']]);
  assert.deepEqual(at(`\`\`\`\`\n\`\`\`\n${BLOCK('a-b', 'one-way')}\`\`\`\`\n`), []);
});

test('the same one-way decisions as the checks, from the same text', () => {
  const R = '- **Reversibility:** one-way';
  const C = '- **Choice:** c';
  const LS = String.fromCharCode(0x2028);
  const texts = {
    plain: BLOCK('a-b', 'one-way'), english: `### a-b — Q\n${C}\n${R}\n`, words: `### a-b — Q\n${C}\n- **Reversibility:** One Way\n`, under: `### a-b — Q\n${C}\n- **Reversibility:** one_way\n`,
    two: `### a-b — Q\n${C}\n- **Reversibility:** two-way\n`, none: `### a-b — Q\n${R}\n`, prose: '### a-b — Q\ntesto\n', noId: `### Una scelta\n${C}\n${R}\n`,
    capitals: `### Db_Engine — Q\n${C}\n${R}\n`, accents: `### perché — Q\n${C}\n${R}\n`, hyphens: `### a-b -- Q\n${C}\n${R}\n`, indented: `  ### a-b — Q\n${C}\n${R}\n`,
    sub: `### a-b — Q\n${C}\n- **Reversibility:** two-way\n- **Why:** x\n  ${R}\n`, subKey: `### a-b — Q\n- **Why:** x\n  ${C}\n  ${R}\n`, items: `### a-b — Q\n- **Choice:**\n  - uno\n  - due\n${R}\n`,
    wrapped: `### a-b — Q\n- **Choice:** c\n  d\n${R}\n`, other: `### a-b — Q\n${C}\n- una nota\n  ancora\n${R}\n`, unknown: `### a-b — Q\n${C}\n- **Nota:** x\n  y\n${R}\n`,
    deeper: `### a-b — Q\n  ${C}\n  ${R}\n`, back: `### a-b — Q\n    ${C}\n  ${R}\n`, lone: `### a-b — Q\n${C}\n- \n  testo\n${R}\n`, plainKeys: '### a-b — Q\n- Choice: c\n- reversibility : one-way\n',
    stars: `### a-b — Q\n- **Choice**: c\n- *Reversibility*: one-way\n- ***Choice:*** d\n`, colon: `### a-b — Q\n- **Choice:** c: d\n${R}\n`, note: `### a-b — Q\n${C}\n- **Reversibility:** one-way\n  - nota\n`,
    fence: `### a-b — Q\n${C}\n\`\`\`\n${R}\n\`\`\`\n`, comment: `### a-b — Q\n${C}\n\n# commento\n${R}\n`, title: `### a-b — Q\n${C}\n## Note\n${R}\n`, empty: `### a-b — Q\n${C}\n### \n${R}\n`,
    level: `#### a-b — Q
${C}
${R}
`, single: `### a-b — Q\n- **Choice:** c\n d\n${R}\n`, twice: `### a-b — Q\n${C}\n- **Choice:** d\n${R}\n`, separator: `### a-b — Q${LS}\n${C}\n${R}\n`, quoted: `### a-b — Q\n> ${C}\n> ${R}\n`, sharps: `### a-b — Q ###\n${C}\n${R}\n`, tab: `### a-b — Q\n${C}\n\t${R}\n`,
  };
  const keys = /KEY_ALIASES = \{([^]*?)\n\};/.exec(fs.readFileSync(path.join(__dirname, '..', 'lib', 'decisions.js'), 'utf8'))[1];
  for (const [, key] of keys.matchAll(/^\s+'?([^':]+)'?:/gm)) texts[`below ${key}`] = `### a-b — Q\n${C}\n- **${key}:** x\n  ${R}\n`;
  assert.ok(Object.keys(texts).length > 55, 'every key of the parser is tried');
  const flat = (s) => s.replace(/\s+/g, ' ').trim();
  for (const [name, text] of Object.entries(texts)) {
    const theirs = parseDecisionBlocks(text).atoms.filter((a) => a.reversibility === 'one-way').map((a) => [a.question, a.choice]);
    const ours = hardOf([page('decisions/contracts/A.md', text)]).map((d) => [d.title, flat(d.choice)]);
    if (name === 'note') assert.equal(ours.length, 1); // «one-way nota»: the panel counts it, the checks report it
    else assert.deepEqual(ours, theirs, name);
  }
  assert.ok(hardOf([page('decisions/contracts/A.md', texts.capitals)]).length, 'the comparison is not of two empty lists');
  assert.equal(hardOf([page('decisions/contracts/A.md', `### a-b — Q${LS}x\n${C}\n${R}\n`)]).length, 1, 'a separator in the title does not hide it');
  assert.equal(hardOf([page('decisions/contracts/A.md', `### a-b — Q\n${C}${'x'.repeat(5000)}\n${R}\n`)])[0].choice.length, 2000);
  assert.equal(hardOf([page('decisions.md', `- **a${LS}b** — one-way`)])[0].title, `a${LS}b`);
});

test('a decision in either language, with its value on more lines', () => {
  const text = '### db-engine — Which database?\n- **Choice:** PostgreSQL\n  on Azure\n- **Reversibility:** one-way\n- **Decided by:** user (2026-11-04)\n';
  assert.deepEqual(hardOf([page('decisions/foundations/DB/DB.md', text)]), [
    { path: 'decisions/foundations/DB/DB.md', line: 1, title: 'Which database?', choice: 'PostgreSQL on Azure', date: '2026-11-04' },
  ]);
});

test('a closed discussion with a topic still open is done in every phase', () => {
  const s = one({ type: 'discussion', status: 'done', topics: [{ name: 'A', done: false, phase: 'proposal', postponed: 'dopo' }] });
  assert.deepEqual(s.segments, ['done', 'done', 'done', 'done']);
});

test('the words of the phases and types are the panel\'s', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'panel', 'text.ts'), 'utf8');
  const { wordsOf } = require('../../reader/words');
  for (const [lang, at] of [['it', 0], ['en', 1]]) {
    for (const [key, value] of Object.entries(wordsOf(lang)).filter(([k]) => /^(ph|type)_/.test(k))) {
      const found = [...source.matchAll(new RegExp(`\\b${key}: '([^']*)'`, 'g'))].map((m) => m[1]);
      assert.equal(found[at], value, `${lang} ${key}`);
    }
  }
});

test('a hostile decisions file is read in no time', () => {
  const N = 100_000;
  const texts = { rows: `### a-b — c\n${`- a${' '.repeat(7990)}\n`.repeat(800)}`, spaces: `### a-b — c${' '.repeat(N)}d\n- **Scelta:** x`, key: `### a-b — c\n- **${' '.repeat(N)}`, value: `### a-b — c\n- **Scelta:** x${' '.repeat(N)}y`, many: BLOCK('a-b', 'one-way').repeat(3000) };
  for (const [name, text] of Object.entries(texts)) {
    const t = Date.now();
    hardOf([page('decisions/contracts/A.md', text)]);
    assert.ok(Date.now() - t < 2000, `${name}: ${Date.now() - t} ms`);
  }
});

test('the rule for a bullet is the panel\'s, word by word', () => {
  const source = fs.readFileSync(path.join(__dirname, '..', 'panel', 'plan-extras.ts'), 'utf8');
  const [, hard, not] = /const hardToChange = .*? => (\/.+?\/i)\.test\(line\) && !(\/.+?\/i)\.test\(line\)/.exec(source);
  assert.equal(String(HARD), hard);
  assert.equal(String(NOT_HARD), not);
});
