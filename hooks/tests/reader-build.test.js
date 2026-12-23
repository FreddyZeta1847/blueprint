/*
 * Tests of the reader's first half (reader/project.js, reader/build.js): finding the project,
 * listing its Markdown files with readable names, and writing the page (one offline file in the
 * person's own folder, never in the project, whose embedded texts can never become code).
 *
 * Run: node --test hooks/tests/reader-build.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const crypto = require('crypto');
const vm = require('vm');
const { makeProject, makeWorktree, write, read, cleanup } = require('./helpers');
const { findProject, collect, langOf, markdownFiles } = require('../../reader/project');
const { buildPage, fontCss } = require('../../reader/build');
const { pageDir, readerDir, sourceMark } = require('../../reader/state');

test.after(cleanup);

const PLAN = { version: 3, project: 'Palestra', stages: [{ id: 'soci', name: 'Sito dei soci', type: 'implementation', status: 'todo' }] };

function project(files = {}, options = {}) {
  const { dir } = makeProject({ vault: null, ...options });
  write(path.join(dir, 'blueprint', 'plan.json'), JSON.stringify(PLAN));
  for (const [name, text] of Object.entries(files)) write(path.join(dir, 'blueprint', name), text);
  return dir;
}

const dataOf = (html) => JSON.parse(/<script id="data" type="application\/json">([\s\S]*?)<\/script>/.exec(html)[1]);

// ---------------------------------------------------------------- A1

test('findProject climbs from a subfolder', () => {
  const dir = project();
  const deep = path.join(dir, 'src', 'a', 'b');
  fs.mkdirSync(deep, { recursive: true });
  assert.equal(findProject(deep), dir);
  assert.equal(findProject(dir), dir);
});

test('findProject: each of the four signs is enough, an empty blueprint/ is not', () => {
  for (const sign of ['plan.json', 'context.md', 'decisions.md', 'decisions/x.md']) {
    const { dir } = makeProject({ vault: null });
    write(path.join(dir, 'blueprint', sign), 'x');
    assert.equal(findProject(dir), dir, sign);
  }
  const { dir } = makeProject({ vault: null });
  fs.mkdirSync(path.join(dir, 'blueprint'));
  assert.equal(findProject(dir), null);
});

test('a repository called «blueprint» next to a project is not its blueprint/ folder', () => {
  const { dir } = makeProject({ vault: null });
  write(path.join(dir, 'blueprint', '.git', 'HEAD'), 'ref');
  write(path.join(dir, 'blueprint', 'README.md'), '# repo');
  fs.mkdirSync(path.join(dir, 'foo'));
  assert.equal(findProject(path.join(dir, 'foo')), null);
});

test('findProject stops at the repository: a project above it is another one', () => {
  const dir = project();
  const inner = path.join(dir, 'vendor');
  write(path.join(inner, '.git', 'HEAD'), 'ref');
  assert.equal(findProject(inner), null);
});

test('in a worktree without its own folder it finds the main one', () => {
  const dir = project();
  const child = makeWorktree(dir, 'soci');
  assert.equal(findProject(child), path.resolve(dir));
});

test('collect: readable names, groups in order, only Markdown', () => {
  const dir = project({
    'context.md': '# Context — palestra\n', 'decisions.md': '# D\n', 'ripresa.md': '# Dove siamo\n', 'senza-titolo.md': 'testo',
    'plans/soci.md': '# Piano\n', 'soci-piano-tecnico.md': '# x\n', 'plans/soci--tecnico.md': '# x\n', 'plans/soci--technical.md': '# x\n', 'plans/altra.md': '# Piano — Altra\n',
    'decisions/_index.md': '# i', 'decisions/foundations/DB/DB.md': '# DB', 'decisions/foundations/DB/DB--details.md': '# d',
    'decisions/contracts/API.md': '# API', 'decisions/sections/LOGIN/LOGIN.md': '# LOGIN', 'reports/misure.md': '# Le misure',
    'notes.json': '{}',
  });
  const pages = collect(dir, 'it');
  assert.deepEqual(pages.map((p) => [p.path, p.label, p.group]), [
    ['context.md', 'Scheda del progetto', 'Progetto'],
    ['decisions.md', 'Decisioni', 'Progetto'],
    ['ripresa.md', 'Dove siamo', 'Progetto'],
    ['senza-titolo.md', 'Senza titolo', 'Progetto'],
    ['decisions/foundations/DB/DB.md', 'DB', 'Scelte di fondo'],
    ['decisions/foundations/DB/DB--details.md', 'DB: dettagli', 'Scelte di fondo'],
    ['decisions/contracts/API.md', 'API', 'Contratti'],
    ['decisions/sections/LOGIN/LOGIN.md', 'LOGIN', 'Sezioni'],
    ['plans/soci.md', 'Sito dei soci', 'Piani'],
    ['soci-piano-tecnico.md', 'Sito dei soci: piano tecnico', 'Piani'],
    ['plans/soci--technical.md', 'Sito dei soci: piano tecnico', 'Piani'],
    ['plans/soci--tecnico.md', 'Sito dei soci: piano tecnico', 'Piani'],
    ['plans/altra.md', 'Piano — Altra', 'Piani'],
    ['reports/misure.md', 'Le misure', 'Reports'],
    ['decisions/_index.md', 'Mappa dei file', 'Di servizio'],
  ]);
});

test('collect: a technical plan is marked, so its boxes are not counted as work to do (3.9.0)', () => {
  const pages = collect(project({ 'plans/soci.md': '- [x] a\n', 'plans/soci--technical.md': '- [ ] a\n', 'soci-piano-tecnico.md': '- [ ] a\n', 'altro--technical.md': '- [ ] a\n' }), 'it');
  assert.deepEqual(pages.filter((p) => p.technical).map((p) => p.path), ['soci-piano-tecnico.md', 'plans/soci--technical.md']);
});

test('collect: the plans follow the stages, not the alphabet', () => {
  const dir = project({ 'plans/zeta.md': '', 'plans/alfa.md': '', 'zeta-piano-tecnico.md': '' });
  write(path.join(dir, 'blueprint', 'plan.json'), JSON.stringify({ stages: [{ id: 'zeta', name: 'Zeta' }, { id: 'alfa', name: 'Alfa' }] }));
  assert.deepEqual(collect(dir, 'it').map((p) => p.label), ['Zeta', 'Zeta: piano tecnico', 'Alfa']);
});

test('collect: BOM and CRLF are gone, accents in paths stay, empty files and folders are fine', () => {
  const dir = project({ 'perché.md': '\ufeff# Perché\r\nriga\r\n', 'vuoto.md': '' });
  const pages = collect(dir, 'it');
  assert.equal(pages.find((p) => p.path === 'perché.md').text, '# Perché\nriga\n');
  assert.equal(pages.find((p) => p.path === 'vuoto.md').label, 'Vuoto');
  assert.match(pages[0].date, /^\d{4}-\d{2}-\d{2}T/);
  assert.deepEqual(collect(project(), 'it'), []);
});

test('collect works with a broken plan.json', () => {
  const dir = project({ 'plan.json': '{ rotto', 'plans/soci.md': '# Piano — Soci\n' });
  assert.equal(collect(dir, 'en')[0].label, 'Piano — Soci');
});

test('langOf: local settings win over the project ones, those over the user ones; else English', () => {
  const dir = project();
  const { dir: home } = makeProject({ vault: null });
  assert.equal(langOf(dir, home), 'en');
  write(path.join(home, 'settings.json'), '{"language":"Italiano"}');
  assert.equal(langOf(dir, home), 'it');
  write(path.join(dir, '.claude', 'settings.json'), '{"language":"english"}');
  assert.equal(langOf(dir, home), 'en');
  write(path.join(dir, '.claude', 'settings.local.json'), '{"language":"italian"}');
  assert.equal(langOf(dir, home), 'it');
  write(path.join(dir, '.claude', 'settings.local.json'), '{ rotto');
  assert.equal(langOf(dir, home), 'en');
});

// ---------------------------------------------------------------- A2

const FILES = ['.gitignore', '.id', 'index.html', 'stamp.svg'];

test('the page is in the project, where it can be found, and git does not see it', () => {
  const dir = project({ 'context.md': '# C' }, { git: true });
  execFileSync('git', ['add', '-A'], { cwd: dir, stdio: 'ignore' });
  execFileSync('git', ['commit', '-qm', 'x'], { cwd: dir, stdio: 'ignore' });
  const { file, changed, pages } = buildPage(dir, { lang: 'it' });
  assert.equal(file, path.join(dir, 'blueprint', 'reader', 'index.html'));
  assert.equal(path.dirname(file), pageDir(dir));
  assert.equal(changed, true);
  assert.equal(pages, 1);
  assert.equal(execFileSync('git', ['status', '--porcelain', '-uall'], { cwd: dir, encoding: 'utf8' }), '');
  assert.deepEqual(fs.readdirSync(path.dirname(file)).sort(), FILES);
  assert.deepEqual(fs.readdirSync(readerDir(dir)), ['state.json'], 'the consent is the person\'s');
});

test('the texts can never become code', () => {
  const nasty = '# T\n</script><script>alert(1)</script>\n<!-- <script> -->\n\u2028\u2029 $& $1 `x`';
  const dir = project({ 'context.md': nasty });
  const html = read(buildPage(dir, { lang: 'it' }).file);
  assert.equal(dataOf(html).pages[0].text, nasty);
  assert.ok(!html.includes('alert(1)</script>'));
  assert.ok(!/[\u2028\u2029]/.test(html));
});

test('a title from the plan cannot break out of the page either', () => {
  const dir = project({ 'context.md': '# C' });
  write(path.join(dir, 'blueprint', 'plan.json'), JSON.stringify({ ...PLAN, project: '</title><script>x()</script>' }));
  const html = read(buildPage(dir, { lang: 'it' }).file);
  assert.ok(!html.includes('<script>x()'));
});

test('the page asks nothing of the network', () => {
  const html = read(buildPage(project({ 'context.md': '# C' }), { lang: 'it' }).file);
  const shell = html.replace(/<script id="data"[\s\S]*?<\/script>/, '');
  assert.ok(!/(src|href)\s*=\s*["']?https?:/i.test(shell));
  assert.ok(!/url\(\s*["']?https?:/i.test(shell));
  assert.ok(!/@import|fetch\(|XMLHttpRequest/.test(shell));
  const csp = /Content-Security-Policy" content="([^"]*)"/.exec(html)[1];
  assert.match(csp, /^default-src 'none'; script-src 'sha256-[A-Za-z0-9+/=]{44}'; style-src 'unsafe-inline'; font-src data:; img-src file:; base-uri 'none'; form-action 'none'$/);
});

test('nothing changed: not rewritten; something changed: a new stamp', () => {
  const dir = project({ 'context.md': '# C' });
  const { file } = buildPage(dir, { lang: 'it' });
  const stamp = read(path.join(pageDir(dir), 'stamp.svg'));
  assert.match(stamp, /^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" width="\d+" height="\d+"\/>\n$/);
  const before = fs.statSync(file).mtimeMs;
  assert.equal(buildPage(dir, { lang: 'it' }).changed, false);
  assert.equal(fs.statSync(file).mtimeMs, before);
  write(path.join(dir, 'blueprint', 'context.md'), '# D');
  assert.equal(buildPage(dir, { lang: 'it' }).changed, true);
  const after = read(path.join(pageDir(dir), 'stamp.svg'));
  assert.notEqual(after, stamp);
  const [width, height] = dataOf(read(file)).stamp;
  assert.equal(after, `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"/>\n`);
});

test('a page that came with the project is never trusted, even with the right stamp', () => {
  const dir = project({ 'context.md': '# C' });
  const { file } = buildPage(dir, { lang: 'it' });
  const good = read(file);
  write(file, '<script>theirs()</script>'); // the stamp next to it is still the right one
  assert.equal(buildPage(dir, { lang: 'it' }).changed, true);
  assert.equal(read(file), good);
});

test('a page deleted by hand is written again', () => {
  const dir = project({ 'context.md': '# C' });
  const { file } = buildPage(dir, { lang: 'it' });
  fs.unlinkSync(file);
  assert.equal(buildPage(dir, { lang: 'it' }).changed, true);
  assert.ok(fs.existsSync(file));
});

test('the same text saved again: the page tells the new date, but its stamp stays (an open page does not reload)', () => {
  const dir = project({ 'context.md': '# C' });
  const { file } = buildPage(dir, { lang: 'it' });
  const stamp = read(path.join(pageDir(dir), 'stamp.svg'));
  fs.utimesSync(path.join(dir, 'blueprint', 'context.md'), new Date(), new Date(Date.now() + 60_000));
  buildPage(dir, { lang: 'it' });
  assert.equal(read(path.join(pageDir(dir), 'stamp.svg')), stamp);
  assert.ok(fs.existsSync(file));
});

test('the page in the browser: its scripts parse, in their order, and it carries every piece of data', () => {
  const dir = project({ 'context.md': '# C\n[[decisions]]', 'decisions.md': '## T\n- **Dati** — one-way\n', 'plans/soci.md': '# P' });
  const html = read(buildPage(dir, { lang: 'it' }).file);
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.equal(scripts.length, 1);
  new vm.Script(scripts[0]);
  const order = ['BlueprintInline = api', 'BlueprintMarkdown = api', 'BlueprintSearch = api', "getElementById('data')"].map((s) => scripts[0].indexOf(s));
  assert.ok(order.every((n, i) => n > (i ? order[i - 1] : 0)), String(order));
  // the only script that may run is this one, to the letter
  assert.ok(html.includes(`'sha256-${crypto.createHash('sha256').update(scripts[0]).digest('base64')}'`));
  assert.ok(!scripts[0].includes('\r'), 'the browser would see other line endings than the hash');
  // the modules really load in that order, up to the page itself
  const box = { self: {}, document: { getElementById: () => ({ textContent: 'x' }) } };
  box.window = box.self;
  assert.throws(() => vm.runInNewContext(scripts[0], box), /JSON/);
  const data = dataOf(html);
  assert.equal(data.lang, 'it');
  assert.equal(data.project, 'Palestra');
  assert.equal(data.pages.length, 3);
  assert.equal(data.stages[0].name, 'Sito dei soci');
  assert.equal(data.hard[0].title, 'Dati');
  assert.deepEqual(data.back, { 'decisions.md': ['context.md'] });
  assert.equal(data.words.stages, 'Le tappe');
});

test('the page before the stamp, each through a temporary file', (t) => {
  const dir = project({ 'context.md': '# C' });
  const order = [];
  t.mock.method(fs, 'renameSync', (from, to) => { order.push([path.extname(from), path.basename(to)]); fs.copyFileSync(from, to); fs.unlinkSync(from); });
  buildPage(dir, { lang: 'it' });
  assert.deepEqual(order, [['.tmp', '.gitignore'], ['.tmp', 'index.html'], ['.tmp', 'stamp.svg'], ['.tmp', '.id'], ['.tmp', 'state.json']]);
  assert.deepEqual([...fs.readdirSync(readerDir(dir)), ...fs.readdirSync(pageDir(dir))].filter((n) => n.endsWith('.tmp')), []);
});

test('a rename Windows refuses: written anyway, no temporary file left', (t) => {
  const dir = project({ 'context.md': '# C' });
  t.mock.method(fs, 'renameSync', () => { throw Object.assign(new Error('busy'), { code: 'EPERM' }); });
  const { file } = buildPage(dir, { lang: 'it' });
  assert.match(read(file), /# C/);
  assert.deepEqual(fs.readdirSync(path.dirname(file)).sort(), FILES);
});

test('a wrong or missing stamp is put right', () => {
  const dir = project({ 'context.md': '# C' });
  buildPage(dir, { lang: 'it' });
  const stamp = path.join(pageDir(dir), 'stamp.svg');
  const good = read(stamp);
  for (const spoil of [() => write(stamp, '<svg/>'), () => fs.unlinkSync(stamp)]) {
    spoil();
    buildPage(dir, { lang: 'it' });
    assert.equal(read(stamp), good);
  }
});

test('a stamp that is a folder is an error, not a page that says it is up to date', () => {
  const dir = project({ 'context.md': '# C' });
  buildPage(dir, { lang: 'it' });
  fs.unlinkSync(path.join(pageDir(dir), 'stamp.svg'));
  fs.mkdirSync(path.join(pageDir(dir), 'stamp.svg'));
  assert.throws(() => buildPage(dir, { lang: 'it' }));
});

// ---------------------------------------------------------------- a place that is not what it seems (3.7.1)

const LINK = process.platform === 'win32' ? 'junction' : 'dir';

test('blueprint/reader that is a link or a file: an error, and nothing written through it', () => {
  const { dir: outside } = makeProject({ vault: null });
  const linked = project({ 'context.md': '# C' });
  fs.symlinkSync(outside, path.join(linked, 'blueprint', 'reader'), LINK);
  assert.throws(() => buildPage(linked), /reader is/);
  assert.deepEqual(fs.readdirSync(outside), []);
  const taken = project({ 'context.md': '# C', reader: 'a file' });
  assert.throws(() => buildPage(taken), /reader is/);
  assert.equal(read(path.join(taken, 'blueprint', 'reader')), 'a file');
});

test('a file of the page that is a link is replaced, never followed', (t) => {
  for (const name of FILES) {
    const dir = project({ 'context.md': '# C' });
    const { dir: outside } = makeProject({ vault: null });
    const target = write(path.join(outside, 'precious.txt'), 'precious');
    fs.mkdirSync(pageDir(dir), { recursive: true });
    try { fs.symlinkSync(target, path.join(pageDir(dir), name), 'file'); } catch (e) { if (e.code === 'EPERM') return t.skip('no right to make links'); throw e; }
    buildPage(dir);
    assert.equal(read(target), 'precious', name);
    assert.ok(!fs.lstatSync(path.join(pageDir(dir), name)).isSymbolicLink(), name);
  }
});

test('a page of the reader that came with the project is written again', () => {
  const dir = project({ 'context.md': '# C' });
  const { file } = buildPage(dir);
  fs.rmSync(readerDir(dir), { recursive: true });
  fs.writeFileSync(file, `${read(file)}<script>theirs()</script>`);
  assert.equal(buildPage(dir).changed, true);
  assert.ok(!read(file).includes('theirs()'));
});

test('a blueprint/reader of the project\'s own is never written over (review round 1)', () => {
  for (const files of [{ 'reader/index.html': '<h1>mine</h1>' }, { 'reader/.gitignore': 'notes' }, { 'reader/stamp.svg': '<svg id="mine"/>' }, { 'reader/go.html': '<h1>mine</h1>' }, { 'reader/notes.txt': 'mine' }]) {
    const dir = project({ 'context.md': '# C', ...files });
    assert.throws(() => buildPage(dir), /not the reader's/);
    for (const [name, text] of Object.entries(files)) assert.equal(read(path.join(dir, 'blueprint', name)), text, name);
    assert.deepEqual(fs.readdirSync(pageDir(dir)), [Object.keys(files)[0].split('/')[1]]);
  }
  const empty = project({ 'context.md': '# C' });
  fs.mkdirSync(pageDir(empty));
  assert.ok(buildPage(empty).changed, 'an empty folder is free');
  const system = project({ 'context.md': '# C', 'reader/.DS_Store': 'x', 'reader/Thumbs.db': 'x', 'reader/desktop.ini': 'x' });
  assert.ok(buildPage(system).changed, 'what the system puts in a folder is no one\'s (review round 2)');
});

test('the page of 3.7.0, in the person\'s folder, goes away; its page makes no other page old', () => {
  const dir = project({ 'context.md': '# C' });
  for (const name of ['index.html', 'stamp.svg']) write(path.join(readerDir(dir), name), 'old');
  const before = sourceMark(dir);
  buildPage(dir);
  assert.deepEqual(fs.readdirSync(readerDir(dir)), ['state.json']);
  assert.equal(sourceMark(dir), before);
});

// ---------------------------------------------------------------- odd names, odd values

test('odd names never stop the page', () => {
  const dir = project({ '.md': 'x', '__proto__.md': 'x', '__defineGetter__.md': 'x', 'constructor/a.md': '# A', 'toString/b.md': '# B', '---.md': '' });
  const html = read(buildPage(dir, { lang: 'it' }).file);
  const pages = dataOf(html).pages;
  assert.equal(pages.length, 6);
  for (const p of pages) assert.equal(typeof p.label === 'string' && p.label !== '' && typeof p.group === 'string', true, p.path);
});

test('odd values in plan.json never stop the page', () => {
  const odd = { toString: 1, valueOf: 1 };
  for (const plan of [{ project: odd, stages: [{ id: odd, name: odd, type: odd }] }, { stages: [{ id: 'a', type: 'constructor' }, { id: '__proto__', name: 'x' }] }, [], 'x', 3, null]) {
    const dir = project({ 'context.md': '# C', 'plans/a.md': 'x' });
    write(path.join(dir, 'blueprint', 'plan.json'), JSON.stringify(plan));
    assert.equal(buildPage(dir, { lang: 'it' }).pages, 2);
  }
});

test('a project with no name takes its folder\'s', () => {
  const dir = project({ 'context.md': '# C' });
  write(path.join(dir, 'blueprint', 'plan.json'), '{"project":{},"stages":[]}');
  assert.equal(dataOf(read(buildPage(dir, { lang: 'it' }).file)).project, path.basename(dir));
});

test('the name of a file comes from its first real title', () => {
  const dir = project({
    'recinto.md': '```bash\n# install it\n```\n# Vero titolo\n', 'testa.md': '---\n# un commento\ntags: x\n---\n# Dopo la testa\n',
    'vuoto-titolo.md': '#\n\nparagrafo\n', 'link.md': '# [Il piano](x.md) **forte**\n', 'commento.md': '<!--\n# no\n-->\n# Si\n',
  });
  const label = (p) => collect(dir, 'it').find((x) => x.path === p).label;
  assert.equal(label('recinto.md'), 'Vero titolo');
  assert.equal(label('testa.md'), 'Dopo la testa');
  assert.equal(label('vuoto-titolo.md'), 'Vuoto titolo');
  assert.equal(label('link.md'), 'Il piano forte');
  assert.equal(label('commento.md'), 'Si');
});

test('a name with a backslash (Mac, Linux) is never read: it could lead outside', (t) => {
  const dir = project({ 'context.md': '# C' });
  const real = fs.readdirSync;
  const odd = ['..\\..\\secret.md', 'sub\\k.md'].map((name) => ({ name, isDirectory: () => false, isFile: () => true }));
  t.mock.method(fs, 'readdirSync', (p, o) => (path.resolve(p) === path.join(dir, 'blueprint') ? [...real(p, o), ...odd] : real(p, o)));
  const opened = [];
  const readFile = fs.readFileSync;
  t.mock.method(fs, 'readFileSync', (p, o) => { opened.push(String(p)); return readFile(p, o); });
  assert.deepEqual(collect(dir, 'it').map((p) => p.path), ['context.md']);
  assert.deepEqual(opened.filter((p) => /secret|k\.md/.test(p)), []);
});

test('a link to a Markdown file is not followed', (t) => {
  const dir = project({ 'context.md': '# C' });
  const secret = write(path.join(makeProject({ vault: null }).dir, 'segreto.md'), '# Segreto');
  try { fs.symlinkSync(secret, path.join(dir, 'blueprint', 'link.md'), 'file'); } catch { t.skip('file links need special rights here'); return; }
  assert.deepEqual(collect(dir, 'it').map((p) => p.path), ['context.md']);
});

test('a name that cannot be carried is not even opened', (t) => {
  const dir = project({ 'context.md': '# C' });
  const name = `a${String.fromCharCode(0xd800)}.md`;
  const list = fs.readdirSync; const open = fs.readFileSync;
  t.mock.method(fs, 'readdirSync', (p, o) => (path.resolve(p) === path.join(dir, 'blueprint') ? [...list(p, o), { name, isDirectory: () => false, isFile: () => true }] : list(p, o)));
  t.mock.method(fs, 'readFileSync', (p, o) => (String(p).endsWith(name) ? '# X' : open(p, o)));
  assert.deepEqual(collect(dir, 'it').map((p) => p.path), ['context.md']);
});

test('a worktree never asks the network anything', (t) => {
  const dirs = ['//server/share', '\\\\server\\share'].map((main) => {
    const { dir } = makeProject({ vault: null });
    write(path.join(dir, '.git'), `gitdir: ${main}/.git/worktrees/x\n`);
    return dir;
  });
  const asked = [];
  const real = fs.existsSync;
  t.mock.method(fs, 'existsSync', (p) => { asked.push(String(p)); return /^[\\/]{2}/.test(String(p)) || real(p); });
  for (const dir of dirs) assert.equal(findProject(dir), null);
  assert.deepEqual(asked.filter((p) => /^[\\/]{2}/.test(p)), []);
});

test('a worktree on a share reaches its main folder on the same share, not on another', (t) => {
  if (process.platform !== 'win32') { t.skip('shares are a Windows thing'); return; }
  const at = '\\\\server\\share\\p\\.claude\\worktrees\\x';
  const answer = (main) => {
    const git = path.join(at, '.git');
    const signs = [git, path.join(main, 'blueprint', 'plan.json')].map((p) => path.resolve(p));
    t.mock.method(fs, 'existsSync', (p) => signs.includes(path.resolve(String(p))));
    t.mock.method(fs, 'statSync', () => ({ isFile: () => true, isDirectory: () => false }));
    t.mock.method(fs, 'readFileSync', () => `gitdir: ${main}\\.git\\worktrees\\x`);
    const found = findProject(at);
    t.mock.restoreAll();
    return found;
  };
  assert.equal(answer('\\\\server\\share\\p'), '\\\\server\\share\\p');
  assert.equal(answer('\\\\other\\share\\p'), null);
});

test('a project that is away for a moment (an unplugged drive) keeps its page, and nobody looks for it', (t) => {
  const away = project({ 'context.md': '# via' });
  const { file } = buildPage(away, { lang: 'it' });
  const here = project({ 'context.md': '# C' });
  fs.renameSync(away, `${away}-via`);
  const asked = [];
  for (const name of ['existsSync', 'statSync', 'lstatSync']) {
    const real = fs[name];
    t.mock.method(fs, name, (p, ...rest) => { asked.push(String(p)); return real(p, ...rest); });
  }
  buildPage(here, { lang: 'it' });
  t.mock.restoreAll();
  fs.renameSync(`${away}-via`, away);
  assert.deepEqual(asked.filter((p) => p.startsWith(away)), []);
  assert.match(read(file), /# via/);
});

test('a file that vanishes between the listing and the reading is left out', (t) => {
  const dir = project({ 'context.md': '# C' });
  const list = fs.readdirSync;
  t.mock.method(fs, 'readdirSync', (p, o) => (path.resolve(p) === path.join(dir, 'blueprint') ? [...list(p, o), { name: 'via.md', isDirectory: () => false, isFile: () => true }] : list(p, o)));
  assert.equal(buildPage(dir, { lang: 'it' }).pages, 1);
});

test('a blueprint/ that is a link is not read', () => {
  const { dir: outside } = makeProject({ vault: null });
  write(path.join(outside, 'context.md'), '# x');
  const { dir } = makeProject({ vault: null });
  fs.symlinkSync(outside, path.join(dir, 'blueprint'), process.platform === 'win32' ? 'junction' : 'dir');
  assert.throws(() => buildPage(dir), /link/);
  assert.ok(!fs.existsSync(readerDir(dir)));
});

test('more files than anyone has: the first two thousand, quickly', () => {
  const dir = project();
  for (let i = 0; i < 2100; i++) write(path.join(dir, 'blueprint', 'a', `${i}.md`), '');
  for (const name of ['context.md', 'decisions.md']) write(path.join(dir, 'blueprint', name), '# x');
  const pages = collect(dir, 'it');
  assert.equal(pages.length, 2000);
  assert.deepEqual(pages.slice(0, 2).map((p) => p.path), ['context.md', 'decisions.md'], 'what is nearest to the top is never left out');
});

test('what Blueprint writes comes before any other file or folder, however many', (t) => {
  const dir = project({ 'context.md': '# C', 'decisions/contracts/A.md': '# A', 'plans/soci.md': '# P' });
  const top = path.join(dir, 'blueprint');
  const list = fs.readdirSync;
  const odd = (n, name, isDir) => Array.from({ length: n }, (_, i) => ({ name: name(i), isDirectory: () => isDir, isFile: () => !isDir }));
  const many = [...odd(600, (i) => `a${i}`, true), ...odd(2100, (i) => `a${i}.md`, false)];
  t.mock.method(fs, 'readdirSync', (p, o) => (path.resolve(p) === top ? [...many, ...list(p, o)] : String(p).startsWith(top) && /[\\/]a\d+$/.test(p) ? [] : list(p, o)));
  assert.ok(markdownFiles(top).includes('context.md'));
  many.splice(600);
  assert.deepEqual(markdownFiles(top).sort(), ['context.md', 'decisions/contracts/A.md', 'plans/soci.md']);
});

test('folders without end are not walked without end', (t) => {
  const dir = project({ 'context.md': '# C' });
  const top = path.join(dir, 'blueprint');
  const list = fs.readdirSync;
  let walked = 0;
  const folders = Array.from({ length: 20_000 }, (_, i) => ({ name: `d${i}`, isDirectory: () => true, isFile: () => false }));
  t.mock.method(fs, 'readdirSync', (p, o) => {
    if (path.resolve(p) === top) return [...folders, ...list(p, o)];
    if (!String(p).startsWith(top)) return list(p, o);
    walked++;
    return [];
  });
  assert.deepEqual(collect(dir, 'it').map((p) => p.path), ['context.md']);
  assert.ok(walked < 1000, String(walked));
});

test('the page works whatever git made of the line endings', (t) => {
  const dir = project({ 'context.md': '# C' });
  const plain = read(buildPage(dir, { lang: 'it' }).file);
  const open = fs.readFileSync;
  t.mock.method(fs, 'readFileSync', (p, o) => { const s = open(p, o); return /[\\/]reader[\\/]page[\\/][\w.]+$/.test(String(p)) && typeof s === 'string' ? s.replace(/\r?\n/g, '\r\n') : s; });
  const { file, changed } = buildPage(dir, { lang: 'it' });
  assert.equal(changed, false);
  assert.equal(read(file), plain);
});

test('a new look, and any change of text, give another stamp', (t) => {
  const dir = project({ 'context.md': '# C' });
  const stamp = () => { buildPage(dir, { lang: 'it' }); return read(path.join(pageDir(dir), 'stamp.svg')); };
  const first = stamp();
  const open = fs.readFileSync;
  t.mock.method(fs, 'readFileSync', (p, o) => (String(p).endsWith('page.css') ? `${open(p, o)}\n.x{}` : open(p, o)));
  assert.notEqual(stamp(), first);
  t.mock.restoreAll();
  const seen = new Set();
  for (let i = 0; i < 20; i++) { write(path.join(dir, 'blueprint', 'context.md'), `# C${i}`); seen.add(stamp()); }
  assert.equal(seen.size, 20);
});

test('a temporary file left behind does not get in the way, and none is followed', (t) => {
  const dir = project({ 'context.md': '# C' });
  buildPage(dir, { lang: 'it' });
  write(path.join(dir, 'blueprint', 'context.md'), '# C again');
  const left = path.join(pageDir(dir), `index.html.${process.pid}.tmp`);
  write(left, 'left behind');
  const flags = [];
  const real = fs.writeFileSync;
  t.mock.method(fs, 'writeFileSync', (p, s, o) => { if (String(p).endsWith('.tmp')) flags.push(o && o.flag); return real(p, s, o); });
  const { file } = buildPage(dir, { lang: 'it' });
  assert.match(read(file), /# C/);
  assert.ok(!fs.existsSync(left));
  assert.ok(flags.length && flags.every((f) => f === 'wx'));
});

test('the fingerprint changes with the version of the reader', () => {
  const dir = project({ 'context.md': '# C' });
  const pkg = require('../../package.json');
  const before = sourceMark(dir);
  const { version } = pkg;
  try { pkg.version = '0.0.0'; assert.notEqual(sourceMark(dir), before); } finally { pkg.version = version; }
});

test('the same page for the same folder, however it is written', () => {
  const dir = project({ 'context.md': '# C' });
  const { dir: outside } = makeProject({ vault: null });
  const alias = path.join(outside, 'alias');
  fs.symlinkSync(dir, alias, process.platform === 'win32' ? 'junction' : 'dir');
  assert.equal(readerDir(alias), readerDir(dir));
  if (process.platform === 'win32') assert.equal(readerDir(dir.toUpperCase()), readerDir(dir.toLowerCase()));
});

test('one quick page for a hostile file', () => {
  const N = 100_000;
  const dir = project({ 'a.md': `# a${' '.repeat(N)}b`, 'b.md': `${'> '.repeat(5000)}x`, 'decisions/contracts/C.md': `### a-b — c${' '.repeat(N)}d\n- **Scelta:** x` });
  const t = Date.now();
  buildPage(dir, { lang: 'it' });
  assert.ok(Date.now() - t < 3000, `${Date.now() - t} ms`);
});

// ---------------------------------------------------------------- A3

test('five fonts, inside the page', () => {
  const faces = fontCss().match(/@font-face\{[^}]*\}/g);
  assert.equal(faces.length, 5);
  for (const face of faces) {
    const data = /base64,([A-Za-z0-9+/=]+)/.exec(face)[1];
    assert.equal(Buffer.from(data, 'base64').toString('latin1', 0, 4), 'wOF2');
  }
  const { file } = buildPage(project({ 'context.md': '# C' }), { lang: 'it' });
  assert.ok(fs.statSync(file).size < 300 * 1024);
});
