/*
 * Tests of store/ops.js: what Claude can save, move and tick, and what is refused with which words.
 *
 * Run: node --test hooks/tests/store-ops.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawnSync } = require('child_process');
const { makeProject, cleanup, write } = require('./helpers');
const { ANSWERS, makeStore, saveNew, refused, at, AREA, DECISION, PLAN, TECHNICAL } = require('./store.helpers');
const { save, move, tick, homeOf, childDir } = require('../../store/ops');
const files = require('../../store/files');
const { problems } = require('../../store/rules');
const { HISTORY } = require('../../store/schema');

test.after(cleanup);

const withDecision = () => { const s = makeStore(); save(s.home, 'area', AREA); save(s.home, 'decision', DECISION); return s; };

// ---------------------------------------------------------------- fields

test('an unknown field is refused, with the list of the right ones, and nothing is written', () => {
  const { home, load } = makeStore();
  const said = refused(() => save(home, 'area', { ...AREA, colour: 'red' }));
  assert.match(said, /no field called "colour"; the fields are id, name, words, elements, notes/);
  assert.equal(load().decisions.areas.length, 0);
});

test('a missing field is told with what goes in it', () => {
  const { home } = makeStore();
  save(home, 'area', AREA);
  const { title, more, ...rest } = DECISION;
  const said = refused(() => save(home, 'decision', rest));
  assert.match(said, /"title" is missing: the subject, never the answer/);
  assert.match(said, /"more" is missing/);
});

test('a list of records is all or nothing', () => {
  const { home, load } = makeStore();
  refused(() => save(home, 'area', [AREA, { id: 'fines' }]));
  assert.equal(load().decisions.areas.length, 0);
});

test('a change gives only some fields; null takes one away; keyed lists merge by key', () => {
  const { home, load } = makeStore();
  save(home, 'context', { answers: [{ id: 'timing', source: 'open', text: 'when?' }] });
  const timing = () => load().context.answers.filter((a) => a.id === 'timing');
  assert.deepEqual(timing().map((a) => a.source), ['open']);
  save(home, 'context', { pace: null, answers: [{ id: 'timing', source: 'user', text: 'June' }] });
  assert.equal(load().context.pace, undefined);
  assert.equal(timing()[0].text, 'June');
  assert.equal(load().context.answers.length, ANSWERS.length, 'the others stay');
  save(home, 'context', { answers: [{ id: 'timing', remove: true }] });
  assert.equal(timing().length, 0);
});

test('the card is confirmed only when nothing is open', () => {
  const { home, load } = makeStore();
  save(home, 'context', { answers: [{ id: 'timing', source: 'open', text: 'when?' }] });
  assert.match(refused(() => save(home, 'context', { confirmed: '2026-01-02' })), /Still open: timing/);
  save(home, 'context', { answers: [{ id: 'timing', remove: true }] });
  assert.match(refused(() => save(home, 'context', { confirmed: '2026-01-02' })), /With no answer yet: timing/);
  save(home, 'context', { confirmed: '2026-01-02', answers: [{ id: 'timing', source: 'not_needed', text: 'no date' }] });
  assert.equal(load().context.confirmed, '2026-01-02');
});

// ---------------------------------------------------------------- decisions

test('a decision takes the date, and the stage in progress, by itself', () => {
  const { home, load } = makeStore();
  save(home, 'area', AREA);
  move(home, { stage: 'rules', to: 'open' });
  save(home, 'decision', DECISION);
  const [d] = load().decisions.decisions;
  assert.equal(d.stage, 'rules');
  assert.match(d.date, /^\d{4}-\d{2}-\d{2}$/);
  assert.equal(files.readLog(home.dir)[0].what, 'added');
});

test('what a decision is about must exist, and be of its type', () => {
  const { home } = makeStore();
  assert.match(refused(() => save(home, 'decision', DECISION)), /is about an area, and there is no area «loans»/);
  save(home, 'area', AREA);
  assert.match(refused(() => save(home, 'decision', { ...DECISION, type: 'architecture' })), /there is no element «loans»/);
});

test('a hard decision is never Claude\'s: refused, and the refusal is kept', () => {
  const { home, load } = makeStore();
  save(home, 'area', AREA);
  assert.match(refused(() => save(home, 'decision', { ...DECISION, hard: true })), /hard to change and decided by Claude/);
  assert.equal(load().decisions.decisions.length, 0);
  assert.equal(files.readLog(home.dir)[0].what, 'refused');
  assert.match(refused(() => save(home, 'decision', { ...DECISION, hard: true, by: 'user' })), /"rejected" must hold the options it beat/);
  save(home, 'decision', { ...DECISION, hard: true, by: 'user', rejected: [{ what: 'two weeks', why: 'short' }] });
  assert.match(refused(() => save(home, 'decision', { id: DECISION.id, by: 'claude', hard: false, change_cost: 'none' })), /is hard to change, and this says it is easy to change\. Ask the user/);
  assert.match(refused(() => save(home, 'change', { id: DECISION.id, choice: 'A month', because: 'x' })), /Ask the user/, 'nor changed without saying who');
  assert.match(refused(() => save(home, 'decision', { id: DECISION.id, retire: 'x' })), /Ask the user/, 'nor retired');
  save(home, 'change', { id: DECISION.id, by: 'user', choice: 'A month', because: 'readers asked' });
});

test('a choice that changes keeps the old one, with its stage, its date and why', () => {
  const { home, load } = withDecision();
  move(home, { stage: 'rules', to: 'open' });
  assert.match(refused(() => save(home, 'change', { id: 'loan-length', choice: 'A month' })), /Say why in "because"/);
  save(home, 'change', { id: 'loan-length', choice: 'A month', short: 'A loan lasts a month.', why: 'Books are long.', because: 'readers asked' });
  const [d] = load().decisions.decisions;
  assert.equal(d.choice, 'A month');
  assert.deepEqual({ ...d.changes[0], date: 'x', before_date: 'x' }, { stage: 'rules', date: 'x', by: 'claude', before: 'Three weeks', before_by: 'claude', before_date: 'x', before_why: DECISION.why, before_words: `${DECISION.short} ${DECISION.more}`, why: 'readers asked' });
  save(home, 'decision', { id: 'loan-length', title: 'How long' });
  assert.equal(load().decisions.decisions[0].changes.length, 1);
});

test('what is said beside «retire» is refused, not dropped in silence', () => {
  const { home, load } = withDecision();
  assert.match(refused(() => save(home, 'decision', { id: 'loan-length', retire: 'x', title: 'Loans', about: ['books'] })), /title, about[^]*first/);
  assert.equal(load().decisions.decisions[0].retired, undefined);
});

test('a decision is retired, never deleted', () => {
  const { home, load } = withDecision();
  save(home, 'decision', { id: 'loan-length', retire: 'loans are free now' });
  assert.equal(load().decisions.decisions[0].retired.why, 'loans are free now');
});

test('the same question twice, and too many important ones, are told', () => {
  const { home } = withDecision();
  assert.match(save(home, 'decision', { ...DECISION, id: 'length' }).text, /already answered by «loan-length»/);
  const four = ['a', 'b', 'c', 'd'].map((x) => ({ ...DECISION, id: `x-${x}`, question: `${x}?`, stage: 'rules', important: true }));
  assert.match(saveNew(home, four).text, /4th important decision/);
});

test('an area in use is not taken out', () => {
  const { home } = withDecision();
  assert.match(refused(() => save(home, 'area', { id: 'loans', remove: true })), /used by decision loan-length/);
});

// ---------------------------------------------------------------- architecture, contracts, paths

const PAIR = [{ id: 'page', name: 'The page', group: 'app', kind: 'ours', words: 'Shows the books.' }, { id: 'server', name: 'The server', group: 'app', kind: 'ours', words: 'Keeps the books.' }];

test('an element needs its group, a contract its two ends, a path real messages', () => {
  const { home, load } = makeStore();
  assert.match(refused(() => save(home, 'element', PAIR)), /there is no group «app»/);
  save(home, 'group', { id: 'app', name: 'The app' });
  save(home, 'element', PAIR);
  assert.match(refused(() => save(home, 'contract', { id: 'books', title: 'The books', from: 'server' })), /"to" is missing/);
  save(home, 'contract', { id: 'books', title: 'The books', from: 'server', to: 'page', messages: [{ name: 'list' }] });
  assert.match(refused(() => save(home, 'path', { id: 'open', name: 'The page opens', steps: [{ kind: 'message', contract: 'books', message: 'cover' }] })), /no message «cover»; it has list/);
  const steps = [{ kind: 'message', contract: 'books', message: 'list' }];
  assert.match(save(home, 'path', { id: 'open', name: 'The page opens', steps }).text, /last step should be an `end`/);
  save(home, 'path', { id: 'open', steps: [...steps, { kind: 'end', at: 'page', words: 'the books are there' }] });
  assert.equal(load().contracts.paths[0].steps.length, 2);
});

// ---------------------------------------------------------------- the plan, its phases

test('a discussion: a topic crosses Claude\'s phases at once, never the user\'s', () => {
  const { home, load } = makeStore();
  move(home, { stage: 'rules', to: 'open' });
  move(home, { stage: 'rules', topic: 'Loans', to: 'proposal' });
  assert.match(refused(() => move(home, { stage: 'rules', topic: 'Loans', to: 'decision' })), /"convergence" comes first/);
  move(home, { stage: 'rules', topic: '1', to: 'convergence' });
  assert.match(move(home, { stage: 'rules', topic: 'Loans', to: 'done' }).text, /Next topic: «Fines»/);
  assert.match(refused(() => move(home, { stage: 'rules', to: 'done', outcome: 'ok' })), /neither done nor postponed/);
  move(home, { stage: 'rules', topic: 'Fines', to: 'postponed', reason: 'later' });
  assert.match(refused(() => move(home, { stage: 'rules', to: 'done' })), /say in "outcome"/i);
  assert.match(move(home, { stage: 'rules', to: 'done', outcome: 'Three weeks.' }).text, /Next: site/);
  const { rules } = load().stages;
  assert.equal(rules.outcome, 'Three weeks.');
  assert.ok(rules.opened && rules.closed);
  assert.deepEqual(rules.topics[0].phases.map((p) => p.id), ['proposal', 'convergence', 'recap']);
});

test('opening a stage tells what the user wrote for it, once', () => {
  const { home, dir } = makeStore();
  write(at(dir, 'project/notes.json'), JSON.stringify({ notes: [{ stage: 'prices', text: 'ask Anna first' }] }));
  assert.match(move(home, { stage: 'prices', to: 'open' }).text, /ask Anna first/);
  assert.doesNotMatch(move(home, { stage: 'prices', to: 'do' }).text, /ask Anna/);
});

test('an optional phase is left out only with a reason, a mandatory one never', () => {
  const { home } = makeStore();
  move(home, { stage: 'demo', to: 'open' });
  move(home, { stage: 'demo', to: 'prepare' });
  assert.match(refused(() => move(home, { stage: 'demo', to: 'deliver' })), /skipped without a reason/);
  move(home, { stage: 'demo', to: 'deliver', skip: { id: 'rehearse', reason: 'nobody else sees it' } });
  assert.match(refused(() => move(home, { stage: 'demo', to: 'done', outcome: 'shown' })), /done before the phase "feedback"/);
});

test('what is finished changes only with the user\'s yes', () => {
  const { home } = makeStore();
  for (const to of ['open', 'do', 'check', 'report']) move(home, { stage: 'prices', to });
  move(home, { stage: 'prices', to: 'done', outcome: 'Ten euro.' });
  assert.match(refused(() => save(home, 'stage', { id: 'prices', name: 'Costs' })), /user's yes/);
  save(home, 'stage', { id: 'prices', name: 'Costs' }, { ok: true });
  assert.match(refused(() => save(home, 'stage', { id: 'prices', remove: true })), /Ask the user/);
});

test('a new stage goes where it is said', () => {
  const { home, load } = makeStore();
  save(home, 'stage', { id: 'mockup', name: 'Mockup', type: 'delivery', before: 'site' });
  assert.deepEqual(load().plan.stages.map((s) => s.id), ['rules', 'mockup', 'site', 'demo', 'prices']);
});

// ---------------------------------------------------------------- the build

const building = () => {
  const s = withDecision();
  save(s.home, 'plan', { stage: 'site', text: PLAN });
  save(s.home, 'plan', { stage: 'site', text: TECHNICAL });
  for (const to of ['open', 'plan', 'build']) move(s.home, { stage: 'site', to });
  return s;
};

test('the two texts make one plan: letters, sessions, sub-tasks and how they are built', () => {
  const { load } = building();
  const { site } = load().plans;
  assert.deepEqual(site.letters.map((l) => [l.id, l.session, l.tasks.length]), [['A', 'Pages', 1], ['B', 'Server', 1]]);
  assert.equal(site.letters[0].tasks[0].gives, '`render(books)`');
  assert.equal(site.letters[0].tasks[0].work.length, 2);
  assert.deepEqual(site.decisions, ['loan-length']);
  assert.deepEqual(site.rules, ['Node 18']);
});

test('a plan written again keeps the ticks and the letters it does not name', () => {
  const { home, load } = building();
  tick(home, { steps: ['A1.1'] });
  save(home, 'plan', { stage: 'site', text: '### A. The list of books\nEvery book, with its cover.\n' });
  const { letters } = load().plans.site;
  assert.equal(letters.length, 2);
  assert.equal(letters[0].words, 'Every book, with its cover.');
  assert.equal(letters[0].tasks[0].steps[0].done, true);
});

test('the build is left only when every sub-task is ticked', () => {
  const { home, dir } = building();
  assert.match(tick(home, { steps: ['A1'] }).text, /2 of 3 done\. Next: B1\.1 The table/);
  assert.match(refused(() => tick(home, { steps: ['C9'] })), /no sub-task «C9»\. Still open: B1\.1/);
  assert.match(refused(() => move(home, { stage: 'site', to: 'test' })), /not ticked: B1\.1/);
  // a session building one part ticks its own copy, and the main one carries it over
  const copy = path.join(dir, '.claude', 'worktrees', 'server');
  fs.mkdirSync(path.join(copy, 'blueprint'), { recursive: true });
  write(path.join(copy, '.git'), 'gitdir: ../../../.git/worktrees/server\n');
  const child = homeOf(copy);
  assert.equal(child.child, 'server');
  assert.match(tick(child, { steps: ['B1.1'] }).text, /1 of 1 done/);
  assert.match(refused(() => tick(child, { steps: ['A1.1'] })), /no sub-task «A1\.1»/);
  assert.match(refused(() => save(child, 'area', AREA)), /only ticks its own sub-tasks/);
  assert.match(refused(() => move(home, { stage: 'site', to: 'test' })), /from: "Server"/);
  assert.match(tick(home, { from: 'Server' }).text, /Carried from «Server»: 1/);
  assert.match(move(home, { stage: 'site', to: 'test' }).text, /test/);
});

test('the words of a decision that is the user\'s, or hard to change, do not change by themselves', () => {
  const { home, dir, load } = makeStore();
  save(home, 'area', AREA);
  save(home, 'decision', { ...DECISION, hard: true, by: 'user', rejected: [{ what: 'a month', why: 'too long' }] });
  assert.match(refused(() => save(home, 'decision', { id: DECISION.id, short: 'A loan lasts as long as one likes.' })), /changes what it says \(short\)\. Ask the user/);
  assert.match(refused(() => save(home, 'decision', { id: DECISION.id, rejected: [{ what: 'a month', why: 'dear' }] })), /\(rejected\)/);
  assert.match(refused(() => save(home, 'decision', { id: DECISION.id, title: 'No limit' })), /\(title\)/);
  save(home, 'decision', { id: DECISION.id, short: '“A loan lasts three weeks”' }); // the same words, dressed
  save(home, 'decision', { id: DECISION.id, change_cost: 'every date already given' }); // it was empty
  save(home, 'decision', { id: DECISION.id, short: 'It lasts three weeks, then a reminder.', by: 'user' });
  assert.equal(load().decisions.decisions[0].choice, DECISION.choice);
  for (const entry of files.readLog(dir)) assert.deepEqual(problems(HISTORY, entry), []);
  const last = files.readLog(dir).pop();
  assert.equal(last.what, 'reworded');
  assert.match(last.before, /A loan lasts three weeks/);
  assert.match(last.choice, /then a reminder/);
  save(home, 'decision', { ...DECISION, id: 'fines', title: 'Fines', question: 'Are there fines?' });
  save(home, 'decision', { id: 'fines', short: 'None at all.' }); // Claude's own, easy to change
});

test('a review: a new round keeps the one before', () => {
  const { home, dir, load } = building();
  const finding = { id: 'f1', tool: 'code-review', severity: 'high', text: 'it breaks', status: 'open', letter: 'A' };
  assert.match(save(home, 'review', { stage: 'site', tools: ['code-review'], findings: [finding] }).text, /round 1: 1 open/);
  save(home, 'review', { stage: 'site', findings: [{ id: 'f1', status: 'fixed', fix: 'a check' }] });
  assert.match(fs.readFileSync(at(dir, '.gitignore'), 'utf8'), /^stages\/\*\*\/review\.json$/m, 'out of git');
  save(home, 'review', { stage: 'site', new_round: true, tools: ['code-review'], findings: [] });
  const { site } = load().reviews;
  assert.equal(site.round, 2);
  assert.equal(site.history[0].findings[0].status, 'fixed');
});

// ---------------------------------------------------------------- files

test('a link is found wherever it is, whatever its name', () => {
  const { dir } = makeStore();
  const { dir: other } = makeProject({ vault: null });
  const link = (to, from) => fs.symlinkSync(to, from, process.platform === 'win32' ? 'junction' : 'dir');
  const mine = path.join(dir, 'blueprint');
  link(other, path.join(mine, 'vault-x'));
  link(other, path.join(mine, 'documents'));
  for (const rel of ['vault-x', 'vault-x/a.json', 'documents/vault-a.json', 'documents/a/b.json']) assert.equal(files.isOwn(path.join(mine, rel)), false, rel);
  link(mine, path.join(other, 'blueprint'));
  assert.equal(files.isOwn(path.join(other, 'blueprint', 'plan.json')), false);
  for (const own of [path.join(mine, 'plan.json'), path.join(dir, 'vault-old', 'a.md')]) assert.equal(files.isOwn(own), true, own);
});

test('nothing is written, nor read, through a link', () => {
  const { dir, home } = makeStore();
  const { dir: other } = makeProject({ vault: null });
  const [mine, theirs] = [path.join(dir, 'blueprint', 'stages'), path.join(other, 'stages')];
  fs.renameSync(mine, theirs);
  fs.symlinkSync(theirs, mine, process.platform === 'win32' ? 'junction' : 'dir');
  const read = () => fs.readFileSync(path.join(theirs, '02-the-site', 'stage.json'), 'utf8');
  const before = read();
  assert.match(refused(() => save(home, 'stage', { id: 'site', goal: 'Changed' })), /blueprint\/stages cannot be read \(it is a link/);
  assert.throws(() => files.writeWhole(dir, 'stages/02-the-site/stage.json', '{}'), /link/);
  assert.equal(read(), before);
  // the folder of one stage alone
  fs.rmSync(mine, { recursive: true });
  fs.mkdirSync(mine);
  fs.symlinkSync(path.join(theirs, '02-the-site'), path.join(mine, '02-the-site'), process.platform === 'win32' ? 'junction' : 'dir');
  assert.match(refused(() => save(home, 'stage', { id: 'site', goal: 'Changed' })), /02-the-site\/stage\.json cannot be read \(it is a link/);
  assert.equal(read(), before);
});

test('a topic closes with its sentence, and never with a question that became no decision', () => {
  const { home, load } = makeStore();
  save(home, 'area', AREA);
  move(home, { stage: 'rules', to: 'open' });
  save(home, 'stage', { id: 'rules', topics: [{ name: 'Loans', questions: [{ id: 'loan-length', question: 'How long?', options: [{ name: 'Three weeks' }] }, { id: 'loan-max', question: 'How many?', options: [{ name: 'Five' }] }] }] });
  move(home, { stage: 'rules', topic: 'Loans', to: 'convergence' });
  save(home, 'decision', DECISION);
  const close = () => move(home, { stage: 'rules', topic: 1, to: 'done', outcome: 'A loan lasts three weeks.' });
  assert.match(refused(close), /questions with no decision: loan-max/);
  assert.equal(load().stages.rules.topics[0].questions.length, 2, 'nothing was lost');
  save(home, 'stage', { id: 'rules', topics: [{ name: 'Loans', questions: [{ id: 'loan-max', remove: true }] }] });
  close();
  assert.equal(load().stages.rules.topics[0].text, 'A loan lasts three weeks.');
  move(home, { stage: 'rules', topic: 2, to: 'postponed', reason: 'later' });
  assert.equal(load().stages.rules.topics[1].postponed, 'later', 'by number too');
});

test('a topic of a closed discussion is opened again with the user\'s yes, and its stage with it', () => {
  const { home, load } = makeStore();
  move(home, { stage: 'rules', to: 'open' });
  for (const topic of [1, 2]) { move(home, { stage: 'rules', topic, to: 'convergence' }); move(home, { stage: 'rules', topic, to: 'done', outcome: 'Settled.' }); }
  move(home, { stage: 'rules', to: 'done', outcome: 'The rules are written.' });
  assert.equal(load().plan.stages[0].status, 'done');
  assert.match(refused(() => move(home, { stage: 'rules', topic: 'Loans', to: 'convergence' })), /ok: true/);
  move(home, { stage: 'rules', topic: 'Loans', to: 'convergence', ok: true });
  const { plan, stages } = load();
  assert.equal(plan.stages[0].status, 'in_progress');
  assert.deepEqual(stages.rules.topics.map((t) => Boolean(t.done)), [false, true]);
});

test('«open» with no stage opens the next one of the plan, and what is given for a stage may leave it out', () => {
  const { home, dir, load } = makeStore();
  assert.match(move(home, { to: 'open' }).text, /^rules «The rules»: opened/);
  assert.deepEqual(load().plan.stages.map((s) => s.status), ['in_progress', 'todo', 'todo', 'todo']);
  const said = spawnSync(process.execPath, [path.join(__dirname, '..', '..', 'store', 'cli.js'), 'save', 'plan', 'site'], { cwd: dir, input: JSON.stringify({ letters: [{ id: 'A', title: 'One' }] }), encoding: 'utf8' });
  assert.match(said.stdout, /the plan of site: 1 letter/, said.stderr);
});

test('with two stages in progress the tools ask which one', () => {
  const { home } = makeStore();
  for (const stage of ['prices', 'demo']) move(home, { stage, to: 'open' });
  assert.match(refused(() => move(home, { to: 'do' })), /Say which stage: .*prices.*demo|Say which stage: .*demo.*prices/);
});

test('a quick task has no plan: its topics are ticked by name', () => {
  const { home, load } = makeStore();
  save(home, 'stage', { id: 'prices', topics: [{ name: 'The first provider', title: 'First' }, { name: 'The second provider' }] });
  move(home, { stage: 'prices', to: 'open' });
  assert.match(tick(home, { stage: 'prices', steps: ['First'] }).text, /1 of 2 done\. Next: The second provider/);
  assert.equal(load().stages.prices.topics[0].done, true);
  assert.match(refused(() => tick(home, { stage: 'prices', steps: ['Third'] })), /no topic «Third»/);
  tick(home, { stage: 'prices', steps: ['First'], undo: true });
  assert.equal(load().stages.prices.topics[0].done, undefined);
});

test('the panel gets the plain half of the plans, and what each child session ticked', () => {
  const { dir, home, load } = makeStore();
  const { panelData } = require('../../store/panel');
  save(home, 'plan', { stage: 'site', text: PLAN });
  move(home, { stage: 'site', to: 'open', ok: true });
  const part = load().stages.site.parts[0];
  assert.deepEqual(panelData(dir).children, {}); // nobody launched yet
  const copy = at(childDir(dir, part), 'stages/07-another-name/plan.json');
  write(copy, JSON.stringify({ stage: 'site', letters: [{ id: 'A', title: 'x', tasks: [{ id: 'A1', title: 'y', steps: [{ id: 'A1.1', title: 'z', done: true }, { id: 'A1.2', title: 'z' }] }] }] }));
  const data = panelData(dir);
  assert.deepEqual(data.children, { site: { [part]: ['A1.1'] } });
  assert.ok(data.loops.implementation.phases.length > 4);
  for (const l of data.plans.site.letters) for (const t of l.tasks) assert.ok(!t.work && !t.files);
  fs.renameSync(copy, copy.replace(/json$/, 'old'));
  write(at(childDir(dir, part), 'plans/site.md'), '### A. x\n#### A1. y\n- [ ] A1.1 z\n- [x] A1.2 z\n');
  assert.deepEqual(panelData(dir).children.site[part], ['A1.2']);
});

test('a broken file is never written over', () => {
  const { home, dir } = withDecision();
  write(at(dir, 'project/behaviour.json'), '{ "areas": [');
  // nor is anything else: what it holds is not in memory, and other files are made from it
  for (const work of [() => save(home, 'area', AREA), () => save(home, 'stage', { id: 'demo', goal: 'x' })]) assert.match(refused(work), /project\/behaviour\.json cannot be read/);
  assert.equal(fs.readFileSync(at(dir, 'project/behaviour.json'), 'utf8'), '{ "areas": [');
});

test('what a newer version wrote is kept', () => {
  const { home, dir, load } = withDecision();
  const file = at(dir, 'project/behaviour.json');
  const all = JSON.parse(fs.readFileSync(file, 'utf8'));
  all.decisions[0].colour = 'red';
  write(file, JSON.stringify(all));
  save(home, 'decision', { id: 'loan-length', title: 'How long' });
  assert.equal(load().decisions.decisions[0].colour, 'red');
});

test('no id becomes a path outside the folder', () => {
  const { dir, load } = makeStore();
  for (const rel of ['../x.json', 'stages/../../x.json']) assert.throws(() => files.writeWhole(dir, rel, '{}'));
  for (const id of ['../../x', 'A b', '..']) {
    // nor one that was there and is taken out: its files would be looked for, to be deleted
    assert.throws(() => files.save(dir, load(), { [`stages/${id}/stage.json`]: 'x' }), /lowercase words/);
    const data = load(); data.stages[id] = { goal: 'x' }; assert.throws(() => files.save(dir, data), /lowercase words/); }
});

test('a lock left by a crash goes after a while; a fresh one is waited for', () => {
  const { home, dir } = makeStore();
  fs.mkdirSync(at(dir, '.lock'));
  const old = new Date(Date.now() - 60000);
  fs.utimesSync(at(dir, '.lock'), old, old);
  save(home, 'area', AREA);
  assert.equal(fs.existsSync(at(dir, '.lock')), false);
});
