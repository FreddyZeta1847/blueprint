/*
 * Tests of the reader's search and of «Cited by» (reader/page/search.js): lines found by all their
 * words, whatever the accents and the case, the line they are on, and who names whom.
 *
 * Run: node --test hooks/tests/reader-search.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { search, highlight, backlinks, fold } = require('../../reader/page/search');

const page = (path, text) => ({ path, label: path, text });
const PAGES = [
  page('a.md', '---\ntags: [prenotazioni]\n---\n# Corsi\nPerché il posto è **libero**\n- [x] Prenotazioni dal telefono\n'),
  page('b.md', '## Le prenotazioni\nnome_lungo qui\n| posto | libero |\n```\ncodice posto\n```\n'),
];
const at = (q, limit) => search(PAGES, q, limit).hits.map((h) => `${h.path}:${h.line}`);

test('accents and case do not matter, either way', () => {
  assert.deepEqual(at('PERCHE'), ['a.md:5']);
  assert.deepEqual(at('perché'), ['a.md:5']);
});

test('every word must be on the line, in any order', () => {
  assert.deepEqual(at('libero posto'), ['a.md:5', 'b.md:3']);
  assert.deepEqual(at('libero telefono'), []);
});

test('headings first, then the order of the files; the frontmatter is not searched', () => {
  assert.deepEqual(at('prenotazioni'), ['b.md:1', 'a.md:6']);
});

test('underscores and code are searched too', () => {
  assert.deepEqual(at('lungo'), ['b.md:2']);
  assert.deepEqual(at('nome_lungo'), ['b.md:2']);
  assert.deepEqual(at('codice'), ['b.md:5']);
});

test('the text shown has no marks, and the hit says under which title it is', () => {
  const [first] = search(PAGES, 'libero').hits;
  assert.equal(first.text, 'Perché il posto è libero');
  assert.equal(first.heading, 'Corsi');
  assert.equal(search(PAGES, 'telefono').hits[0].text, 'Prenotazioni dal telefono');
  assert.equal(search(PAGES, 'posto libero').hits[1].text, 'posto · libero');
  const decision = search([page('d.md', '### db-engine — Quale database?')], 'db-engine').hits[0];
  assert.equal(decision.text, 'Quale database?'); // found by its id, shown without it
});

test('a heading inside a fence is not a heading, whatever the fence', () => {
  const p = [page('f.md', '# Vero\n````\n```\n# finto\n```\n````\n## Dopo\nago\n```\n# ago finto\n```\n')];
  assert.deepEqual(search(p, 'ago').hits.map((h) => [h.line, h.heading]), [[8, 'Dopo'], [10, 'Dopo']]);
  assert.equal(search(p, 'finto').hits[0].heading, 'Vero');
});

test('words with marks between them are found', () => {
  assert.equal(search([page('g.md', 'il **posto** libero')], 'il posto libero').total, 1);
  assert.equal(search([page('g.md', 'po**st**o')], 'posto').total, 1);
});

test('a big folder is searched quickly, the first letter too', () => {
  const big = [page('big.md', 'Una riga **normale** con `codice` e [[DB]] e città.\n'.repeat(30_000))];
  const t = Date.now();
  assert.equal(search(big, 'citta').total, 30_000);
  assert.ok(Date.now() - t < 2500, `${Date.now() - t} ms`);
});

test('a line of a hundred thousand spaces, tabs or bars freezes nothing, and its words are found', () => {
  const t = Date.now();
  for (const c of [' ', '\t', '| ']) assert.equal(search([page('h.md', `a${c.repeat(100_000)}ago`)], 'ago').total, 1);
  assert.ok(Date.now() - t < 1500, `${Date.now() - t} ms`);
});

test('a limit, and how many there were', () => {
  const r = search([page('c.md', 'x\n'.repeat(50))], 'x', 40);
  assert.equal(r.hits.length, 40);
  assert.equal(r.total, 50);
});

test('nothing asked, nothing found', () => {
  assert.deepEqual(search(PAGES, '   '), { hits: [], total: 0 });
  assert.deepEqual(search([], 'x'), { hits: [], total: 0 });
});

test('highlight marks the words and escapes the rest', () => {
  assert.equal(highlight('Perché <b> no', 'perche no'), '<mark>Perché</mark> &lt;b&gt; <mark>no</mark>');
  assert.equal(highlight('a < b', '<'), 'a <mark>&lt;</mark> b');
  assert.equal(highlight('niente', ''), 'niente');
});

test('highlight stays on its letters when a letter folds into none or two', () => {
  assert.equal(highlight('a\u0301bc', 'bc'), 'a\u0301<mark>bc</mark>');
  assert.equal(highlight('İstanbul posto', 'posto'), 'İstanbul <mark>posto</mark>');
});

test('a long line is cut around the first word found', () => {
  const out = highlight(`${'parola '.repeat(60)}ago ${'coda '.repeat(60)}`, 'ago');
  assert.ok(out.includes('<mark>ago</mark>'));
  assert.ok(out.length < 260, String(out.length));
  assert.match(out, /^… .* …$/s);
});

test('in a line longer than what is shown, the words found are shown', () => {
  const p = [page('l.md', `inizio ${'riga '.repeat(3000)}ago\u0020nel pagliaio ${'coda '.repeat(3000)}`)];
  const [hit] = search(p, 'ago inizio').hits;
  assert.match(highlight(hit.text, 'ago'), /<mark>ago<\/mark> nel pagliaio/);
  assert.ok(hit.text.length <= 2000);
  assert.match(search(p, 'inizio').hits[0].text, /^inizio/);
});

test('in a long line of any writing the word found is shown, and never nothing', () => {
  const [hangul, e] = [String.fromCharCode(0xd55c, 0xad6d, 0xc5b4), `e${String.fromCharCode(0x301)}`];
  for (const text of [`${`${hangul} `.repeat(1000)}ago fine`, `${`${e} `.repeat(1200)}ago`, `[a](https://ago.it/) ${'riga '.repeat(1000)}ago`]) {
    assert.match(search([page('l.md', text)], 'ago').hits[0].text, /ago/);
  }
  assert.match(search([page('l.md', `${'a '.repeat(999)}pagliaio`)], 'pagliaio').hits[0].text, /pagliaio/, 'across two pieces');
  const t = Date.now();
  search([page('l.md', `${'a **b** '.repeat(12_000)}[x](https://ago.it)
`.repeat(40))], 'ago');
  assert.ok(Date.now() - t < 1500, `${Date.now() - t} ms`);
  assert.match(search([page('l.md', `${'riga '.repeat(1000)}[a](https://ago.it/)`)], 'ago').hits[0].text, /^riga/, 'only in an address: the beginning');
});

test('fold', () => {
  assert.equal(fold('Città È'), 'citta e');
});

test('backlinks: the three kinds of links, no self, no doubles, in the order of the files', () => {
  const pages = [page('x/DB.md', 'qui [[DB]]'), page('a.md', '[[DB]] [[DB]] e `x/DB.md`'), page('b.md', '[d](x/DB.md)'), page('c.md', '`x/DB.md`\n```\n[[a]]\n```')];
  assert.deepEqual(backlinks(pages), { 'x/DB.md': ['a.md', 'b.md', 'c.md'] });
});

test('backlinks never trip on a file called like an object key', () => {
  const pages = [page('constructor.md', 'x'), page('a.md', '[[constructor]] [[__proto__]]'), page('__proto__.md', 'y')];
  const back = backlinks(pages);
  assert.deepEqual(back['constructor.md'], ['a.md']);
  assert.deepEqual(back['__proto__.md'], ['a.md']);
});
