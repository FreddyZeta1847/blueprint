/*
 * Tests of the reader's pages (reader/page/core.js, pieces.js, views.js) without a browser: every
 * page of a full project, of an empty one, of a damaged one and of one still in Markdown is drawn;
 * no link leads nowhere, no text of the data becomes code, no word is missing in either language.
 *
 * Run: node --test hooks/tests/reader-pages.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { makeProject, write, read, cleanup } = require('./helpers');
const { makeStore, saveNew, makeOld, AREA, DECISION, PLAN, at } = require('./store.helpers');
const { pagesOf, source, PAGE } = require('./reader.helpers');
const { save, move, tick } = require('../../store/ops');
const { wordsOf, editWordsOf } = require('../../reader/words');
const labels = require('../../store/labels');

test.after(cleanup);

/** Follows every link from every page of the bar; the map (contracts, paths) is drawn in a browser only. */
function walk({ draw, menu }) {
  const drawn = new Map();
  const todo = [...menu];
  while (todo.length) {
    const address = todo.pop();
    if (drawn.has(address) || /^(?:contracts|paths)(?:\/|$)/.test(address)) continue;
    const html = draw(address);
    drawn.set(address, html);
    for (const [, to] of html.matchAll(/href="#\/([^"]*)"/g)) todo.push(to);
  }
  return drawn;
}

const T = (x) => (typeof x === 'function' ? x : (s) => s);
/** A project with something in every field a page shows. `t` may dress every text. */
function full(dress) {
  const t = T(dress);
  const store = makeStore();
  const { home } = store;
  save(home, 'group', { id: 'ours', name: t('Our part') });
  save(home, 'element', { id: 'server', group: 'ours', name: t('The server'), words: t('Gives the books.'), kind: 'ours', state: 'built', made_with: 'Node', where: ['src/server'], tests: 'npm test', unknowns: [t('how many readers')], notes: [{ title: t('Note'), text: t('slow at night') }] });
  save(home, 'element', { id: 'page', group: 'ours', name: t('The page'), words: t('Shows them.'), kind: 'ours', state: 'planned', to_choose: true });
  save(home, 'contract', { id: 'books', title: t('The books'), from: 'server', to: 'page', words: t('What the page reads.'), messages: [{ name: t('The list'), when: t('at the start') }] });
  save(home, 'area', { ...AREA, name: t(AREA.name), words: t(AREA.words), elements: ['server'] });
  save(home, 'decision', { ...DECISION, title: t(DECISION.title), short: t(DECISION.short), more: t(DECISION.more), question: t(DECISION.question), choice: t(DECISION.choice), why: t(DECISION.why), rejected: [{ what: t('A month'), why: t('too long') }], important: true, stage: 'rules' });
  saveNew(home, { ...DECISION, id: 'server-kind', type: 'architecture', about: 'server', title: t('Made with Node'), depends_on: ['loan-length'], stage: 'site' });
  saveNew(home, { ...DECISION, id: 'book-shape', type: 'contract', about: 'books', title: t('A title and an author'), hard: true, by: 'user', rejected: [{ what: t('only the title') }] });
  save(home, 'stage', { id: 'rules', topics: [{ name: 'Loans', questions: [{ id: 'how-long', question: t('How long?'), options: [{ name: t('Short'), words: t('a week'), pros: t('books come back'), cons: t('a hurry') }, { name: t('Long') }], recommended: t('Short'), why: t('they come back'), risks: t('some will be late') }] }] });
  save(home, 'plan', { stage: 'site', text: PLAN.replace('The list of books', t('The list of books')).replace('with its title.', t('with its title.')) });
  for (const to of ['open', 'plan', 'build']) move(home, { stage: 'site', to });
  save(home, 'change', { id: 'loan-length', choice: t('Four weeks'), because: t('three were few') });
  tick(home, { steps: ['A1.1'] });
  save(home, 'stage', { id: 'site', goal: t('A list'), outcome: t('It opens'), how: t('in one session'), branch: 'feat/site', pull_request: 'https://example.com/pull/1', start: [t('npm start')], tries: [t('open it')], changes: [{ title: t('A list'), text: t('of books') }], checks: [{ what: t('open it'), how: t('on a phone'), outcome: 'failed' }], files: [{ name: t('The page'), at: 'src/page.js', words: t('all of it') }], release: { version: '1.2.0', date: '2026-01-05', at: 'https://example.com/r' }, notes: [{ text: t('slow') }] });
  save(home, 'stage', { id: 'demo', audience: t('the staff'), format: t('live'), plan_b: t('a video'), pieces: [{ name: t('Slides'), words: t('ten'), state: 'doing' }], comments: [{ text: t('nice'), by: t('Ada'), then: 'done', answer: t('thanks') }] });
  save(home, 'document', { title: t('Costs'), words: t('What it costs'), sections: [{ title: t('Hosting'), text: t('Ten euro') }], id: 'costs' });
  write(at(store.dir, 'stages/02-the-site/tests.json'), JSON.stringify({ v: 1, groups: { 'A. The list of books': { passed: 1, total: 2, failed: [t('the empty list')], source: 'seen', at: '2026-01-05T10:00:00Z' } } }));
  write(at(store.dir, 'stages/02-the-site/review.json'), JSON.stringify({ v: 1, round: 2, foundAt: '2026-01-05T10:00:00Z', tools: ['one'], findings: [{ id: 'a', text: t('It leaks'), severity: 'high', status: 'open', tool: 'one', letter: 'A' }], history: [{ round: 1, foundAt: '2026-01-04T10:00:00Z', tools: ['one'], findings: [] }] }));
  write(at(store.dir, 'project/notes.json'), JSON.stringify({ notes: [{ stage: 'site', text: t('look at it'), read: false }] }));
  return store;
}

const shown = (html) => html.replace(/<[^>]*>/g, ' ');

test('every page of a full project is drawn, in both languages, and no link leads nowhere', () => {
  const { dir } = full();
  for (const lang of ['en', 'it']) {
    const drawn = walk(pagesOf(dir, lang));
    assert.ok(drawn.size > 20, String(drawn.size));
    for (const [address, html] of drawn) {
      assert.doesNotMatch(shown(html), /undefined|\[object|\bNaN\b|\bnull\b/, address);
      assert.ok(!html.includes(wordsOf(lang).lost), `${address} leads nowhere`);
    }
  }
});

test('a stage tells its plan, tests, findings, first use, delivery and the choices made in it', () => {
  const { draw } = pagesOf(full().dir);
  const site = draw('stages/site');
  for (const piece of ['The list of books', 'Every book with its title', '1 of 3', 'the empty list', 'It leaks', 'open it', 'feat/site', 'https://example.com/pull/1', '1.2.0', 'look at it', 'Made with Node', 'npm start']) assert.ok(site.includes(piece), piece);
  assert.ok(site.includes('Length of a loan'), 'a choice changed here is told here');
  const talk = draw('stages/rules');
  for (const piece of ['How long?', 'a week', 'books come back', 'a hurry', 'some will be late']) assert.ok(talk.includes(piece), piece);
  const demo = draw('stages/demo');
  for (const piece of ['the staff', 'a video', 'Slides', 'nice', 'Ada', 'thanks']) assert.ok(demo.includes(piece), piece);
});

test('a decision tells what it is about, what was left out, and how it changed', () => {
  const { draw } = pagesOf(full().dir);
  const html = draw('decision/loan-length');
  for (const piece of ['How long does a loan last?', 'Four weeks', 'Three weeks', 'three were few', 'A month', 'too long', '#/decisions/behaviour/loans', '#/stages/site']) assert.ok(html.includes(piece), piece);
  // the change gave no other why: it is said once, for today
  assert.equal(html.split('It is what readers are used to.').length, 2);
  assert.ok(draw('decisions?hard').includes('A title and an author'));
  assert.ok(!shown(draw('decisions?hard').split('<h1>')[1]).includes('Length of a loan'), 'the filter leaves out the others');
});

test('no text of the data ever becomes code', () => {
  const { dir } = full((s) => `${s} <img src>`);
  // the dates too: the tools refuse such values, a file changed by hand holds them
  for (const file of ['project/behaviour.json', 'stages/02-the-site/stage.json', 'plan.json', 'project/context.json', 'project/architecture.json']) {
    const own = at(dir, file);
    write(own, read(own).replace(/"\d{4}-\d{2}-\d{2}[^"]*"/g, '"<img src>"'));
  }
  for (const [address, html] of walk(pagesOf(dir))) assert.ok(!html.includes('<img'), address);
});

test('an empty project and one still in Markdown have every page too', () => {
  const { dir: bare } = makeProject({ vault: null });
  write(at(bare, 'plan.json'), '{"version":4,"project":"New","stages":[]}');
  assert.ok(walk(pagesOf(bare)).size >= 6);
  const old = pagesOf(makeOld().dir);
  assert.ok(old.data.data.converted);
  for (const [address, html] of walk(old)) assert.ok(!html.includes(wordsOf('en').lost), address);
  assert.ok(old.draw('decision/loan-length').includes('two weeks'));
  assert.ok(old.draw('documents/costs').includes('Ten euro a month.'));
});

test('a file spoiled by hand is named, and the rest is drawn all the same', () => {
  for (const file of ['project/context.json', 'project/behaviour.json', 'project/architecture.json', 'project/contracts.json', 'stages/02-the-site/stage.json', 'stages/02-the-site/plan.json']) {
    const { dir } = full();
    write(at(dir, file), '{ not json');
    const pages = pagesOf(dir);
    assert.ok(pages.draw('').includes(`blueprint/${file}`), file);
    for (const address of pages.menu.filter((m) => m !== 'contracts')) assert.ok(pages.draw(address), `${file}: ${address}`);
  }
});

test('counts, findings and rounds spoiled by hand never stop a page', () => {
  const { dir } = full();
  write(at(dir, 'stages/02-the-site/tests.json'), '{"groups":{"A. X":null,"B. Y":{"passed":1,"total":2,"failed":"a name"}}}');
  for (const review of ['{"round":1,"tools":"one","findings":{}}', '{"round":2,"findings":[null],"history":[null,{"round":1,"findings":[null]}]}', '{"findings":[{"id":"a","text":"It leaks"}],"history":{}}']) {
    write(at(dir, 'stages/02-the-site/review.json'), review);
    assert.ok(pagesOf(dir).draw('stages/site').includes('B. The books'), review);
  }
});

test('rounds from the last, tests by letter, one note for them all', () => {
  const { dir } = full();
  const old = (round) => ({ round, findings: [] });
  write(at(dir, 'stages/02-the-site/review.json'), JSON.stringify({ v: 1, round: 3, findings: [{ id: 'a', text: 'It leaks', status: 'open' }], history: [old(1), old(2)] }));
  const told = { passed: 2, total: 2, source: 'told', at: '2026-01-05T10:00:00Z' };
  write(at(dir, 'stages/02-the-site/tests.json'), JSON.stringify({ groups: { 'B. Two': told, 'A. One': told } }));
  const { draw } = pagesOf(dir, 'it');
  const stage = draw('stages/site');
  const inOrder = (...texts) => texts.map((x) => stage.indexOf(x)).every((n, i, all) => n > 0 && (!i || n > all[i - 1]));
  assert.ok(inOrder('Giro 3', 'Giro 2', 'Giro 1'), 'rounds');
  assert.ok(inOrder('>A. The list of books<', '>B. The books<'), 'tests, by the name the plan gives');
  assert.equal(stage.split('Numeri detti da Claude').length, 2);
  assert.ok(stage.includes('1 aperto') && !stage.includes('1 aperti'));
});

test('what was chosen is in sight, whole and as a list, right under the short sentence', () => {
  const { dir, home } = full();
  saveNew(home, { ...DECISION, id: 'trials', title: 'The trials', short: 'Two trials.', more: 'By hand.', choice: '- On a phone\n- With no network', question: 'Which trials?', stage: 'rules' });
  saveNew(home, { ...DECISION, id: 'again', title: 'Said twice', short: 'A loan lasts a week.', choice: 'a loan lasts a week', question: 'And this?', stage: 'rules' });
  const { draw } = pagesOf(dir, 'it');
  const page = draw('decision/trials');
  assert.match(page, /Two trials\.[^]*Che cosa abbiamo scelto<\/h4>[^]*<li[^>]*>[^<]*On a phone[^]*<li[^>]*>[^<]*With no network[^]*By hand\./);
  assert.ok(!/<details[^]*On a phone/.test(page.slice(page.indexOf('<h1>'))), 'nothing to open to read it');
  assert.match(page, /Nome nei dati[^]*trials/);
  assert.ok(!draw('decision/again').split('folds others')[0].includes('Che cosa abbiamo scelto'), 'not said twice');
});

test('decisions with no subject have a page of their own, and no «others about it»', () => {
  const { dir } = makeProject({ vault: null });
  write(at(dir, 'plan.json'), '{"version":3,"project":"Old","stages":[]}');
  write(at(dir, 'decisions.md'), '# Decisions\n\n## The first\n\n- **Three weeks for a loan** — readers know it; decided by Ada, 2026-01-02.\n- **No fines** — nobody pays them; decided by Ada, 2026-01-03.\n');
  const { draw, data } = pagesOf(dir);
  const own = data.data.decisions.decisions;
  assert.ok(own.length > 1 && own.every((d) => !d.type), 'an old project says no kind');
  assert.ok(draw('').includes('href="#/decisions/none"'));
  assert.ok(draw('decisions/none').includes('No fines'));
  assert.ok(!draw(`decision/${own[0].id}`).includes('No fines'));
});

test('an element whose group is not there is shown all the same', () => {
  const { dir } = full();
  const file = at(dir, 'project/architecture.json');
  write(file, read(file).replace(/"group": "ours"/, '"group": "gone"'));
  const html = pagesOf(dir).draw('architecture');
  assert.ok(html.includes(wordsOf('en').noGroup) && html.includes('#/architecture/server'), html);
});

test('whose turn it is: in the plan the user is waited for on the letters alone; an empty stage says what Claude does', () => {
  const words = wordsOf('en');
  const now = (phase, change) => {
    const { dir } = full();
    write(at(dir, 'plan.json'), read(at(dir, 'plan.json')).replace('"phase": "build"', `"phase": "${phase}"`));
    const plan = JSON.parse(read(at(dir, 'stages/02-the-site/plan.json')));
    change(plan);
    write(at(dir, 'stages/02-the-site/plan.json'), JSON.stringify(plan));
    return pagesOf(dir).draw('stages/site');
  };
  const bare = (plan) => plan.letters.forEach((l) => delete l.tasks);
  assert.ok(now('plan', (plan) => { plan.letters = []; }).includes(words.now_planWriting));
  assert.ok(now('plan', bare).includes(words.now_implementation_plan));
  assert.ok(now('plan', () => {}).includes(words.now_planDetails));
  assert.ok(now('build', bare).includes(words.now_building));
});

test('what a child session ticked in its own copy counts, before it is joined', () => {
  const { dir } = full();
  const plan = JSON.parse(read(at(dir, 'stages/02-the-site/plan.json')));
  assert.ok(pagesOf(dir).draw('stages/site').includes('1 of 3'));
  // it ticks a letter of another session too: that one does not count
  plan.letters.forEach((l) => l.tasks.forEach((t) => t.steps.forEach((s) => { s.done = true; })));
  write(path.join(dir, '.claude', 'worktrees', 'server', 'blueprint', 'stages', '02-the-site', 'plan.json'), JSON.stringify(plan));
  assert.ok(pagesOf(dir).draw('stages/site').includes('2 of 3'));
});

test('an address that is not there says so, whatever it is made of', () => {
  const { draw } = pagesOf(full().dir);
  for (const address of ['stages/none', 'decision/none', 'architecture/none', 'documents/none', 'stages/constructor', 'decision/__proto__']) assert.ok(draw(address).includes(wordsOf('en').lost), address);
});

test('the longer texts have one name for who reads, the one of their file: analysis, never document', () => {
  const said = (value) => (typeof value === 'string' ? [value] : Object.values(value || {}).flatMap(said));
  const texts = said([wordsOf('it'), wordsOf('en'), editWordsOf('it'), editWordsOf('en'), labels.IT, labels.EN, require('../../data/files.json').files.map(({ it, en }) => [it, en])]);
  assert.deepEqual(texts.filter((t) => /\bdocument(?:s|o|i)?\b/i.test(t)), []);
  assert.deepEqual([labels.IT.documents, labels.EN.documents], ['Analisi', 'Analysis']);
});

test('the two languages have the same words, and the pages ask for no other', () => {
  const [it, en] = ['it', 'en'].map((lang) => ({ ...wordsOf(lang), ...editWordsOf(lang) }));
  assert.deepEqual(Object.keys(it).sort(), Object.keys(en).sort());
  assert.deepEqual(Object.keys(labels.EN).filter((k) => !Object.hasOwn(labels.IT, k)), [], 'English says what the name of the field does not');
  const code = fs.readdirSync(PAGE).filter((n) => ['core.js', 'pieces.js', 'views.js', 'map.js', 'app.js', 'edit.js'].includes(n)).map((n) => source(n)).join('\n');
  const asked = [...code.matchAll(/\bw\('([\w]+)'/g), ...code.matchAll(/\b(?:empty|many)\((?:[^()'`]*|[^()]*\([^()]*\)[^()']*)'(\w+)'\)/g)].map((m) => m[1]);
  assert.ok(asked.length > 80, String(asked.length));
  for (const key of asked) assert.ok(Object.hasOwn(it, key), key);
});
