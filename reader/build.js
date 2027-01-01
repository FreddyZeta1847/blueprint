/*
 * Makes the reader's page: index.html, one offline file with everything inside (texts, style, fonts,
 * scripts), and next to it stamp.svg, an image nobody looks at whose width and height say which
 * version the page is: an open page measures it every two seconds and reloads when it changes. They
 * are in the project, in blueprint/reader/, out of git (reader/state.js).
 *
 * - buildPage(projectDir, { lang, asked }) → { file, changed }. `asked`: by the person, so the
 *   consent is theirs from now on; the hook never asks. Nothing is rewritten when nothing
 *   changed. The page is written before the stamp, each through a temporary file: an open page
 *   never reloads a half-written one.
 * - livePage(projectDir, lang) → the same page as reader/serve.js gives it to the browser: its decisions
 *   can be corrected, and it speaks to that address and nobody else. It is never written.
 * - writeJump(projectDir, at) → go.html, a page that only goes to one of the pages of index.html: Windows drops
 *   what follows the «#» of a file it is asked to open.
 * - The texts travel as JSON with «<» escaped: they can never close their script or become code;
 *   and the only script the page may run is its own, named by its hash.
 * Used by reader/cli.js (the command and the panel's button); run by itself, as the hook does
 * (hooks/lib/reader-refresh.js), it makes the page of exactly the folder it is given.
 */
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const { loadLoops } = require('../hooks/lib/plan');
const { loadAny } = require('../store/convert');
const { readLog, sound } = require('../store/files');
const { withChildTicks } = require('../store/ops');
const { HAND, TO_ADD, isNeeded } = require('../store/hand');
const { impacts } = require('../store/impact');
const { KIND } = require('../store/schema');
const { missing } = require('../store/missing');
const labels = require('../store/labels');
const { langOf, treeOf } = require('./project');
const { MARK, foreign, saveMade, saveAsked, sourceMark, pageDir, isLinked, oddPlace, dropLinks, dropOldPage, writeWhole } = require('./state');
const { esc } = require('./page/inline');
const { wordsOf, editWordsOf } = require('./words');

const { files: FILES } = require('../data/files.json');

const PAGE_DIR = path.join(__dirname, 'page');
const FONTS = [
  ['Literata', '200 900', 'literata'], ['Barlow Semi Condensed', '400', 'barlow-400'], ['Barlow Semi Condensed', '500', 'barlow-500'],
  ['Barlow Semi Condensed', '600', 'barlow-600'], ['JetBrains Mono', '400', 'jetbrains-mono-400'],
];
const SCRIPTS = ['inline.js', 'markdown.js', 'search.js', 'core.js', 'pieces.js', 'views.js', 'map.js', 'app.js'];
const EDIT = ['edit.css', 'hand.js', 'edit.js']; // only in the page this computer serves: a file cannot write
const LAYOUT = 'vendor/elk.bundled.js'; // 1.6 MB that only the map of the contracts needs
// one kind of line ending, whatever git made of the files: the browser hashes what it reads. The header of a script is for who works on it
const partOf = (name) => fs.readFileSync(path.join(PAGE_DIR, name), 'utf8').replace(/\r\n/g, '\n').replace(/^\/\*[^]*?\*\/\n/, '');

// ---------------------------------------------------------------- the page

function fontCss() {
  return FONTS.map(([family, weight, file]) => {
    const data = fs.readFileSync(path.join(PAGE_DIR, 'fonts', `${file}.woff2`)).toString('base64');
    return `@font-face{font-family:'${family}';font-weight:${weight};src:url(data:font/woff2;base64,${data}) format('woff2')}`;
  }).join('\n');
}

/** Our own scripts share their names, inside one function, and the one that writes sees theirs but keeps its own; the others speak through `self`. */
function scriptOf(hasMap, isLive) {
  const [shared, own] = [SCRIPTS.slice(0, 3), SCRIPTS.slice(3)];
  const all = isLive ? [...own.slice(0, 2), EDIT[1], ...own.slice(2)] : own; // the buttons right after pieces.js, before anything is drawn
  return [...shared.map(partOf), ...(hasMap ? [partOf(LAYOUT)] : []), `(() => {\n${all.map(partOf).join('\n')}\n${isLive ? `{\n${partOf(EDIT[2])}\n}\n` : ''}})();`].join('\n');
}
const parts = (hasMap, isLive = false) => ({ html: partOf('page.html'), css: fontCss() + partOf('page.css') + (isLive ? partOf(EDIT[0]) : ''), js: scriptOf(hasMap, isLive) });

const jsonForHtml = (data) => JSON.stringify(data).replace(/</g, '\\u003c').replace(/\u2028/g, '\\u2028').replace(/\u2029/g, '\\u2029');

const REACH = { file: 'img-src file:', live: "img-src 'self'; connect-src 'self'" }; // where the page may ask for anything

function composeHtml(data, { html, css, js }) {
  const hash = crypto.createHash('sha256').update(js).digest('base64');
  const holes = { title: esc(data.project), lang: data.lang, css, js, hash, reach: data.edit ? REACH.live : REACH.file, data: jsonForHtml(data) };
  return html.replace(/\{\{(title|lang|css|js|hash|reach|data)\}\}/g, (_, name) => holes[name]);
}

/** Every phase a person hears of: the first one of each loop is Claude's own check. */
function phasesOfTypes() {
  const loops = loadLoops();
  return Object.fromEntries(Object.entries((loops && loops.types) || {}).map(([type, t]) => [type, t.phases.filter((p) => p.id !== 'clarify').map(({ id, user, optional }) => ({ id, user, optional }))]));
}

/** The folder as it is, and what each piece of it is, in one language. */
const filesOf = (dir, lang) => ({ tree: treeOf(dir), known: FILES.map(({ path: at, page, local, [lang]: words }) => ({ path: at, page, local, ...words })) });

function dataOf(projectDir, lang) {
  const { dir, projectDir: _, history, ...data } = withChildTicks(projectDir, sound(loadAny(projectDir)));
  return {
    lang, words: wordsOf(lang), labels: lang === 'it' ? labels.IT : labels.EN, loops: phasesOfTypes(),
    project: String((data.plan && data.plan.project) || (data.context && data.context.project) || path.basename(projectDir)),
    data, missing: missing(data), history: history || readLog(projectDir), files: filesOf(path.join(projectDir, 'blueprint'), lang),
  };
}

// ---------------------------------------------------------------- writing it

const isSame = (file, text) => { try { return fs.readFileSync(file, 'utf8') === text; } catch { return false; } };

/** Two numbers that change with what the page says. */
function stampOf(data, source) {
  const hash = crypto.createHash('sha1').update(JSON.stringify([data, source])).digest();
  return [1 + hash.readUInt16BE(0), 1 + hash.readUInt16BE(2)];
}

/** What of each kind can be rewritten, in the order of the form: what it is, how long it may be, whether it may be empty. The page says it before the store does. */
const fieldOf = (kind, name, need) => { const { type, values, max, of } = KIND[kind][name]; return { type, values, max, need, ...(of && { of: of.type }) }; };
const EDITABLE = {
  ...Object.fromEntries(Object.entries(HAND).map(([kind, names]) => [kind, Object.fromEntries(names.map((name) => [name, fieldOf(kind, name, isNeeded(kind, name))]))])),
  new: Object.fromEntries(HAND.decision.map((name) => [name, fieldOf('decision', name, TO_ADD.includes(name))])),
};

function livePage(projectDir, lang = langOf(projectDir)) {
  if (isLinked(projectDir)) throw new Error('blueprint/ is a link');
  const data = dataOf(projectDir, lang);
  const hasMap = data.data.contracts.contracts.length > 0;
  // the stamp is the one of the file: it says which data, and stamp.svg is made with it
  return composeHtml({ ...data, stamp: stampOf(data, parts(hasMap)), words: { ...data.words, ...editWordsOf(lang) }, edit: EDITABLE, impact: impacts(data.data) }, parts(hasMap, true));
}

function buildPage(projectDir, { lang = langOf(projectDir), asked = true } = {}) {
  if (isLinked(projectDir)) throw new Error('blueprint/ is a link');
  const place = oddPlace(projectDir);
  if (place) throw new Error(place);
  dropLinks(projectDir); // a link is replaced, never followed, nor taken for the project's own file
  const odd = foreign(projectDir);
  if (odd) throw new Error(odd);
  const dir = pageDir(projectDir);
  const file = path.join(dir, 'index.html');
  const stampFile = path.join(dir, 'stamp.svg');
  const made = sourceMark(projectDir); // before reading: what is saved meanwhile makes the page old
  const data = dataOf(projectDir, lang);
  const source = parts(data.data.contracts.contracts.length > 0);
  data.stamp = stampOf(data, source);
  data.history = data.history.map(({ was, ...e }) => e); // what puts a line back is of no use where nothing can be written
  const html = composeHtml(data, source);
  const stamp = `<svg xmlns="http://www.w3.org/2000/svg" width="${data.stamp[0]}" height="${data.stamp[1]}"/>\n`;
  fs.mkdirSync(dir, { recursive: true });
  const ignore = path.join(dir, '.gitignore');
  if (!isSame(ignore, '*\n')) writeWhole(ignore, '*\n');
  const changed = !isSame(file, html);
  if (changed) writeWhole(file, html);
  if (!isSame(stampFile, stamp)) writeWhole(stampFile, stamp);
  if (asked) saveAsked(projectDir, made); else saveMade(projectDir, made);
  dropOldPage(projectDir);
  return { file, changed };
}

/** `at`: the address of a page, as after its `#/` (`stages/<id>`, `decision/<id>`). */
function writeJump(projectDir, at) {
  const target = `index.html#/${at.split('/').map(encodeURIComponent).join('/')}`;
  const file = path.join(pageDir(projectDir), 'go.html');
  writeWhole(file, `<!doctype html>\n${MARK} -->\n<meta charset="utf-8">\n<meta http-equiv="refresh" content="0;url=${esc(target)}">\n<a href="${esc(target)}">Blueprint</a>\n`);
  return file;
}

module.exports = { buildPage, livePage, writeJump, fontCss };

if (require.main === module) buildPage(process.argv[2], { asked: false });
