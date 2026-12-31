/*
 * The reader in the browser: which page the address asks for, what the person does, the search, and
 * the page that keeps itself up to date. It draws with views.js and map.js.
 *
 * Esc shuts the last thing opened; a second click on what is open shuts it. Every two seconds, while
 * the page is visible, it measures the image stamp.svg next to it and reloads when the page was made
 * again, keeping the place, what was open and the search; a stamp already tried never reloads twice.
 */
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];
const view = $('#view');

// what outlives a reload; in a private window the storage may refuse
const store = {
  get(key) { try { return JSON.parse(sessionStorage.getItem(`blueprint:${location.pathname}:${key}`)); } catch { return null; } },
  set(key, value) { try { sessionStorage.setItem(`blueprint:${location.pathname}:${key}`, JSON.stringify(value)); } catch { /* only a convenience */ } },
};

// ---------------------------------------------------------------- where we are

/** `#/stages/x/plan?hard` → { page, parts, asked } */
function place() {
  const [path, asked = ''] = location.hash.replace(/^#\/?/, '').split('?');
  try { const [page = '', ...parts] = path.split('/').map(decodeURIComponent); return { page, parts, asked }; } catch { return { page: 'lost', parts: [], asked: '' }; }
}
const HAS_SECTIONS = ['stages', 'documents']; // their third part is a place in the page
const isMap = (page) => CONTRACTS.length > 0 && (page === 'contracts' || page === 'paths');

function frame(p) {
  const side = p.side && p.side.length > 2 ? `<aside class="on-page"><h3>${esc(w('onPage'))}</h3><ul>${p.side.map((x) => `<li><a href="#${esc(x.id)}" data-to="${esc(x.id)}">${esc(x.title)}</a></li>`).join('')}</ul></aside>` : '';
  const paper = `<div class="paper${p.isWide ? ' wide' : ''}${side ? ' with-side' : ''}"><article class="doc">${p.html}</article>${side}</div>`;
  if (!p.index) return `<div class="page">${paper}</div>`;
  return `<div class="page indexed${p.isIndex ? ' at-index' : ''}"><nav class="index" aria-label="${esc(p.indexTitle || '')}"><h1>${esc(p.indexTitle || '')}</h1>${p.index}</nav><div class="body">${p.back ? `<a class="back" href="${p.back}">${ICON.back}${esc(p.backTitle || p.indexTitle || w('goBack'))}</a>` : ''}${paper}</div></div>`;
}

function drawMenu(page) {
  const here = UNDER[page] || page;
  $('.menu').innerHTML = MENU.map(([to, key]) => `<a href="${to ? url(to) : '#/'}"${to === here ? ' aria-current="page"' : ''}>${esc(Object.hasOwn(DATA.words, key) ? w(key) : L(key))}</a>`).join('');
}

/** Rows opened or shut by the person stay so, here and after a reload. */
function keepOpen() {
  const kept = store.get('open') || {};
  $$('details[data-keep]', view).forEach((d) => { if (Object.hasOwn(kept, d.dataset.keep)) d.open = kept[d.dataset.keep]; });
}

function goTo(id) {
  const el = id && document.getElementById(id);
  if (!el) return false;
  if (el.tagName === 'DETAILS') el.open = true;
  el.scrollIntoView({ block: 'start' });
  return true;
}

const tops = new Map(store.get('tops') || []); // where each page was left
/** Each step of the browser's history gets a name: a page is found where it was left only by going back to it. */
function stepOf() {
  if (!(window.history.state && window.history.state.step)) window.history.replaceState({ step: String(Math.random()) }, '');
  return window.history.state.step;
}
window.history.scrollRestoration = 'manual';
addEventListener('pagehide', () => { if (shown) tops.set(shown.step, scrollY); store.set('tops', [...tops]); });
let shown = null;
async function follow() {
  const { page, parts, asked } = place();
  const step = stepOf();
  if (shown) tops.set(shown.step, scrollY);
  const section = HAS_SECTIONS.includes(page) ? parts[1] : '';
  const isSame = section && shown && shown.page === page && shown.id === parts[0];
  const indexTop = $('.index') ? $('.index').scrollTop : 0;
  map.turn += 1; // a map still being laid out is of the page left
  shutMenu();
  drawMenu(page);
  document.body.classList.toggle('on-map', isMap(page));
  if (isMap(page)) {
    const isInside = shown && isMap(shown.page);
    if (shown && !isInside) Object.assign(map, { el: '', pair: '', step: 0 });
    if (page === 'paths' && map.story !== parts[0]) Object.assign(map, { step: 0, of: '', message: '', story: parts[0] }); // a step is of its own story
    shown = { step, page, id: parts[0] };
    document.title = `${L('contracts')} · ${DATA.project}`;
    // from one contract to the next the drawing stays where it is
    const top = isInside && !tops.has(step) ? null : tops.get(step) || 0;
    window.READY = drawContracts(view, [page, ...parts]).then(() => { if (top !== null && shown.step === step) scrollTo(0, top); });
    return window.READY;
  }
  const make = Object.hasOwn(VIEWS, page) ? VIEWS[page] : lostPage;
  const p = make(parts, asked);
  const filter = $$('.filters a').indexOf(document.activeElement);
  if (!isSame) view.innerHTML = frame(p);
  if ($$('.filters a')[filter]) $$('.filters a')[filter].focus({ preventScroll: true });
  shown = { step, page, id: parts[0] };
  document.title = `${p.title} · ${DATA.project}`;
  keepOpen();
  const index = $('.index');
  if (index) {
    index.scrollTop = indexTop;
    const here = $('[aria-current]', index);
    if (here && index.scrollHeight > index.clientHeight) { const r = here.getBoundingClientRect(); const box = index.getBoundingClientRect(); if (r.top < box.top || r.bottom > box.bottom) index.scrollTop += r.top - box.top - box.height / 3; }
  }
  watchSections();
  if (!goTo(section)) scrollTo(0, tops.get(step) || 0);
}

/** On «On this page», the section being read. */
let watcher = null;
function watchSections() {
  if (watcher) watcher.disconnect();
  const links = $$('.on-page a');
  if (!links.length) return;
  const seen = new Set();
  watcher = new IntersectionObserver((list) => {
    list.forEach((e) => (e.isIntersecting ? seen.add(e.target.id) : seen.delete(e.target.id)));
    const first = links.find((a) => seen.has(a.dataset.to));
    if (first) links.forEach((a) => a.toggleAttribute('data-here', a === first));
  }, { rootMargin: '-80px 0px -40% 0px' });
  $$('.doc section[id]').forEach((s) => watcher.observe(s));
}

// ---------------------------------------------------------------- the search

const dialog = $('.search');
const box = $('.search input');
const hits = $('#hits');
let entries = null;
const hitRows = () => $$('a', hits);
function select(i) {
  hitRows().forEach((a, k) => a.setAttribute('aria-selected', String(k === i)));
  const a = hitRows()[i];
  if (a) { a.scrollIntoView({ block: 'nearest' }); box.setAttribute('aria-activedescendant', a.id); }
}
function showHits() {
  const q = box.value.trim();
  box.removeAttribute('aria-activedescendant');
  if (!entries) entries = self.BlueprintSearch.entriesOf(D, { ...DATA.labels, ...DATA.words });
  if (!q) { hits.innerHTML = `<p>${esc(w('searchHint'))}</p>`; return; }
  const found = self.BlueprintSearch.find(entries, q);
  const line = (h, i) => `<a id="hit${i}" role="option" aria-selected="false" href="${h.to}"><small>${esc(w(`hit_${h.kind}`))}</small><strong>${self.BlueprintSearch.highlight(h.title, q)}</strong>${h.text ? `<span>${self.BlueprintSearch.highlight(h.text, q)}</span>` : ''}</a>`;
  hits.innerHTML = found.total ? `${found.hits.map(line).join('')}${found.total > found.hits.length ? `<p>${esc(w('moreHits', { n: found.hits.length, total: found.total }))}</p>` : ''}` : `<p>${esc(w('noHits', { q }))}</p>`;
  select(0);
}
function openSearch() { if (!dialog.open) dialog.showModal(); box.select(); showHits(); }
box.addEventListener('input', showHits);
box.addEventListener('keydown', (e) => {
  const list = hitRows();
  const now = list.findIndex((a) => a.getAttribute('aria-selected') === 'true');
  if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && list.length) { e.preventDefault(); select((now + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length); }
  if (e.key === 'Enter' && list[now]) { e.preventDefault(); list[now].click(); }
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); dialog.close(); } // the browser would only empty the box; the page under it stays as it is
});

// ---------------------------------------------------------------- what the person does

function shutMenu() { document.body.classList.remove('menu-open'); $('.burger').setAttribute('aria-expanded', 'false'); }
function redraw() { const { page, parts } = place(); window.READY = drawContracts(view, [page, ...parts]); }
const go = (to) => { if (location.hash === to) redraw(); else location.hash = to; };

/** The sheet of the map goes away: with its button, Esc, or a second click on the same thing. */
function shutSheet() {
  Object.assign(map, { el: '', pair: '', step: 0, of: '' });
  const { page, parts } = place();
  if (page === 'contracts' && parts[0]) go(url('contracts')); else redraw();
}

function onMap(t) {
  const { group, el, pair, step, of, message } = t.dataset;
  const { page, parts } = place();
  map.isAuto = false;
  if (t.matches('[data-close]')) return shutSheet();
  if (t.matches('[data-groups]')) { map.open = map.open.size ? new Set() : new Set(GROUPS.map((g) => g.id)); return redraw(); }
  if (group) { if (ELEMENTS.length > MANY) map.open.clear(); map.open.add(group); return redraw(); }
  if (step) {
    if (map.step === Number(step)) return shutSheet();
    Object.assign(map, { step: Number(step), of, message, el: '', pair: '' });
    return redraw();
  }
  if (el) {
    if (map.el === el) return shutSheet();
    Object.assign(map, { el, pair: '', step: 0 });
    return page === 'contracts' && parts[0] ? go(url('contracts')) : redraw();
  }
  const found = pairs().find((p) => p.id === pair);
  if (!found) return undefined;
  if (map.pair === pair || (found.list.length === 1 && parts[0] === found.list[0].id)) return shutSheet();
  if (found.list.length === 1) { Object.assign(map, { el: '', pair: '', message: '' }); return go(url('contracts', found.list[0].id)); }
  Object.assign(map, { el: '', pair });
  return parts[0] ? go(url('contracts')) : redraw();
}
const ON_MAP = '[data-group],[data-el],[data-pair],[data-step],[data-close],[data-groups]';

document.addEventListener('click', (e) => {
  if (e.target === dialog) return dialog.close(); // on the dark around it
  if (e.button || e.ctrlKey || e.metaKey || e.shiftKey) return undefined;
  const t = e.target.closest(`a[href^="#"],[data-find],[data-close-search],[data-menu],${ON_MAP}`);
  if (!t) { if (!e.target.closest('.top')) shutMenu(); return undefined; }
  if (t.matches('[data-find]')) return openSearch();
  if (t.matches('[data-close-search]')) return dialog.close();
  if (t.matches('[data-menu]')) { const isOpen = document.body.classList.toggle('menu-open'); t.setAttribute('aria-expanded', String(isOpen)); return undefined; }
  if (t.matches(ON_MAP)) return onMap(t);
  if (dialog.open) dialog.close();
  if (t.matches('[data-skip]')) { e.preventDefault(); view.focus(); return undefined; }
  if (t.dataset.to) { e.preventDefault(); goTo(t.dataset.to); return undefined; }
  if (t.getAttribute('href') === location.hash) { e.preventDefault(); follow(); }
  return undefined;
});
document.addEventListener('change', (e) => { if (e.target.matches('[data-story]')) { map.step = 0; go(url('paths', e.target.value)); } });
// only what the person opens or shuts is kept: a row the page opens itself shuts again when its time is over
document.addEventListener('click', (e) => {
  const d = e.target.closest('summary') && e.target.closest('details');
  if (d && d.dataset.keep) store.set('open', { ...(store.get('open') || {}), [d.dataset.keep]: !d.open });
});
document.addEventListener('keydown', (e) => {
  const isWriting = /^(?:INPUT|SELECT|TEXTAREA)$/.test(document.activeElement.tagName);
  if ((e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey) && !e.altKey) || (e.key === '/' && !isWriting)) { e.preventDefault(); openSearch(); return; }
  if (e.key === 'Escape' && !dialog.open) { if (document.body.classList.contains('menu-open')) shutMenu(); else if ($('.bench.shown')) shutSheet(); }
  if ((e.key === 'Enter' || e.key === ' ') && e.target.closest && e.target.closest('.hit')) { e.preventDefault(); onMap(e.target.closest('.hit')); }
});
let later = 0;
addEventListener('resize', () => { clearTimeout(later); later = setTimeout(() => { if (isMap(place().page) && !isHeld()) redraw(); }, 150); });

// ---------------------------------------------------------------- staying up to date

/** The page again, with its place, what was open and the search. */
function reloadHere() {
  store.set('place', { at: location.hash, top: scrollY, q: dialog.open ? box.value : null, map: { open: [...map.open], el: map.el, pair: map.pair, step: map.step, of: map.of, message: map.message, story: map.story, isAuto: map.isAuto } });
  location.reload();
}
let isHeld = () => false; // a decision being written (edit.js): the page waits
function newStamp(stamp) {
  if (isHeld() || stamp === DATA.stamp.join() || store.get('tried') === stamp) return;
  store.set('tried', stamp);
  if (store.get('tried') !== stamp) return; // nothing is remembered here: reloading could go on forever
  reloadHere();
}
let looked = 0;
setInterval(() => {
  // served by this computer, a page out of sight says now and then that it is still open (reader/serve.js ends without)
  if (document.hidden && !(DATA.edit && Date.now() - looked > 60_000)) return;
  looked = Date.now();
  const img = new Image();
  img.onload = () => newStamp([img.naturalWidth, img.naturalHeight].join());
  img.src = `stamp.svg?${Date.now()}`;
}, 2000);

// ---------------------------------------------------------------- start

$('.brand').textContent = DATA.project;
$('.skip').textContent = w('skip');
$('.menu').setAttribute('aria-label', w('menu'));
$('.find').insertAdjacentHTML('afterbegin', ICON.find);
$('.find span').textContent = w('search');
$('.find').setAttribute('aria-label', w('search'));
$('.burger').innerHTML = ICON.menu;
$('.burger').setAttribute('aria-label', w('menu'));
$('.ask-box').insertAdjacentHTML('afterbegin', ICON.find);
$('.search .close').innerHTML = ICON.x;
$('.search .close').setAttribute('aria-label', w('close'));
box.placeholder = w('search');
box.setAttribute('aria-label', w('search'));
if (!/Win|Linux|Android/.test(navigator.platform)) $('.find kbd').textContent = '⌘ K';

const left = store.get('place');
store.set('place', null);
if (left && left.map) Object.assign(map, left.map, { open: new Set(left.map.open) });
addEventListener('hashchange', follow);
follow();
(document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve()).then(() => {
  if (!left || left.at !== location.hash) return;
  scrollTo(0, left.top);
  if (left.q !== null) { box.value = left.q; openSearch(); }
});
