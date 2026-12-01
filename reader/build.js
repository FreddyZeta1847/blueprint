/*
 * Makes the reader's page: blueprint/reader/index.html, one offline file with everything inside
 * (texts, style, fonts, scripts), and next to it stamp.js, a line that says which version the page
 * is (an open page reads it every two seconds and reloads when it changes) and a .gitignore.
 *
 * - buildPage(projectDir, { lang }) → { file, changed, pages }. Nothing is rewritten when nothing
 *   changed. The page is written before the stamp, each through a temporary file: an open page
 *   never reloads a half-written one.
 * - isStale(projectDir): cheap (only dates): did a file of blueprint/ change after the last page?
 * - The texts travel as JSON with «<» escaped: they can never close their script or become code.
 * Used by reader/cli.js and hooks/lib/reader-refresh.js.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { readPlan } = require('../hooks/lib/common');
const { loadLoops } = require('../hooks/lib/plan');
const { collect, langOf } = require('./project');
const { stagesOf, hardOf } = require('./plan-pages');
const { backlinks } = require('./page/search');
const { esc } = require('./page/markdown');
const { wordsOf } = require('./words');

const PAGE_DIR = path.join(__dirname, 'page');
const FONTS = [
  ['Literata', '200 900', 'literata'], ['Barlow Semi Condensed', '400', 'barlow-400'], ['Barlow Semi Condensed', '500', 'barlow-500'],
  ['Barlow Semi Condensed', '600', 'barlow-600'], ['JetBrains Mono', '400', 'jetbrains-mono-400'],
];
const OTHER_FOLDERS = new Set(['reader', 'sessions', 'checks', 'reviews']);
const readerDir = (projectDir) => path.join(projectDir, 'blueprint', 'reader');
const partOf = (name) => fs.readFileSync(path.join(PAGE_DIR, name), 'utf8');

// ---------------------------------------------------------------- the page

function fontCss() {
  return FONTS.map(([family, weight, file]) => {
    const data = fs.readFileSync(path.join(PAGE_DIR, 'fonts', `${file}.woff2`)).toString('base64');
    return `@font-face{font-family:'${family}';font-weight:${weight};src:url(data:font/woff2;base64,${data}) format('woff2')}`;
  }).join('\n');
}

const parts = () => ({ html: partOf('page.html'), css: fontCss() + partOf('page.css'), js: ['markdown.js', 'search.js', 'app.js'].map(partOf).join('\n') });

const jsonForHtml = (data) => JSON.stringify(data).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

function composeHtml(data, { html, css, js }) {
  const holes = { title: esc(data.project), lang: data.lang, css, js, data: jsonForHtml(data) };
  return html.replace(/\{\{(title|lang|css|js|data)\}\}/g, (_, name) => holes[name]);
}

function dataOf(projectDir, lang) {
  const plan = readPlan(projectDir);
  const pages = collect(projectDir, lang);
  return {
    lang, project: String((plan && plan.project) || path.basename(projectDir)), words: wordsOf(lang), pages,
    back: backlinks(pages), stages: stagesOf(plan, loadLoops(), pages), hard: hardOf(pages),
  };
}

// ---------------------------------------------------------------- writing it

/** A cloned project may hold a link where the page goes: nothing is ever written through one. */
function refuseLinks(projectDir, dir) {
  const isLink = (p) => { try { return fs.lstatSync(p).isSymbolicLink(); } catch { return false; } };
  const through = [path.join(projectDir, 'blueprint'), dir, ...['index.html', 'stamp.js', '.gitignore'].map((n) => path.join(dir, n))].find(isLink);
  if (through) throw new Error(`${through} is a link`);
}

/** Through a temporary file; Windows may refuse to rename over a file that is being read. */
function writeWhole(file, text) {
  const temp = `${file}.${process.pid}.tmp`;
  fs.rmSync(temp, { force: true });
  fs.writeFileSync(temp, text, { encoding: 'utf8', flag: 'wx' });
  try {
    fs.renameSync(temp, file);
  } catch {
    try { fs.writeFileSync(file, text, 'utf8'); } finally { fs.rmSync(temp, { force: true }); }
  }
}

/** A page that came with a cloned project is never trusted: the page itself is compared, not its stamp. */
function isSame(file, text) {
  try { return fs.readFileSync(file, 'utf8') === text; } catch { return false; }
}

function buildPage(projectDir, { lang = langOf(projectDir) } = {}) {
  const dir = readerDir(projectDir);
  const file = path.join(dir, 'index.html');
  const data = dataOf(projectDir, lang);
  const source = parts();
  data.stamp = crypto.createHash('sha1').update(JSON.stringify([data, source])).digest('hex').slice(0, 12);
  const stamp = `blueprintStamp(${JSON.stringify(data.stamp)})\n`;
  const result = { file, changed: false, pages: data.pages.length };
  refuseLinks(projectDir, dir);
  fs.mkdirSync(dir, { recursive: true });
  if (!fs.existsSync(path.join(dir, '.gitignore'))) fs.writeFileSync(path.join(dir, '.gitignore'), '*\n', 'utf8');
  const html = composeHtml(data, source);
  if (isSame(file, html) && isSame(path.join(dir, 'stamp.js'), stamp)) {
    const now = new Date();
    fs.utimesSync(path.join(dir, 'stamp.js'), now, now); // seen: not stale any more
    return result;
  }
  writeWhole(file, html);
  writeWhole(path.join(dir, 'stamp.js'), stamp);
  return { ...result, changed: true };
}

// ---------------------------------------------------------------- is it old?

/** A folder's own date tells of files added or deleted in it. */
function newerThan(dir, time, top = true) {
  if (fs.statSync(dir).mtimeMs > time) return true;
  return fs.readdirSync(dir, { withFileTypes: true }).some((e) => {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) return !(top && OTHER_FOLDERS.has(e.name)) && newerThan(full, time, false);
    return e.isFile() && (/\.md$/i.test(e.name) || (top && e.name === 'plan.json')) && fs.statSync(full).mtimeMs > time;
  });
}

function isStale(projectDir) {
  let time = 0;
  try { time = fs.statSync(path.join(readerDir(projectDir), 'stamp.js')).mtimeMs; } catch { return true; }
  return newerThan(path.join(projectDir, 'blueprint'), time);
}

module.exports = { buildPage, isStale, fontCss, readerDir };
