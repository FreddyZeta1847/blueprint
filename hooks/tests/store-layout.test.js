/*
 * Tests of the folders of blueprint/ (store/layout.js and the reading and writing of store/files.js):
 * one numbered folder for each stage, what is in it, the copies and full-plan.json made again at every
 * save, the folders that follow the plan, what git leaves out.
 *
 * Run: node --test hooks/tests/store-layout.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { cleanup, write } = require('./helpers');
const { makeStore, saveNew, refused, at, AREA, DECISION, PLAN, TECHNICAL } = require('./store.helpers');
const { save, move } = require('../../store/ops');
const files = require('../../store/files');
const { problems } = require('../../store/rules');
const { FILES } = require('../../store/schema');

test.after(cleanup);

const json = (dir, rel) => JSON.parse(fs.readFileSync(at(dir, rel), 'utf8'));
const tree = (dir) => fs.readdirSync(path.join(dir, 'blueprint'), { recursive: true }).map((f) => String(f).replace(/\\/g, '/')).filter((f) => f.endsWith('.json')).sort();
const folders = (dir) => fs.readdirSync(at(dir, 'stages')).sort();

/** A decision taken while the rules are discussed, a plan, a document, findings and counts. */
function full() {
  const s = makeStore();
  save(s.home, 'area', AREA);
  save(s.home, 'decision', { ...DECISION, stage: 'rules' });
  for (const text of [PLAN, TECHNICAL]) save(s.home, 'plan', { stage: 'site', text });
  save(s.home, 'document', { id: 'costs', stage: 'prices', title: 'Costs', words: 'What we pay.', sections: [{ title: 'Every month', text: 'Ten euro a month.' }] });
  save(s.home, 'document', { id: 'readers', title: 'Who reads', words: 'The readers.', sections: [{ text: 'Everybody.' }] });
  save(s.home, 'review', { stage: 'site', tools: ['code-review'], findings: [{ id: 'f1', letter: 'A', tool: 'code-review', severity: 'low', text: 'a typo', status: 'open' }] });
  return s;
}

test('one folder for each stage, with its number and its name, and in it only the files that say something', () => {
  const { dir } = full();
  assert.deepEqual(tree(dir), [
    'full-plan.json', 'plan.json',
    'project/analysis.json', 'project/behaviour.json', 'project/context.json',
    'stages/01-the-rules/behaviour.json', 'stages/01-the-rules/stage.json',
    'stages/02-the-site/plan.json', 'stages/02-the-site/review.json', 'stages/02-the-site/stage.json', 'stages/02-the-site/technical-plan.json',
    'stages/03-demo-for-the-staff/stage.json',
    'stages/04-what-the-hosting-costs/analysis.json', 'stages/04-what-the-hosting-costs/stage.json',
  ]);
  const stage = json(dir, 'stages/02-the-site/stage.json');
  assert.deepEqual([stage.id, stage.name, stage.type, stage.status], ['site', 'The site', 'implementation', 'todo']);
  for (const rel of tree(dir)) {
    const fields = FILES[rel] || FILES[rel.replace(/^stages\/[^/]+/, 'stages/*')];
    if (rel !== 'full-plan.json') assert.deepEqual(problems(fields, json(dir, rel)), [], rel);
  }
});

test('the plan is in two files, and is one again when it is read', () => {
  const { dir, load } = full();
  const plain = json(dir, 'stages/02-the-site/plan.json');
  const technical = json(dir, 'stages/02-the-site/technical-plan.json');
  assert.equal(plain.letters[0].tasks[0].steps.length, 2);
  assert.ok(!JSON.stringify(plain).includes('render(books)') && !plain.approach);
  assert.equal(technical.letters[0].tasks[0].gives, '`render(books)`');
  assert.ok(!JSON.stringify(technical).includes('The search'));
  const { site } = load().plans;
  assert.deepEqual([site.approach, site.letters[0].tasks[0].gives, site.letters[0].tasks[0].steps.length], ['one page, one server', '`render(books)`', 2]);
});

test('what is read and saved with no change writes nothing, and the decisions stay in the order they were taken', () => {
  const { dir, home, load } = full();
  saveNew(home, { ...DECISION, id: 'fines', question: 'Are there fines?', title: 'Fines' });
  assert.deepEqual(load().decisions.decisions.map((d) => d.id), ['loan-length', 'fines']);
  const data = load();
  const before = files.textsOf(data);
  const seen = () => tree(dir).map((rel) => [rel, fs.statSync(at(dir, rel)).mtimeMs]);
  const times = seen();
  files.save(dir, data, before);
  assert.deepEqual(seen(), times);
  assert.deepEqual(files.textsOf(load()), before);
});

test('the numbers of the folders follow the plan: a stage put in the middle, renamed, taken out', () => {
  const { dir, home, load } = full();
  save(home, 'stage', { id: 'mockup', name: 'Mockup', type: 'delivery', before: 'site' });
  assert.deepEqual(folders(dir), ['01-the-rules', '02-mockup', '03-the-site', '04-demo-for-the-staff', '05-what-the-hosting-costs']);
  assert.equal(load().plans.site.letters.length, 2, 'everything went with it');
  assert.equal(json(dir, 'stages/03-the-site/review.json').findings.length, 1);
  save(home, 'stage', { id: 'site', name: 'Il sito: pagine & libri' });
  assert.ok(folders(dir).includes('03-il-sito-pagine-libri'));
  save(home, 'stage', { id: 'mockup', remove: true, because: 'no need' }, { ok: true });
  assert.deepEqual(folders(dir).filter((f) => f !== 'removed'), ['01-the-rules', '02-il-sito-pagine-libri', '03-demo-for-the-staff', '04-what-the-hosting-costs']);
});

test('two folders that take each other\'s place both arrive', () => {
  const { dir, load } = full();
  const data = load();
  const before = files.textsOf(data);
  const [a, b, c, d] = data.plan.stages;
  data.plan.stages = [b, a, d, c];
  files.save(dir, data, before);
  assert.deepEqual(folders(dir), ['01-the-site', '02-the-rules', '03-what-the-hosting-costs', '04-demo-for-the-staff']);
  assert.equal(load().plans.site.letters.length, 2);
});

test('a folder with an old number is read by the id inside it, and gets its name back at the next save', () => {
  const { dir, home, load } = full();
  fs.renameSync(at(dir, 'stages/02-the-site'), at(dir, 'stages/09-old-name'));
  assert.equal(load().plans.site.letters.length, 2);
  save(home, 'stage', { id: 'demo', goal: 'Show it' });
  assert.ok(folders(dir).includes('02-the-site') && !folders(dir).includes('09-old-name'));
});

test('each stage keeps its decisions as it left them, and the project has the ones of today', () => {
  const { dir, home } = full();
  move(home, { stage: 'site', to: 'open', ok: true });
  save(home, 'change', { id: 'loan-length', choice: 'Two weeks', short: 'A loan lasts two weeks.', because: 'readers asked for it', by: 'user' });
  const [today] = json(dir, 'project/behaviour.json').decisions;
  assert.deepEqual([today.choice, today.changes.length], ['Two weeks', 1]);
  const [old] = json(dir, 'stages/01-the-rules/behaviour.json').decisions;
  assert.deepEqual([old.choice, old.event, old.changed_later_in], ['Three weeks', 'new', 'site']);
  const copy = json(dir, 'stages/02-the-site/behaviour.json');
  assert.equal(copy.copy_of, 'project/behaviour.json');
  const [now] = copy.decisions;
  assert.deepEqual([now.choice, now.event, now.before, now.before_stage, now.because], ['Two weeks', 'changed', 'Three weeks', 'rules', 'readers asked for it']);
});

test('a copy changed by hand is made again, and is never read as the truth', () => {
  const { dir, home, load } = full();
  const rel = 'stages/01-the-rules/behaviour.json';
  const was = fs.readFileSync(at(dir, rel), 'utf8');
  write(at(dir, rel), was.replace('Three weeks', 'Ten years'));
  assert.equal(load().decisions.decisions[0].choice, 'Three weeks');
  save(home, 'stage', { id: 'demo', goal: 'Show it' });
  assert.equal(fs.readFileSync(at(dir, rel), 'utf8'), was);
});

test('full-plan.json holds every stage in order, with all its files but the results of this computer', () => {
  const { dir } = full();
  const { stages } = json(dir, 'full-plan.json');
  assert.deepEqual(stages.map((s) => s.folder), folders(dir).map((f) => `stages/${f}`));
  for (const { folder, ...held } of stages) {
    const there = fs.readdirSync(at(dir, folder)).filter((f) => f !== 'review.json').sort();
    assert.deepEqual(Object.keys(held).sort(), there, folder);
    for (const [name, value] of Object.entries(held)) assert.deepEqual(value, json(dir, `${folder}/${name}`), `${folder}/${name}`);
  }
});

test('what the panel writes between the reading and the saving is not written over', () => {
  const { dir, load } = full();
  const data = load();
  const before = files.textsOf(data);
  const rel = 'stages/02-the-site/review.json';
  write(at(dir, rel), JSON.stringify({ ...json(dir, rel), sent: 'now' }));
  data.stages.demo.goal = 'Show it';
  files.save(dir, data, before);
  assert.equal(json(dir, rel).sent, 'now');
  assert.equal(json(dir, 'stages/03-demo-for-the-staff/stage.json').goal, 'Show it');
});

test('git leaves out the results of this computer and full-plan.json, and nothing else', () => {
  const { dir, home } = full();
  write(at(dir, 'stages/02-the-site/tests.json'), '{"groups":{}}');
  write(at(dir, 'stages/02-the-site/tests--server.json'), '{"groups":{}}');
  execFileSync('git', ['init', '-q'], { cwd: dir });
  const out = execFileSync('git', ['ls-files', '--others', '--ignored', '--exclude-standard'], { cwd: dir, encoding: 'utf8' }).trim().split('\n').filter((f) => f.startsWith('blueprint/')).sort();
  assert.deepEqual(out, ['full-plan.json', ...['review.json', 'tests--server.json', 'tests.json'].map((f) => `stages/02-the-site/${f}`)].map((f) => `blueprint/${f}`));
  // what the person wrote in it stays, a line put out of use too
  write(at(dir, '.gitignore'), '# mine\n#full-plan.json\nstages/**/tests.json\nstages/**/tests--*.json\nstages/**/review.json');
  save(home, 'stage', { id: 'demo', goal: 'Show it' });
  assert.doesNotMatch(fs.readFileSync(at(dir, '.gitignore'), 'utf8'), /^full-plan/m);
});

test('what cannot be understood stops every writing, and is told with its file', () => {
  const change = (home) => () => save(home, 'stage', { id: 'demo', goal: 'Show it' });
  const twice = full();
  fs.cpSync(at(twice.dir, 'stages/02-the-site'), at(twice.dir, 'stages/07-copy'), { recursive: true });
  assert.match(refused(change(twice.home)), /stages\/07-copy\/stage\.json cannot be read .*same stage, «site»/);
  const letters = full();
  const rel = at(letters.dir, 'stages/02-the-site/technical-plan.json');
  write(rel, fs.readFileSync(rel, 'utf8').replace('"id": "A"', '"id": "Z"'));
  assert.match(refused(change(letters.home)), /technical-plan\.json cannot be read .*speaks of Z/);
  const gone = full();
  fs.rmSync(at(gone.dir, 'stages/02-the-site/stage.json'));
  assert.match(refused(change(gone.home)), /02-the-site\/stage\.json cannot be read .*missing/);
});

test('counts and findings left alone in a folder, or unreadable, stop nothing', () => {
  const { dir, home, load } = full();
  write(at(dir, 'stages/08-moved-away/tests.json'), '{"groups":{}}');
  write(at(dir, 'stages/02-the-site/tests.json'), '{ half');
  save(home, 'stage', { id: 'demo', goal: 'Show it' });
  assert.equal(load().stages.demo.goal, 'Show it');
  assert.equal(fs.readFileSync(at(dir, 'stages/02-the-site/tests.json'), 'utf8'), '{ half');
});

test('a stage taken out of the plan keeps its files, under removed/', () => {
  const { dir, home, load } = full();
  save(home, 'stage', { id: 'prices', remove: true, because: 'the hosting is given' }, { ok: true });
  assert.ok(fs.existsSync(at(dir, 'stages/removed/prices/analysis.json')));
  assert.equal(load().documents.costs.title, 'Costs');
  assert.ok(!load().plan.stages.some((s) => s.id === 'prices'));
});

test('an id of plan.json that is no id stops every writing, and is never a place on the disk', () => {
  const { dir, home } = full();
  const rel = at(dir, 'plan.json');
  write(rel, fs.readFileSync(rel, 'utf8').replace('"id": "prices"', '"id": "../../prices"'));
  assert.match(refused(() => save(home, 'stage', { id: 'demo', goal: 'x' })), /plan\.json cannot be read .*lowercase words/);
});
test('a save that cannot finish leaves everything as it was: a decision that goes to another file is not lost', () => {
  const { home, dir, load } = makeStore();
  save(home, 'area', AREA);
  save(home, 'decision', DECISION);
  const data = load();
  const before = files.textsOf(data);
  data.decisions.decisions[0].type = 'architecture';
  const { renameSync, writeFileSync } = fs;
  const busy = (to) => { if (/project.architecture\.json$/.test(String(to))) throw Object.assign(new Error('EBUSY: another program holds it'), { code: 'EBUSY' }); };
  Object.assign(fs, { renameSync: (from, to) => { busy(to); return renameSync(from, to); }, writeFileSync: (to, ...more) => { busy(to); return writeFileSync(to, ...more); } });
  try { assert.throws(() => files.save(dir, data, before), /EBUSY/); } finally { Object.assign(fs, { renameSync, writeFileSync }); }
  assert.deepEqual(load().decisions.decisions.map((d) => [d.id, d.type]), [['loan-length', 'behaviour']]);
  assert.deepEqual(fs.readdirSync(at(dir, 'project')).filter((f) => f.endsWith('.tmp')), [], 'nothing half written is left');
  files.save(dir, data, before);
  assert.equal(load().decisions.decisions[0].type, 'architecture');
});

test('what is not saved is not called saved: the results file cannot be read', () => {
  const { home, dir } = makeStore();
  write(at(dir, 'stages/02-the-site/review.json'), '{ broken');
  assert.match(refused(() => save(home, 'review', { stage: 'site', tools: ['x'], findings: [] })), /02-the-site\/review\.json cannot be read[^]*take it away/);
});

test('the counts of a worktree with a dot in its name are read, and stop no save', () => {
  const { home, dir, load } = makeStore();
  write(at(dir, 'stages/02-the-site/tests--fix-3.5.json'), '{"stage":"site","v":1,"groups":{"A":{"passed":1,"total":1}}}');
  save(home, 'area', AREA);
  assert.equal(load().checks['site--fix-3.5'].groups.A.passed, 1);
});

test('the results of another stage left in a folder are not this one\'s', () => {
  const { dir, load } = makeStore();
  write(at(dir, 'stages/02-the-site/tests.json'), '{"stage":"old","v":1,"groups":{"A":{"passed":1,"total":1}}}');
  write(at(dir, 'stages/02-the-site/review.json'), '{"stage":"old","v":1,"round":1,"findings":[]}');
  const { checks, reviews } = load();
  assert.deepEqual([checks, reviews], [{}, {}]);
});

test('a folder where only results of this computer are left gives way to its stage', () => {
  const { home, dir, load } = makeStore();
  write(at(dir, 'stages/02-new-name/tests.json'), '{"stage":"site","v":1,"groups":{"A":{"passed":1,"total":1}}}');
  save(home, 'stage', { id: 'site', name: 'New name' });
  assert.deepEqual(fs.readdirSync(at(dir, 'stages')).filter((f) => f.startsWith('02-')), ['02-new-name']);
  assert.equal(load().checks['site--main'].groups.A.passed, 1, 'they were its own');
  // those of a stage of another branch are kept aside: they are in no history of git
  write(at(dir, 'stages/02-last-name/review.json'), '{"stage":"other","v":1,"round":1,"findings":[]}');
  save(home, 'stage', { id: 'site', name: 'Last name' });
  assert.deepEqual(fs.readdirSync(at(dir, 'stages')).filter((f) => f.startsWith('02-')), ['02-last-name']);
  assert.match(fs.readFileSync(at(dir, 'stages/removed/02-last-name/review.json'), 'utf8'), /"other"/);
  assert.deepEqual([load().reviews, load().broken], [{}, []]);
});

test('the same id twice, an empty item, a document with no id: told, never dropped in silence', () => {
  const told = (put) => { const s = makeStore(); save(s.home, 'area', AREA); save(s.home, 'decision', DECISION); put(s.dir); return s.load().broken.map((b) => `${b.file}: ${b.why}`).join('\n'); };
  const doc = (id) => JSON.stringify({ stage: 'site', documents: [{ id, title: 'Costs' }] });
  assert.match(told((dir) => write(at(dir, 'project/architecture.json'), JSON.stringify({ decisions: [{ ...DECISION, type: 'architecture' }] }))), /project\/architecture\.json: the decision «loan-length» is in project\/behaviour\.json too/);
  assert.match(told((dir) => { write(at(dir, 'stages/01-the-rules/analysis.json'), doc('costs')); write(at(dir, 'stages/02-the-site/analysis.json'), doc('costs')); }), /02-the-site\/analysis\.json: another document has the id «costs»/);
  assert.match(told((dir) => write(at(dir, 'stages/02-the-site/analysis.json'), '{"documents":[{"title":"x"}]}')), /no "id"/);
  assert.match(told((dir) => write(at(dir, 'stages/02-the-site/analysis.json'), '{"documents":[],"mine":1}')), /not its own: mine/);
  assert.match(told((dir) => write(at(dir, 'project/behaviour.json'), '{"decisions":[null]}')), /behaviour\.json: a list in it has an empty item/);
});
