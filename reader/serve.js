/*
 * Gives the reader's page to the browser from this computer, so that what it shows can be corrected on it:
 * a page opened as a file cannot write. No dependencies, nothing leaves the computer.
 *
 * - serveProject(projectDir) → the address of the page, or '' when there is none to give (a project
 *   still in Markdown, or a server that does not start: the caller opens the file). One server for each
 *   project: the one already running is used again, unless it is of another version of Blueprint.
 * - createServer(projectDir, { key, lang }) → the server itself, not listening yet.
 *
 * What it answers, under /<key>/ alone:
 *   GET  /            the page, made from the data of this moment
 *   GET  /stamp.svg   which version of the page is the last (page/app.js reloads by it); when the data
 *                     changed the page of blueprint/reader/ is made again first
 *   GET  /alive       the version of Blueprint that is answering
 *   POST /edit        what the person writes by hand: { do, … } (store/hand.js)
 *
 * Who may ask: it listens on 127.0.0.1 only, the key is a secret of the person's folder, the name asked
 * for must be this one (a site that makes its own name lead here is refused) and a write must come from
 * the page itself. It ends by itself after ten minutes with no page open; the next one takes the same
 * address, so a page left open goes on. Run by itself, it is that process.
 */
const fs = require('fs');
const path = require('path');
const http = require('http');
const crypto = require('crypto');
const { spawn } = require('child_process');
const files = require('../store/files');
const { homeOf } = require('../store/ops');
const { byHand } = require('../store/hand');
const { livePage, buildPage } = require('./build');
const { isStale, pageDir, readerDir, writeWhole } = require('./state');
const { langOf } = require('./project');
const { version } = require('../package.json');

const HOST = '127.0.0.1';
const MOST = 1024 * 1024; // no decision is longer than this
const IDLE_MINUTES = 10;

// ---------------------------------------------------------------- the server

const sameKey = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));

function bodyOf(req) {
  return new Promise((resolve, reject) => {
    const parts = [];
    let size = 0;
    req.on('data', (part) => { size += part.length; if (size > MOST) { reject(new Error('too long')); req.destroy(); } else parts.push(part); });
    req.on('end', () => resolve(Buffer.concat(parts).toString('utf8')));
    req.on('error', reject);
  });
}

function stampNow(projectDir) {
  // a page that cannot be made now (a file half written) leaves the last one: the next look tries again
  try { if (isStale(projectDir)) buildPage(projectDir, { asked: false }); } catch { /* as above */ }
  return fs.readFileSync(path.join(pageDir(projectDir), 'stamp.svg'), 'utf8');
}

function saveEdit(projectDir, text) {
  try {
    const { text: said, id, now } = byHand(homeOf(projectDir), JSON.parse(text));
    return { ok: !now, text: said, ...(id && { id }), ...(now && { now }) };
  } catch (e) {
    return { ok: false, text: e.message };
  }
}

function createServer(projectDir, { key, lang = langOf(projectDir) }) {
  const server = http.createServer(async (req, res) => {
    const send = (status, type, body = '') => {
      res.writeHead(status, { 'Content-Type': `${type}; charset=utf-8`, 'Cache-Control': 'no-store', 'Referrer-Policy': 'same-origin', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Cross-Origin-Resource-Policy': 'same-origin' });
      res.end(body);
    };
    const own = `${HOST}:${server.address().port}`;
    const [, given = '', what, ...more] = req.url.split('?')[0].split('/');
    if (req.headers.host !== own || !sameKey(given, key) || more.length) return send(404, 'text/plain');
    server.seen = true;
    try {
      if (req.method === 'GET' && what === '') return send(200, 'text/html', livePage(projectDir, lang));
      if (req.method === 'GET' && what === 'stamp.svg') return send(200, 'image/svg+xml', stampNow(projectDir));
      if (req.method === 'GET' && what === 'alive') return send(200, 'text/plain', version);
      if (req.method !== 'POST' || what !== 'edit') return send(404, 'text/plain');
      if (req.headers.origin !== `http://${own}` || !/^application\/json\b/.test(req.headers['content-type'] || '')) return send(403, 'text/plain');
      return send(200, 'application/json', JSON.stringify(saveEdit(projectDir, await bodyOf(req))));
    } catch (e) {
      return res.headersSent || res.destroyed ? undefined : send(500, 'text/plain', String(e.message).split('\n')[0]);
    }
  });
  return server;
}

/** Ends the process once nobody has asked anything for a while. Minutes are counted, not read from the clock: a computer that slept wakes up with its page. */
function endWhenIdle(server) {
  let idle = 0;
  setInterval(() => {
    idle = server.seen ? 0 : idle + 1;
    server.seen = false;
    if (idle >= IDLE_MINUTES) process.exit(0);
  }, 60_000);
}

// ---------------------------------------------------------------- finding it, or starting it

const noteOf = (projectDir) => path.join(readerDir(projectDir), 'server.json');

function readNote(projectDir) {
  try {
    const { port, key } = JSON.parse(fs.readFileSync(noteOf(projectDir), 'utf8'));
    return Number.isInteger(port) && port > 0 && port < 65536 && /^[0-9a-f]{32}$/.test(key) ? { port, key } : null;
  } catch {
    return null;
  }
}
const addressOf = ({ port, key }) => `http://${HOST}:${port}/${key}/`;

/** The version that answers there, or '' when nobody does. */
function whoAnswers(note) {
  return new Promise((resolve) => {
    const req = http.get(`${addressOf(note)}alive`, { timeout: 1000 }, (res) => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (part) => { if (text.length < 100) text += part; });
      res.on('end', () => resolve(res.statusCode === 200 ? text : ''));
    });
    req.on('timeout', () => req.destroy());
    req.on('error', () => resolve(''));
  });
}

/** Another process, that outlives this one; it says its address once it listens. */
function start(projectDir) {
  return new Promise((resolve) => {
    const child = spawn(process.execPath, [__filename, projectDir], { cwd: __dirname, detached: true, windowsHide: true, stdio: ['ignore', 'ignore', 'ignore', 'ipc'] });
    const done = (address) => { clearTimeout(late); if (child.connected) child.disconnect(); child.unref(); resolve(address); };
    const late = setTimeout(() => { child.kill(); done(''); }, 8000);
    child.once('message', (address) => done(String(address)));
    child.once('error', () => done(''));
    child.once('exit', () => done(''));
  });
}

async function serveProject(projectDir) {
  if (!files.isStore(projectDir)) return '';
  const note = readNote(projectDir);
  return note && await whoAnswers(note) === version ? addressOf(note) : start(projectDir);
}

/** This process: on the address of before when it is free, so that a page left open finds it again. */
function run(projectDir) {
  const before = readNote(projectDir);
  const key = before ? before.key : crypto.randomBytes(16).toString('hex');
  const server = createServer(projectDir, { key });
  server.once('error', () => { server.once('error', () => process.exit(1)); server.listen(0, HOST); });
  server.once('listening', () => {
    const note = { port: server.address().port, key };
    fs.mkdirSync(readerDir(projectDir), { recursive: true });
    const mask = process.umask(0o077); // only the person reads the key; what the server writes in the project is as always
    try { writeWhole(noteOf(projectDir), JSON.stringify(note)); } finally { process.umask(mask); }
    endWhenIdle(server);
    if (process.send) process.send(addressOf(note));
  });
  server.listen(before ? before.port : 0, HOST);
}

module.exports = { serveProject, createServer };

if (require.main === module) run(process.argv[2]);
