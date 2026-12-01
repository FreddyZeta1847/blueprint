/*
 * Tests of the reader's hook (hooks/lib/reader-refresh.js, called by the file-watcher): an existing
 * page is made again when a file of blueprint/ changed, whoever changed it; a page nobody asked for
 * is never made; a child session never touches the main one; an error is never heard.
 *
 * Run: node --test hooks/tests/reader-hook.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { makeProject, makeWorktree, write, read, runHook, contextOf, touchFuture, cleanup } = require('./helpers');
const { buildPage, isStale } = require('../../reader/build');

test.after(cleanup);

const pageOf = (dir) => path.join(dir, 'blueprint', 'reader', 'index.html');

/** A project whose page was made ten seconds ago, so that a change now is newer than it. */
function project({ page = true } = {}) {
  const { dir } = makeProject({ vault: null });
  write(path.join(dir, 'blueprint', 'plan.json'), JSON.stringify({ version: 3, project: 'Palestra', stages: [] }));
  write(path.join(dir, 'blueprint', 'context.md'), '# Scheda');
  if (page) buildPage(dir, { lang: 'it' });
  age(dir);
  return dir;
}

function age(dir) {
  const past = new Date(Date.now() - 10_000);
  const walk = (p) => { if (fs.statSync(p).isDirectory()) fs.readdirSync(p).forEach((n) => walk(path.join(p, n))); fs.utimesSync(p, past, past); };
  walk(path.join(dir, 'blueprint'));
}

const wrote = (dir, file, cwd = dir) => runHook('file-watcher.js', { cwd, tool_name: 'Write', tool_input: { file_path: file } });
const ran = (dir, tool = 'Bash') => runHook('file-watcher.js', { cwd: dir, tool_name: tool, tool_input: { command: 'echo x' } });

test('isStale: just made no; a file changed, added, deleted or renamed yes', () => {
  const dir = project();
  const file = path.join(dir, 'blueprint', 'context.md');
  assert.equal(isStale(dir), false);
  write(file, '# Altro');
  assert.equal(isStale(dir), true);
  buildPage(dir);
  age(dir);
  write(path.join(dir, 'blueprint', 'plans', 'a.md'), 'x');
  assert.equal(isStale(dir), true);
  buildPage(dir);
  age(dir);
  fs.unlinkSync(path.join(dir, 'blueprint', 'plans', 'a.md'));
  assert.equal(isStale(dir), true);
  buildPage(dir);
  age(dir);
  fs.renameSync(file, path.join(dir, 'blueprint', 'scheda.md'));
  assert.equal(isStale(dir), true);
});

test('isStale: the page itself, the sessions, the test counts and the reviews do not count', () => {
  const dir = project();
  for (const f of ['reader/x.md', 'sessions/a.json', 'checks/b.json', 'reviews/c.json']) {
    write(path.join(dir, 'blueprint', f), 'x');
    const folder = path.join(dir, 'blueprint');
    const past = new Date(Date.now() - 20_000);
    fs.utimesSync(folder, past, past); // creating those folders the first time is not the question here
    assert.equal(isStale(dir), false, f);
  }
  write(path.join(dir, 'blueprint', 'plan.json'), '{"stages":[]}');
  assert.equal(isStale(dir), true);
});

test('the same texts saved again: looked at once, then no more', () => {
  const dir = project();
  write(path.join(dir, 'blueprint', 'context.md'), '# Scheda');
  age(dir);
  touchFuture(path.join(dir, 'blueprint', 'context.md'), -1);
  assert.equal(isStale(dir), true);
  buildPage(dir);
  assert.equal(isStale(dir), false);
});

test('Claude writes a file: the page has it', () => {
  const dir = project();
  const file = write(path.join(dir, 'blueprint', 'context.md'), '# Scheda nuova');
  const r = wrote(dir, file);
  assert.equal(r.status, 0);
  assert.match(read(pageOf(dir)), /Scheda nuova/);
  assert.equal(contextOf(r), '', 'not a token');
});

test('a command changes a file: the page has it, from a subfolder too', () => {
  for (const tool of ['Bash', 'PowerShell']) {
    const dir = project();
    const sub = path.join(dir, 'src');
    fs.mkdirSync(sub);
    write(path.join(dir, 'blueprint', 'context.md'), `# Scheda ${tool}`);
    ran(sub, tool);
    assert.match(read(pageOf(dir)), new RegExp(`Scheda ${tool}`));
  }
});

test('a deleted file leaves the page', () => {
  const dir = project();
  fs.unlinkSync(path.join(dir, 'blueprint', 'context.md'));
  ran(dir);
  assert.ok(!read(pageOf(dir)).includes('# Scheda'));
});

test('a page nobody asked for is never made', () => {
  const dir = project({ page: false });
  wrote(dir, write(path.join(dir, 'blueprint', 'context.md'), '# Nuova'));
  assert.ok(!fs.existsSync(path.join(dir, 'blueprint', 'reader')));
});

test('nothing changed: the page is not touched', () => {
  const dir = project();
  const before = fs.statSync(pageOf(dir)).mtimeMs;
  wrote(dir, write(path.join(dir, 'src', 'a.js'), 'x'));
  ran(dir);
  assert.equal(fs.statSync(pageOf(dir)).mtimeMs, before);
});

test('a child session does not touch the main page', () => {
  const dir = project();
  const child = makeWorktree(dir, 'soci');
  write(path.join(dir, 'blueprint', 'context.md'), '# Cambiata');
  const before = read(pageOf(dir));
  wrote(dir, write(path.join(child, 'a.js'), 'x'), child);
  ran(child);
  assert.equal(read(pageOf(dir)), before);
});

test('a child keeps its own files out of the main page also with its own copy of the plan', () => {
  const dir = project();
  const child = makeWorktree(dir, 'soci');
  const copy = write(path.join(child, 'blueprint', 'plans', 'soci.md'), '# Piano');
  wrote(dir, copy, child);
  assert.ok(!fs.existsSync(path.join(child, 'blueprint', 'reader')));
});

test('a broken plan and an unwritable page are never heard', () => {
  const dir = project();
  const plan = write(path.join(dir, 'blueprint', 'plan.json'), '{ rotto');
  const r = wrote(dir, plan);
  assert.equal(r.status, 0);
  assert.equal(contextOf(r), '');
  assert.match(read(pageOf(dir)), /# Scheda/);
  // the page's place is taken by a folder: it cannot be written
  fs.unlinkSync(pageOf(dir));
  fs.mkdirSync(pageOf(dir));
  write(path.join(dir, 'blueprint', 'context.md'), '# Ancora');
  const r2 = wrote(dir, path.join(dir, 'blueprint', 'context.md'));
  assert.equal(r2.status, 0);
  assert.equal(contextOf(r2), '');
});

test('the notes of the file-watcher still arrive with a page to make', () => {
  const dir = project();
  write(path.join(dir, 'blueprint', 'plan.json'), JSON.stringify({ version: 3, project: 'P', stages: [{ id: 'soci', name: 'Soci', type: 'implementation', status: 'in_progress', phase: 'build', independent_parts: ['Area admin'] }] }));
  const r = wrote(dir, write(path.join(dir, 'blueprint', 'plans', 'soci.md'), '# Piano\n\n## Figlia area-admin\n### A. X\n- [ ] A1.1 Y\n'));
  assert.match(contextOf(r), /Figlia area-admin/);
  assert.match(read(pageOf(dir)), /Figlia area-admin/);
});

// ---------------------------------------------------------------- a link where the page's folder goes

/** A folder link (a junction on Windows: no special rights needed). */
const linkFolder = (target, at) => fs.symlinkSync(target, at, process.platform === 'win32' ? 'junction' : 'dir');

test('a link in place of blueprint/reader or of blueprint/: nothing is written through it', () => {
  for (const where of ['reader', 'blueprint']) {
    const { dir: outside } = makeProject({ vault: null });
    const victim = where === 'reader' ? outside : path.join(outside, 'reader');
    write(path.join(victim, 'index.html'), 'theirs');
    write(path.join(outside, 'context.md'), '# x');
    const { dir } = makeProject({ vault: null });
    if (where === 'reader') { write(path.join(dir, 'blueprint', 'context.md'), '# x'); linkFolder(outside, path.join(dir, 'blueprint', 'reader')); } else linkFolder(outside, path.join(dir, 'blueprint'));
    const before = fs.readdirSync(victim).sort();
    const r = ran(dir);
    assert.equal(r.status, 0);
    assert.equal(contextOf(r), '');
    assert.throws(() => buildPage(dir), /link/);
    assert.equal(read(path.join(victim, 'index.html')), 'theirs');
    assert.deepEqual(fs.readdirSync(victim).sort(), before);
  }
});

test('a link in place of one of the files: the file it leads to is not written', (t) => {
  for (const name of ['index.html', 'stamp.js', '.gitignore']) {
    const dir = project({ page: false });
    const { dir: outside } = makeProject({ vault: null });
    const victim = write(path.join(outside, 'theirs.txt'), 'theirs');
    fs.mkdirSync(path.join(dir, 'blueprint', 'reader'));
    try { fs.symlinkSync(victim, path.join(dir, 'blueprint', 'reader', name), 'file'); } catch { t.skip('file links need special rights here'); return; }
    assert.throws(() => buildPage(dir), /link/);
    assert.equal(read(victim), 'theirs');
  }
});

test('a project reached through a link is still a project', () => {
  const dir = project();
  const { dir: outside } = makeProject({ vault: null });
  const alias = path.join(outside, 'alias');
  linkFolder(dir, alias);
  write(path.join(dir, 'blueprint', 'context.md'), '# Altra');
  assert.equal(buildPage(alias, { lang: 'it' }).changed, true);
});
