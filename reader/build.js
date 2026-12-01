/*
 * Makes the reader's page: blueprint/reader/index.html, one offline file with everything inside
 * (texts, style, fonts, scripts), next to it stamp.svg, an image nobody looks at whose width and
 * height say which version the page is (an open page measures it every two seconds and reloads when
 * it changes; an image can run nothing, whoever puts it there), and a .gitignore.
 *
 * - buildPage(projectDir, { lang }) → { file, changed, pages }. Nothing is rewritten when nothing
 *   changed. The page is written before the stamp, each through a temporary file: an open page
 *   never reloads a half-written one. The files' dates are in the page but not in its version: the
 *   same text saved again does not reload it.
 * - The texts travel as JSON with «<» escaped: they can never close their script or become code;
 *   and the only script the page may run is its own, named by its hash.
 * - What was read and written is remembered outside the project (reader/state.js).
 * Used by reader/cli.js, which the hook (hooks/lib/reader-refresh.js) and the panel's button run.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { readPlan } = require('../hooks/lib/common');
const { loadLoops } = require('../hooks/lib/plan');
const { collect, langOf, str } = require('./project');
const { saveMade, sourceMark, readerDir, writeWhole } = require('./state');
const { stagesOf, hardOf } = require('./plan-pages');
const { backlinks } = require('./page/search');
const { esc } = require('./page/inline');
const { wordsOf } = require('./words');

const PAGE_DIR = path.join(__dirname, 'page');
const FONTS = [
  ['Literata', '200 900', 'literata'], ['Barlow Semi Condensed', '400', 'barlow-400'], ['Barlow Semi Condensed', '500', 'barlow-500'],
  ['Barlow Semi Condensed', '600', 'barlow-600'], ['JetBrains Mono', '400', 'jetbrains-mono-400'],
];
const SCRIPTS = ['inline.js', 'markdown.js', 'search.js', 'app.js'];
// one kind of line ending, whatever git made of the files: the browser hashes what it reads
const partOf = (name) => fs.readFileSync(path.join(PAGE_DIR, name), 'utf8').replace(/\r\n/g, '\n');

// ---------------------------------------------------------------- the page

function fontCss() {
  return FONTS.map(([family, weight, file]) => {
    const data = fs.readFileSync(path.join(PAGE_DIR, 'fonts', `${file}.woff2`)).toString('base64');
    return `@font-face{font-family:'${family}';font-weight:${weight};src:url(data:font/woff2;base64,${data}) format('woff2')}`;
  }).join('\n');
}

const parts = () => ({ html: partOf('page.html'), css: fontCss() + partOf('page.css'), js: SCRIPTS.map(partOf).join('\n') });

const jsonForHtml = (data) => JSON.stringify(data).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

function composeHtml(data, { html, css, js }) {
  const hash = crypto.createHash('sha256').update(js).digest('base64');
  const holes = { title: esc(data.project), lang: data.lang, css, js, hash, data: jsonForHtml(data) };
  return html.replace(/\{\{(title|lang|css|js|hash|data)\}\}/g, (_, name) => holes[name]);
}

function dataOf(projectDir, lang) {
  const plan = readPlan(projectDir);
  const pages = collect(projectDir, lang);
  return {
    lang, project: str(plan && plan.project) || path.basename(projectDir), words: wordsOf(lang), pages,
    back: backlinks(pages), stages: stagesOf(plan, loadLoops(), pages), hard: hardOf(pages),
  };
}

// ---------------------------------------------------------------- writing it

const isSame = (file, text) => { try { return fs.readFileSync(file, 'utf8') === text; } catch { return false; } };
const kindOf = (p) => { try { return fs.lstatSync(p); } catch { return null; } };

/** A cloned project may hold a link, or something else, where the page goes: nothing is written there. */
function refuseOdd(projectDir, dir) {
  for (const p of [path.join(projectDir, 'blueprint'), dir]) if (kindOf(p) && !kindOf(p).isDirectory()) throw new Error(`${p} is a link or no folder`);
  for (const p of ['index.html', 'stamp.svg', '.gitignore'].map((n) => path.join(dir, n))) if (kindOf(p) && !kindOf(p).isFile()) throw new Error(`${p} is a link or no file`);
}

/** Two numbers that change with what the page says; the dates of its files do not count. */
function stampOf(data, source) {
  const pages = data.pages.map(({ date, ...page }) => page);
  const hash = crypto.createHash('sha1').update(JSON.stringify([{ ...data, pages }, source])).digest();
  return [1 + hash.readUInt16BE(0), 1 + hash.readUInt16BE(2)];
}

function buildPage(projectDir, { lang = langOf(projectDir) } = {}) {
  const dir = readerDir(projectDir);
  const file = path.join(dir, 'index.html');
  const stampFile = path.join(dir, 'stamp.svg');
  const made = sourceMark(projectDir); // before reading: what is saved meanwhile makes the page old
  const data = dataOf(projectDir, lang);
  const source = parts();
  data.stamp = stampOf(data, source);
  const html = composeHtml(data, source);
  const stamp = `<svg xmlns="http://www.w3.org/2000/svg" width="${data.stamp[0]}" height="${data.stamp[1]}"/>\n`;
  refuseOdd(projectDir, dir);
  fs.mkdirSync(dir, { recursive: true });
  if (!isSame(path.join(dir, '.gitignore'), '*\n')) writeWhole(path.join(dir, '.gitignore'), '*\n');
  const changed = !isSame(file, html);
  if (changed) writeWhole(file, html);
  if (!isSame(stampFile, stamp)) writeWhole(stampFile, stamp);
  saveMade(projectDir, made);
  return { file, changed, pages: data.pages.length };
}

module.exports = { buildPage, fontCss };
