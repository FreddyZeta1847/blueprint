/*
 * Tests of the move from Markdown to JSON (store/convert.js, the `convert` command), of the proof
 * that nothing is lost (store/proof.js), of what Claude reads (store/read.js) and of the readable
 * copies (store/to-md.js).
 *
 * Run: node --test hooks/tests/store-convert.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { makeProject, cleanup, write } = require('./helpers');
const { makeStore, makeOld, refused, at, AREA, DECISION, PLAN } = require('./store.helpers');
const { convert } = require('../../store/convert');
const { lost } = require('../../store/proof');
const { missing } = require('../../store/missing');
const { read } = require('../../store/read');
const { save, move, homeOf } = require('../../store/ops');
const { toMarkdown } = require('../../store/to-md');
const { FILES } = require('../../store/schema');
const { problems } = require('../../store/rules');
const files = require('../../store/files');

test.after(cleanup);

const CLI = path.join(__dirname, '..', '..', 'store', 'cli.js');
const cli = (cwd, args, input = '') => spawnSync(process.execPath, [CLI, ...args], { cwd, input, encoding: 'utf8' });

// ---------------------------------------------------------------- converting

test('a decision in Markdown keeps every field', () => {
  const data = convert(makeOld().dir);
  const d = data.decisions.decisions.find((x) => x.id === 'loan-length');
  assert.equal(d.title, 'Length of a loan');
  assert.equal(d.short, 'A loan lasts three weeks.');
  assert.equal(d.hard, true);
  assert.equal(d.by, 'user');
  assert.equal(d.date, '2026-01-03');
  assert.equal(d.stage, 'rules');
  assert.deepEqual(d.rejected, [{ what: 'two weeks', why: 'too short for a long book' }, { what: 'a month', why: 'books come back late' }]);
  assert.equal(d.changes[0].before, 'two weeks');
  assert.equal(d.changes[0].stage, 'site');
  assert.deepEqual(d.notes, [{ title: 'Accepted risk', text: 'some books come back late.' }]);
});

test('the plans, the card, the stages and every other document come along', () => {
  const data = convert(makeOld().dir);
  assert.equal(data.context.confirmed, '2026-01-02');
  assert.deepEqual(data.context.answers.map((a) => a.source), ['user', 'not_needed']);
  assert.deepEqual(data.plan.stages.map((s) => s.id), ['rules', 'site']);
  assert.equal(data.stages.site.how, 'one session');
  const steps = data.plans.site.letters[0].tasks[0].steps;
  assert.deepEqual(steps.map((s) => Boolean(s.done)), [true, false]);
  assert.equal(data.documents.costs.title, 'What it costs');
  assert.equal(data.contracts.contracts[0].id, 'books-api');
  for (const [rel, value] of [['project/behaviour.json', data.decisions], ['project/contracts.json', data.contracts], ['project/context.json', data.context], ['plan.json', data.plan]]) assert.deepEqual(problems(FILES[rel], value), [], rel);
});

test('the proof finds a line that went missing, and only that', () => {
  const { dir } = makeOld();
  const data = convert(dir);
  assert.deepEqual(lost(dir, data), []);
  delete data.documents.costs;
  assert.deepEqual(lost(dir, data).map((l) => l.text), ['# What it costs', 'Ten euro a month.']);
});

test('the command converts, keeps the old files, and refuses a second time', () => {
  const { dir } = makeOld();
  const done = cli(dir, ['convert']);
  assert.equal(done.status, 0, done.stderr);
  assert.match(done.stdout, /2 stages, 1 plans, 2 decisions/);
  assert.match(done.stdout, /Every line of the old files was found/);
  assert.ok(files.isStore(dir));
  assert.ok(fs.existsSync(at(dir, 'archive/before-json/decisions/sections/LOANS/LOANS.md')));
  assert.ok(fs.existsSync(at(dir, 'archive/before-json/plan.json')));
  assert.equal(fs.existsSync(at(dir, 'context.md')), false);
  assert.match(cli(dir, ['convert']).stderr, /already keeps its data in JSON/);
});

test('a conversion that cannot finish leaves everything as it was', () => {
  const { dir } = makeOld();
  const { dir: other } = makeProject({ vault: null });
  fs.symlinkSync(other, at(dir, 'stages'), process.platform === 'win32' ? 'junction' : 'dir'); // nothing is written through a link: it stops half way
  const tree = () => fs.readdirSync(path.join(dir, 'blueprint'), { recursive: true }).map(String).sort();
  const before = tree();
  const failed = cli(dir, ['convert']);
  assert.equal(failed.status, 1, failed.stdout);
  assert.deepEqual(tree(), before);
  assert.deepEqual(fs.readdirSync(other), []);
  assert.equal(files.isStore(dir), false);
});

test('two decisions with the same id are both kept, and it is said', () => {
  const { dir } = makeOld();
  const loans = fs.readFileSync(at(dir, 'decisions/sections/LOANS/LOANS.md'), 'utf8');
  write(at(dir, 'decisions/sections/FINES/FINES.md'), loans.replaceAll('LOANS', 'FINES').replace('Three weeks', 'Four weeks'));
  assert.match(cli(dir, ['convert']).stdout, /same id[^]*loan-length → loan-length-2/);
  assert.deepEqual(files.load(dir).decisions.decisions.map((d) => d.id).filter((id) => /^loan/.test(id)).sort(), ['loan-length', 'loan-length-2']);
});

test('a project still in Markdown is read by nobody by mistake: the tools say what to do', () => {
  const { dir } = makeOld();
  assert.match(refused(() => save(homeOf(dir), 'area', AREA)), /still keeps its data in Markdown/);
});

// ---------------------------------------------------------------- reading

const full = () => {
  const s = makeStore();
  save(s.home, 'area', AREA);
  save(s.home, 'decision', { ...DECISION, stage: 'rules', topic: 'Loans' });
  save(s.home, 'plan', { stage: 'site', text: PLAN });
  move(s.home, { stage: 'rules', to: 'open' });
  return s;
};

test('read: where we are, a stage, a decision, a piece of the plan', () => {
  const { home } = full();
  assert.match(read(home), /Now: rules · «The rules» · discussion · topic 1 of 2 «Loans»/);
  assert.match(read(home, { what: 'stage', id: 'rules' }), /1\. Loans — to do/);
  assert.match(read(home, { what: 'decision', id: 'loan-length' }), /choice: Three weeks/);
  assert.match(read(home, { what: 'plan', id: 'site', part: 'A' }), /A1\.1 The list/);
  assert.doesNotMatch(read(home, { what: 'plan', id: 'site', part: 'A' }), /B1\.1/);
  assert.match(read(home, { what: 'plan', id: 'site', part: 'open' }), /^A1\.1 The list\nA1\.2 The search\nB1\.1 The table$/);
  assert.match(read(home, { what: 'decisions', stage: 'rules' }), /^loan-length · behaviour\/loans — Length of a loan: A loan lasts three weeks\.$/);
  assert.match(read(home, { what: 'search', id: 'three weeks' }), /decision loan-length/);
  assert.match(read(home, { what: 'fields', id: 'decision' }), /title \(line; needed; at most 40 characters\)/);
  assert.match(refused(() => read(home, { what: 'decision', id: 'loan' })), /Near it: loan-length/);
  assert.match(refused(() => read(home, { what: 'pippo' })), /You can read: now, stages/);
});

test('missing: a behaviour nobody makes, a contract with holes, a path with no end, a lost id', () => {
  const { home, load } = full();
  save(home, 'group', { id: 'app', name: 'The app' });
  save(home, 'element', [{ id: 'page', name: 'Page', group: 'app', kind: 'ours', words: 'Shows.' }, { id: 'server', name: 'Server', group: 'app', kind: 'ours', words: 'Keeps.', to_choose: true }]);
  save(home, 'contract', { id: 'books', title: 'Books', from: 'server', to: 'page', messages: [{ name: 'list', when: 'at the start' }] });
  save(home, 'path', { id: 'open', name: 'Opens', steps: [{ kind: 'message', contract: 'books', message: 'list' }] });
  const data = load();
  data.decisions.decisions[0].depends_on = ['gone'];
  assert.deepEqual(missing(data).filter((m) => m.kind !== 'words').map((m) => m.kind).sort(), ['choose', 'contract', 'lost', 'nobody', 'path']);
  assert.deepEqual(missing(data).filter((m) => m.kind === 'words').map((m) => m.text), ['site', 'demo', 'prices'].map((id) => `stage ${id}: it does not say what it must leave (goal)`));
});

test('readable copies: every stage, decision and plan, and «do not edit» on top', () => {
  const { load } = full();
  const copies = toMarkdown(load(), 'en');
  assert.deepEqual(Object.keys(copies).sort(), ['context.md', 'decisions.md', 'plan.md', 'plans/site.md', 'stages/demo.md', 'stages/prices.md', 'stages/rules.md', 'stages/site.md']);
  for (const text of Object.values(copies)) assert.match(text, /^<!-- A copy to read/);
  assert.match(copies['decisions.md'], /#### Length of a loan\n[^]*\*\*Choice:\*\* Three weeks/);
});

// ---------------------------------------------------------------- the command line

test('the command line: save, read, move, tick; a refusal exits with 1 and says why', () => {
  const { dir } = makeStore();
  assert.match(cli(dir, ['save', 'area'], JSON.stringify(AREA)).stdout, /Added: area loans/);
  assert.match(cli(dir, ['save', 'plan', 'site'], PLAN).stdout, /2 letters, 2 tasks, 3 sub-tasks/);
  assert.match(cli(dir, ['move', 'open', '--stage', 'site']).stdout, /opened/);
  assert.match(cli(dir, ['tick', 'A1.1', '--stage', 'site']).stdout, /1 of 3 done/);
  assert.match(cli(dir, ['read', 'plan', 'site', '--part', 'open']).stdout, /^A1\.2/);
  const no = cli(dir, ['save', 'decision'], '{ not json');
  assert.equal(no.status, 1);
  assert.match(no.stderr, /not valid JSON/);
  assert.match(cli(dir, []).stdout, /Blueprint's data from the command line/);
});

test('the mod\'s way in answers JSON, for a refusal too', () => {
  const { dir } = makeStore();
  const call = (tool, input) => JSON.parse(cli(dir, ['call'], JSON.stringify({ tool, input, cwd: dir, session: 's1' })).stdout);
  assert.equal(call('save', { kind: 'area', data: AREA }).ok, true);
  assert.equal(call('save', { kind: 'area', data: JSON.stringify({ ...AREA, words: 'x' }) }).ok, true);
  assert.deepEqual(Object.keys(call('save', { kind: 'area', data: { id: 'x' } })), ['ok', 'text']);
  call('save', { kind: 'decision', data: DECISION });
  assert.equal(files.readLog(dir)[0].session, 's1');
  assert.match(call('read', {}).text, /0 of 4 stages done, 1 decisions/);
});

test('a project still in Markdown is read as it is, and never written', () => {
  const home = homeOf(makeOld().dir);
  assert.match(read(home, {}), /still keeps its data in Markdown/);
  assert.doesNotMatch(read(home, { what: 'decisions' }), /No decision|none yet/);
  assert.equal(files.isStore(home.dir), false);
});

test('hundreds of blanks in a row freeze nothing', () => {
  const { dir } = makeOld();
  const wide = ' '.repeat(100_000);
  write(at(dir, 'decisions.md'), `## T${wide}x\n### a${wide}b\n- **c${wide}d** — e${wide}f\n${'\n'.repeat(100_000)}g`);
  write(at(dir, 'plans/site.md'), `# P${wide}x\n### A. t${wide}x\n- Test (a${wide}b): c\n#### A1. u${wide}x\n- [x] A1.1 v${wide}x`);
  const t = Date.now();
  assert.equal(convert(dir).plans.site.letters[0].tasks[0].steps[0].done, true);
  assert.ok(Date.now() - t < 1500, `${Date.now() - t} ms`);
});

test('two documents whose names give the same id are both kept', () => {
  const { dir } = makeOld();
  for (const name of ['Costs.md', 'costs!.md']) write(at(dir, name), `# ${name}\n\nx\n`);
  assert.ok(Object.keys(convert(dir).documents).filter((id) => /^costs/.test(id)).length >= 2);
});

test('for who only shows it, a value of the wrong type is left out and told', () => {
  const { dir } = makeStore();
  write(at(dir, 'plan.json'), JSON.stringify({ version: 4, project: { a: 1 }, stages: [{ id: 'site', name: ['x'], type: 'boat' }, { name: 'no id' }, 3] }));
  write(at(dir, 'stages/02-the-site/stage.json'), '{"id":"site","topics":"none","goal":3}');
  const data = files.sound(files.load(dir));
  assert.deepEqual(data.plan, { version: 4, stages: [{ id: 'site', name: 'site', type: 'quick_task', status: 'todo' }] });
  assert.deepEqual(data.stages.site, { goal: '3' });
  assert.deepEqual(data.broken.map((b) => b.file), ['plan.json', 'stages/02-the-site/stage.json']);
});

test('a line the program has no place for is kept in the data too, and goes only with the user\'s yes', () => {
  const { dir } = makeOld();
  // two chapters of a decisions file: a date for a title, and prose with no decision in it
  write(at(dir, 'decisions.md'), '# Decisions\n\n## 2026-01-09 — The colour of the sign\n- The sign is painted green, like the door.\n- Why: the paint was already there.\n');
  const out = cli(dir, ['convert']).stdout;
  const data = files.load(dir);
  assert.deepEqual(data.broken, []);
  const all = JSON.stringify([data.decisions, data.documents, data.stages]);
  for (const words of ['painted green, like the door', 'the paint was already there']) assert.ok(all.includes(words), `${words}\n${out}`);
  assert.match(out, /they are all in the document conversion-leftovers/);
  save(homeOf(dir), 'document', { id: 'old-words', title: 'Old words', words: 'One line.' });
  refused(() => save(homeOf(dir), 'document', { id: 'old-words', remove: true }), /gone for good/);
  save(homeOf(dir), 'document', { id: 'old-words', remove: true }, { ok: true });
  assert.equal(files.load(dir).documents['old-words'], undefined);
});

test('the folders the conversion empties go; one that holds something else stays', () => {
  const { dir } = makeOld();
  write(at(dir, 'reports/one.md'), '# One\n\nA report.\n');
  write(at(dir, 'maps/two.md'), '# Two\n\nA map.\n');
  write(at(dir, 'maps/two.html'), '<p>drawn</p>');
  cli(dir, ['convert']);
  assert.deepEqual(['plans', 'reports', 'decisions', 'maps'].filter((f) => fs.existsSync(at(dir, f))), ['maps']);
  assert.deepEqual(fs.readdirSync(at(dir, 'maps')), ['two.html']);
});

test('a decision taken by Claude and waiting for the user\'s word is Claude\'s, not the user\'s', () => {
  const { dir } = makeOld();
  write(at(dir, 'decisions.md'), '# Decisions\n\n## The site\n### Words\n- **A list of 700 words** — short ones; decided by Claude, the user has to confirm it; 2026-01-09\n- **The list in a file** — easy to change; the user asked Claude for it; 2026-01-09\n');
  const { decisions } = convert(dir).decisions;
  const by = (id) => decisions.find((d) => d.id === id).by;
  assert.deepEqual([by('a-list-of-700-words'), by('the-list-in-a-file')], ['claude', 'user']);
});
test('an odd id of a stage is mended by the conversion, and results with no stage are told', () => {
  const { dir } = makeOld();
  const file = at(dir, 'plan.json');
  write(file, fs.readFileSync(file, 'utf8').replace('"id":"rules"', '"id":"Rules_1"'));
  write(at(dir, 'reviews/gone.json'), '{"v":1,"round":1,"findings":[]}');
  const { status, stdout, stderr } = spawnSync(process.execPath, [path.join(__dirname, '..', '..', 'store', 'cli.js'), 'convert'], { cwd: dir, encoding: 'utf8' });
  assert.equal(status, 0, stderr);
  assert.match(stdout, /only in the archive:\n- reviews\/gone\.json \(its stage is not in the plan\)/);
});
