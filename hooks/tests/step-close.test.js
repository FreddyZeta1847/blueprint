/*
 * Integration tests for hooks/step-close.js (Stop, H11): the end-of-step question "did this work
 * change something we decided?", which Claude answers by itself (3.10.0). Only when the changes
 * touch parts with recorded decisions (via modules.json, or any decision when there is no map),
 * never when stop_hook_active is set, never for docs / Markdown / vault-only changes.
 * v3: with an in_progress stage in blueprint/plan.json, the same block also reminds Claude to
 * record a finished phase — with or without a vault, never when nothing changed. Each reminder comes
 * once per stage and phase (3.10.0); with no stage running, once per set of changed files.
 *
 * Run: node --test hooks/tests/*.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { makeProject, write, runHook, cleanup } = require('./helpers');

test.after(cleanup);

const BLOCK = (id, choice) =>
  `### ${id} — Q?\n- **Choice:** ${choice}\n- **Reversibility:** two-way\n- **Decided by:** user\n- **Why:** w\n`;

function projectWithDecisions(extra = {}) {
  const p = makeProject({ git: true });
  const md = write(path.join(p.vault, 'foundations', 'DB', 'DB.md'), BLOCK('db-engine', 'PostgreSQL'));
  runHook('file-watcher.js', { tool_name: 'Write', tool_input: { file_path: md }, cwd: p.dir, session_id: 's' });
  if (extra.section) {
    const sec = write(path.join(p.vault, 'sections', 'SIGNUP', 'SIGNUP.md'), BLOCK('signup-flow', 'email link'));
    runHook('file-watcher.js', { tool_name: 'Write', tool_input: { file_path: sec }, cwd: p.dir, session_id: 's' });
    write(path.join(p.vault, 'sections', 'SIGNUP', 'modules.json'), JSON.stringify({ files: ['src/signup/'] }));
  }
  return p;
}

const stop = (dir, active = false) => ({
  session_id: 's', hook_event_name: 'Stop', stop_hook_active: active, cwd: dir, transcript_path: path.join(dir, 't.jsonl'),
});

function blocked(res) {
  return res.json && res.json.decision === 'block' ? res.json.reason : null;
}

test('asks once per set of changed source files', () => {
  const { dir } = projectWithDecisions();
  write(path.join(dir, 'src', 'app.js'), 'x');
  const reason = blocked(runHook('step-close.js', stop(dir)));
  assert.ok(reason);
  assert.ok(reason.startsWith('[Blueprint]'), reason);
  assert.match(reason, /src\/app\.js/);
  assert.match(reason, /foundations/);

  assert.equal(runHook('step-close.js', stop(dir)).stdout, '');      // same set: never twice

  write(path.join(dir, 'src', 'b.js'), 'y');                         // a new set: ask again
  assert.ok(blocked(runHook('step-close.js', stop(dir))));
});

test('never blocks when stop_hook_active is set', () => {
  const { dir } = projectWithDecisions();
  write(path.join(dir, 'src', 'app.js'), 'x');
  assert.equal(runHook('step-close.js', stop(dir, true)).stdout, '');
});

test('docs, Markdown and vault-only changes do not trigger it', () => {
  const { dir, vault } = projectWithDecisions();
  write(path.join(dir, 'docs', 'plan.txt'), 'x');
  write(path.join(dir, 'tree.md'), 'x');
  write(path.join(vault, 'foundations', 'DB', 'DB--details.md'), BLOCK('pool', '20'));
  assert.equal(runHook('step-close.js', stop(dir)).stdout, '');
});

test('a vault with no decisions never asks', () => {
  const { dir } = makeProject({ git: true });
  write(path.join(dir, 'src', 'app.js'), 'x');
  assert.equal(runHook('step-close.js', stop(dir)).stdout, '');
});

test('with ownership maps, only files owned by a part with decisions trigger it', () => {
  const { dir } = projectWithDecisions({ section: true });
  write(path.join(dir, 'src', 'other.js'), 'x');                     // owned by nobody
  assert.equal(runHook('step-close.js', stop(dir)).stdout, '');
  write(path.join(dir, 'src', 'signup', 'form.js'), 'x');             // owned by SIGNUP
  const reason = blocked(runHook('step-close.js', stop(dir)));
  assert.ok(reason);
  assert.match(reason, /src\/signup\/form\.js/);
});

test('outside a git repository, or with bad input, it stays silent', () => {
  const { dir, vault } = makeProject({ git: false });
  write(path.join(vault, 'foundations', 'DB', 'DB.md'), BLOCK('db-engine', 'PG'));
  write(path.join(dir, 'src', 'app.js'), 'x');
  assert.equal(runHook('step-close.js', stop(dir)).stdout, '');
  for (const raw of ['', 'nope']) {
    const res = runHook('step-close.js', null, { raw });
    assert.equal(res.status, 0);
    assert.equal(res.stdout, '');
  }
});

// ---------------------------------------------------------------- v3: the plan reminder

function writePlan(dir, status, phase = 'build') {
  write(path.join(dir, 'blueprint', 'plan.json'), JSON.stringify({ version: 3, project: 'P', stages: [
    { id: 'demo-frontend', name: 'Demo frontend', type: 'implementation', status, phase: status === 'in_progress' ? phase : undefined },
  ] }));
}

test('an in_progress stage + changed files: asks once to record a finished phase (no vault needed)', () => {
  const { dir } = makeProject({ vault: null, git: true });
  writePlan(dir, 'in_progress');
  assert.equal(runHook('step-close.js', stop(dir)).stdout, '');      // only blueprint/ changed: nothing to say
  write(path.join(dir, 'src', 'app.js'), 'x');
  const reason = blocked(runHook('step-close.js', stop(dir)));
  assert.ok(reason);
  assert.match(reason, /If a phase of stage «Demo frontend» is finished, record it in blueprint\/plan\.json \(the plan-guard checks the order\); tick the topics that are done/);
  assert.doesNotMatch(reason, /foundations/);
  assert.equal(runHook('step-close.js', stop(dir)).stdout, '');      // same set: never twice
  writePlan(dir, 'in_progress');                                     // recording the phase changes nothing
  assert.equal(runHook('step-close.js', stop(dir)).stdout, '');
});

test('a todo-only plan does not nag; with a vault both reminders share one block', () => {
  const { dir } = projectWithDecisions();
  writePlan(dir, 'todo');
  write(path.join(dir, 'src', 'app.js'), 'x');
  let reason = blocked(runHook('step-close.js', stop(dir)));
  assert.doesNotMatch(reason, /record it in blueprint/);

  writePlan(dir, 'in_progress');
  write(path.join(dir, 'src', 'b.js'), 'y');
  reason = blocked(runHook('step-close.js', stop(dir)));
  assert.match(reason, /record it in blueprint\/plan\.json/);
  assert.match(reason, /covered by recorded decisions/);
});

test('a stage is running: each reminder once per phase, not at every new file (3.10.0)', () => {
  const { dir } = projectWithDecisions({ section: true });
  const stopped = () => blocked(runHook('step-close.js', stop(dir)));
  writePlan(dir, 'in_progress');
  write(path.join(dir, 'src', 'a.js'), 'x');                          // owned by nobody: only the plan
  const plan = stopped();
  assert.match(plan, /record it in blueprint\/plan\.json/);
  assert.doesNotMatch(plan, /recorded decisions/);
  write(path.join(dir, 'src', 'b.js'), 'x');
  assert.equal(stopped(), null, 'same phase, a new file');
  write(path.join(dir, 'src', 'signup', 'form.js'), 'x');             // the first file covered by a decision
  const vault = stopped();
  assert.match(vault, /recorded decisions \(`src\/signup\/form\.js`\)/);
  assert.doesNotMatch(vault, /record it in blueprint\/plan\.json/, 'the plan was already said in this phase');
  write(path.join(dir, 'src', 'signup', 'mail.js'), 'x');
  assert.equal(stopped(), null, 'same phase, another covered file');
  writePlan(dir, 'in_progress', 'test');
  assert.match(stopped(), /record it in blueprint\/plan\.json.*recorded decisions/s, 'a new phase: once more');
  assert.equal(stopped(), null);
});

test('a discussion: once, not at every topic (3.10.0, review round 1)', () => {
  const { dir } = makeProject({ vault: null, git: true });
  const at = (...topics) => write(path.join(dir, 'blueprint', 'plan.json'), JSON.stringify({ version: 3, project: 'P', stages: [{ id: 'basi', name: 'Basi', type: 'discussion', status: 'in_progress', topics }] }));
  at({ name: 'A', done: false, phase: 'convergence' }, { name: 'B', done: false });
  write(path.join(dir, 'src', 'a.js'), 'x');
  assert.ok(blocked(runHook('step-close.js', stop(dir))));
  write(path.join(dir, 'src', 'b.js'), 'x');
  assert.equal(blocked(runHook('step-close.js', stop(dir))), null);
  at({ name: 'A', done: true, phase: 'recap' }, { name: 'B', done: false, phase: 'proposal' });
  assert.equal(blocked(runHook('step-close.js', stop(dir))), null);
});

test('Claude has just asked the user something: no reminder, and it is not used up (3.10.0, review round 1)', () => {
  const { dir } = projectWithDecisions();
  writePlan(dir, 'in_progress');
  write(path.join(dir, 'src', 'a.js'), 'x');
  const said = (text) => blocked(runHook('step-close.js', { ...stop(dir), last_assistant_message: text }));
  assert.equal(said('**Which one do you want?**'), null);
  assert.match(said('Done.'), /record it in blueprint\/plan\.json.*recorded decisions/s);
});

test('a stage just opened and nothing asked: Claude is sent on, once (3.10.0, first use)', () => {
  const { dir } = makeProject({ vault: null, git: true });
  const said = (text) => blocked(runHook('step-close.js', { ...stop(dir), last_assistant_message: text }));
  writePlan(dir, 'in_progress', 'clarify');
  assert.equal(said('Which data format do you want?'), null, 'it waits for an answer');
  const reason = said('Stage 2 is open. Now I prepare the plan.');          // no file has changed
  assert.match(reason, /opened stage «[^»]+» and stopped/);
  assert.match(reason, /unless the user said to stop/);
  assert.equal(said('Now I prepare the plan.'), null, 'once per stage');
  writePlan(dir, 'todo', 'clarify');
  assert.equal(said('Done.'), null, 'not opened');
});

test('a stage closed in this turn and the next one only announced: Claude is sent on, once (3.10.0, first use)', () => {
  const { dir } = makeProject({ vault: null, git: true });
  const file = write(path.join(dir, 'blueprint', 'plan.json'), JSON.stringify({ version: 3, project: 'P', stages: [
    { id: 'uno', name: 'Uno', type: 'quick_task', status: 'done', phase: 'report' }, { id: 'due', name: 'Due', type: 'quick_task', status: 'todo' }] }));
  const user = (content, extra) => JSON.stringify({ type: 'user', message: { role: 'user', content }, ...extra });
  const wrote = JSON.stringify({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'tool_use', name: 'Edit', input: { file_path: file } }] } });
  const result = user([{ type: 'tool_result', content: 'ok' }]);
  const ends = (...lines) => { write(path.join(dir, 't.jsonl'), lines.join('\n')); return blocked(runHook('step-close.js', { ...stop(dir), last_assistant_message: 'Next is Due.' })); };
  assert.equal(ends(wrote, result, user('How are you?')), null, 'the plan was written in an earlier turn: the user talks of something else');
  assert.match(ends(user('Option 1'), wrote, result, user([{ type: 'text', text: 'skill text' }], { isMeta: true })), /stage «Due» comes next/);
  assert.equal(ends(user('Option 1'), wrote, result), null, 'once per stage');
});

test('two stages running: a new phase of the second one is reminded too (3.10.0, review round 1)', () => {
  const { dir } = makeProject({ vault: null, git: true });
  const at = (phase) => write(path.join(dir, 'blueprint', 'plan.json'), JSON.stringify({ version: 3, project: 'P', stages: [
    { id: 'uno', name: 'Uno', type: 'implementation', status: 'in_progress', phase: 'integrate' }, { id: 'due', name: 'Due', type: 'implementation', status: 'in_progress', phase }] }));
  at('build');
  write(path.join(dir, 'src', 'a.js'), 'x');
  assert.match(blocked(runHook('step-close.js', stop(dir))), /«Uno», «Due»/);
  at('test');
  assert.ok(blocked(runHook('step-close.js', stop(dir))));
  assert.equal(blocked(runHook('step-close.js', stop(dir))), null);
});

test('the reminder about decisions is Claude\'s to answer: the user is asked only when one really changes (3.10.0)', () => {
  const { dir } = projectWithDecisions();
  write(path.join(dir, 'src', 'app.js'), 'x');
  const reason = blocked(runHook('step-close.js', stop(dir)));
  assert.match(reason, /Check it yourself, without asking the user/);
  assert.match(reason, /Nothing changed: end your turn without mentioning it/);
  assert.match(reason, /ask the user before writing it/);
  assert.doesNotMatch(reason, /Ask the user, in plain words/);
});

test('a draft context card: reminds once per version of the card that get-context is not finished', () => {
  const { dir } = makeProject({ vault: null });
  const card = path.join(dir, 'blueprint', 'context.md');
  const CARD = (...lines) => ['# Context — X', ...lines, ''].join('\n');
  write(card, CARD('Pace: calm', '', '## Answers', '- **goal** · user — g', '- **timing** · open — ?'));
  const first = blocked(runHook('step-close.js', stop(dir)));
  assert.match(first, /get-context is not finished — blueprint\/context\.md is still a draft \(open points: timing\)/);
  assert.match(first, /waiting for the user's answer, just end your turn/);
  assert.equal(blocked(runHook('step-close.js', stop(dir))), null, 'same card: asked only once');
  assert.equal(blocked(runHook('step-close.js', stop(dir, true))), null, 'never when stop_hook_active');
  write(card, CARD('Pace: calm', '', '## Answers', '- **goal** · user — g', '- **timing** · user — none'));
  assert.match(blocked(runHook('step-close.js', stop(dir))), /still a draft\./, 'a new version of the draft: reminded again');
  write(card, CARD('Confirmed: 2026-11-06', 'Pace: calm', '', '## Answers', '- **goal** · user — g', '- **timing** · user — none'));
  assert.equal(blocked(runHook('step-close.js', stop(dir))), null, 'confirmed: silent');
});

test('a draft context card: no reminder while Claude has just asked the user something', () => {
  const { dir } = makeProject({ vault: null });
  write(path.join(dir, 'blueprint', 'context.md'), '# Context — X\nPace: calm\n\n## Answers\n- **timing** · open — ?\n');
  const said = (text) => JSON.stringify({ type: 'assistant', message: { role: 'assistant', content: [{ type: 'text', text }] } });
  const transcript = path.join(dir, 't.jsonl');
  // last message ends with a question (markdown around it is ignored): waiting, so no duplicate message
  write(transcript, [said('Ho salvato la bozza.'), said('**2. Ci sono scadenze?**')].join('\n'));
  assert.equal(blocked(runHook('step-close.js', stop(dir))), null);
  // the host may send the last message directly
  assert.equal(blocked(runHook('step-close.js', { ...stop(dir), last_assistant_message: 'Per chi è il sito?' })), null);
  // nothing was remembered: once Claude stops without asking, the reminder comes
  write(transcript, said('Fatto, torno alla Discovery.'));
  assert.match(blocked(runHook('step-close.js', stop(dir))), /get-context is not finished/);
});
