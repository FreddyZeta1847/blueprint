/*
 * Integration tests for hooks/plan-guard.js (PreToolUse on blueprint/plan.json, v3): the plan's
 * shape, known types and phases, topics (required in per_step types, optional in per_stage ones,
 * never a phase name, independent parts among them), phases moving in order (optional ones
 * skipped only with a reason, back only to `back_to`), `done` only after the last mandatory phase, done stages
 * asked about, no stage born done, the Edit/MultiEdit result computed from the file on disk,
 * other files ignored and bad input failing open. The project is one in Markdown, as before 4.0.0 (the
 * JSON one is in json-format.test.js). Each test runs the real hook script.
 *
 * Run: node --test hooks/tests/*.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { makeProject, write, runHook, cleanup } = require('./helpers');

test.after(cleanup);

const planOf = (stages) => ({ version: 3, project: 'Gym bookings', context: 'blueprint/context.md', stages });

const impl = (extra = {}) => ({
  id: 'demo-frontend', name: 'Demo frontend', type: 'implementation', status: 'todo',
  topics: [{ name: 'Calendar', done: false }, { name: 'Booking', done: false }], ...extra,
});
const disc = (topics, extra = {}) => ({ id: 'foundations', name: 'Foundations', type: 'discussion', status: 'in_progress', topics, ...extra });

function setup(onDisk) {
  const { dir } = makeProject({ vault: null });
  const file = path.join(dir, 'blueprint', 'plan.json');
  write(path.join(dir, 'blueprint', 'context.md'), '# Context\n');
  if (onDisk) write(file, JSON.stringify(onDisk, null, 2));
  return { dir, file };
}

function writePlan({ dir, file }, plan) {
  return runHook('plan-guard.js', { tool_name: 'Write', tool_input: { file_path: file, content: JSON.stringify(plan, null, 2) }, cwd: dir });
}

function decision(res) {
  const out = res.json && res.json.hookSpecificOutput;
  return out ? { kind: out.permissionDecision, reason: out.permissionDecisionReason } : { kind: 'allow', reason: '' };
}

function expectDecision(res, kind, pattern) {
  assert.equal(res.status, 0);
  const d = decision(res);
  assert.equal(d.kind, kind, d.reason);
  if (pattern) assert.match(d.reason, pattern);
  if (kind !== 'allow') assert.equal(res.json.hookSpecificOutput.hookEventName, 'PreToolUse');
}

test('a valid new plan is allowed', () => {
  const p = setup();
  expectDecision(writePlan(p, planOf([disc([{ name: 'Stack', done: false }], { status: 'todo' }), impl({ deadline: '2026-11-13', independent_parts: ['Calendar', 'Booking'] })])), 'allow');
});

test('shape errors are denied: unknown type, bad status, bad topic, duplicate id, invalid JSON', () => {
  const p = setup();
  expectDecision(writePlan(p, planOf([impl({ type: 'research' })])), 'deny', /type "research" does not exist/);
  expectDecision(writePlan(p, planOf([impl({ status: 'started' })])), 'deny', /status/);
  expectDecision(writePlan(p, planOf([impl({ topics: [{ name: 'x' }] })])), 'deny', /boolean "done"/);
  expectDecision(writePlan(p, planOf([impl(), impl()])), 'deny', /used twice/);
  expectDecision(writePlan(p, planOf([impl({ phase: 'deploy', status: 'in_progress' })])), 'deny', /not a implementation phase/);
  const res = runHook('plan-guard.js', { tool_name: 'Write', tool_input: { file_path: p.file, content: '{ nope' }, cwd: p.dir });
  expectDecision(res, 'deny', /not valid JSON/);
});

test('topics: optional in per_stage types, required in per_step types', () => {
  const p = setup();
  const single = { id: 'publish', name: 'Publish', type: 'implementation', status: 'todo' };
  expectDecision(writePlan(p, planOf([single])), 'allow');
  expectDecision(writePlan(p, planOf([{ id: 'demo', name: 'Demo', type: 'delivery', status: 'todo', topics: [] }])), 'allow');
  expectDecision(writePlan(p, planOf([disc(undefined, { status: 'todo' })])), 'deny', /list at least one topic/);
  expectDecision(writePlan(p, planOf([disc([], { status: 'todo' })])), 'deny', /list at least one topic/);
});

test('v3 types: verification is gone (the end of implementation covers it); delivery may skip its rehearsal', () => {
  const p = setup();
  expectDecision(writePlan(p, planOf([{ id: 'ux', name: 'UX check', type: 'verification', status: 'todo', topics: [{ name: 'Test', done: false }] }])), 'deny', /verification/);
  const mockup = (extra) => ({ id: 'mockup', name: 'Admin mockup', type: 'delivery', status: 'in_progress', ...extra });
  const q = setup(planOf([mockup({ phase: 'prepare' })]));
  expectDecision(writePlan(q, planOf([mockup({ phase: 'deliver' })])), 'deny', /optional phase "rehearse"/);
  expectDecision(writePlan(q, planOf([mockup({ phase: 'deliver', skipped: [{ id: 'rehearse', reason: 'only the user looks at it' }] })])), 'allow');
});

test('discussion: a proposal can go back to clarify (the context was misunderstood), convergence cannot', () => {
  const p = setup(planOf([disc([{ name: 'Stack', done: false, phase: 'proposal' }])]));
  expectDecision(writePlan(p, planOf([disc([{ name: 'Stack', done: false, phase: 'clarify' }])])), 'allow');
  const q = setup(planOf([disc([{ name: 'Stack', done: false, phase: 'convergence' }])]));
  expectDecision(writePlan(q, planOf([disc([{ name: 'Stack', done: false, phase: 'clarify' }])])), 'deny', /can go back to no phase/);
});

test('clarify (the context check) is mandatory in every type: it can never be skipped', () => {
  const firstAfter = { implementation: 'plan', delivery: 'prepare', quick_task: 'do' };
  for (const type of ['discussion', 'implementation', 'delivery', 'quick_task']) {
    const skipped = [{ id: 'clarify', reason: 'clear enough' }];
    const stage = type === 'discussion'
      ? disc([{ name: 'Stack', done: false, phase: 'proposal' }], { skipped })
      : { id: 'x', name: 'X', type, status: 'in_progress', phase: firstAfter[type], skipped };
    expectDecision(writePlan(setup(), planOf([stage])), 'deny', /"clarify" is mandatory and cannot be skipped/);
  }
});

test('topics: the old "steps" field, phase names as topics, empty postponed, independent parts not among topics', () => {
  const p = setup();
  expectDecision(writePlan(p, planOf([{ ...impl(), topics: undefined, steps: [{ name: 'Calendar', done: false }] }])), 'deny', /"steps" is now called "topics"/);
  const demo = (topics) => ({ id: 'demo', name: 'Demo', type: 'delivery', status: 'todo', topics });
  expectDecision(writePlan(p, planOf([demo([{ name: 'Rehearse', done: false }, { name: 'Show the calendar', done: false }])])), 'deny', /"Rehearse" is a delivery phase, not a topic/);
  expectDecision(writePlan(p, planOf([disc([{ name: 'Stack', done: false, postponed: ' ' }], { status: 'todo' })])), 'deny', /"postponed" must be the reason/);
  expectDecision(writePlan(p, planOf([impl({ independent_parts: ['Calendar', 'Admin area'] })])), 'deny', /"Admin area" are not topics/);
  expectDecision(writePlan(p, planOf([{ id: 'publish', name: 'Publish', type: 'implementation', status: 'todo', independent_parts: ['A', 'B'] }])), 'deny', /not topics of the stage/);
});

test('a per_step stage is done only when every topic is done or postponed with a reason', () => {
  const p = setup(planOf([disc([{ name: 'Stack', done: false }, { name: 'Hosting', done: false }], { status: 'todo' })]));
  expectDecision(writePlan(p, planOf([disc([{ name: 'Stack', done: false }, { name: 'Hosting', done: false }], { status: 'done' })])), 'deny', /neither done nor postponed/);
  const onDisk = planOf([disc([{ name: 'Stack', done: false, phase: 'decision' }, { name: 'Hosting', done: false, phase: 'proposal' }])]);
  const q = setup(onDisk);
  expectDecision(writePlan(q, planOf([disc([{ name: 'Stack', done: true, phase: 'recap' },{ name: 'Hosting', done: false, phase: 'proposal', postponed: 'needs the price list' }], { status: 'done' })])), 'allow');
});

test('opening a stage: it starts at clarify; jumping a mandatory phase is denied', () => {
  const p = setup(planOf([impl()]));
  expectDecision(writePlan(p, planOf([impl({ status: 'in_progress', phase: 'clarify' })])), 'allow');
  expectDecision(writePlan(p, planOf([impl({ status: 'in_progress', phase: 'plan' })])), 'deny', /mandatory phase "clarify"/);
});

test('an optional phase skipped without a reason is denied, with a reason it is allowed', () => {
  const demo = (extra) => ({ id: 'demo', name: 'Demo', type: 'delivery', status: 'in_progress', ...extra });
  const p = setup(planOf([demo({ phase: 'prepare' })]));
  expectDecision(writePlan(p, planOf([demo({ phase: 'deliver' })])), 'deny', /optional phase "rehearse".*without a reason/);
  expectDecision(writePlan(p, planOf([demo({ phase: 'deliver', skipped: [{ id: 'rehearse', reason: '' }] })])), 'deny', /reason/);
  expectDecision(writePlan(p, planOf([demo({ phase: 'deliver', skipped: [{ id: 'rehearse', reason: 'only the user looks at it' }] })])), 'allow');
  expectDecision(writePlan(p, planOf([demo({ phase: 'prepare', skipped: [{ id: 'feedback', reason: 'x' }] })])), 'deny', /mandatory and cannot be skipped/);
});

test('an in_progress per_stage stage needs a phase; phases move one at a time', () => {
  const p = setup(planOf([impl({ status: 'in_progress', phase: 'plan' })]));
  const at = (phase) => planOf([impl({ status: 'in_progress', phase })]);
  expectDecision(writePlan(p, planOf([impl({ status: 'in_progress' })])), 'deny', /phase/);
  expectDecision(writePlan(p, at('build')), 'allow');
  expectDecision(writePlan(p, at('test')), 'deny', /mandatory phase "build"/);
});

test('going back only to back_to: test and review fix in place, first use and the user\'s check go back to build (3.6.0)', () => {
  const at = (phase) => planOf([impl({ status: 'in_progress', phase })]);
  for (const from of ['test', 'review']) {
    const p = setup(planOf([impl({ status: 'in_progress', phase: from })]));
    expectDecision(writePlan(p, at('build')), 'deny', /can go back to no phase/);
  }
  const f = setup(planOf([impl({ status: 'in_progress', phase: 'first_use' })]));
  expectDecision(writePlan(f, at('build')), 'allow');
  expectDecision(writePlan(f, at('test')), 'deny', /only to "build"/);
  expectDecision(writePlan(f, at('plan')), 'deny', /only to "build"/);
});

test('a per_stage stage cannot be done before the last mandatory phase, nor with open topics', () => {
  const sk = undefined;
  const p = setup(planOf([impl({ status: 'in_progress', phase: 'test', skipped: sk })]));
  const doneTopics = [{ name: 'Calendar', done: true }, { name: 'Booking', done: true }];
  expectDecision(writePlan(p, planOf([impl({ status: 'done', phase: 'test', skipped: sk, topics: doneTopics })])), 'deny', /done before the phase "integrate"/);

  const q = setup(planOf([impl({ status: 'in_progress', phase: 'integrate', skipped: sk })]));
  expectDecision(writePlan(q, planOf([impl({ status: 'done', phase: 'integrate', skipped: sk })])), 'deny', /topic\(s\) "Calendar", "Booking" are neither done nor postponed/);
  expectDecision(writePlan(q, planOf([impl({ status: 'done', phase: 'integrate', skipped: sk, topics: doneTopics })])), 'allow');
});

test('implementation: a stage closes only after publishing, which can send it back to build (3.6.0)', () => {
  const doneTopics = [{ name: 'Calendar', done: true }, { name: 'Booking', done: true }];
  const f = setup(planOf([impl({ status: 'in_progress', phase: 'first_use' })]));
  expectDecision(writePlan(f, planOf([impl({ status: 'done', phase: 'first_use', topics: doneTopics })])), 'deny', /done before the phase "integrate"/);
  expectDecision(writePlan(f, planOf([impl({ status: 'in_progress', phase: 'integrate' })])), 'allow');
  const i = setup(planOf([impl({ status: 'in_progress', phase: 'integrate' })]));
  expectDecision(writePlan(i, planOf([impl({ status: 'in_progress', phase: 'build' })])), 'allow');
  expectDecision(writePlan(i, planOf([impl({ status: 'in_progress', phase: 'review' })])), 'deny', /only to "build"/);
  expectDecision(writePlan(i, planOf([impl({ status: 'in_progress', phase: 'integrate', skipped: [{ id: 'integrate', reason: 'x' }] })])), 'deny', /mandatory and cannot be skipped/);
});

test('implementation: the first-use check is mandatory — review cannot jump to integrate or done', () => {
  const doneTopics = [{ name: 'Calendar', done: true }, { name: 'Booking', done: true }];
  const r = setup(planOf([impl({ status: 'in_progress', phase: 'review' })]));
  expectDecision(writePlan(r, planOf([impl({ status: 'in_progress', phase: 'integrate' })])), 'deny', /first_use/);
  expectDecision(writePlan(r, planOf([impl({ status: 'done', phase: 'review', topics: doneTopics })])), 'deny', /done before the phase "integrate"/);
  expectDecision(writePlan(r, planOf([impl({ status: 'in_progress', phase: 'first_use' })])), 'allow');
  // a failed first-use check goes back to build
  const f = setup(planOf([impl({ status: 'in_progress', phase: 'first_use' })]));
  expectDecision(writePlan(f, planOf([impl({ status: 'in_progress', phase: 'build' })])), 'allow');
});

test('per_step: a topic done before the recap phase is denied; a new topic cannot start past the choice', () => {
  const sk = undefined;
  const p = setup(planOf([disc([{ name: 'Stack', done: false, phase: 'convergence' }], { skipped: sk })]));
  expectDecision(writePlan(p, planOf([disc([{ name: 'Stack', done: true, phase: 'convergence' }], { skipped: sk })])), 'deny', /topic "Stack".*done before the phase "recap"/);
  // the decision is written, but the topic is done only once it is read back (recap)
  expectDecision(writePlan(p, planOf([disc([{ name: 'Stack', done: false, phase: 'decision' }], { skipped: sk })])), 'allow');
  const d = setup(planOf([disc([{ name: 'Stack', done: false, phase: 'decision' }], { skipped: sk })]));
  expectDecision(writePlan(d, planOf([disc([{ name: 'Stack', done: true, phase: 'decision' }], { skipped: sk })])), 'deny', /done before the phase "recap"/);
  expectDecision(writePlan(d, planOf([disc([{ name: 'Stack', done: true, phase: 'recap' }], { skipped: sk })])), 'allow');
  // a new topic cannot start past the user's choice
  expectDecision(writePlan(p, planOf([disc([{ name: 'Stack', done: false, phase: 'convergence' }, { name: 'Hosting', done: false, phase: 'decision' }])])), 'deny', /mandatory phase "convergence"/);
  expectDecision(writePlan(p, planOf([disc([{ name: 'Stack', done: false, phase: 'convergence' }, { name: 'Hosting', done: false, phase: 'clarify' }])])), 'allow');
  expectDecision(writePlan(p, planOf([disc([{ name: 'Stack', done: false }], { skipped: sk, phase: 'proposal' })])), 'deny', /put "phase" on each topic/);
});

test('editing or removing a done stage asks; a new stage created done is denied', () => {
  const doneStage = disc([{ name: 'Stack', done: true, phase: 'decision' }], { status: 'done' });
  const p = setup(planOf([doneStage, impl()]));
  expectDecision(writePlan(p, planOf([{ ...doneStage, name: 'Renamed' }, impl()])), 'ask', /done and would be changed/);
  expectDecision(writePlan(p, planOf([impl()])), 'ask', /done and would be removed/);
  // key order or formatting changes are not changes
  const reordered = Object.fromEntries(Object.entries(doneStage).reverse());
  expectDecision(writePlan(p, planOf([reordered, impl()])), 'allow');
  // adding a stage after a done one is fine; adding one already done is not
  expectDecision(writePlan(p, planOf([doneStage, impl(), { id: 'demo', name: 'Demo', type: 'delivery', status: 'todo' }])), 'allow');
  expectDecision(writePlan(p, planOf([doneStage, impl(), { id: 'demo', name: 'Demo', type: 'quick_task', status: 'done', phase: 'report' }])), 'deny', /rule 6/);
});

test('a done stage is told better without asking; its name still asks (3.11.0)', () => {
  const told = (topic) => planOf([disc([{ name: 'Stack', done: true, phase: 'decision', ...topic }], { status: 'done' }), impl()]);
  const p = setup(told({}));
  expectDecision(writePlan(p, told({ title: 'Hosting', text: 'The site is online.' })), 'allow');
  expectDecision(writePlan(p, planOf([{ ...told({ text: 'x' }).stages[0], name: 'Other' }, impl()])), 'ask', /would be changed/);
  expectDecision(writePlan(p, told({ text: '' })), 'deny', /"text" must be non-empty/);
});

test('Edit and MultiEdit are checked on the resulting file', () => {
  const p = setup(planOf([impl({ status: 'in_progress', phase: 'plan' })]));
  const edit = (old_string, new_string) => runHook('plan-guard.js', { tool_name: 'Edit', tool_input: { file_path: p.file, old_string, new_string }, cwd: p.dir });
  expectDecision(edit('"phase": "plan"', '"phase": "build"'), 'allow');
  expectDecision(edit('"phase": "plan"', '"phase": "review"'), 'deny', /mandatory phase "build"/);
  const multi = runHook('plan-guard.js', { tool_name: 'MultiEdit', tool_input: { file_path: p.file, edits: [
    { old_string: '"phase": "plan"', new_string: '"phase": "build"' },
    { old_string: '"type": "implementation"', new_string: '"type": "nope"' },
  ] }, cwd: p.dir });
  expectDecision(multi, 'deny', /type "nope"/);
});

test('other files, Windows paths and bad input', () => {
  const p = setup(planOf([impl()]));
  const other = runHook('plan-guard.js', { tool_name: 'Write', tool_input: { file_path: path.join(p.dir, 'src', 'plan.json'), content: '{ nope' }, cwd: p.dir });
  expectDecision(other, 'allow');
  if (process.platform === 'win32') {
    const odd = p.file.replace(/\//g, '\\').replace(/^([A-Z]):/, (m, d) => d.toLowerCase() + ':').replace('plan.json', 'PLAN.json');
    const res = runHook('plan-guard.js', { tool_name: 'Write', tool_input: { file_path: odd, content: '{ nope' }, cwd: p.dir });
    expectDecision(res, 'deny', /not valid JSON/);
  }
  for (const raw of ['', 'not json', '{"tool_input": {}}']) {
    const res = runHook('plan-guard.js', null, { raw });
    assert.equal(res.status, 0);
    assert.equal(res.stdout, '');
  }
});

test('discussion: one write may cross Claude\'s phases, never the user\'s choice (3.10.0)', () => {
  const topic = (phase, done = false) => planOf([disc([{ name: 'Stack', done, ...(phase ? { phase } : {}) }])]);
  expectDecision(writePlan(setup(topic()), topic('convergence')), 'allow');
  expectDecision(writePlan(setup(topic('convergence')), topic('recap', true)), 'allow');
  expectDecision(writePlan(setup(topic('proposal')), topic('decision')), 'deny', /mandatory phase "convergence"/);
  expectDecision(writePlan(setup(topic('clarify')), topic('recap', true)), 'deny', /mandatory phase "convergence"/);
  expectDecision(writePlan(setup(topic()), topic('recap', true)), 'deny', /mandatory phase "convergence"/);
  // a stage built phase by phase still records each one
  expectDecision(writePlan(setup(planOf([impl({ status: 'in_progress', phase: 'plan' })])), planOf([impl({ status: 'in_progress', phase: 'test' })])), 'deny', /mandatory phase "build"/);
});

test('a finished topic is taken up again when the user says its recap is wrong (3.10.0)', () => {
  const p = setup(planOf([disc([{ name: 'Stack', done: true, phase: 'recap' }, { name: 'Hosting', done: false, phase: 'proposal' }])]));
  expectDecision(writePlan(p, planOf([disc([{ name: 'Stack', done: false, phase: 'convergence' }, { name: 'Hosting', done: false, phase: 'proposal' }])])), 'allow');
});

test('the recap of a closed discussion is refused: the stage is taken up again, and the user is asked (3.10.0, review round 1)', () => {
  const at = (status, done, phase) => planOf([disc([{ name: 'Stack', done, phase }], { status }), impl()]);
  const p = setup(at('done', true, 'recap'));
  expectDecision(writePlan(p, at('done', false, 'convergence')), 'deny');
  expectDecision(writePlan(p, at('in_progress', false, 'convergence')), 'ask');
});

test('recap: a reviewed decision the user rejects goes back to convergence', () => {
  const p = setup(planOf([disc([{ name: 'Stack', done: false, phase: 'recap' }])]));
  expectDecision(writePlan(p, planOf([disc([{ name: 'Stack', done: false, phase: 'convergence' }])])), 'allow');
  expectDecision(writePlan(p, planOf([disc([{ name: 'Stack', done: false, phase: 'proposal' }])])), 'deny', /only to "convergence"/);
});

test('plans written before the recap phase stay valid: a topic already done at "decision" is left alone', () => {
  // an older plan: one topic finished at decision (the last phase back then), one still open
  const old = planOf([disc([{ name: 'Stack', done: true, phase: 'decision' }, { name: 'Hosting', done: false, phase: 'proposal' }])]);
  const p = setup(old);
  expectDecision(writePlan(p, planOf([disc([{ name: 'Stack', done: true, phase: 'decision' }, { name: 'Hosting', done: false, phase: 'convergence' }])])), 'allow');
  // and its done stages too
  const closed = planOf([disc([{ name: 'Stack', done: true, phase: 'decision' }], { status: 'done' }), impl()]);
  const q = setup(closed);
  expectDecision(writePlan(q, planOf([disc([{ name: 'Stack', done: true, phase: 'decision' }], { status: 'done' }), impl({ status: 'in_progress', phase: 'clarify' })])), 'allow');
});

test('implementation: the plan and publishing are the user\'s; the simulated first use is Claude\'s (3.5.1, 3.6.0)', () => {
  const { loadLoops } = require('../lib/plan');
  const phases = loadLoops().types.implementation.phases;
  const phase = (id) => phases.find((p) => p.id === id);
  const user = (id) => phase(id).user === true;
  assert.equal(user('plan'), true);
  assert.equal(user('first_use'), false);
  assert.equal(user('integrate'), true);
  assert.equal(user('build'), false);
  assert.notEqual(phase('integrate').optional, true);
  assert.equal(phase('integrate').back_to, 'build');
  assert.equal(phases[phases.length - 1].id, 'integrate');
});

test('plans written before 3.6.0 stay valid: done stages that ended at first use, or skipped the merge (3.6.0)', () => {
  const doneTopics = [{ name: 'Calendar', done: true }, { name: 'Booking', done: true }];
  const old = impl({ id: 'old', name: 'Old', status: 'done', phase: 'first_use', topics: doneTopics });
  const oldSkipped = impl({ id: 'old-skip', name: 'Old skip', status: 'done', phase: 'first_use', skipped: [{ id: 'integrate', reason: 'no merge' }], topics: doneTopics });
  const p = setup(planOf([old, oldSkipped, impl({ status: 'in_progress', phase: 'build' })]));
  expectDecision(writePlan(p, planOf([old, oldSkipped, impl({ status: 'in_progress', phase: 'test' })])), 'allow');
  // a done stage that is changed still asks (rule 5)
  expectDecision(writePlan(p, planOf([{ ...old, name: 'Renamed' }, oldSkipped, impl({ status: 'in_progress', phase: 'build' })])), 'ask', /done and would be changed/);
});

test('a running stage that skipped the merge before 3.6.0 drops the skip and goes on to publishing; a new skip is refused (3.6.0, review round 1)', () => {
  const skipped = [{ id: 'integrate', reason: 'no merge' }];
  const p = setup(planOf([impl({ status: 'in_progress', phase: 'first_use', skipped })]));
  // kept, the old skip would draw the user's check as «skipped» in the panel: it must go
  expectDecision(writePlan(p, planOf([impl({ status: 'in_progress', phase: 'integrate', skipped })])), 'deny', /mandatory and cannot be skipped/);
  expectDecision(writePlan(p, planOf([impl({ status: 'in_progress', phase: 'integrate' })])), 'allow');
  const q = setup(planOf([impl({ status: 'in_progress', phase: 'first_use' })]));
  expectDecision(writePlan(q, planOf([impl({ status: 'in_progress', phase: 'first_use', skipped })])), 'deny', /mandatory and cannot be skipped/);
});

test('the first use is skipped only with a reason (3.9.0)', () => {
  const p = setup(planOf([impl({ status: 'in_progress', phase: 'review' })]));
  expectDecision(writePlan(p, planOf([impl({ status: 'in_progress', phase: 'integrate' })])), 'deny', /optional phase "first_use"/);
  expectDecision(writePlan(p, planOf([impl({ status: 'in_progress', phase: 'integrate', skipped: [{ id: 'first_use', reason: 'only documents: nothing to use' }] })])), 'allow');
});

test('a broken plan of the new format is mended by hand, with its fields right; one of the old format keeps its rules', () => {
  const p = setup();
  write(p.file, '{ not json');
  const mended = { version: 4, project: 'P', stages: [{ id: 'a', name: 'A', type: 'quick_task', status: 'todo' }] };
  assert.equal(decision(writePlan(p, mended)).kind, 'deny', 'nothing says this project is in the new format');
  write(path.join(p.dir, 'blueprint', 'project', 'context.json'), '{}');
  write(path.join(p.dir, 'blueprint', 'stages', '01-a', 'stage.json'), '{"id":"a","goal":"x"}');
  write(path.join(p.dir, 'blueprint', 'stages', 'removed', 'old', 'stage.json'), '{"id":"old","removed":{"name":"Old"}}');
  assert.equal(decision(writePlan(p, mended)).kind, 'allow');
  assert.equal(decision(writePlan(p, { ...mended, stages: [{ id: 'a', name: 'A', type: 'boat', status: 'todo' }] })).kind, 'deny');
  for (const bad of [{ version: 4 }, [], { ...mended, stages: [{ id: 'a' }] }, { ...mended, stages: [{ ...mended.stages[0], status: 'in_progress', phase: 'build' }] }]) assert.equal(decision(writePlan(p, bad)).kind, 'deny', JSON.stringify(bad));
  write(path.join(p.dir, 'blueprint', 'stages', '02-b', 'stage.json'), '{"id":"b","goal":"x"}');
  assert.match(decision(writePlan(p, mended)).reason, /«b» has its folder/);
});

test('a broken done stage on disk is still refused at the next write (review round 1)', () => {
  const broken = impl({ id: 'broken', name: 'Broken', status: 'done', phase: 'build', topics: [{ name: 'Calendar', done: false }] });
  const p = setup(planOf([broken, impl({ status: 'in_progress', phase: 'build' })]));
  expectDecision(writePlan(p, planOf([broken, impl({ status: 'in_progress', phase: 'test' })])), 'deny', /rule 4: stage «Broken»/);
});

test('the tolerance is only for plans written before 3.6.0: done at first use, or the merge skipped, and only while done (review round 2)', () => {
  const doneTopics = [{ name: 'Calendar', done: true }, { name: 'Booking', done: true }];
  const next = impl({ status: 'in_progress', phase: 'test' });
  const atBuild = impl({ id: 'early', name: 'Early', status: 'done', phase: 'build', topics: doneTopics });
  const p = setup(planOf([atBuild, impl({ status: 'in_progress', phase: 'build' })]));
  expectDecision(writePlan(p, planOf([atBuild, next])), 'deny', /rule 4: stage «Early»/);
  const noTests = impl({ id: 'no-tests', name: 'No tests', status: 'done', phase: 'first_use', skipped: [{ id: 'test', reason: 'x' }], topics: doneTopics });
  const q = setup(planOf([noTests, impl({ status: 'in_progress', phase: 'build' })]));
  expectDecision(writePlan(q, planOf([noTests, next])), 'deny', /"test" is mandatory and cannot be skipped/);
  const old = impl({ id: 'old', name: 'Old', status: 'done', phase: 'first_use', skipped: [{ id: 'integrate', reason: 'no merge' }], topics: doneTopics });
  const r = setup(planOf([old]));
  expectDecision(writePlan(r, planOf([{ ...old, status: 'in_progress' }])), 'deny', /"integrate" is mandatory and cannot be skipped/);
});
