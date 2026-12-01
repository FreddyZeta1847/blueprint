/*
 * Tests of the reader's first half (reader/project.js, reader/build.js): finding the project,
 * listing its Markdown files with readable names, and writing the page blueprint/reader/index.html
 * (one offline file, never seen by git, whose embedded texts can never become code).
 *
 * Run: node --test hooks/tests/reader-build.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { makeProject, makeWorktree, write, read, cleanup } = require('./helpers');
const { findProject, collect, langOf } = require('../../reader/project');
const { buildPage, fontCss } = require('../../reader/build');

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

test('in a worktree without its own folder it finds the main one, unless told not to', () => {
  const dir = project();
  const child = makeWorktree(dir, 'soci');
  assert.equal(findProject(child), path.resolve(dir));
  assert.equal(findProject(child, { worktrees: false }), null);
});

test('collect: readable names, groups in order, only Markdown', () => {
  const dir = project({
    'context.md': '# Context — palestra\n', 'decisions.md': '# D\n', 'ripresa.md': '# Dove siamo\n', 'senza-titolo.md': 'testo',
    'plans/soci.md': '# Piano\n', 'soci-piano-tecnico.md': '# x\n', 'plans/soci--tecnico.md': '# x\n', 'plans/altra.md': '# Piano — Altra\n',
    'decisions/_index.md': '# i', 'decisions/foundations/DB/DB.md': '# DB', 'decisions/foundations/DB/DB--details.md': '# d',
    'decisions/contracts/API.md': '# API', 'decisions/sections/LOGIN/LOGIN.md': '# LOGIN', 'reports/misure.md': '# Le misure',
    'reader/old.md': '# no', 'notes.json': '{}',
  });
  const pages = collect(dir, 'it');
  assert.deepEqual(pages.map((p) => [p.path, p.label, p.group]), [
    ['context.md', 'Scheda del progetto', 'Progetto'],
    ['decisions.md', 'Decisioni', 'Progetto'],
    ['ripresa.md', 'Dove siamo', 'Progetto'],
    ['senza-titolo.md', 'Senza titolo', 'Progetto'],
    ['plans/soci.md', 'Sito dei soci', 'Piani'],
    ['soci-piano-tecnico.md', 'Sito dei soci: piano tecnico', 'Piani'],
    ['plans/soci--tecnico.md', 'Sito dei soci: piano tecnico', 'Piani'],
    ['plans/altra.md', 'Piano — Altra', 'Piani'],
    ['decisions/foundations/DB/DB.md', 'DB', 'Scelte di fondo'],
    ['decisions/foundations/DB/DB--details.md', 'DB: dettagli', 'Scelte di fondo'],
    ['decisions/contracts/API.md', 'API', 'Contratti'],
    ['decisions/sections/LOGIN/LOGIN.md', 'LOGIN', 'Sezioni'],
    ['reports/misure.md', 'Le misure', 'Reports'],
    ['decisions/_index.md', 'Mappa dei file', 'Di servizio'],
  ]);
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
  write(path.join(home, '.claude', 'settings.json'), '{"language":"Italiano"}');
  assert.equal(langOf(dir, home), 'it');
  write(path.join(dir, '.claude', 'settings.json'), '{"language":"english"}');
  assert.equal(langOf(dir, home), 'en');
  write(path.join(dir, '.claude', 'settings.local.json'), '{"language":"italian"}');
  assert.equal(langOf(dir, home), 'it');
  write(path.join(dir, '.claude', 'settings.local.json'), '{ rotto');
  assert.equal(langOf(dir, home), 'en');
});

// ---------------------------------------------------------------- A2

test('the page is one file outside git', () => {
  const dir = project({ 'context.md': '# C' }, { git: true });
  execFileSync('git', ['add', '-A'], { cwd: dir, stdio: 'ignore' });
  execFileSync('git', ['commit', '-qm', 'x'], { cwd: dir, stdio: 'ignore' });
  const { file, changed, pages } = buildPage(dir, { lang: 'it' });
  assert.equal(file, path.join(dir, 'blueprint', 'reader', 'index.html'));
  assert.equal(changed, true);
  assert.equal(pages, 1);
  assert.equal(execFileSync('git', ['status', '--porcelain'], { cwd: dir, encoding: 'utf8' }), '');
  assert.deepEqual(fs.readdirSync(path.dirname(file)).sort(), ['.gitignore', 'index.html', 'stamp.js']);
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
  assert.match(html, /default-src 'none'/);
});

test('nothing changed: not rewritten; something changed: a new stamp', () => {
  const dir = project({ 'context.md': '# C' });
  const { file } = buildPage(dir, { lang: 'it' });
  const stamp = read(path.join(dir, 'blueprint', 'reader', 'stamp.js'));
  assert.match(stamp, /^blueprintStamp\("[0-9a-f]{12}"\)/);
  const before = fs.statSync(file).mtimeMs;
  assert.equal(buildPage(dir, { lang: 'it' }).changed, false);
  assert.equal(fs.statSync(file).mtimeMs, before);
  write(path.join(dir, 'blueprint', 'context.md'), '# D');
  assert.equal(buildPage(dir, { lang: 'it' }).changed, true);
  const after = read(path.join(dir, 'blueprint', 'reader', 'stamp.js'));
  assert.notEqual(after, stamp);
  assert.equal(`blueprintStamp(${JSON.stringify(dataOf(read(file)).stamp)})\n`, after);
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
