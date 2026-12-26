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
const { buildPage } = require('../../reader/build');
const { isStale, pageDir, readerDir, stateFile } = require('../../reader/state');

test.after(cleanup);

const pageOf = (dir) => path.join(pageDir(dir), 'index.html');

function project({ page = true } = {}) {
  const { dir } = makeProject({ vault: null });
  write(path.join(dir, 'blueprint', 'plan.json'), JSON.stringify({ version: 3, project: 'Palestra', stages: [] }));
  write(path.join(dir, 'blueprint', 'context.md'), '# Scheda');
  if (page) buildPage(dir);
  return dir;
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
  write(path.join(dir, 'blueprint', 'plans', 'a.md'), 'x');
  assert.equal(isStale(dir), true);
  buildPage(dir);
  fs.unlinkSync(path.join(dir, 'blueprint', 'plans', 'a.md'));
  assert.equal(isStale(dir), true);
  buildPage(dir);
  fs.renameSync(file, path.join(dir, 'blueprint', 'scheda.md'));
  assert.equal(isStale(dir), true);
});

test('isStale: what the page does not show does not count; the data and any Markdown file do', () => {
  const dir = project();
  for (const f of ['sessions/a.json', 'archive/before-json/plan.md', 'x.txt']) {
    write(path.join(dir, 'blueprint', f), 'x');
    assert.equal(isStale(dir), false, f);
  }
  for (const f of ['decisions/nota.md', 'stages/01-a/tests.json', 'stages/01-a/stage.json', 'project/behaviour.json', 'project/decisions-history.jsonl']) {
    write(path.join(dir, 'blueprint', f), '{}');
    assert.equal(isStale(dir), true, f);
    buildPage(dir);
    assert.equal(isStale(dir), false, f);
  }
  write(path.join(dir, 'blueprint', 'plan.json'), '{"stages":[]}');
  assert.equal(isStale(dir), true);
});

test('a date in the future is looked at once; an old one is seen all the same', () => {
  const dir = project();
  const file = path.join(dir, 'blueprint', 'context.md');
  touchFuture(file, 86_400);
  assert.equal(isStale(dir), true);
  buildPage(dir);
  assert.equal(isStale(dir), false);
  write(file, '# Vecchia');
  fs.utimesSync(file, new Date(0), new Date(0));
  assert.equal(isStale(dir), true);
});

test('a file saved while the page is being made: the page knows it is old', (t) => {
  const dir = project();
  const file = path.join(dir, 'blueprint', 'context.md');
  const rename = fs.renameSync;
  let once = true;
  t.mock.method(fs, 'renameSync', (...a) => { if (once) { once = false; write(file, '# Salvata nel mezzo'); } return rename(...a); });
  write(file, '# Prima');
  buildPage(dir, { lang: 'it' });
  assert.ok(!read(pageOf(dir)).includes('Salvata nel mezzo'));
  assert.equal(isStale(dir), true);
});

test('a page or a stamp changed by someone else is put right by the hook', () => {
  for (const name of ['index.html', 'stamp.svg']) {
    const dir = project();
    const file = path.join(pageDir(dir), name);
    const good = read(file);
    write(file, 'theirs');
    assert.equal(isStale(dir), true, name);
    ran(dir);
    assert.equal(read(file), good, name);
  }
});

// ---------------------------------------------------------------- who asked for it

test('a page that came with the project is no consent: the hook leaves it alone', () => {
  const dir = project({ page: false });
  const planted = write(path.join(dir, 'blueprint', 'reader', 'index.html'), 'came with the project');
  wrote(dir, write(path.join(dir, 'blueprint', 'context.md'), '# Nuova'));
  assert.equal(read(planted), 'came with the project');
  assert.ok(!fs.existsSync(readerDir(dir)));
});

test('in the project only blueprint/reader is written', () => {
  const dir = project({ page: false });
  const all = () => fs.readdirSync(dir, { recursive: true }).map((f) => String(f).split(path.sep).join('/')).filter((f) => !f.startsWith('blueprint/reader')).sort();
  const before = all();
  buildPage(dir);
  write(path.join(dir, 'blueprint', 'context.md'), '# Altra');
  ran(dir);
  assert.match(read(pageOf(dir)), /"project":"Altra"/);
  assert.deepEqual(all(), before);
});

// ---------------------------------------------------------------- the same folder, another project (issue 21)

test('another project put in the same folder does not inherit the consent', () => {
  const dir = project();
  fs.rmSync(path.join(dir, 'blueprint'), { recursive: true });
  write(path.join(dir, 'blueprint', 'context.md'), '# Un altro progetto');
  ran(dir);
  assert.ok(!fs.existsSync(pageDir(dir)));
  assert.equal(isStale(dir), false);
});

test('nor with a page folder of its own, whatever id it brings', () => {
  for (const id of ['', 'x', '0'.repeat(32), undefined]) {
    const dir = project();
    fs.rmSync(path.join(dir, 'blueprint'), { recursive: true });
    write(path.join(dir, 'blueprint', 'context.md'), '# Un altro progetto');
    const planted = write(pageOf(dir), 'theirs');
    if (id !== undefined) write(path.join(pageDir(dir), '.id'), id);
    ran(dir);
    assert.equal(read(planted), 'theirs', String(id));
  }
});

test('asked again in that folder, it has its page and keeps it up to date', () => {
  const dir = project();
  const old = read(path.join(pageDir(dir), '.id'));
  fs.rmSync(path.join(dir, 'blueprint'), { recursive: true });
  write(path.join(dir, 'blueprint', 'context.md'), '# Un altro progetto');
  buildPage(dir);
  assert.notEqual(read(path.join(pageDir(dir), '.id')), old);
  write(path.join(dir, 'blueprint', 'context.md'), '# Cambiato');
  ran(dir);
  assert.match(read(pageOf(dir)), /"project":"Cambiato"/);
});

test('the hook gives no id: only the person asks', () => {
  const dir = project();
  fs.unlinkSync(path.join(pageDir(dir), '.id'));
  buildPage(dir, { asked: false });
  assert.ok(!fs.existsSync(path.join(pageDir(dir), '.id')));
  write(path.join(dir, 'blueprint', 'context.md'), '# Altra');
  assert.equal(isStale(dir), false);
});

test('asked twice: the same id, so a page already open stays known', () => {
  const dir = project();
  const id = read(path.join(pageDir(dir), '.id'));
  buildPage(dir);
  assert.equal(read(path.join(pageDir(dir), '.id')), id);
});

test('a consent of 3.7.0 has no id: nothing is made until the person asks again', () => {
  const dir = project({ page: false });
  write(stateFile(dir), JSON.stringify({ seen: 'old' }));
  ran(dir);
  assert.ok(!fs.existsSync(pageDir(dir)));
  buildPage(dir);
  write(path.join(dir, 'blueprint', 'context.md'), '# Altra');
  ran(dir);
  assert.match(read(pageOf(dir)), /"project":"Altra"/);
});

test('the consent is the person\'s, outside the project, one for each project', () => {
  const a = project();
  const b = project({ page: false });
  assert.ok(fs.existsSync(stateFile(a)));
  assert.notEqual(stateFile(a), stateFile(b));
  assert.ok(stateFile(a).startsWith(process.env.CLAUDE_CONFIG_DIR));
  assert.equal(isStale(b), false, 'nobody asked: nothing to do');
});

test('a blueprint/ that became a link after the consent is not even walked', (t) => {
  const dir = project();
  const { dir: outside } = makeProject({ vault: null });
  write(path.join(outside, 'context.md'), '# x');
  fs.rmSync(path.join(dir, 'blueprint'), { recursive: true });
  fs.symlinkSync(outside, path.join(dir, 'blueprint'), process.platform === 'win32' ? 'junction' : 'dir');
  const listed = [];
  const list = fs.readdirSync;
  t.mock.method(fs, 'readdirSync', (p, o) => { listed.push(String(p)); return list(p, o); });
  assert.equal(isStale(dir), false);
  assert.deepEqual(listed, []);
});

test('a spoiled note of the consent is as if there were none', () => {
  for (const text of ['', '{ rotto', 'null', '[]', '3']) {
    const dir = project();
    write(stateFile(dir), text);
    const before = read(pageOf(dir));
    write(path.join(dir, 'blueprint', 'context.md'), '# Altra');
    const r = ran(dir);
    assert.equal(r.status, 0);
    assert.equal(read(pageOf(dir)), before, text);
  }
});

test('a page that cannot be made is tried once, until something changes', () => {
  const dir = project();
  fs.unlinkSync(pageOf(dir));
  fs.mkdirSync(pageOf(dir)); // a folder in its place: it cannot be written
  write(path.join(dir, 'blueprint', 'context.md'), '# Uno');
  ran(dir);
  assert.equal(isStale(dir), false, 'tried: not again');
  write(path.join(dir, 'blueprint', 'context.md'), '# Due!');
  assert.equal(isStale(dir), true);
});

test('the page is made by another process, stopped after five seconds', () => {
  const source = read(path.join(__dirname, '..', 'lib', 'reader-refresh.js'));
  assert.match(source, /execFileSync\(process\.execPath/);
  assert.match(source, /timeout: 5000,/);
  assert.ok(!/cli\.js|open/i.test(source.replace(/\/\*[^]*?\*\//, '')), 'it makes the page: it never opens it');
});

test('a note that cannot be written: the page is made all the same', () => {
  const dir = project({ page: false });
  fs.mkdirSync(stateFile(dir), { recursive: true });
  assert.match(read(buildPage(dir).file), /"project":"Scheda"/);
});

test('a worktree that had its page and lost its files does not make the main one', () => {
  const dir = project({ page: false });
  const child = makeWorktree(dir, 'soci');
  const file = write(path.join(child, 'blueprint', 'context.md'), '# Sua');
  buildPage(child);
  fs.unlinkSync(file);
  ran(child);
  assert.ok(!fs.existsSync(readerDir(dir)));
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
  assert.ok(!read(pageOf(dir)).includes('"project":"Scheda"'));
});

test('a page nobody asked for is never made', () => {
  const dir = project({ page: false });
  wrote(dir, write(path.join(dir, 'blueprint', 'context.md'), '# Nuova'));
  assert.ok(!fs.existsSync(readerDir(dir)));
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
  assert.ok(!fs.existsSync(readerDir(child)));
});

test('a broken plan and an unwritable page are never heard', () => {
  const dir = project();
  const plan = write(path.join(dir, 'blueprint', 'plan.json'), '{ rotto');
  const r = wrote(dir, plan);
  assert.equal(r.status, 0);
  assert.equal(contextOf(r), '');
  assert.match(read(pageOf(dir)), /"project":"Scheda"/);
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
