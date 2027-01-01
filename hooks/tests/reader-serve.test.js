/*
 * Tests of the page served by this computer (reader/serve.js, livePage of reader/build.js): who may ask,
 * what a correction writes, and the page of the file staying without any of it.
 *
 * Run: node --test hooks/tests/reader-serve.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const http = require('http');
const vm = require('vm');
const { cleanup, read } = require('./helpers');
const { makeStore, makeOld, AREA, DECISION } = require('./store.helpers');
const { save } = require('../../store/ops');
const { buildPage, livePage } = require('../../reader/build');
const { readerDir } = require('../../reader/state');
const { createServer, serveProject } = require('../../reader/serve');
const { version } = require('../../package.json');

test.after(cleanup);

const KEY = 'a'.repeat(32);

function library() {
  const s = makeStore();
  save(s.home, 'area', AREA);
  save(s.home, 'decision', { ...DECISION, rejected: [{ what: 'Two weeks', why: 'too short' }], stage: 'rules' });
  return { ...s, one: () => s.load().decisions.decisions[0] };
}

/** The server of a project, listening: ask(method, address, headers, body) → { status, type, text }. */
async function serving(t, dir) {
  const server = createServer(dir, { key: KEY, lang: 'en' });
  await new Promise((resolve) => { server.listen(0, '127.0.0.1', resolve); });
  t.after(() => new Promise((resolve) => { server.close(resolve); server.closeAllConnections(); }));
  const { port } = server.address();
  const origin = `http://127.0.0.1:${port}`;
  const ask = (method, address, headers = {}, body = '') => new Promise((resolve, reject) => {
    const req = http.request({ host: '127.0.0.1', port, method, path: address, headers }, (res) => {
      let text = '';
      res.on('data', (part) => { text += part; });
      res.on('end', () => resolve({ status: res.statusCode, type: res.headers['content-type'], text }));
    });
    req.on('error', reject);
    req.end(body);
  });
  const correct = async (input, headers = {}) => {
    const r = await ask('POST', `/${KEY}/edit`, { Origin: origin, 'Content-Type': 'application/json', ...headers }, typeof input === 'string' ? input : JSON.stringify(input));
    return r.status === 200 ? JSON.parse(r.text) : r.status;
  };
  return { ask, correct };
}

test('the page, its stamp and the version, at the address with the key alone', async (t) => {
  const { dir } = library();
  buildPage(dir, { lang: 'en' });
  const { ask } = await serving(t, dir);
  const page = await ask('GET', `/${KEY}/`);
  assert.equal(page.status, 200);
  assert.match(page.type, /^text\/html/);
  assert.ok(page.text.includes(DECISION.title));
  assert.match((await ask('GET', `/${KEY}/stamp.svg?1`)).text, /^<svg /);
  assert.equal((await ask('GET', `/${KEY}/alive`)).text, version);
  for (const address of ['/', `/${'b'.repeat(32)}/`, `/${KEY}`.slice(0, -1), `/${KEY}/../plan.json`, `/${KEY}/plan.json`, `/${KEY}/edit`, '/stamp.svg']) assert.equal((await ask('GET', address)).status, 404, address);
  assert.equal((await ask('GET', `/${KEY}/`, { Host: 'evil.example' })).status, 404, 'a name that leads here is not ours');
});

test('a correction is written in the JSON and the page of the file follows; one meanwhile is told', async (t) => {
  const { dir, home, one } = library();
  buildPage(dir, { lang: 'en' });
  const { ask, correct } = await serving(t, dir);
  const stamp = async () => (await ask('GET', `/${KEY}/stamp.svg`)).text;
  const before = await stamp();
  assert.equal((await correct({ id: DECISION.id, fields: { short: 'A month.' }, was: { short: DECISION.short } })).ok, true);
  assert.deepEqual([one().short, one().changes], ['A month.', undefined]);
  assert.notEqual(await stamp(), before);
  save(home, 'decision', { id: DECISION.id, short: 'Of Claude.' });
  assert.deepEqual((await correct({ id: DECISION.id, fields: { short: 'Mine.' }, was: { short: 'A month.' } })).now, { short: 'Of Claude.' });
  assert.equal((await correct({ id: DECISION.id, fields: { short: 'x'.repeat(500) } })).ok, false);
  assert.equal((await correct('{ not json')).ok, false);
  assert.equal(one().short, 'Of Claude.');
});

test('added, retired and put back from the page: the new one comes back with its name', async (t) => {
  const { dir, load } = library();
  const { correct } = await serving(t, dir);
  const added = await correct({ do: 'add', type: 'behaviour', about: AREA.id, fields: { title: 'Fines', short: 'No fines.' } });
  assert.deepEqual([added.ok, added.id], [true, 'fines']);
  const fines = () => load().decisions.decisions.find((d) => d.id === 'fines');
  assert.equal((await correct({ do: 'retire', id: 'fines' })).ok, true);
  assert.ok(fines().retired);
  assert.equal((await correct({ do: 'revive', id: 'fines' })).ok, true);
  assert.equal((await correct({ id: 'fines', fields: { short: 'Some fines.' } })).ok, true);
  const data = JSON.parse(/<script id="data" type="application\/json">([\s\S]*?)<\/script>/.exec(livePage(dir, 'en'))[1]);
  const line = data.history.length - 1;
  assert.deepEqual(data.history[line].was, { short: 'No fines.' });
  assert.equal((await correct({ do: 'restore', line, at: data.history[line].at, was: { short: 'Some fines.' } })).ok, true);
  assert.equal(fines().short, 'No fines.');
  assert.equal((await correct({ do: 'burn' })).ok, false);
});

test('only the page itself writes: another site, no origin, a plain form, no key', async (t) => {
  const { dir, one } = library();
  const { ask, correct } = await serving(t, dir);
  const input = { id: DECISION.id, fields: { short: 'Taken.' } };
  assert.equal(await correct(input, { Origin: 'https://evil.example' }), 403);
  assert.equal(await correct(input, { Origin: 'null' }), 403);
  assert.equal(await correct(input, { 'Content-Type': 'text/plain' }), 403);
  assert.equal((await ask('POST', `/${KEY}/edit`, { 'Content-Type': 'application/json' }, JSON.stringify(input))).status, 403);
  assert.equal((await ask('POST', '/edit', {}, JSON.stringify(input))).status, 404);
  assert.equal(one().short, DECISION.short);
});

test('one server for a project, used again; its key is only the person\'s; none for a project in Markdown', async (t) => {
  const { dir } = library();
  buildPage(dir, { lang: 'en' });
  const address = await serveProject(dir);
  assert.match(address, /^http:\/\/127\.0\.0\.1:\d+\/[0-9a-f]{32}\/$/);
  const note = path.join(readerDir(dir), 'server.json');
  // it is this test's own process: found by the port it noted, ended by its own means
  t.after(() => { for (const pid of pidsOf(dir)) process.kill(pid); });
  assert.equal(await serveProject(dir), address);
  if (process.platform !== 'win32') assert.equal(fs.statSync(note).mode & 0o077, 0);
  assert.equal(await serveProject(makeOld().dir), '');
});

/** The processes that serve this throw-away folder (Linux and macOS; on Windows they end by themselves). */
function pidsOf(dir) {
  if (process.platform === 'win32') return [];
  const { stdout } = require('child_process').spawnSync('pgrep', ['-f', `serve.js ${dir}$`], { encoding: 'utf8' });
  return (stdout || '').split('\n').filter(Boolean).map(Number);
}

test('the page served can write and only there; the one of the file has no pencil, no form and asks nobody', () => {
  const { dir } = library();
  const live = livePage(dir, 'en');
  const file = read(buildPage(dir, { lang: 'en' }).file);
  assert.match(live, /connect-src 'self'/);
  assert.match(live, /fetch\('edit'/);
  for (const own of ['connect-src', 'fetch(', '.edit-bar', 'Keep mine', 'data-ask', 'data-own', '"edit":', '"impact":']) assert.ok(!file.includes(own), own);
  const data = JSON.parse(/<script id="data" type="application\/json">([\s\S]*?)<\/script>/.exec(live)[1]);
  assert.deepEqual([data.edit.decision.title.need, data.edit.decision.title.max > 0, data.edit.decision.hard.type, data.edit.new.choice.need, data.edit.element.kind.values.length], [true, true, 'bool', false, 4]);
  const scripts = [...live.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.ok(scripts.length);
  for (const code of scripts) assert.doesNotThrow(() => new vm.Script(code));
});
