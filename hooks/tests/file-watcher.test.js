/*
 * Integration tests for hooks/file-watcher.js (PostToolUse): Markdown → in-memory atoms and the
 * compiled index, with no atoms.json on disk (H1), unreadable-block reports (H2), scoped Review
 * checks (H3), audit without the old profile flag (H4), Used-by check (H5), module-map ignore
 * list (H6), no _full-context.md mirror any more, the cheap Bash path (H8), the v3 Stage check
 * and the blueprint/decisions/ location. Each test builds a temp project and runs the real hook.
 *
 * Run: node --test hooks/tests/*.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { makeProject, write, read, touchFuture, runHook, contextOf, cleanup } = require('./helpers');

test.after(cleanup);

const block = ({ id, q = 'Question?', choice, rev = 'two-way', by = 'user', rejected, why = 'because', deps, usedBy }) =>
  [
    `### ${id} — ${q}`,
    `- **Choice:** ${choice}`,
    `- **Reversibility:** ${rev}`,
    `- **Decided by:** ${by}`,
    rejected ? `- **Rejected:** ${rejected}` : null,
    `- **Why:** ${why}`,
    deps ? `- **Depends on:** ${deps}` : null,
    usedBy ? `- **Used by:** ${usedBy}` : null,
    '',
  ].filter((l) => l !== null).join('\n');

function writePayload(dir, file, tool = 'Write') {
  return { session_id: 's1', hook_event_name: 'PostToolUse', tool_name: tool, tool_input: { file_path: file }, cwd: dir };
}

function registry(vault, ids) {
  write(path.join(vault, 'Vocabulary', 'registry.json'), JSON.stringify({ entries: ids.map((id) => ({ id, question: id })) }));
}

test('reads the Markdown in memory (no atoms.json), compiles the index, audits, no profile flag', () => {
  const { dir, vault } = makeProject();
  registry(vault, ['db-engine', 'backup-window']);
  const md = write(path.join(vault, 'foundations', 'DB', 'DB.md'),
    '---\ntags: [foundation]\n---\n# DB\n\n' +
    block({ id: 'db-engine', choice: 'PostgreSQL', rev: 'one-way', rejected: 'MySQL — less familiar' }) +
    block({ id: 'backup-window', choice: 'nightly' }));

  const res = runHook('file-watcher.js', writePayload(dir, md));
  assert.equal(res.status, 0);

  assert.equal(read(path.join(vault, 'foundations', 'DB', 'atoms.json')), null);
  const index = JSON.parse(read(path.join(vault, '_index', 'decisions.json')));
  const atoms = index.features['foundations/DB'].atoms;
  assert.deepEqual(atoms.map((a) => a.id), ['db-engine', 'backup-window']);
  assert.equal(atoms[0].unit, 'foundations/DB');
  assert.equal(atoms[0].scope, 'foundation');

  assert.match(read(path.join(vault, '_audit.md')), /db-engine/);
  assert.doesNotMatch(contextOf(res), /PROFILE/);
});

test('details file decisions join the same unit; removing a block removes the atom', () => {
  const { dir, vault } = makeProject();
  registry(vault, ['db-engine', 'pool-size']);
  write(path.join(vault, 'foundations', 'DB', 'DB.md'), block({ id: 'db-engine', choice: 'PostgreSQL' }));
  const details = write(path.join(vault, 'foundations', 'DB', 'DB--details.md'), block({ id: 'pool-size', choice: '20', by: 'claude' }));
  const indexAtoms = () => JSON.parse(read(path.join(vault, '_index', 'decisions.json'))).features['foundations/DB'].atoms;
  runHook('file-watcher.js', writePayload(dir, details));
  let atoms = indexAtoms();
  assert.deepEqual(atoms.map((a) => a.id).sort(), ['db-engine', 'pool-size']);

  write(details, '# nothing decided here anymore\n');
  runHook('file-watcher.js', writePayload(dir, details));
  atoms = indexAtoms();
  assert.deepEqual(atoms.map((a) => a.id), ['db-engine']);
  assert.match(read(path.join(vault, '_audit.md')), /removed/);
});

test('reports unreadable blocks with file and line', () => {
  const { dir, vault } = makeProject();
  const md = write(path.join(vault, 'foundations', 'AUTH', 'AUTH.md'),
    '### auth-model — How do users log in?\n- **Choice:** OAuth\n- **Reversibility:** two-way\n- **Decided by:** user\n');
  const ctx = contextOf(runHook('file-watcher.js', writePayload(dir, md)));
  assert.match(ctx, /foundations\/AUTH\/AUTH\.md/);
  assert.match(ctx, /missing \*\*Why\*\*/);
});

test('a section that re-decides a foundation question differently is a conflict, even two-way', () => {
  const { dir, vault } = makeProject();
  registry(vault, ['ui-lib', 'db-engine']);
  write(path.join(vault, 'foundations', 'FRONT', 'FRONT.md'), block({ id: 'ui-lib', choice: 'Vue' }));
  write(path.join(vault, 'foundations', 'DB', 'DB.md'),
    block({ id: 'db-engine', choice: 'PostgreSQL', rev: 'one-way', rejected: 'x — y' }));
  const sec = write(path.join(vault, 'sections', 'SIGNUP', 'SIGNUP--details.md'), block({ id: 'ui-lib', choice: 'React', by: 'claude' }));
  let ctx = contextOf(runHook('file-watcher.js', writePayload(dir, sec)));
  assert.match(ctx, /CONFLICT CHECK/);
  assert.match(ctx, /ui-lib/);

  write(path.join(vault, 'sections', 'SIGNUP', 'SIGNUP.md'),
    block({ id: 'db-engine', choice: 'MySQL', rev: 'one-way', rejected: 'x — y' }));
  ctx = contextOf(runHook('file-watcher.js', writePayload(dir, path.join(vault, 'sections', 'SIGNUP', 'SIGNUP.md'))));
  assert.match(ctx, /CONFLICT CHECK/);
  assert.match(ctx, /db-engine/);
});

test('two sections answering the same detail question differently stay quiet (no noise)', () => {
  const { dir, vault } = makeProject();
  registry(vault, ['button-style']);
  write(path.join(vault, 'sections', 'SIGNUP', 'SIGNUP--details.md'), block({ id: 'button-style', choice: 'rounded', by: 'claude' }));
  const other = write(path.join(vault, 'sections', 'ORDERS', 'ORDERS--details.md'), block({ id: 'button-style', choice: 'square', by: 'claude' }));
  const ctx = contextOf(runHook('file-watcher.js', writePayload(dir, other)));
  assert.doesNotMatch(ctx, /CONFLICT/);
});

test('Used by must name an existing section', () => {
  const { dir, vault } = makeProject();
  registry(vault, ['db-engine']);
  fs.mkdirSync(path.join(vault, 'sections', 'SIGNUP'), { recursive: true });
  const md = write(path.join(vault, 'foundations', 'DB', 'DB.md'), block({ id: 'db-engine', choice: 'PG', usedBy: 'SIGNUP, CHECKOUT' }));
  const ctx = contextOf(runHook('file-watcher.js', writePayload(dir, md)));
  assert.match(ctx, /CHECKOUT/);
  assert.doesNotMatch(ctx, /`SIGNUP`/);
});

test('a hand-written atoms.json outside legacy features/ is flagged as unused', () => {
  const { dir, vault } = makeProject();
  const file = write(path.join(vault, 'foundations', 'DB', 'atoms.json'), '{"atoms":[{"id":"x","axis":"x","choice":"y"}]}');
  const ctx = contextOf(runHook('file-watcher.js', writePayload(dir, file)));
  assert.match(ctx, /not used/i);
  write(path.join(vault, 'foundations', 'DB', 'DB.md'), block({ id: 'db-engine', choice: 'PG' }));
  runHook('file-watcher.js', writePayload(dir, path.join(vault, 'foundations', 'DB', 'DB.md')));
  const index = JSON.parse(read(path.join(vault, '_index', 'decisions.json')));
  assert.deepEqual(index.features['foundations/DB'].atoms.map((a) => a.id), ['db-engine']);   // the stray file is ignored
});

test('legacy v1 vaults still compile and prose never overwrites a hand-written atoms.json', () => {
  const { dir, vault } = makeProject();
  const handAtoms = { atoms: [{ id: 'a1', axis: 'storage', choice: 'sqlite', status: 'ratified', reversibility: 'two-way' }] };
  const atomsFile = write(path.join(vault, 'features', 'APP', 'atoms.json'), JSON.stringify(handAtoms));
  runHook('file-watcher.js', writePayload(dir, atomsFile));
  const index = JSON.parse(read(path.join(vault, '_index', 'decisions.json')));
  assert.equal(index.features.APP.atoms[0].choice, 'sqlite');

  const prose = write(path.join(vault, 'features', 'APP', 'APP.md'), '# APP\n\nJust prose, no blocks.\n');
  runHook('file-watcher.js', writePayload(dir, prose));
  assert.deepEqual(JSON.parse(read(atomsFile)), handAtoms);
});

test('module map ignores docs, Markdown, lock files and tool folders', () => {
  const { dir, vault } = makeProject();
  for (const rel of ['docs/superpowers/specs/plan.md', 'tree.md', 'package-lock.json', '.superpowers/x.js', 'node_modules/a/b.js', 'prototypes/mock.html']) {
    const res = runHook('file-watcher.js', writePayload(dir, write(path.join(dir, rel), 'x')));
    assert.equal(contextOf(res), '', rel);
  }
  assert.equal(read(path.join(vault, '_index', 'unassigned.json')), null);
});

test('real source files are recorded; the reminder only speaks once ownership maps are in use', () => {
  const { dir, vault } = makeProject();
  let res = runHook('file-watcher.js', writePayload(dir, write(path.join(dir, 'src', 'app.js'), 'x')));
  assert.equal(contextOf(res), '');
  assert.deepEqual(JSON.parse(read(path.join(vault, '_index', 'unassigned.json'))).files, ['src/app.js']);

  write(path.join(vault, 'sections', 'SIGNUP', 'modules.json'), JSON.stringify({ files: ['src/signup/'] }));
  res = runHook('file-watcher.js', writePayload(dir, write(path.join(dir, 'src', 'signup', 'form.js'), 'x')));
  assert.equal(contextOf(res), '');                       // owned by SIGNUP via the prefix
  res = runHook('file-watcher.js', writePayload(dir, write(path.join(dir, 'src', 'other.js'), 'x')));
  assert.match(contextOf(res), /belong to no part/);
});

test('_current-task.md writes are not mirrored any more (no _full-context.md)', () => {
  const { dir, vault } = makeProject();
  const task = write(path.join(vault, '_current-task.md'), '# Now discussing — DB\nwe chose Postgres\n');
  const res = runHook('file-watcher.js', writePayload(dir, task));
  assert.equal(res.stdout, '');
  assert.equal(read(path.join(vault, '_full-context.md')), null);
});

test('a Bash write to a decision file is caught by the cheap mtime path', () => {
  const { dir, vault } = makeProject();
  const bash = { session_id: 's1', hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_input: { command: 'sed -i s/Azure/AWS/ CLOUD.md' }, cwd: dir };
  const md = write(path.join(vault, 'foundations', 'CLOUD', 'CLOUD.md'), block({ id: 'cloud-provider', choice: 'Azure' }));
  runHook('file-watcher.js', writePayload(dir, md));
  assert.equal(runHook('file-watcher.js', bash).stdout, '');          // nothing changed since: silent
  write(md, block({ id: 'cloud-provider', choice: 'AWS' }));
  touchFuture(md);
  runHook('file-watcher.js', bash);
  const atoms = JSON.parse(read(path.join(vault, '_index', 'decisions.json'))).features['foundations/CLOUD'].atoms;
  assert.equal(atoms[0].choice, 'AWS');
  assert.equal(read(path.join(vault, 'foundations', 'CLOUD', 'atoms.json')), null);
});

test('Windows-style payload paths (backslashes, lower-case drive letter) are understood', { skip: process.platform !== 'win32' }, () => {
  const { dir, vault } = makeProject();
  const md = write(path.join(vault, 'foundations', 'DB', 'DB.md'), block({ id: 'db-engine', choice: 'PG' }));
  const odd = md.replace(/^([A-Z]):/, (m, d) => d.toLowerCase() + ':').replace(/\//g, '\\');
  runHook('file-watcher.js', writePayload(dir.toUpperCase(), odd));
  assert.ok(read(path.join(vault, '_index', 'decisions.json')));
});

test('the v3 decisions folder lives in blueprint/decisions/ and wins over a legacy vault-*/ folder', () => {
  const { dir } = makeProject({ vault: null });
  const legacy = path.join(dir, 'vault-old');
  fs.mkdirSync(legacy, { recursive: true });
  const vault = path.join(dir, 'blueprint', 'decisions');
  const md = write(path.join(vault, 'foundations', 'DB', 'DB.md'), block({ id: 'db-engine', choice: 'PG' }));
  runHook('file-watcher.js', writePayload(dir, md));
  assert.ok(read(path.join(vault, '_index', 'decisions.json')));
  assert.equal(read(path.join(legacy, '_index', 'decisions.json')), null);
  // blueprint/ files outside the vault are never source files for the module map
  runHook('file-watcher.js', writePayload(dir, write(path.join(dir, 'blueprint', 'plan.json'), '{}')));
  assert.equal(read(path.join(vault, '_index', 'unassigned.json')), null);
});

test('with a plan, new or changed decisions must name an existing plan stage', () => {
  const { dir, vault } = makeProject();
  registry(vault, ['db-engine', 'cache']);
  write(path.join(dir, 'blueprint', 'plan.json'), JSON.stringify({ version: 3, project: 'P', stages: [{ id: 'foundations', name: 'F', type: 'discussion', status: 'in_progress', topics: [{ name: 'Stack', done: false }] }] }));
  const md = path.join(vault, 'foundations', 'DB', 'DB.md');
  write(md, block({ id: 'db-engine', choice: 'PG' }));
  let ctx = contextOf(runHook('file-watcher.js', writePayload(dir, md)));
  assert.match(ctx, /STAGE CHECK/);
  assert.match(ctx, /no \*\*Stage\*\*/);

  write(md, block({ id: 'db-engine', choice: 'PG' }) + '- **Stage:** foundations\n' + block({ id: 'cache', choice: 'redis' }) + '- **Tappa:** nowhere\n');
  ctx = contextOf(runHook('file-watcher.js', writePayload(dir, md)));
  assert.match(ctx, /`nowhere`/);
  assert.doesNotMatch(ctx, /db-engine` has no/);
});

test('a choice that changes without a new Changed line, or a Stage rewritten, is told to Claude (3.8.0)', () => {
  const { dir, vault } = makeProject();
  registry(vault, ['hosting']);
  write(path.join(dir, 'blueprint', 'plan.json'), JSON.stringify({ version: 3, project: 'P', stages: ['basi', 'migrazione'].map((id) => ({ id, name: id, type: 'quick_task', status: 'todo' })) }));
  const md = path.join(vault, 'foundations', 'CLOUD', 'CLOUD.md');
  const at = (choice, tail) => block({ id: 'hosting', choice }) + tail;
  const say = (text) => { write(md, text); return contextOf(runHook('file-watcher.js', writePayload(dir, md))); };

  assert.doesNotMatch(say(at('App Service', '- **Stage:** basi\n')), /CHANGE CHECK/, 'a new block');
  assert.match(say(at('Container Apps', '- **Stage:** basi\n')), /CHANGE CHECK[^]*`hosting` changed its choice \(App Service → Container Apps\)/);
  assert.doesNotMatch(say(at('Azure Functions', '- **Stage:** basi\n- **Changed:** migrazione (2026-12-03) — before Container Apps\n')), /CHANGE CHECK/);
  assert.match(say(at('Azure Functions', '- **Tappa:** migrazione\n- **Changed:** migrazione (2026-12-03) — before Container Apps\n')), /`hosting` moved its \*\*Stage\*\* from `basi` to `migrazione`/);
  assert.doesNotMatch(say(at('Azure Functions', '- **Tappa:** migrazione\n- **Cambiata:** migrazione (2026-12-03) — prima Container Apps\n- **Argomento:** Hosting\n')), /CHANGE CHECK/, 'same choice, only the topic added');
});

test('a new decision needs its words for people; telling one better is no change of it (3.11.0)', () => {
  const { dir, vault } = makeProject();
  registry(vault, ['db-engine', 'backup']);
  write(path.join(dir, 'blueprint', 'plan.json'), JSON.stringify({ version: 3, project: 'x', stages: [{ id: 'basi', name: 'Basi', type: 'discussion', status: 'todo', topics: [{ name: 'Dati', done: false }] }] }));
  const file = path.join(vault, 'foundations', 'DB', 'DB.md');
  const said = (words, choice = 'PostgreSQL') => `---\ntags: [foundation]\n---\n# DB\n\n${block({ id: 'db-engine', choice, by: `user (${new Date().toISOString().slice(0, 10)}, a voce)` }).trimEnd()}\n- **Stage:** basi\n${words}`;
  const run = (text) => contextOf(runHook('file-watcher.js', writePayload(dir, write(file, text))));
  assert.match(run(said('')), /WORDS CHECK[^]*db-engine[^]*Title/);
  assert.doesNotMatch(run(said('- **Topic:** Dati\n')), /WORDS CHECK/, 'one already there keeps what it has');
  const audit = read(path.join(vault, '_audit.md'));
  assert.equal(run(said('- **Topic:** Dati\n- **Titolo:** Un solo archivio\n- **In breve:** Tutto in un posto.\n- **In più:** Niente copie.\n- **Importante:** sì\n')), '');
  assert.equal(read(path.join(vault, '_audit.md')), audit);
  assert.match(run(said('- **Topic:** Dati\n- **Titolo:** Un solo archivio\n- **In breve:** Tutto in un posto.\n- **Changed:** basi (2026-12-01) — before PostgreSQL\n', 'SQLite')), /WORDS CHECK[^]*still say it/);
  assert.doesNotMatch(run('---\ntags: [foundation]\n---\n# DB\n\n### Note varie\n- **Important:** ricordarsi di questo\n'), /UNREADABLE/, 'a common word is no decision');
});

test('decisions of the past are not asked for their words when the index is new, as in a fresh clone (3.11.0, review round 1)', () => {
  const { dir, vault } = makeProject();
  registry(vault, ['old-one', 'undated', 'new-one', 'late-one']);
  write(path.join(dir, 'blueprint', 'plan.json'), JSON.stringify({ version: 3, project: 'x', stages: [{ id: 'basi', name: 'Basi', type: 'discussion', status: 'todo', topics: [{ name: 'Dati', done: false }] }] }));
  const today = new Date().toISOString().slice(0, 10);
  const at = (id, date) => block({ id, choice: `x ${id}`, by: date ? `user (${date})` : 'user' }) + '- **Stage:** basi\n';
  const run = (area, text) => contextOf(runHook('file-watcher.js', writePayload(dir, write(path.join(vault, 'foundations', area, `${area}.md`), text))));
  const ctx = run('DB', at('old-one', '2026-01-10') + at('undated') + at('new-one', today));
  assert.match(ctx, /`new-one` has no \*\*Title/);
  assert.doesNotMatch(ctx, /`(old-one|undated)` has no \*\*Title/);
  // with an index, a new block is new whatever its date; the same ids in a renamed folder are not
  assert.match(run('CLOUD', at('late-one', '2026-01-10')), /`late-one` has no \*\*Title/);
  fs.renameSync(path.join(vault, 'foundations', 'CLOUD'), path.join(vault, 'foundations', 'HOSTING'));
  assert.doesNotMatch(run('HOSTING', at('late-one', '2026-01-10')), /WORDS CHECK/);
  assert.doesNotMatch(run('NET', at('late-one', '2026-01-10')), /WORDS CHECK/, 'moved in two writes: copied first');
  write(path.join(vault, '_index', 'decisions.json'), '{ broken');
  assert.doesNotMatch(run('HOSTING', at('late-one', '2026-01-10') + ' '), /`late-one` has no \*\*Title/, 'an index that cannot be read is no index');
});

test('the topics of a stage in progress without a sentence are told, those of the others never (3.11.0)', () => {
  const { dir } = makeProject();
  const stage = (id, status, topic) => ({ id, name: id, type: 'discussion', status, topics: [{ name: 'Dati', done: status === 'done', ...topic }] });
  const run = (stages) => contextOf(runHook('file-watcher.js', writePayload(dir, write(path.join(dir, 'blueprint', 'plan.json'), JSON.stringify({ version: 3, project: 'x', stages })))));
  assert.match(run([stage('basi', 'in_progress', {})]), /«basi»: no "text" on «Dati»/);
  assert.doesNotMatch(run([stage('basi', 'in_progress', { text: 'Dove stanno i dati.' }), stage('a', 'done', {}), stage('b', 'todo', {})]), /no "text"/);
});

test('malformed or empty stdin never breaks the session', () => {
  for (const raw of ['', 'not json', '﻿{"tool_input":']) {
    const res = runHook('file-watcher.js', null, { raw });
    assert.equal(res.status, 0);
    assert.equal(res.stdout, '');
  }
});
