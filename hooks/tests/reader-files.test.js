/*
 * Tests of the «File» page of the reader and of data/files.json, which says what each file of
 * blueprint/ is: every file the tools write has its line in both languages, what git leaves out is
 * said, each one links to a page that is there, and the tree is the real folder.
 *
 * Run: node --test hooks/tests/reader-files.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { write, cleanup } = require('./helpers');
const { makeStore, makeOld, saveNew, DECISION, AREA, PLAN, at } = require('./store.helpers');
const { pagesOf } = require('./reader.helpers');
const { save, move } = require('../../store/ops');
const { GLOBALS, FULL, isLocal } = require('../../store/layout');
const { files: KNOWN } = require('../../data/files.json');

test.after(cleanup);

const fits = (rel) => KNOWN.find((k) => new RegExp(`^${k.path.replace(/\./g, '\\.').replace(/\*/g, '[^/]+')}$`).test(rel));
/** The name of a page's title, and its text without tags. */
const plain = (html) => html.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

function full() {
  const { dir, home } = makeStore();
  save(home, 'area', AREA);
  save(home, 'decision', { ...DECISION, stage: 'rules' });
  saveNew(home, { ...DECISION, id: 'fines', title: 'Fines', stage: 'site' });
  save(home, 'plan', { stage: 'site', text: PLAN });
  for (const to of ['open', 'plan', 'build']) move(home, { stage: 'site', to });
  save(home, 'tests', { stage: 'site', letter: 'A', passed: 3, total: 3 });
  save(home, 'document', { id: 'prices', title: 'Prices', words: 'What it costs', sections: [{ title: 'A', text: 'b' }] });
  write(at(dir, 'sessions/x.json'), '{}');
  write(at(dir, 'something.json'), '{}');
  return { dir, home };
}

test('every file the tools write is described, in both languages, and so is what git leaves out', () => {
  const inStage = ['stage', 'behaviour', 'architecture', 'contracts', 'plan', 'technical-plan', 'tests', 'tests--pages', 'review', 'analysis'].map((f) => `stages/01-a/${f}.json`);
  for (const rel of [...GLOBALS, FULL, 'project/decisions-history.jsonl', ...inStage]) {
    const known = fits(rel);
    assert.ok(known, rel);
    assert.equal(Boolean(known.local), rel === FULL || isLocal(rel), rel);
  }
  for (const k of KNOWN) for (const lang of ['it', 'en']) assert.deepEqual(Object.keys(k[lang]).filter((f) => k[lang][f]), ['what', 'who', 'when'], k.path);
  assert.equal(fits('stages/removed/').path, 'stages/removed/');
  assert.equal(fits('stages/removed/old/').path, 'stages/removed/*/');
});

test('the tree is the real folder: folders first, opened along the way to the file shown', () => {
  const { draw } = pagesOf(full().dir);
  const top = draw('files');
  assert.ok(top.indexOf('project/') < top.indexOf('plan.json') && top.indexOf('stages/') < top.indexOf('plan.json'));
  assert.doesNotMatch(top, /01-the-rules/);
  const file = draw(`files/${encodeURIComponent('stages/02-the-site/plan.json')}`);
  assert.match(file, /04-what-the-hosting-costs\//); // its neighbours are there
  assert.match(plain(file), /Who writes it Claude, with its tools/);
  assert.match(file, /href="#\/stages\/site\/plan"/); // where it can be read
  assert.match(plain(draw(`files/${encodeURIComponent('stages/02-the-site/tests.json')}`)), /git Left out/);
});

test('every piece of the folder has its page and no link leads nowhere; an unknown one says so', () => {
  const { dir } = full();
  const { draw } = pagesOf(dir, 'it');
  const seen = new Set();
  const todo = ['files'];
  while (todo.length) {
    const from = todo.pop();
    if (seen.has(from)) continue;
    seen.add(from);
    const html = draw(from);
    assert.doesNotMatch(html, /Questa pagina non c’è|undefined|\{stage\}/, from);
    for (const [, to] of html.matchAll(/href="#\/([^"]*)"/g)) if (to.startsWith('files')) todo.push(to); else if (!/^(?:contracts|paths)/.test(to)) assert.ok(draw(to) && !/Questa pagina non c’è/.test(draw(to)), `${from} → ${to}`);
  }
  assert.ok(seen.has('files/sessions%2F') && !seen.has('files/sessions%2Fx.json')); // it changes every few seconds
  assert.match(draw('files/something.json'), /Non è un file che Blueprint conosce/);
  assert.match(draw('files/nothing.json'), /Questa pagina non c’è/);
});

test('a name is only text, and a project still in Markdown says how to move', () => {
  const { dir } = full();
  write(at(dir, 'a & b.json'), '{}');
  assert.match(pagesOf(dir).draw('files'), /a &amp; b\.json/);
  const old = pagesOf(makeOld().dir).draw('files');
  assert.match(old, /blueprint:convert/);
  assert.doesNotMatch(old, /Not a file Blueprint knows/);
});
