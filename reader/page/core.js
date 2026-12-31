/*
 * What every page of the reader uses: the project's data (the JSON in #data, made by
 * reader/build.js), its words, the addresses, the marks and the small pieces of HTML. The scripts of
 * this folder are joined in one by the build and share these names; nothing here touches the page.
 *
 * An address is `#/<page>/<id>/<section>`: back, forward and bookmarks work.
 */
const MD = self.BlueprintMarkdown;
const { esc } = MD;
const DATA = JSON.parse(document.getElementById('data').textContent);
const D = DATA.data;
const STAGES = (D.plan && D.plan.stages) || [];
const DECISIONS = D.decisions.decisions;
const AREAS = D.decisions.areas;
const { elements: ELEMENTS } = D.architecture;
const GROUPS = [...D.architecture.groups];
const { contracts: CONTRACTS, paths: PATHS } = D.contracts;

// ---------------------------------------------------------------- words

const fill = (text, vars) => text.replace(/\{(\w+)\}/g, (hole, k) => (Object.hasOwn(vars, k) ? String(vars[k]) : hole));
const w = (key, vars = {}) => fill(Object.hasOwn(DATA.words, key) ? DATA.words[key] : key, vars);
/** «1 passo», «3 passi»: the two forms are written `passo|passi`. */
const many = (n, key) => { const [one, more] = w(key).split('|'); return `${n} ${n === 1 ? one : more}`; };
/** The name of a field, or of one of its values, from store/labels.js. */
const L = (key) => { const s = Object.hasOwn(DATA.labels, key) ? DATA.labels[key] : String(key).replace(/[_-]+/g, ' '); return s.charAt(0).toUpperCase() + s.slice(1); };
const low = (s) => (/^\p{Lu}{2}|^Claude/u.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));

/** A date as people read it; what is no date gives nothing, so the answer needs no escaping. */
function day(iso, options = { day: 'numeric', month: 'short', year: 'numeric' }) {
  if (!iso) return '';
  const d = new Date(iso.length === 10 ? `${iso}T12:00` : iso);
  return isNaN(d) ? '' : d.toLocaleDateString(DATA.lang, options);
}

// ---------------------------------------------------------------- finding things

const by = (list, id) => list.find((x) => x.id === id);
// an element whose group is not there still has its place, on the map too
const loose = ELEMENTS.filter((e) => !by(GROUPS, e.group));
if (loose.length) { GROUPS.push({ id: '?', name: w('noGroup') }); loose.forEach((e) => { e.group = '?'; }); }
const PLACES = { behaviour: AREAS, architecture: ELEMENTS, contract: CONTRACTS };
const PAGE_OF = { behaviour: 'decisions', architecture: 'architecture', contract: 'contracts' };
const nameOf = (x) => (x ? x.title || x.name || x.id : '');
const placeOf = (d) => by(PLACES[d.type] || [], d.about);
const about = (type, id) => DECISIONS.filter((d) => d.type === type && d.about === id);
/** An id written with no kind (`affects`) may be an area, an element or a contract. */
const anyPlace = (id) => { const type = Object.keys(PLACES).find((k) => by(PLACES[k], id)); return type && { type, item: by(PLACES[type], id) }; };
const stageMore = (id) => D.stages[id] || {};
const planOf = (id) => D.plans[id];
/** The topic at work: in a discussion the one that has a phase, which may not be the first left. */
function topicNow(s) {
  const left = (stageMore(s.id).topics || []).filter((t) => !t.done && !t.postponed);
  return (s.type === 'discussion' && left.find((t) => t.phase)) || left[0];
}
const stepsOf = (letters) => letters.flatMap((l) => (l.tasks || []).flatMap((t) => t.steps || []));

// ---------------------------------------------------------------- addresses

const url = (...parts) => `#/${parts.filter((p) => p !== undefined && p !== '').map(encodeURIComponent).join('/')}`;
const link = (href, html, cls = '') => `<a href="${href}"${cls ? ` class="${cls}"` : ''}>${html}</a>`;
const stageLink = (id) => { const s = by(STAGES, id); return s ? link(url('stages', id), esc(s.name)) : esc(id || ''); };
const decisionLink = (id) => { const d = by(DECISIONS, id); return d ? link(url('decision', id), esc(d.title || d.id)) : esc(id); };
const placeUrl = (type, id) => (type === 'behaviour' ? url('decisions', type, id) : url(PAGE_OF[type], id));
const placeLink = (type, id) => { const x = by(PLACES[type] || [], id); return x ? link(placeUrl(type, id), esc(nameOf(x))) : esc(id || ''); };
/** An address of the web is opened in its own tab; anything else is only text. */
const outLink = (to, text = to) => (/^https?:\/\//.test(to) ? `<a href="${esc(to)}" target="_blank" rel="noopener noreferrer">${esc(text)}${ICON.out}</a>` : `<code>${esc(to)}</code>`);

// ---------------------------------------------------------------- small pieces

const svg = (d, cls = 'i') => `<svg class="${cls}" viewBox="0 0 16 16" aria-hidden="true"><path d="${d}"/></svg>`;
const ICON = {
  x: svg('M3.5 3.5l9 9M12.5 3.5l-9 9'), back: svg('M13.5 8h-11M6.5 4l-4 4 4 4'), find: svg('M7 2.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9zM10.5 10.5L14 14'),
  menu: svg('M2 4h12M2 8h12M2 12h12'), chev: svg('M6 3.5L10.5 8 6 12.5', 'i chev'), out: svg('M9.5 2.5h4v4M13.5 2.5L7 9M11.5 9.5v4h-9v-9h4', 'i out'),
  pen: svg('M10.8 2.8l2.4 2.4L6 12.4l-3.2.8.8-3.2zM9.2 4.4l2.4 2.4'), plus: svg('M8 3v10M3 8h10'),
  lock: svg('M3.5 7.5h9v6h-9zM5.5 7.5v-2.5a2.5 2.5 0 0 1 5 0v2.5'), star: svg('M8 2l1.8 3.9 4.2.5-3.1 2.9.8 4.2L8 11.4l-3.7 2.1.8-4.2L2 6.4l4.2-.5z'),
};
const MARKS = {
  done: '<circle cx="9" cy="9" r="7"/><path d="M5.8 9.2l2.2 2.2 4.2-4.6"/>', now: '<circle cx="9" cy="9" r="7" class="full"/><circle cx="9" cy="9" r="2.4" class="hole"/>',
  todo: '<circle cx="9" cy="9" r="7"/>', fail: '<circle cx="9" cy="9" r="7"/><path d="M6.5 6.5l5 5M11.5 6.5l-5 5"/>',
  skipped: '<circle cx="9" cy="9" r="7" class="dash"/><path d="M6 9h6"/>', wait: '<circle cx="9" cy="9" r="7" class="dash"/>',
};
/** A round mark, with its word for who listens instead of looking. */
const mark = (state, word = w(`mark_${state}`)) => `<svg class="mark ${state}" viewBox="0 0 18 18" role="img" aria-label="${esc(word)}">${MARKS[state]}</svg>`;

const ctx = { path: '', paths: [], words: DATA.words, hard: [] };
/** Free text of the data: Markdown, never HTML. */
const text = (t) => (t ? `<div class="text">${MD.render(String(t), ctx).html}</div>` : '');
/** One line, or a short text inside another: no paragraph around it. */
const inline = (t) => { const m = /^<p[^>]*>([^]*)<\/p>\s*$/.exec(MD.render(String(t || ''), ctx).html.trim()); return m && !/<\/?p[\s>]/.test(m[1]) ? m[1] : text(t); };
const upper = (t) => { const s = String(t || ''); return s.charAt(0).toUpperCase() + s.slice(1); };

const row = (label, html) => (html ? `<div><dt>${esc(label)}</dt><dd>${html}</dd></div>` : '');
/** Label on the left, words on the right; an empty value has no row. */
const rows = (list, cls = '') => { const body = list.map(([label, html]) => row(label, html)).join(''); return body ? `<dl class="rows${cls ? ` ${cls}` : ''}">${body}</dl>` : ''; };
const bullets = (list, one = inline) => (list && list.length ? `<ul class="dots">${list.map((x) => `<li>${one(x)}</li>`).join('')}</ul>` : '');
const numbers = (list, one = inline) => (list && list.length ? `<ol class="nums">${list.map((x) => `<li>${one(x)}</li>`).join('')}</ol>` : '');
const notesHtml = (list) => (list && list.length ? `<ul class="notes">${list.map((n) => `<li>${n.title ? `<strong>${esc(n.title)}</strong>` : ''}${text(n.text)}${n.by || n.date ? `<small>${esc([n.by, day(n.date)].filter(Boolean).join(', '))}</small>` : ''}</li>`).join('')}</ul>` : '');
const linksOf = (list) => (list && list.length ? `<ul class="dots">${list.map((x) => `<li>${esc(x.label)}: ${outLink(x.to)}</li>`).join('')}</ul>` : '');
const comma = (list) => list.filter(Boolean).join(', ');

/** A row that opens on itself: a second click shuts it. What the person did is kept (`keep`). */
const fold = (keep, head, body, { open = false, cls = '', id = '' } = {}) => `<details class="fold${cls ? ` ${cls}` : ''}" data-keep="${esc(keep)}"${id ? ` id="${esc(id)}"` : ''}${open ? ' open' : ''}><summary>${head}${ICON.chev}</summary><div class="inside">${body}</div></details>`;
const section = (id, title, body, aside = '') => (body ? { id, title, html: `<section id="${id}"><h2>${esc(title)}${aside ? `<small>${aside}</small>` : ''}</h2>${body}</section>` } : null);
const empty = (key) => `<p class="empty">${esc(w(key))}</p>`;
