/*
 * The delivery of a phase's rules (3.7.1, hooks/lib/phase-rules.js): when plan.json moves an
 * implementation stage to a new phase (file-watcher), and when a session starts or was compacted
 * (orientation). Once per session and phase, signed [Blueprint] (unsigned text is read and ignored),
 * never longer than what is sure to arrive whole: then the file is named instead.
 *
 * Run: node --test hooks/tests/phase-rules.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { makeProject, makeWorktree, write, runHook, contextOf, cleanup } = require('./helpers');
const { rulesOf, ROOM } = require('../lib/phase-rules');
const { loadLoops } = require('../lib/plan');

test.after(cleanup);

let sessions = 0;
const newSession = () => `rules-${process.pid}-${++sessions}`;
const stageAt = (phase, more = {}) => ({ id: 'demo', name: 'Demo', type: 'implementation', status: 'in_progress', phase, ...more });

function planOf(dir, ...stages) {
  return write(path.join(dir, 'blueprint', 'plan.json'), JSON.stringify({ version: 3, project: 'Gym', stages }));
}
function wrote(dir, file, session_id, tool_name = 'Edit') {
  return contextOf(runHook('file-watcher.js', { session_id, hook_event_name: 'PostToolUse', tool_name, tool_input: { file_path: file }, cwd: dir }));
}
function started(dir, session_id, source) {
  return contextOf(runHook('orientation.js', { session_id, hook_event_name: 'SessionStart', source, cwd: dir }));
}
const project = () => makeProject({ vault: null }).dir;

test('a new phase in plan.json brings its rules, signed', () => {
  const dir = project();
  const said = wrote(dir, planOf(dir, stageAt('review')), newSession());
  assert.match(said, /^\[Blueprint\]\s+Stage «Demo» is in «review»: these are the rules of this phase/);
  assert.match(said, /agent that did not write the code/i);
  assert.match(said, /`save review`:.*`findings`:.*`severity`/, 'what a finding holds');
  assert.match(said, /\*\*Corrections\.\*\*/);
});

test('a phase moved from the shell brings its rules too (3.9.0)', () => {
  const dir = project();
  planOf(dir, stageAt('test'));
  const s = newSession();
  const ran = (command) => contextOf(runHook('file-watcher.js', { session_id: s, hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_input: { command }, cwd: dir }));
  assert.equal(ran('ls'), '');
  assert.match(ran("sed -i 's/build/test/' blueprint/plan.json"), /is in «test»/);
  assert.equal(ran('cat blueprint/plan.json'), '', 'once');
});

test('a project still in Markdown is told that the tools of the rules are not for its files (4.0.0)', () => {
  const dir = project();
  assert.match(wrote(dir, planOf(dir, stageAt('build')), newSession()), /still in Markdown: where a rule names a tool/);
});

test('the rules come once per session and phase', () => {
  const dir = project();
  const s = newSession();
  assert.match(wrote(dir, planOf(dir, stageAt('build')), s), /is in «build»/);
  assert.equal(wrote(dir, planOf(dir, stageAt('build', { topics: [{ name: 'A', text: 'x', done: true }] })), s), '');
  assert.match(wrote(dir, planOf(dir, stageAt('test')), s), /is in «test»/);
  assert.match(wrote(dir, planOf(dir, stageAt('build')), s), /is in «build»/, 'back to build: again');
  assert.match(wrote(dir, planOf(dir, stageAt('build')), newSession()), /is in «build»/, 'another session: its own memory');
});

test('nothing for other stages, other files, other phases, an unreadable plan', () => {
  const dir = project();
  const s = newSession();
  for (const stage of [
    { id: 'd', name: 'D', type: 'discussion', status: 'in_progress', topics: [{ name: 'T', text: 'x', done: false, phase: 'proposal' }] },
    { id: 'q', name: 'Q', type: 'quick_task', status: 'in_progress', phase: 'do' },
    stageAt('clarify'), stageAt('build', { status: 'done' }), stageAt('../../../README'), stageAt(undefined),
  ]) assert.equal(wrote(dir, planOf(dir, stage), s), '', JSON.stringify(stage));
  planOf(dir, stageAt('build'));
  assert.equal(wrote(dir, write(path.join(dir, 'src', 'plan.json'), '{}'), s), '');
  assert.equal(wrote(dir, write(path.join(dir, 'other', 'blueprint', 'plan.json'), JSON.stringify({ stages: [stageAt('build')] })), s), '');
  assert.equal(wrote(dir, write(path.join(dir, 'blueprint', 'plan.json'), '{ not json'), s), '');
});

test('two stages moved at once: both are told, and the whole stays short', () => {
  const dir = project();
  const said = wrote(dir, planOf(dir, stageAt('review'), stageAt('plan', { id: 'two', name: 'Two' })), newSession());
  assert.match(said, /Stage «Demo» is in «review»/);
  assert.match(said, /Stage «Two» is in «plan»: read .*phases\/plan\.md/);
  assert.ok(said.length <= ROOM + 400, String(said.length));
});

test('many stages at once: the limit holds, and nobody is left untold (review round 1)', () => {
  for (const n of [5, 12, 40]) {
    const dir = project();
    const stages = Array.from({ length: n }, (_, i) => stageAt(i % 2 ? 'review' : 'plan', { id: `s${i}`, name: `S${i}` }));
    const file = planOf(dir, ...stages);
    const said = wrote(dir, file, newSession());
    assert.ok(said.length <= ROOM + 60, `${n}: ${said.length}`);
    assert.match(said, /more stage|S1»/);
    assert.ok(started(dir, newSession(), 'startup').length <= ROOM + 60);
  }
});

test('a correction is built in build: its rules come with it', () => {
  const dir = project();
  assert.match(wrote(dir, planOf(dir, stageAt('build')), newSession()), /\*\*Corrections\.\*\*/);
});

test('from a worktree without its own blueprint/, the main plan\'s moves bring their rules', () => {
  const { dir } = makeProject({ vault: null, git: true });
  const file = planOf(dir, stageAt('build'));
  assert.match(wrote(makeWorktree(dir, 'altro'), file, newSession()), /is in «build»/);
});

test('a session that builds one part never gets the phases of the main session (review round 3)', () => {
  const { dir } = makeProject({ vault: null, git: true });
  const file = planOf(dir, { ...stageAt('build'), independent_parts: ['Area admin', 'Email'] });
  const ran = (cwd) => contextOf(runHook('file-watcher.js', { session_id: newSession(), hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_input: { command: 'cat blueprint/plan.json' }, cwd }));
  assert.match(ran(dir), /is in «build»/);
  assert.equal(wrote(makeWorktree(dir, 'area-admin'), file, newSession()), '');
});

test('every phase that has rules fits by itself', () => {
  for (const { id } of loadLoops().types.implementation.phases) {
    if (id === 'clarify') assert.equal(rulesOf(stageAt(id)), '');
    else assert.ok(rulesOf(stageAt(id)).length > 200 && rulesOf(stageAt(id)).length + 200 <= ROOM, `${id} ${rulesOf(stageAt(id)).length}`);
  }
});

test('the start of a session and a compaction bring them back; a resume only if never told', () => {
  const dir = project();
  planOf(dir, stageAt('build'));
  const s = newSession();
  assert.match(started(dir, s, 'startup'), /\[Blueprint\] Stage «Demo» is in «build»/);
  assert.doesNotMatch(started(dir, s, 'resume'), /rules of this phase/);
  assert.match(started(dir, s, 'compact'), /rules of this phase/);
  assert.match(started(dir, s, 'clear'), /rules of this phase/);
  assert.match(started(dir, newSession(), 'resume'), /rules of this phase/);
  assert.equal(wrote(dir, path.join(dir, 'blueprint', 'plan.json'), s), '', 'the write after the start does not repeat them');
});

test('at the start, orientation and rules together stay under the limit', () => {
  const dir = project();
  planOf(dir, stageAt('plan'));
  const said = started(dir, newSession(), 'startup');
  assert.ok(said.length <= ROOM + 100, String(said.length));
  planOf(dir, stageAt('review', { name: 'x'.repeat(900) }), stageAt('review', { id: 'two' }));
  const two = started(dir, newSession(), 'startup');
  assert.ok(two.length <= ROOM + 100, String(two.length));
  assert.match(two, /«Demo» is in «review»: read .*phases\/review\.md/, 'the second has no room for its rules');
});

test('a path named is one that exists', () => {
  const dir = project();
  planOf(dir, stageAt('review'), stageAt('review', { id: 'two' }));
  const file = /read `([^`]+)`/.exec(started(dir, newSession(), 'startup'))[1];
  assert.ok(fs.existsSync(file), file);
});

test('a child is told the rules of the phase it builds in', () => {
  const { dir } = makeProject({ vault: null, git: true });
  planOf(dir, stageAt('build', { independent_parts: ['Area admin'], topics: [{ name: 'Area admin', done: false }] }));
  const child = makeWorktree(dir, 'area-admin');
  assert.match(started(child, newSession(), 'startup'), /A child ticks its own section in its own folder/);
});

test('a child gets its own rules whole, not the main session\'s (3.9.0)', () => {
  const { dir } = makeProject({ vault: null, git: true });
  planOf(dir, stageAt('build', { independent_parts: ['Area admin'], topics: [{ name: 'Area admin', done: false }] }));
  const said = started(makeWorktree(dir, 'area-admin'), newSession(), 'startup');
  assert.match(said, /STATUS: blocked/, 'how it reports');
  assert.doesNotMatch(said, /\*\*Corrections\.\*\*|parallel\.md|read `[^`]*child\.md/);
});

test('the main session is told to read parallel.md only when it builds independent parts (3.9.0)', () => {
  const dir = project();
  const parts = { independent_parts: ['Calendario', 'Area admin'] };
  const said = wrote(dir, planOf(dir, stageAt('build', parts)), newSession());
  const file = /before building them read `([^`]+parallel\.md)`/.exec(said)[1];
  assert.ok(fs.existsSync(file), file);
  assert.match(said, /\*\*Corrections\.\*\*/, 'the rules of the build still arrive whole');
  assert.doesNotMatch(wrote(dir, planOf(dir, stageAt('build')), newSession()), /parallel\.md/);
  assert.doesNotMatch(wrote(dir, planOf(dir, stageAt('plan', parts)), newSession()), /before building them/);
});

test('the plan phase names the skill that writes the plans (3.9.0)', () => {
  const dir = project();
  assert.match(wrote(dir, planOf(dir, stageAt('plan')), newSession()), /Use `blueprint:implementation-planning`/);
});

test('no session id: told every time rather than never', () => {
  const dir = project();
  const file = planOf(dir, stageAt('build'));
  assert.match(wrote(dir, file, undefined), /is in «build»/);
  assert.match(wrote(dir, file, undefined), /is in «build»/);
});
