/*
 * Tests of the `blueprint-reader` command (reader/cli.js), of how it opens the page (reader/open.js)
 * and of the npm package (package.json): what it finds, what it says when it cannot, the installed
 * plugin's copy it prefers, and the only files npm ships.
 *
 * Run: node --test hooks/tests/reader-cli.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { spawnSync, execSync } = require('child_process');
const { makeProject, makeWorktree, write, cleanup } = require('./helpers');
const { main, pluginCli } = require('../../reader/cli');
const { openCommand, openPage } = require('../../reader/open');
const { isStale, pageDir } = require('../../reader/state');

test.after(cleanup);

const ROOT = path.join(__dirname, '..', '..');
const CLI = path.join(ROOT, 'reader', 'cli.js');

function project(name = '') {
  const { dir } = makeProject({ vault: null });
  const at = path.join(dir, name);
  write(path.join(at, 'blueprint', 'context.md'), '# Scheda');
  write(path.join(at, '.claude', 'settings.json'), '{"language":"italian"}');
  return at;
}

/** Runs main() with a browser that only remembers: { code, out, err, opened }. */
async function run(argv, cwd, { opens = true, serve } = {}) {
  const r = { out: '', err: '', opened: [] };
  r.code = await main(argv, { cwd, serve, open: async (f) => { r.opened.push(f); return opens; }, out: (s) => { r.out += `${s}\n`; }, err: (s) => { r.err += `${s}\n`; } });
  return r;
}

const pageOf = (dir) => path.join(pageDir(dir), 'index.html');

// ---------------------------------------------------------------- what works

test('from a subfolder: the page is made and opened', async () => {
  const dir = project();
  const sub = path.join(dir, 'src', 'a');
  fs.mkdirSync(sub, { recursive: true });
  const r = await run([], sub);
  assert.equal(r.code, 0);
  assert.deepEqual(r.opened, [pageOf(dir)]);
  assert.ok(fs.existsSync(pageOf(dir)));
  assert.equal(r.out, `${pageOf(dir)}\n`);
  assert.equal(r.err, '');
});

test('with a folder, relative or not, with spaces and accents', async () => {
  const dir = project('Città & prova');
  assert.deepEqual((await run([dir], ROOT)).opened, [pageOf(dir)]);
  assert.deepEqual((await run(['Città & prova'], path.dirname(dir))).opened, [pageOf(dir)]);
});

test('served by this computer when it can be, at the page asked for; the path said is still the file', async () => {
  const dir = project();
  const serve = async () => 'http://127.0.0.1:1/k/';
  const r = await run([dir, '--at=decision/a b'], ROOT, { serve });
  assert.deepEqual(r.opened, ['http://127.0.0.1:1/k/#/decision/a%20b']);
  assert.equal(r.out, `${pageOf(dir)}\n`);
  assert.deepEqual((await run([dir], ROOT, { serve: async () => '' })).opened, [pageOf(dir)], 'no server: the file');
  let asked = 0;
  await run([dir, '--no-open'], ROOT, { serve: async () => { asked += 1; return ''; } });
  assert.equal(asked, 0, 'nothing to open, nothing to serve');
});

test('--at opens one of the pages, through a page that only goes there', async () => {
  const dir = project();
  const r = await run([dir, '--at=decision/a b&"c"<x>'], ROOT);
  const jump = path.join(pageDir(dir), 'go.html');
  assert.deepEqual([r.code, r.opened], [0, [jump]]);
  const target = 'index.html#/decision/a%20b%26%22c%22%3Cx%3E';
  assert.deepEqual([...fs.readFileSync(jump, 'utf8').matchAll(/(?:url=|href=")([^"]*)"/g)].map((m) => m[1]), [target, target]);
  assert.equal(isStale(dir), false, 'the place asked for is no part of the page');
  assert.equal((await run([dir], ROOT)).code, 0);
});

test('from a worktree without its own folder: the main project', async () => {
  const dir = project();
  const r = await run([], makeWorktree(dir, 'soci'));
  assert.equal(r.code, 0);
  assert.equal(path.resolve(r.opened[0]), path.resolve(pageOf(dir)));
});

test('--no-open makes it without opening it', async () => {
  const dir = project();
  const r = await run(['--no-open'], dir);
  assert.equal(r.code, 0);
  assert.deepEqual(r.opened, []);
  assert.ok(fs.existsSync(pageOf(dir)));
});

test('--help explains and makes nothing', async () => {
  const dir = project();
  for (const flag of ['--help', '-h']) {
    const r = await run([flag], dir);
    assert.equal(r.code, 0);
    assert.match(r.out, /^Uso: blueprint-reader/);
  }
  assert.ok(!fs.existsSync(pageOf(dir)));
});

// ---------------------------------------------------------------- what does not

test('no project: one line, 1', async () => {
  const { dir } = makeProject({ vault: null });
  write(path.join(dir, '.git', 'HEAD'), 'x');
  const r = await run([], dir);
  assert.equal(r.code, 1);
  assert.equal(r.err.trim().split('\n').length, 1);
  assert.ok(r.err.includes(dir));
  assert.deepEqual(r.opened, []);
});

test('the browser does not open: the path is there to open by hand, 1', async () => {
  const dir = project();
  const r = await run([], dir, { opens: false });
  assert.equal(r.code, 1);
  assert.ok(r.out.includes(pageOf(dir)));
  assert.match(r.err, /a mano/);
});

test('a folder that is not there, a file, an unknown option, two folders: 2', async () => {
  const dir = project();
  const file = write(path.join(dir, 'a.txt'), 'x');
  for (const argv of [[path.join(dir, 'manca')], [file], ['--boh'], [dir, dir]]) {
    const r = await run(argv, dir);
    assert.equal(r.code, 2, argv.join(' '));
    assert.equal(r.err.trim().split('\n').length, 1);
  }
});

test('the page cannot be written: the reason in one line, 1', async () => {
  const dir = project();
  write(pageDir(dir), 'a file where the folder goes');
  const r = await run([], dir);
  assert.equal(r.code, 1);
  assert.match(r.err, /^La pagina non è stata creata: .+/);
  assert.equal(r.err.trim().split('\n').length, 1);
});

test('as a program: the code it ends with, and the words on the right streams', () => {
  const dir = project();
  const ok = spawnSync(process.execPath, [CLI, '--no-open', dir], { encoding: 'utf8' });
  assert.equal(ok.status, 0);
  assert.equal(ok.stdout.trim(), pageOf(dir));
  const no = spawnSync(process.execPath, [CLI, '--boh'], { encoding: 'utf8', cwd: dir });
  assert.equal(no.status, 2);
  assert.equal(no.stdout, '');
});

// ---------------------------------------------------------------- opening

test('each system has its command, and the path stays one argument', () => {
  const file = 'C:\\Città & prova\\a b.html';
  const system = path.join(process.env.SystemRoot || 'C:\Windows', 'System32');
  // whole paths: a rundll32.exe or a url.dll left in the project's folder must never run
  assert.deepEqual(openCommand('win32', file), [path.join(system, 'rundll32.exe'), [`${path.join(system, 'url.dll')},FileProtocolHandler`, file]]);
  assert.deepEqual(openCommand('darwin', file), ['open', [file]]);
  assert.deepEqual(openCommand('linux', file), ['xdg-open', [file]]);
});

test('a command that starts is a yes', async () => {
  assert.equal(await openPage('x.html', [process.execPath, ['--version']]), true);
});

test('a command that is not there is a no, never an error', async () => {
  assert.equal(await openPage('x.html', ['bp-no-such-command', ['x']]), false);
});

// ---------------------------------------------------------------- the plugin's copy

function configWith(content) {
  const { dir } = makeProject({ vault: null });
  if (content !== undefined) write(path.join(dir, 'plugins', 'installed_plugins.json'), content);
  return dir;
}
const installed = (installPath) => JSON.stringify({ version: 2, plugins: { 'blueprint@blueprint': [{ scope: 'user', installPath }] } });

test('the installed plugin has the reader: that one', () => {
  const { dir: plugin } = makeProject({ vault: null });
  const cli = write(path.join(plugin, 'reader', 'cli.js'), '');
  assert.equal(pluginCli(configWith(installed(plugin))), cli);
});

test('no plugin, an old one, a broken or odd list: its own', () => {
  const { dir: old } = makeProject({ vault: null });
  for (const content of [undefined, '{ rotto', '{}', 'null', '{"plugins":{"blueprint@blueprint":{}}}', '{"plugins":{"blueprint@blueprint":[{}]}}', installed(old), installed(path.join(old, 'manca'))]) {
    assert.equal(pluginCli(configWith(content)), null, String(content));
  }
});

test('the first installation that is really there', () => {
  const { dir: plugin } = makeProject({ vault: null });
  const cli = write(path.join(plugin, 'reader', 'cli.js'), '');
  const list = JSON.stringify({ plugins: { 'blueprint@blueprint': [{ installPath: path.join(plugin, 'manca') }, null, { installPath: plugin }] } });
  assert.equal(pluginCli(configWith(list)), cli);
});

/** A copy of the package as npm installs it. */
function npmCopy() {
  const { dir: prefix } = makeProject({ vault: null });
  const pkg = path.join(prefix, 'node_modules', 'blueprint-reader');
  for (const part of ['reader', 'store', 'hooks/lib', 'data', 'package.json']) fs.cpSync(path.join(ROOT, part), path.join(pkg, part), { recursive: true });
  return path.join(pkg, 'reader', 'cli.js');
}

test('a copy installed with npm runs the plugin\'s; outside node_modules it runs itself', () => {
  const { dir: plugin } = makeProject({ vault: null });
  write(path.join(plugin, 'reader', 'cli.js'), "module.exports = { main: async (argv) => { console.log('plugin', argv.join(' ')); return 7; } };");
  const env = { ...process.env, CLAUDE_CONFIG_DIR: configWith(installed(plugin)) };
  const copy = npmCopy();
  const r = spawnSync(process.execPath, [copy, '--no-open', 'x'], { encoding: 'utf8', env });
  assert.equal(r.stdout.trim(), 'plugin --no-open x');
  assert.equal(r.status, 7);
  const own = spawnSync(process.execPath, [copy, '--no-open', project()], { encoding: 'utf8', env: { ...env, CLAUDE_CONFIG_DIR: configWith() } });
  assert.equal(own.status, 0, own.stderr);
  const here = spawnSync(process.execPath, [CLI, '--no-open', project()], { encoding: 'utf8', env });
  assert.equal(here.status, 0);
});

test('a plugin\'s copy that breaks while loading: its own', () => {
  const { dir: plugin } = makeProject({ vault: null });
  write(path.join(plugin, 'reader', 'cli.js'), 'throw new Error("rotto")');
  const r = spawnSync(process.execPath, [npmCopy(), '--no-open', project()], { encoding: 'utf8', env: { ...process.env, CLAUDE_CONFIG_DIR: configWith(installed(plugin)) } });
  assert.equal(r.status, 0, r.stderr);
});

// ---------------------------------------------------------------- the npm package

test('npm ships the reader and nothing else', () => {
  const [pack] = JSON.parse(execSync('npm pack --dry-run --json --ignore-scripts', { cwd: ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }));
  const files = pack.files.map((f) => f.path);
  for (const f of files) assert.match(f, /^(reader\/|store\/|hooks\/lib\/|data\/|package\.json$|README\.md$|LICENSE$)/);
  assert.ok(files.includes('reader/cli.js') && files.includes('reader/page/fonts/literata.woff2') && files.includes('data/loops.json'));
});

test('the package cannot be published by mistake, has no dependencies and names its command', () => {
  const pkg = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8'));
  assert.equal(pkg.private, true);
  assert.equal(pkg.dependencies, undefined);
  assert.equal(pkg.scripts, undefined);
  assert.deepEqual(pkg.bin, { 'blueprint-reader': 'reader/cli.js' });
  assert.ok(fs.readFileSync(CLI, 'utf8').startsWith('#!/usr/bin/env node'));
});
