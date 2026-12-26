/*
 * The pages of the reader drawn without a browser, for its tests: pagesOf(project folder, language) →
 * { draw(address) → HTML, menu, data }. An address is what follows the `#/`, as in the page.
 */
const path = require('path');
const vm = require('vm');
const { read } = require('./helpers');
const { buildPage } = require('../../reader/build');

const PAGE = path.join(__dirname, '..', '..', 'reader', 'page');
const source = (...names) => names.map((n) => read(path.join(PAGE, n))).join('\n');

/** The pages of a project: draw('stages/site') → the HTML of the page, its list on the left included. */
function pagesOf(dir, lang = 'en') {
  const data = /<script id="data" type="application\/json">([\s\S]*?)<\/script>/.exec(read(buildPage(dir, { lang }).file))[1];
  const box = { self: {}, document: { getElementById: () => ({ textContent: data }) } };
  vm.createContext(box);
  vm.runInContext(source('inline.js', 'markdown.js', 'search.js'), box);
  const { VIEWS, MENU } = vm.runInContext(`(() => {${source('core.js', 'pieces.js', 'views.js')}\nreturn { VIEWS, MENU }; })()`, box);
  const views = (address) => {
    const [where, asked = ''] = address.split('?');
    const [page, ...parts] = where.split('/').map(decodeURIComponent);
    return Object.hasOwn(VIEWS, page) ? VIEWS[page](parts, asked) : null;
  };
  const draw = (address) => { const p = views(address); return p && `${p.index || ''}${p.html}`; };
  return { draw, menu: MENU.map(([to]) => to), data: JSON.parse(data) };
}

module.exports = { PAGE, source, pagesOf };
