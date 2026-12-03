/*
 * The hooks work the same when the session is in a subfolder of the project (3.7.1): Claude Code
 * gives them the folder the session is in, and from `src/` the guards were off, in silence. They
 * climb to the nearest folder that really holds Blueprint's files, and never past a repository.
 *
 * Run: node --test hooks/tests/subfolder.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { makeProject, makeWorktree, write, runHook, contextOf, cleanup } = require('./helpers');
const { projectDirOf } = require('../lib/common');

test.after(cleanup);

const BLOCK = '### db-engine — Which database?\n- **Choice:** PostgreSQL\n- **Reversibility:** one-way\n- **Decided by:** claude\n- **Rejected:** MySQL — x\n- **Why:** y\n';
const PLAN = JSON.stringify({ version: 3, project: 'Gym', stages: [{ id: 'demo', name: 'Demo', type: 'implementation', status: 'in_progress', phase: 'build' }] });

function project(options) {
  const { dir } = makeProject({ vault: 'blueprint/decisions', ...options });
  write(path.join(dir, 'blueprint', 'plan.json'), PLAN);
  const deep = path.join(dir, 'src', 'deep');
  fs.mkdirSync(deep, { recursive: true });
  return { dir, deep };
}
const same = (a, b) => assert.equal(path.resolve(a).toLowerCase(), path.resolve(b).toLowerCase());

test('one-way-guard refuses from a subfolder too, and from outside the project', () => {
  const { dir, deep } = project();
  const file = path.join(dir, 'blueprint', 'decisions', 'foundations', 'DB', 'DB.md');
  for (const cwd of [dir, deep, makeProject({ vault: null }).dir]) {
    const res = runHook('one-way-guard.js', { session_id: 's', tool_name: 'Write', cwd, tool_input: { file_path: file, content: BLOCK } });
    assert.equal(res.json && res.json.hookSpecificOutput.permissionDecision, 'deny', cwd);
  }
});

test('orientation, file-watcher and step-close see the project from a subfolder', () => {
  const { dir, deep } = project({ git: true });
  const start = runHook('orientation.js', { session_id: 'sub-1', hook_event_name: 'SessionStart', source: 'startup', cwd: deep });
  assert.match(contextOf(start), /^\[Blueprint\] Gym · stage 1\/1 «Demo»/);
  const wrote = runHook('file-watcher.js', { session_id: 'sub-2', hook_event_name: 'PostToolUse', tool_name: 'Write', cwd: deep, tool_input: { file_path: path.join(dir, 'blueprint', 'plan.json') } });
  assert.match(contextOf(wrote), /is in «build»/);
  write(path.join(dir, 'src', 'a.js'), '1\n');
  const stop = runHook('step-close.js', { session_id: 'sub-3', hook_event_name: 'Stop', cwd: deep });
  assert.equal(stop.json && stop.json.decision, 'block');
});

test('from a subfolder the start says where the project is; from its root it does not (review round 1)', () => {
  const { dir, deep } = project();
  const said = (cwd) => contextOf(runHook('orientation.js', { session_id: `where-${cwd.length}`, hook_event_name: 'SessionStart', source: 'startup', cwd }));
  assert.ok(said(deep).includes(`${dir.split(path.sep).join('/')}/blueprint/`), said(deep));
  assert.doesNotMatch(said(dir), /subfolder/);
});

test('a folder named blueprint without Blueprint\'s files is no project', () => {
  const { dir } = makeProject({ vault: null });
  write(path.join(dir, 'blueprint', 'README.md'), 'a project that happens to be called so');
  const inside = path.join(dir, 'other', 'src');
  fs.mkdirSync(inside, { recursive: true });
  same(projectDirOf({ cwd: inside }), inside);
});

test('each of plan, card, single file and folder makes a project', () => {
  for (const name of ['plan.json', 'context.md', 'decisions.md', 'decisions/x.md']) {
    const { dir } = makeProject({ vault: null });
    write(path.join(dir, 'blueprint', name), 'x');
    fs.mkdirSync(path.join(dir, 'a', 'b'), { recursive: true });
    same(projectDirOf({ cwd: path.join(dir, 'a', 'b') }), dir);
  }
});

test('the climb stops at a repository: a project inside another never reaches the outer one', () => {
  const { dir } = project();
  const inner = path.join(dir, 'vendor', 'lib');
  fs.mkdirSync(path.join(inner, '.git'), { recursive: true });
  fs.mkdirSync(path.join(inner, 'src'));
  same(projectDirOf({ cwd: path.join(inner, 'src') }), path.join(inner, 'src'));
});

test('a child stays in its worktree', () => {
  const { dir } = project({ git: true });
  const child = makeWorktree(dir, 'area-admin');
  fs.mkdirSync(path.join(child, 'src'));
  same(projectDirOf({ cwd: path.join(child, 'src') }), path.join(child, 'src'));
  write(path.join(child, 'blueprint', 'plan.json'), PLAN);
  same(projectDirOf({ cwd: path.join(child, 'src') }), child);
});

test('a legacy vault at the session\'s folder stays its project', () => {
  const { dir } = project();
  const old = path.join(dir, 'old');
  fs.mkdirSync(path.join(old, 'vault-old'), { recursive: true });
  same(projectDirOf({ cwd: old }), old);
});

test('no folder, or one that does not exist: never an error', () => {
  assert.ok(projectDirOf({}));
  assert.ok(projectDirOf(null));
  const gone = path.join(makeProject({ vault: null }).dir, 'gone', 'x');
  same(projectDirOf({ cwd: gone }), gone);
});
