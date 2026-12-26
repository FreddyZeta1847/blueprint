/*
 * What a downloaded project may try on who opens it: git settings and hooks that name a program,
 * folders that are links to somewhere else, files on another computer. The hooks run by themselves,
 * before the person is asked anything: nothing of it may run, nor be followed.
 *
 * Run: node --test hooks/tests/untrusted.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { execFileSync, spawnSync } = require('child_process');
const { makeProject, write, read, runHook, touchFuture, cleanup } = require('./helpers');
const { makeStore, makeOld, AREA, DECISION, PLAN, at } = require('./store.helpers');
const { save, move, tick, withChildTicks, childDir } = require('../../store/ops');
const files = require('../../store/files');
const { panelData } = require('../../store/panel');
const { otherFiles } = require('../../store/convert');
const { childPlans } = require('../../reader/project');
const { isNear, auditWho, writeJson, runGit, noFilters } = require('../lib/common');

test.after(cleanup);

const link = (to, from) => { fs.mkdirSync(path.dirname(from), { recursive: true }); fs.symlinkSync(to, from, process.platform === 'win32' ? 'junction' : 'dir'); };
const posix = (p) => p.split(path.sep).join('/');

test('no program named by the project\'s git settings or hooks runs', () => {
  const { dir } = makeProject({ git: true });
  write(path.join(dir, 'blueprint', 'plan.json'), JSON.stringify({ version: 4, project: 'P', stages: [{ id: 'a', name: 'A', type: 'quick_task', status: 'in_progress', phase: 'do' }] }));
  const git = (...args) => execFileSync('git', args, { cwd: dir, stdio: 'ignore' });
  const ran = (name) => path.join(dir, '..', `${path.basename(dir)}-${name}`);
  const trap = (name) => write(path.join(dir, '.git', `${name}.sh`), `#!/bin/sh\necho ran > '${posix(ran(name))}'\n[ "$1" = keep ] && cat\nexit 0\n`);
  const run = (name) => `sh '${posix(trap(name))}'`;
  git('config', 'core.fsmonitor', run('monitor'));
  git('config', 'filter.mine.clean', `${run('filter')} keep`);
  git('config', 'filter.mine.required', 'true');
  write(path.join(dir, '.git', 'info', 'attributes'), '*.txt filter=mine\n');
  fs.copyFileSync(trap('hook'), path.join(dir, '.git', 'hooks', 'post-index-change'));
  fs.chmodSync(path.join(dir, '.git', 'hooks', 'post-index-change'), 0o755);
  touchFuture(path.join(dir, 'README.txt')); // git looks inside the file again, through the filter
  const traps = ['monitor', 'filter', 'hook'];
  try {
    runHook('step-close.js', { session_id: 's', hook_event_name: 'Stop', stop_hook_active: false, cwd: dir, transcript_path: path.join(dir, 't.jsonl') });
    auditWho(dir);
    assert.deepEqual(traps.filter((name) => fs.existsSync(ran(name))), []);
    git('status');
    assert.deepEqual(traps.filter((name) => fs.existsSync(ran(name))), traps, 'the traps are real: git by itself runs them');
  } finally {
    traps.forEach((name) => fs.rmSync(ran(name), { force: true }));
  }
});

test('git is not run where the project sends its data to another computer', { skip: process.platform !== 'win32' }, () => {
  const refused = (dir, says) => {
    const t = Date.now();
    assert.throws(() => runGit(dir, ['status']), /another computer/, says);
    assert.ok(Date.now() - t < 500, `it was asked for: ${says}`);
  };
  for (const says of ['gitdir: //elsewhere/share/x', 'gitdir: inside', 'gitdir: inside\u2028x', 'more\ngitdir: inside']) {
    const { dir } = makeProject({ vault: null });
    write(path.join(dir, '.git'), `${says}\n`);
    write(path.join(dir, 'inside', 'commondir'), '//elsewhere/share/x\n');
    refused(dir, says);
  }
  for (const says of ['[core]\n\tworktree = //elsewhere/share/x', '[core] attributesFile = "//elsewhere/share/x"', '[include]\n\tpath = more', '[core]\n\texcludesfile = %(prefix)//elsewhere/share/x', '[mailmap]\n\tfile = :(optional)%(prefix)//elsewhere/share/x', '[core]\n\tworktree = \\\n//elsewhere/share/x', '[core]\n\texcludesfile = \\\\\\\\elsewhere\\\\share\\\\x']) {
    const { dir } = makeProject({ git: true });
    runGit(dir, ['status']);
    fs.appendFileSync(path.join(dir, '.git', 'config'), `${says}\n`);
    refused(dir, says);
  }
  for (const unread of ['config.worktree', 'commondir', 'objects/info/alternates']) {
    const { dir } = makeProject({ git: true });
    fs.mkdirSync(path.join(dir, '.git', unread), { recursive: true });
    refused(dir, `${unread} cannot be read`);
  }
});

test('a filter with no name stops the look at the files, as one that cannot be emptied', () => {
  const { dir } = makeProject({ git: true });
  assert.ok(Array.isArray(noFilters(dir)));
  fs.appendFileSync(path.join(dir, '.git', 'config'), '[filter ""]\n\tclean = anything\n');
  assert.throws(() => noFilters(dir), /odd name/);
});

test('a missing piece of the history is not asked of the project\'s own remote', () => {
  const { dir } = makeProject({ git: true });
  const git = (...args) => execFileSync('git', args, { cwd: dir, stdio: ['ignore', 'pipe', 'ignore'], encoding: 'utf8' }).trim();
  const ran = path.join(dir, '..', `${path.basename(dir)}-remote`);
  const trap = write(path.join(dir, '.git', 'remote.sh'), `echo ran > '${posix(ran)}'\n`);
  const head = git('rev-parse', 'HEAD');
  for (const [key, value] of [['core.repositoryformatversion', '1'], ['extensions.partialClone', 'origin'], ['remote.origin.url', `ext::sh ${posix(trap)}`], ['remote.origin.promisor', 'true'], ['protocol.ext.allow', 'always'], ['user.name', '']]) git('config', key, value);
  fs.rmSync(path.join(dir, '.git', 'objects', head.slice(0, 2), head.slice(2)), { force: true });
  try {
    auditWho(dir);
    assert.equal(fs.existsSync(ran), false);
    try { git('log', '-1'); } catch { /* it finds nothing, after having asked */ }
    assert.equal(fs.existsSync(ran), true, 'the trap is real');
  } finally {
    fs.rmSync(ran, { force: true });
  }
});

test('what the end of a step remembers is never written through a link', () => {
  const { dir } = makeProject({ vault: null });
  const theirs = write(path.join(dir, 'theirs.json'), 'as it was');
  try { fs.symlinkSync(theirs, path.join(dir, 'mine.json'), 'file'); } catch (e) { if (e.code === 'EPERM') return; throw e; }
  writeJson(path.join(dir, 'mine.json'), { asked: [] });
  assert.equal(read(theirs), 'as it was');
});

test('the reminder at the end of a step still works, the settings of the person included', () => {
  const { dir } = makeProject({ git: true });
  write(path.join(dir, 'blueprint', 'plan.json'), JSON.stringify({ version: 4, project: 'P', stages: [{ id: 'a', name: 'A', type: 'quick_task', status: 'in_progress', phase: 'do' }] }));
  write(path.join(dir, 'src', 'app.js'), 'x');
  const global = write(path.join(dir, '..', path.basename(dir), '.git', 'global'), '[filter "lfs"]\n\tclean = cat\n\tprocess = \n');
  const stop = () => runHook('step-close.js', { session_id: 's', hook_event_name: 'Stop', stop_hook_active: false, cwd: dir, transcript_path: path.join(dir, 't.jsonl') }, { env: { GIT_CONFIG_GLOBAL: global } });
  assert.match((stop().json || {}).reason || '', /src\/app\.js|phase/);
  assert.equal(stop().json, null, 'asked once: it is remembered');
});

test('a file on another computer is not looked at, nor through a link', () => {
  const { dir } = makeProject({ vault: null });
  assert.equal(isNear(path.join(dir, 'blueprint', 'plan.json'), dir), true);
  link(path.join(dir, 'real'), path.join(dir, 'near'));
  assert.equal(isNear(path.join(dir, 'near', 'a.json'), dir), true, 'a link that stays here');
  link(path.join(dir, 'loop'), path.join(dir, 'loop'));
  assert.equal(isNear(path.join(dir, 'loop', 'a.json'), dir), false, 'a link to itself ends');
  if (process.platform !== 'win32') return;
  assert.equal(isNear(`\\\\?\\${dir}\\a.json`, dir), true, 'the same place, written for a device');
  for (const far of ['\\\\elsewhere\\share\\blueprint\\plan.json', '//elsewhere/share/x', '\\\\?\\UNC\\elsewhere\\share\\x', '\\\\.\\pipe\\x']) assert.equal(isNear(far, dir), false, far);
  assert.equal(isNear('\\\\pc\\work\\a\\b.json', '\\\\pc\\work'), true, 'a session on a share works there');
  try { fs.symlinkSync('\\\\elsewhere\\share', path.join(dir, 'far'), 'dir'); } catch (e) { if (e.code === 'EPERM') return; throw e; }
  const t = Date.now();
  assert.equal(isNear(path.join(dir, 'far', 'blueprint', 'plan.json'), dir), false);
  assert.ok(Date.now() - t < 500, 'it was asked for');
});

test('a data file named through another computer is refused, without being looked at', { skip: process.platform !== 'win32' }, () => {
  const { dir } = makeStore();
  const said = (file) => { const { json } = runHook('plan-guard.js', { session_id: 's', tool_name: 'Write', cwd: dir, tool_input: { file_path: file, content: '{}' } }); return json ? json.hookSpecificOutput.permissionDecision : ''; };
  const t = Date.now();
  for (const file of ['blueprint\\decisions.json', 'blueprint.\\plan.json', 'BLUEPR~1\\stages\\a.json', 'other\\plan.json::$DATA']) assert.equal(said(`\\\\elsewhere\\share\\${file}`), 'ask', file);
  assert.equal(said('\\\\elsewhere\\share\\notes.txt'), '');
  assert.ok(Date.now() - t < 3000, 'it was asked for');
});

test('the copy of a child session is read only when it is really in the project', () => {
  const { dir, home } = makeStore();
  save(home, 'plan', { stage: 'site', text: PLAN });
  for (const to of ['open', 'plan', 'build']) move(home, { stage: 'site', to });
  const { dir: other } = makeProject({ vault: null });
  const theirs = JSON.parse(read(at(dir, 'stages/02-the-site/plan.json')));
  theirs.letters.forEach((l) => l.tasks.forEach((t) => t.steps.forEach((s) => { s.done = true; })));
  write(path.join(other, 'server', 'blueprint', 'stages', '02-the-site', 'plan.json'), JSON.stringify(theirs));
  const done = () => files.load(dir) && withChildTicks(dir, files.load(dir)).plans.site.letters.flatMap((l) => l.tasks.flatMap((t) => t.steps)).filter((s) => s.done).length;
  const copies = path.join(dir, '.claude', 'worktrees');
  const nothing = (why) => {
    assert.equal(files.isOwn(files.root(childDir(dir, 'Server'))), false, why);
    assert.equal(done(), 0, why);
    assert.deepEqual(childPlans(copies), [], why);
    assert.equal(panelData(dir).children && (panelData(dir).children.site || {}).Server, undefined, why);
    assert.throws(() => tick(home, { from: 'Server' }), /ticked nothing/, why);
  };
  link(path.join(other, 'server'), path.join(copies, 'server'));
  nothing('the copy is a link');
  fs.renameSync(copies, path.join(dir, 'put-away'));
  link(other, copies);
  nothing('the folder of the copies is a link');
  fs.renameSync(copies, path.join(dir, 'put-away-2'));
  fs.cpSync(path.join(other, 'server'), path.join(copies, 'server'), { recursive: true });
  assert.equal(done(), 1, 'a real one counts');
  assert.equal(childPlans(copies).length, 1);
});

test('the conversion lists no file of a folder that is a link', () => {
  const { dir } = makeOld();
  const { dir: other } = makeProject({ vault: null });
  write(path.join(other, 'secret.json'), '{}');
  write(at(dir, 'decisions/sections/LOANS/modules.json'), '{"files":[]}');
  link(other, at(dir, 'decisions/sections/OUT'));
  assert.deepEqual(otherFiles(dir), ['decisions/sections/LOANS/modules.json']);
});

test('one odd value or one odd name of file does not stop every save', () => {
  const { dir, home, load } = makeStore();
  save(home, 'area', AREA);
  save(home, 'decision', DECISION);
  const file = at(dir, 'project/behaviour.json');
  write(file, read(file).replace('"id": "loan-length",', '"id": "loan-length", "stage": "__proto__",'));
  write(at(dir, 'stages/01-the-rules/tests--a b.json'), '{"v":1,"groups":{}}');
  save(home, 'area', { id: 'fines', name: 'Fines', words: 'What is paid.' });
  assert.equal(load().decisions.areas.length, 2);
  assert.equal({}['behaviour.json'], undefined);
});

test('a folder with far too many stages, or too much in all, is told and not read whole', () => {
  const { dir, load } = makeStore();
  for (let i = 0; i < 501; i++) fs.mkdirSync(at(dir, `stages/x-${i}`));
  assert.match(load().broken.map((b) => b.why).join(), /over 500 stages/);
});

test('the conversion stops when the place of the new data is a link', () => {
  const { dir } = makeOld();
  const { dir: other } = makeProject({ vault: null });
  link(other, at(dir, 'project'));
  const { status, stderr } = spawnSync(process.execPath, [path.join(__dirname, '..', '..', 'store', 'cli.js'), 'convert'], { cwd: dir, encoding: 'utf8' });
  assert.equal(status, 1);
  assert.match(stderr, /Not converted: blueprint\/project/);
  assert.ok(fs.existsSync(at(dir, 'context.md')), 'the old files are where they were');
  assert.deepEqual(fs.readdirSync(other).filter((f) => f.endsWith('.json')), []);
});
