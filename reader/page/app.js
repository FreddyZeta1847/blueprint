/*
 * The reader in the browser: draws the list of files, the sheet being read, the index of the page,
 * «Cited by», the search and the two generated pages, from the JSON in #data (reader/build.js).
 *
 * The address is `#<encoded path>`, or `#<encoded path>&l=<line>` from outside, so back, forward and bookmarks work. Every two seconds, while
 * the page is visible, it measures the image stamp.svg next to it and reloads when the page was made
 * again, keeping the place and the search; a stamp already tried never reloads twice.
 */
(function () {
  const md = window.BlueprintMarkdown;
  const { search, highlight } = window.BlueprintSearch;
  const { esc } = md;
  const DATA = JSON.parse(document.getElementById('data').textContent);
  const FILES = DATA.pages;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const slot = (n) => $(`[data-slot="${n}"]`);
  const w = (key, vars = {}) => (Object.hasOwn(DATA.words, key) ? DATA.words[key] : key).replace(/\{(\w+)\}/g, (hole, k) => (Object.hasOwn(vars, k) ? String(vars[k]) : hole));
  const icon = (d) => `<svg class="i" viewBox="0 0 16 16" aria-hidden="true"><path d="${d}"/></svg>`;
  const ICON = {
    file: icon('M3.5 1.5h6l3 3v10h-9z M9.5 1.5v3h3'), stages: icon('M1.5 3.5h7v3h-7z M4.5 9.5h10v3h-10z'),
    lock: md.LOCK, link: icon('M13.5 8h-11 M6.5 4l-4 4 4 4'),
  };
  const PATHS = FILES.map((f) => f.path);
  const hrefOf = (p) => `#${esc(encodeURIComponent(p))}`;
  const openAttr = (p, line) => `href="${hrefOf(p)}" data-open="${esc(p)}"${line ? ` data-line="${line}"` : ''}`;
  const day = (iso, options) => { const d = new Date(iso.length === 10 ? `${iso}T12:00` : iso); return isNaN(d) ? iso : d.toLocaleDateString(DATA.lang, options); };

  // what outlives a reload; in a private window the storage may refuse
  const store = {
    get(key) { try { return JSON.parse(sessionStorage.getItem(`blueprint:${location.pathname}:${key}`)); } catch { return null; } },
    set(key, value) { try { sessionStorage.setItem(`blueprint:${location.pathname}:${key}`, JSON.stringify(value)); } catch { /* only a convenience */ } },
  };

  // -------------------------------------------------------------- the generated pages

  function stageHtml(s) {
    const bar = s.segments.map((seg, i) => `<i class="${seg}" title="${esc(`${w(`ph_${s.phases[i]}`)}: ${w(`seg_${seg}`)}`)}"></i>`).join('');
    const done = s.topics.filter((t) => t.done).length;
    const facts = [s.type && w(`type_${s.type}`), w(`st_${s.status}`) + (s.phase ? `: ${w(`ph_${s.phase}`)}` : ''),
      s.topics.length ? w('topicsOf', { done, all: s.topics.length }) : '', s.deadline ? w('due', { d: day(s.deadline, { day: 'numeric', month: 'short' }) }) : ''];
    const topics = s.status === 'in_progress' && s.topics.length
      ? `<ul>${s.topics.map((t) => `<li><span aria-hidden="true">${t.done ? '✓' : '○'}</span> <span class="sr">${esc(t.done ? w('done') : w('todo'))}</span>${esc(t.name)}${t.postponed ? ` (${esc(w('st_postponed'))}: ${esc(t.postponed)})` : ''}</li>`).join('')}</ul>` : '';
    const head = `<div class="bar" aria-hidden="true">${bar}</div><h2>${s.plan ? `<a ${openAttr(s.plan)}>${esc(s.name)}</a>` : esc(s.name)}</h2><p>${esc(facts.filter(Boolean).join(', '))}</p>`;
    const body = topics + decisionsHtml(s.decisions || []);
    if (!body) return `<li class="${esc(s.status)}">${head}</li>`;
    // a drop-down: the stage at work starts open, the others shut; what the user opened or shut is kept
    const open = (store.get('stagesOpen') || {})[s.name] ?? s.status === 'in_progress';
    return `<li class="${esc(s.status)}"><details data-stage="${esc(s.name)}"${open ? ' open' : ''}><summary>${head}</summary>${body}</details></li>`;
  }
  /** 3.8.0, mockup A: topic → choices; a choice changed later shows the old one struck, «changed in». */
  function decisionsHtml(groups) {
    const item = (d, path) => {
      const was = d.before ? ` · ${esc(w('decBefore', { c: d.before }))}` : '';
      const now = d.choice ? `${d.before && d.changedIn ? `<del>${esc(d.before)}</del> ` : ''}${esc(d.choice)}` : d.changedIn ? `<del>${esc(d.title)}</del>` : esc(d.title);
      const marks = [d.hard ? `<span class="oneway">${ICON.lock}${esc(w('hard'))}</span>` : '', d.changedIn ? `<span class="was">${esc(w('decChangedIn', { s: d.changedIn }))}${d.titled ? was : ''}</span>` : '',
        d.from ? `<span class="from">${esc(w('decFrom', { s: d.from }))}${was}</span>` : ''].join('');
      if (d.titled) return `<li><a ${openAttr(path, d.line)}><span class="a">${esc(d.title)}</span>${marks}<span class="say">${esc(d.choice)}</span></a></li>`; // its own title and sentence
      return `<li><a ${openAttr(path, d.line)}>${d.choice ? `<span class="q">${esc(d.title)}</span>` : ''}<span class="a">${now}</span>${marks}</a></li>`;
    };
    const group = (g) => `<div class="dt">${ICON.file}<span>${esc(g.topic || w('decGeneral'))}</span><em>${esc((byPath(g.path) || {}).label || g.path)}</em></div><ul class="dl">${g.items.map((d) => item(d, g.path)).join('')}</ul>`;
    return groups.length ? `<div class="dec">${groups.map(group).join('')}</div>` : '';
  }
  function stagesHtml() {
    if (!DATA.stages.length) return `<h1>${esc(w('stages'))}</h1><p>${esc(w('stagesNone'))}</p>`;
    const done = DATA.stages.filter((s) => s.status === 'done').length;
    return `<h1>${esc(w('stages'))}</h1><p>${esc(w('stagesIntro', { done, all: DATA.stages.length }))}</p><ol class="stages">${DATA.stages.map(stageHtml).join('')}</ol>`;
  }
  function hardHtml() {
    if (!DATA.hard.length) return `<h1>${esc(w('hardPage'))}</h1><p>${esc(w('hardNone'))}</p>`;
    const row = (d) => `<li><a ${openAttr(d.path, d.line)}><strong>${esc(d.title)}</strong>${d.choice ? `<span>${esc(d.choice)}</span>` : ''}<em>${esc((byPath(d.path) || {}).label || d.path)}${d.date ? `, ${esc(day(d.date, { day: 'numeric', month: 'short', year: 'numeric' }))}` : ''}</em></a></li>`;
    return `<h1>${esc(w('hardPage'))}</h1><p>${esc(w('hardIntro'))}</p><ul class="ways">${DATA.hard.map(row).join('')}</ul>`;
  }

  const MADE = [
    { path: ':tappe', label: w('stages'), icon: 'stages', html: stagesHtml, count: '' },
    { path: ':vincoli', label: w('hardPage'), icon: 'lock', html: hardHtml, count: DATA.hard.length ? String(DATA.hard.length) : '' },
  ].map((p) => ({ ...p, group: w('gProject') }));
  const firstIsCard = FILES.length && FILES[0].path === 'context.md' ? 1 : 0;
  const PAGES = [...FILES.slice(0, firstIsCard), ...MADE, ...FILES.slice(firstIsCard)];
  const byPath = (p) => PAGES.find((f) => f.path === p);

  // -------------------------------------------------------------- drawing

  let current = null;
  // the work is ticked in the plain plan: a technical plan's boxes would look like work never done
  const boxesOf = (f) => { const t = f.technical ? '' : f.text || ''; return { done: (t.match(/^[ \t]*[-*+] \[[xX]\] /gm) || []).length, all: (t.match(/^[ \t]*[-*+] \[[ xX]\] /gm) || []).length }; };
  const GROUPS = [...new Set(PAGES.map((p) => p.group))];

  function treeRow(p) {
    const b = boxesOf(p);
    const count = b.all ? `${b.done}/${b.all}` : p.count || '';
    return `<li><a ${openAttr(p.path)}${current === p.path ? ' aria-current="page"' : ''}>${ICON[p.icon || 'file']}<span>${esc(p.label)}</span>${count ? `<b>${count}</b>` : ''}</a></li>`;
  }
  const treeHtml = () => GROUPS.map((g) => `<section><h3>${esc(g)}</h3><ul>${PAGES.filter((p) => p.group === g).map(treeRow).join('')}</ul></section>`).join('');

  function tocHtml(toc) {
    if (!toc.length) return '';
    return `<h3>${esc(w('onPage'))}</h3><ul>${toc.map((t) => `<li class="l${t.n}"><a ${openAttr(current)} data-at="${esc(t.id)}">${esc(t.text)}</a></li>`).join('')}</ul>`;
  }
  function backHtml(f) {
    if (f.html) return '';
    const from = (Object.hasOwn(DATA.back, f.path) ? DATA.back[f.path] : []).map(byPath).filter(Boolean);
    const rows = from.map((b) => `<li><a ${openAttr(b.path)}>${ICON.link}<span>${esc(b.label)}</span></a></li>`).join('');
    return `<h3>${esc(w('citedBy'))}</h3>${rows ? `<ul>${rows}</ul>` : `<p>${esc(w('citedByNone'))}</p>`}`;
  }
  function factsOf(f) {
    const b = boxesOf(f);
    const values = {
      path: f.html ? w('generated') : `blueprint/${f.path}`, boxes: b.all ? w('boxes', b) : w('boxesNone'),
      date: f.date ? day(f.date, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) : '',
    };
    for (const [k, v] of Object.entries(values)) $$(`[data-val="${k}"]`).forEach((e) => { e.innerHTML = esc(v).replace(/\//g, '/<wbr>'); });
    slot('facts').hidden = !!f.html;
  }

  function render(f) {
    if (f.html) return { html: f.html(), toc: [] };
    const hard = DATA.hard.filter((d) => d.path === f.path).map((d) => d.line);
    return md.render(f.text, { path: f.path, paths: PATHS, words: DATA.words, hard });
  }

  const missing = () => ({ path: '', label: w('noFile'), group: '', html: () => `<p>${esc(w(FILES.length ? 'noFile' : 'noFiles'))}</p>` });
  const home = () => byPath('context.md') || FILES[0] || (DATA.stages.length ? byPath(':tappe') : missing());

  function draw(f) {
    current = f.path;
    const r = render(f);
    slot('doc').innerHTML = r.html;
    slot('tree').innerHTML = treeHtml();
    slot('toc').innerHTML = tocHtml(r.toc);
    slot('back').innerHTML = backHtml(f);
    factsOf(f);
    document.title = `${f.label} · ${DATA.project}`;
    const here = $('[aria-current]', slot('tree'));
    if (here) here.scrollIntoView({ block: 'nearest' });
  }

  function menu(isOpen) {
    document.body.classList.toggle('nav-open', isOpen);
    $('.menu').setAttribute('aria-expanded', String(isOpen));
  }

  // -------------------------------------------------------------- going somewhere

  function flash(el) {
    if (!el) return;
    el.scrollIntoView({ block: 'start' });
    $$('.flash').forEach((e) => e.classList.remove('flash'));
    el.classList.add('flash');
    setTimeout(() => el.classList.remove('flash'), 1400);
  }
  /** The block that holds a line: the last one that starts at it or before. */
  function blockAt(line) {
    let best = null;
    for (const el of $$('[data-l]', slot('doc'))) if (Number(el.dataset.l) <= line && (!best || Number(el.dataset.l) >= Number(best.dataset.l))) best = el;
    return best;
  }
  function goTo({ line, id }) {
    if (line) flash(blockAt(Number(line)));
    else if (id) flash(md.titleAt($$('[id]', slot('doc')), id));
  }

  let pending = null; // where to go inside the page the address is about to show
  function show(path, to = {}) {
    menu(false);
    if (path === current) return goTo(to);
    pending = to;
    location.hash = encodeURIComponent(path);
  }
  function placeInAddress() {
    const [path, line] = location.hash.slice(1).split('&l=');
    try { return { path: decodeURIComponent(path), line }; } catch { return { path: '' }; }
  }
  const places = new Map(); // where each page was left
  function follow() {
    const { path: wanted, line } = placeInAddress();
    if (current !== null) places.set(current, slot('scroll').scrollTop);
    const f = wanted ? byPath(wanted) || missing() : home();
    draw(f);
    const to = pending || (line && { line });
    pending = null;
    slot('scroll').scrollTop = to ? 0 : places.get(f.path) || 0;
    if (to) goTo(to);
  }

  // -------------------------------------------------------------- the search

  const q = slot('q');
  const box = slot('hits');
  const rows = () => $$('a', box);
  function closeHits() { box.hidden = true; q.setAttribute('aria-expanded', 'false'); q.removeAttribute('aria-activedescendant'); }
  function select(i) {
    rows().forEach((a, k) => { a.classList.toggle('sel', k === i); a.setAttribute('aria-selected', String(k === i)); });
    const a = rows()[i];
    if (a) { a.scrollIntoView({ block: 'nearest' }); q.setAttribute('aria-activedescendant', a.id); }
  }
  function placeHits() {
    const at = q.closest('.find').getBoundingClientRect();
    const beside = innerWidth > 760; // on a phone the style gives it the whole width
    box.style.left = beside ? `${at.left}px` : '';
    box.style.width = beside ? `${at.width}px` : '';
  }
  function showHits() {
    const asked = q.value.trim();
    if (!asked) return closeHits();
    const { hits, total } = search(FILES, asked);
    placeHits();
    box.hidden = false;
    q.setAttribute('aria-expanded', 'true');
    const row = (h, i) => `<a id="hit${i}" role="option" aria-selected="false" ${openAttr(h.path, h.line)}><strong>${esc(byPath(h.path).label)}${h.heading ? ` <i>${esc(h.heading)}</i>` : ''}</strong><span>${highlight(h.text, asked)}</span></a>`;
    box.innerHTML = hits.map(row).join('') + (total > hits.length ? `<p>${esc(w('moreHits', { n: hits.length, total }))}</p>` : '') || `<p>${esc(w('noHits', { q: asked }))}</p>`;
    select(0);
  }

  // -------------------------------------------------------------- what the person does

  document.addEventListener('click', (e) => {
    if (e.button || e.ctrlKey || e.metaKey || e.shiftKey) return;
    const a = e.target.closest('[data-open],[data-nav]');
    if (!a) { if (!e.target.closest('[data-slot="hits"],.find')) closeHits(); return; }
    e.preventDefault();
    if (a.dataset.nav !== undefined) return menu(!document.body.classList.contains('nav-open'));
    closeHits();
    q.blur();
    show(a.dataset.open, { line: a.dataset.line, id: a.dataset.at });
  });
  q.addEventListener('input', showHits);
  q.addEventListener('focus', showHits);
  window.addEventListener('resize', placeHits);
  document.addEventListener('focusin', (e) => { if (!e.target.closest('[data-slot="hits"],.find')) closeHits(); });

  function inSearch(e) {
    const list = rows();
    const at = list.findIndex((a) => a.classList.contains('sel'));
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      if (list.length) select((at + (e.key === 'ArrowDown' ? 1 : list.length - 1)) % list.length);
    } else if (e.key === 'Enter' && list[at]) { e.preventDefault(); list[at].click(); }
  }
  document.addEventListener('keydown', (e) => {
    const wantsSearch = (e.key.toLowerCase() === 'k' && (e.ctrlKey || e.metaKey) && !e.altKey) || (e.key === '/' && document.activeElement !== q);
    if (wantsSearch) { e.preventDefault(); q.focus(); q.select(); } else if (e.key === 'Escape') { closeHits(); menu(false); q.blur(); } else if (document.activeElement === q && !box.hidden) inSearch(e);
  });

  // -------------------------------------------------------------- staying up to date

  const sizeOf = (img) => [img.naturalWidth, img.naturalHeight].join();
  function newStamp(stamp) {
    if (stamp === DATA.stamp.join() || store.get('tried') === stamp) return;
    store.set('tried', stamp);
    if (store.get('tried') !== stamp) return; // nothing is remembered here: reloading could go on forever
    store.set('place', { path: current, top: slot('scroll').scrollTop, q: q.value, focus: document.activeElement === q });
    location.reload();
  }
  setInterval(() => {
    if (document.hidden) return;
    const img = new Image();
    img.onload = () => newStamp(sizeOf(img));
    img.src = `stamp.svg?${Date.now()}`;
  }, 2000);

  function restore() {
    const place = store.get('place');
    store.set('place', null);
    if (!place || place.path !== current) return;
    slot('scroll').scrollTop = place.top;
    q.value = place.q;
    if (place.focus) q.focus();
  }

  // -------------------------------------------------------------- start

  $$('[data-icon]').forEach((e) => e.insertAdjacentHTML('afterbegin', ICON[e.dataset.icon]));
  $$('[data-w]').forEach((e) => { e.textContent = w(e.dataset.w); });
  $$('[data-w-label]').forEach((e) => { e.setAttribute('aria-label', w(e.dataset.wLabel)); });
  q.placeholder = w('search');
  $$('[data-val="project"]').forEach((e) => { e.textContent = DATA.project; });
  window.addEventListener('hashchange', follow);
  document.addEventListener('toggle', (e) => { // a stage opened or shut on «Le tappe» stays so after a reload
    const name = e.target.dataset && e.target.dataset.stage;
    if (name !== undefined) store.set('stagesOpen', { ...(store.get('stagesOpen') || {}), [name]: e.target.open });
  }, true);
  follow();
  const ready = document.fonts && document.fonts.ready ? document.fonts.ready : Promise.resolve();
  ready.then(restore);
})();
