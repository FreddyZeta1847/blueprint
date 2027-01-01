/*
 * The contracts page: the map of who talks to whom, a story step by step, and the contract itself
 * on the side as commented JSON. The map is laid out by ELK (vendor/elk.bundled.js), trying a fixed
 * number of layouts and keeping the most readable one; the page never scrolls sideways.
 * With many elements the groups start shut; on a narrow window the story becomes a list.
 */
const READABLE = 12; // px: under this the words leave the arrows
const MANY = 25; // more elements than this and the groups start shut
const NARROW = 80; // px: a column of the story narrower than this and it becomes a list

const map = { open: new Set(ELEMENTS.length > MANY ? [] : GROUPS.map((g) => g.id)), isAuto: true, pair: '', el: '', step: 0, of: '', message: '', story: '', last: '', turn: 0, laid: new Map() };
const elk = CONTRACTS.length ? new ELK() : null;

// ---------------------------------------------------------------- what is decided

const HOLES = (m) => [m.when, m.channel, m.format, (m.fields || []).length || m.shape].filter((x) => !x).length;
function contractState(c) {
  const holes = (c.messages || []).map(HOLES);
  if (!holes.length || holes.every((n) => n >= 3)) return 'none';
  return holes.every((n) => n === 0) ? 'full' : 'part';
}
const mix = (states) => (states.every((s) => s === 'full') ? 'full' : states.every((s) => s === 'none') ? 'none' : 'part');
const miss = (key = 'toDecide') => `<span class="miss">${esc(w(key))}</span>`;

// ---------------------------------------------------------------- the drawing of the map

const wide = (s, k) => String(s).length * k + 8;
const cutTo = (s, n) => (s.length > n ? `${s.slice(0, n - 1).trimEnd()}…` : s);
const at = (x, y, s, cls, anchor = 'start') => `<text x="${x}" y="${y}" class="${cls}" text-anchor="${anchor}">${esc(s)}</text>`;
const arrow = (id, size, color) => `<marker id="m-${id}" viewBox="0 0 10 10" refX="8.5" refY="5" markerWidth="${size}" markerHeight="${size}" markerUnits="userSpaceOnUse" orient="auto"><path d="M0 0L10 5L0 10z" fill="${color}"/></marker>`;
const ARROWS = `<defs>${arrow('full', 11, '#f4f8ff')}${arrow('part', 11, '#f4f8ff')}${arrow('none', 11, '#ffd479')}${arrow('on', 17, '#fff')}</defs>`;
/** Something of the drawing that can be clicked, also from the keyboard. */
const hit = (attrs, label, body, cls = '') => `<g class="hit${cls}" tabindex="0" role="button" aria-label="${esc(label)}" ${attrs}>${body}</g>`;

const boxOf = (id) => { const g = (by(ELEMENTS, id) || {}).group; return map.open.has(g) ? id : `g:${g}`; };
const smallOf = (e) => (e.to_choose ? L('to_choose') : cutTo(MD.plain(e.made_with || '').split(/[,;:(]/)[0].trim(), 32));

/** The arrows between what is on the map: more contracts the same way are one arrow. */
function pairs() {
  const found = new Map();
  for (const c of CONTRACTS) {
    if (!by(ELEMENTS, c.from) || !by(ELEMENTS, c.to)) continue;
    const [a, b] = [boxOf(c.from), boxOf(c.to)];
    if (a !== b) found.set(`${a}>${b}`, [...(found.get(`${a}>${b}`) || []), c]);
  }
  return [...found].map(([id, list]) => ({ id, a: id.split('>')[0], b: id.split('>')[1], list, state: mix(list.map(contractState)), label: list.length > 1 ? many(list.length, 'nContracts') : cutTo(list[0].title, 34) }));
}

function graphOf(edges, hasWords, [direction, layering, inOrder]) {
  const node = (e) => ({ id: e.id, width: Math.max(128, wide(e.name, 7.6) + 16, wide(smallOf(e), 5.9) + 16), height: smallOf(e) ? 66 : 50 });
  const children = GROUPS.flatMap((g) => {
    const own = ELEMENTS.filter((e) => e.group === g.id);
    if (map.open.has(g.id)) return own.map(node);
    return own.length ? [{ id: `g:${g.id}`, width: Math.max(172, wide(g.name, 8.4) + 20), height: 60 }] : [];
  });
  return {
    id: 'root', children,
    edges: edges.map((e) => ({ id: e.id, sources: [e.a], targets: [e.b], labels: hasWords ? [{ text: e.label, width: wide(e.label, 6.7), height: 18 }] : [] })),
    layoutOptions: {
      'elk.algorithm': 'layered', 'elk.direction': direction, 'elk.edgeRouting': 'ORTHOGONAL', 'elk.layered.layering.strategy': layering, 'elk.layered.layering.coffmanGraham.layerBound': '4',
      'elk.spacing.nodeNode': '24', 'elk.layered.spacing.nodeNodeBetweenLayers': '36', 'elk.spacing.edgeNode': '14', 'elk.spacing.edgeEdge': '12',
      'elk.layered.spacing.edgeNodeBetweenLayers': '14', 'elk.layered.spacing.edgeEdgeBetweenLayers': '10', 'elk.layered.compaction.postCompaction.strategy': 'EDGE_LENGTH',
      ...(inOrder && { 'elk.layered.considerModelOrder.strategy': 'NODES_AND_EDGES' }),
    },
  };
}
const TRIES = [true, false].flatMap((inOrder) => ['DOWN', 'RIGHT'].flatMap((d) => ['NETWORK_SIMPLEX', 'LONGEST_PATH', 'COFFMAN_GRAHAM'].map((l) => [d, l, inOrder])));

/** How much the drawing is enlarged: all of it in the window when the words stay readable, else as wide as the window. */
function scaleOf(r, room) {
  const a = room.w / (r.width + 12);
  const b = room.h / (r.height + 12);
  const k = Math.min(1, a, b);
  return 15 * k >= READABLE ? k : Math.min(1, a, 2.2 * b);
}
const pointsOf = (e) => { const s = e.sections[0]; return [s.startPoint, ...(s.bendPoints || []), s.endPoint].map((p) => [p.x, p.y]); };
const lengthOf = (r) => r.edges.reduce((sum, e) => sum + pointsOf(e).slice(1).reduce((n, p, i) => n + Math.abs(p[0] - pointsOf(e)[i][0]) + Math.abs(p[1] - pointsOf(e)[i][1]), 0), 0);

/** The best of a fixed number of layouts: the biggest words, then the shortest arrows. */
async function layout(edges, hasWords, room) {
  const key = [[...map.open].sort(), hasWords, Math.round(room.w), Math.round(room.h)].join('|');
  if (map.laid.has(key)) return map.laid.get(key);
  let best = null;
  for (const how of TRIES.slice(0, edges.length > 35 ? 6 : TRIES.length)) {
    try {
      const r = await elk.layout(graphOf(edges, hasWords, how));
      const k = scaleOf(r, room);
      r.vote = k - lengthOf(r) / 60000 - 0.12 * Math.max(0, (r.height * k) / room.h - 1);
      if (!best || r.vote > best.vote) best = r;
    } catch { /* one way of laying it out does not work here: the others do */ }
  }
  map.laid.set(key, best);
  return best;
}

function boxHtml(c, near) {
  const { x, y, width, height } = c;
  const cls = near && !near.has(c.id) ? ' dim' : '';
  if (c.id.startsWith('g:')) {
    const g = by(GROUPS, c.id.slice(2));
    const n = ELEMENTS.filter((e) => e.group === g.id).length;
    return hit(`data-group="${esc(g.id)}"`, w('openGroup', { g: g.name }), `<rect x="${x + 5}" y="${y + 5}" width="${width}" height="${height}" class="pile"/><rect x="${x}" y="${y}" width="${width}" height="${height}" class="box"/>${at(x + 13, y + 26, g.name, 'bn')}${at(x + 13, y + 46, many(n, 'nElements'), 'bs')}`, cls);
  }
  const e = by(ELEMENTS, c.id);
  return hit(`data-el="${esc(e.id)}"`, e.name, `<rect x="${x}" y="${y}" width="${width}" height="${height}" class="box${e.to_choose ? ' free' : ''}${map.el === e.id ? ' on' : ''}"/>${at(x + 12, y + 17, nameOf(by(GROUPS, e.group)), 'bg')}${at(x + 12, y + 37, e.name, 'bn')}${smallOf(e) ? at(x + 12, y + 55, smallOf(e), 'bs') : ''}`, cls);
}

/** Where the words of an arrow go when the layout did not keep room for them: on its longest piece. */
function middleOf(points) {
  let best = [0, 0, 0];
  points.slice(1).forEach((p, i) => { const q = points[i]; const n = Math.abs(p[0] - q[0]) + Math.abs(p[1] - q[1]); if (n > best[2]) best = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2 + 5, n]; });
  return best;
}

function pairHtml(e, pair, hasWords, selected) {
  const isOn = pair.id === map.pair || pair.list.some((c) => c.id === selected);
  const isMine = map.el && (pair.a === map.el || pair.b === map.el);
  const cls = map.el && !isMine ? ' dim' : '';
  const points = pointsOf(e);
  const d = `M${points.map((p) => p.map((v) => v.toFixed(1)).join(' ')).join('L')}`;
  const [x, y] = e.labels && e.labels[0] ? [e.labels[0].x + e.labels[0].width / 2, e.labels[0].y + 14] : middleOf(points);
  const words = hasWords || isOn || isMine ? at(x, y, pair.label, `lb ${isOn ? 'on' : pair.state}`, 'middle') : '';
  return hit(`data-pair="${esc(pair.id)}"`, pair.label, `<path d="${d}" class="grab"/><path d="${d}" class="ar ${pair.state}${isOn ? ' on' : ''}" marker-end="url(#m-${isOn ? 'on' : pair.state})"/>${words}`, cls);
}

async function drawMap(room, selected) {
  const edges = pairs();
  let hasWords = true;
  let r = await layout(edges, true, room);
  if (r && 15 * scaleOf(r, room) < READABLE) { hasWords = false; r = await layout(edges, false, room); }
  if (!r) return `<p class="empty">${esc(w('noDrawing'))}</p>`;
  // just opened and still too small to read: start from the groups shut
  if (map.isAuto && map.open.size && 15 * scaleOf(r, room) < READABLE - 1) { map.open.clear(); return drawMap(room, selected); }
  const near = map.el ? new Set([map.el, ...edges.filter((e) => e.a === map.el || e.b === map.el).flatMap((e) => [e.a, e.b])]) : null;
  const k = scaleOf(r, room);
  const [W, H] = [r.width + 12, r.height + 12];
  const pairOf = Object.fromEntries(edges.map((e) => [e.id, e]));
  return `<svg viewBox="-4 -4 ${W} ${H}" width="${W * k}" height="${H * k}" role="group" aria-label="${esc(w('mapLabel'))}">${ARROWS}${r.children.map((c) => boxHtml(c, near)).join('')}${r.edges.map((e) => pairHtml(e, pairOf[e.id], hasWords, selected)).join('')}</svg>`;
}

// ---------------------------------------------------------------- the story, step by step

const sideOf = (c) => ({ from: by(ELEMENTS, c.from), to: by(ELEMENTS, c.to) });
const flat = (steps) => steps.flatMap((s) => (s.kind === 'repeat' ? flat(s.steps || []) : [s]));
/** The columns written in the story, and any element a step names that is not among them. */
const columnsOf = (p) => [...new Set([...(p.columns || []), ...flat(p.steps || []).flatMap((s) => (s.kind === 'message' ? [(by(CONTRACTS, s.contract) || {}).from, (by(CONTRACTS, s.contract) || {}).to] : [s.at]))])].filter((id) => by(ELEMENTS, id));
const repeatWords = (s) => [w('repeat'), [s.times, s.words].filter(Boolean).join(', ')].filter(Boolean).join(': ');
/** A text in lines of at most n letters, broken between words: nothing is cut. */
function linesOf(s, n) {
  const out = [''];
  for (const word of s.split(/\s+/).flatMap((x) => x.match(new RegExp(`.{1,${Math.max(8, n)}}`, 'gu')) || [])) {
    const line = out[out.length - 1];
    if (line && line.length + word.length + 1 > n) out.push(word); else out[out.length - 1] = line ? `${line} ${word}` : word;
  }
  return out;
}

function drawPath(p, room) {
  const columns = columnsOf(p);
  const cw = room.w / Math.max(1, columns.length);
  if (cw < NARROW) return pathList(p);
  const X = (id) => cw / 2 + columns.indexOf(id) * cw;
  let y = 6; let n = 0; let out = ''; let loops = '';
  const gate = (s) => {
    const [words, small] = [MD.plain(s.words || ''), MD.plain(s.if_fails || '')];
    const width = Math.min(room.w - 16, Math.max(220, wide(words, 7.4) + 24, wide(small, 6.4) + 24));
    const x = Math.max(4, Math.min((s.at ? X(s.at) : room.w / 2) - width / 2, room.w - width - 12));
    const [big, under] = [linesOf(words, Math.floor((width - 24) / 7.4)), small ? linesOf(small, Math.floor((width - 24) / 6.4)) : []];
    const height = 16 + 18 * big.length + 16 * under.length;
    const isEnd = s.kind === 'end' ? ' end' : '';
    out += `<rect x="${x}" y="${y + 6}" width="${width}" height="${height}" class="gate${isEnd}"/>${big.map((l, i) => at(x + 12, y + 28 + 18 * i, l, `gt${isEnd}`)).join('')}${under.map((l, i) => at(x + 12, y + 29 + 18 * big.length + 16 * i, l, `gs${isEnd}`)).join('')}`;
    y += height + 16;
  };
  const message = (s) => {
    const c = by(CONTRACTS, s.contract);
    if (!c) return;
    n += 1;
    const [a, b] = [X(c.from), X(c.to)];
    const dir = b > a ? 1 : -1;
    const state = contractState(c);
    const isOn = map.step === n;
    const words = MD.plain(s.words || s.message || c.title);
    const side = (dir > 0 ? room.w - a : a) - 16;
    const isTight = wide(words, 6.9) > side; // no room on its side: from the other edge
    const lines = linesOf(`${n}  ${words}`.replace('  ', '\u00a0 '), Math.floor((isTight ? room.w - 20 : side) / 6.9));
    y += 12 + 18 * lines.length;
    const d = `M${a + dir * 3} ${y}H${b - dir * 3}`;
    out += hit(`data-step="${n}" data-of="${esc(c.id)}" data-message="${esc(s.message || '')}"`, words, `<path d="${d}" class="grab"/><path d="${d}" class="ar ${state}${isOn ? ' on' : ''}" marker-end="url(#m-${isOn ? 'on' : state})"/>${lines.map((l, i) => at(isTight ? (dir > 0 ? room.w - 6 : 6) : a + dir * 12, y - 8 - 18 * (lines.length - 1 - i), l, `lb ${isOn ? 'on' : state}`, (dir > 0) === !isTight ? 'start' : 'end')).join('')}`);
    y += 12;
  };
  const step = (s) => {
    if (s.kind === 'message') return message(s);
    if (s.kind !== 'repeat') return gate(s);
    const xs = flat(s.steps || []).flatMap((q) => (q.kind === 'message' ? [(by(CONTRACTS, q.contract) || {}).from, (by(CONTRACTS, q.contract) || {}).to] : [q.at])).filter((id) => columns.includes(id)).map(X);
    if (!xs.length) return (s.steps || []).forEach(step); // nothing it names is there: no frame to draw
    const [x0, x1] = [Math.min(...xs) - cw / 2 + 5, Math.max(...xs) + cw / 2 - 5];
    const title = MD.plain(repeatWords(s));
    const lines = linesOf(title, Math.floor((x1 - x0 - 24) / 7.2));
    const top = y + 4;
    y += 24 + 18 * lines.length;
    (s.steps || []).forEach(step);
    loops += `<rect x="${x0}" y="${top}" width="${x1 - x0}" height="${y - top}" class="loop"/><rect x="${x0}" y="${top}" width="${Math.min(x1 - x0, wide(title, 7.2) + 20)}" height="${10 + 18 * lines.length}" class="lt"/>${lines.map((l, i) => at(x0 + 12, top + 19 + 18 * i, l, 'ln')).join('')}`;
    y += 12;
    return undefined;
  };
  (p.steps || []).forEach(step);
  y += 16;
  const bands = columns.map((id, i) => `${i % 2 ? '' : `<rect x="${i * cw}" y="0" width="${cw}" height="${y}" class="band"/>`}<line x1="${X(id)}" y1="0" x2="${X(id)}" y2="${y}" class="life"/>`).join('');
  // a long name of one word gets smaller letters before it is broken
  const longest = Math.max(...columns.flatMap((id) => by(ELEMENTS, id).name.split(/\s+/)).map((x) => x.length));
  const size = Math.max(12, Math.min(17, Math.floor((cw - 20) / longest / 0.47)));
  return `<div class="heads" style="font-size:${size}px">${columns.map((id) => `<div style="width:${cw}px"><b>${esc(by(ELEMENTS, id).name)}</b></div>`).join('')}</div><svg viewBox="0 0 ${room.w} ${y}" width="${room.w}" height="${y}">${ARROWS}${bands}${loops}${out}</svg>`;
}

/** The same story as a list, where the columns would be too narrow. */
function pathList(p) {
  let n = 0;
  const one = (s) => {
    if (s.kind === 'repeat') return `<li class="again"><b>${inline(repeatWords(s))}</b><ol>${(s.steps || []).map(one).join('')}</ol></li>`;
    if (s.kind !== 'message') return `<li class="${s.kind === 'end' ? 'fin' : 'stop'}"><b>${inline(s.words)}</b>${s.if_fails ? `<small>${inline(s.if_fails)}</small>` : ''}</li>`;
    const c = by(CONTRACTS, s.contract);
    if (!c) return '';
    n += 1;
    return `<li class="${contractState(c)}${map.step === n ? ' on' : ''}"><button type="button" data-step="${n}" data-of="${esc(c.id)}" data-message="${esc(s.message || '')}"><small>${n} · ${esc(nameOf(sideOf(c).from))} → ${esc(nameOf(sideOf(c).to))}</small>${esc(MD.plain(s.words || s.message || c.title))}</button></li>`;
  };
  return `<ol class="steplist">${(p.steps || []).map(one).join('')}</ol>`;
}

// ---------------------------------------------------------------- the sheet on the side

/** A believable value: what is written as JSON stays as it is, a text gets its quotes. */
function valueHtml(v) {
  if (v === undefined || v === null || v === '') return miss();
  if (typeof v !== 'string') return `<i>${esc(JSON.stringify(v))}</i>`;
  return `<i>${esc(/^\s*[[{"]/.test(v) ? v : JSON.stringify(v))}</i>`;
}
function fieldsHtml(m) {
  if (!(m.fields || []).length) return m.shape ? '' : `<div class="json"><div>${miss('fieldsToDecide')}</div></div>`;
  const isJson = /json/i.test(m.format || '');
  const last = m.fields.length - 1;
  const one = (f, i) => `<div><code class="in"><em>${isJson ? `"${esc(f.name)}"` : esc(f.name)}</em>: ${valueHtml(f.example)}${isJson && i < last ? ',' : ''}</code><span>${inline(f.words)}</span></div>`;
  return `<div class="json">${isJson ? '<div><code>{</code></div>' : ''}${m.fields.map(one).join('')}${isJson ? '<div><code>}</code></div>' : ''}</div>`;
}
function messageHtml(m, isShown) {
  const facts = `<dl class="rows small">${[['when', m.when], ['channel', m.channel], ['format', m.format], ['if_lost', m.if_lost]].map(([k, v]) => row(L(k), v ? inline(v) : miss())).join('')}</dl>`;
  return fold('', `<span class="say"><b>${esc(upper(m.name))}</b>${m.when ? `<span>${inline(m.when)}</span>` : ''}</span>`, `${facts}${m.shape ? text(m.shape) : ''}${fieldsHtml(m)}`, { open: isShown, cls: 'msg' });
}

const closeButton = () => `<button type="button" class="close" data-close aria-label="${esc(w('close'))}">${ICON.x}</button>`;
function contractSheet(c) {
  const { from, to } = sideOf(c);
  const messages = c.messages || [];
  const shown = messages.some((m) => m.name === map.message) ? map.message : (messages[0] || {}).name;
  const own = about('contract', c.id);
  const stories = PATHS.filter((p) => flat(p.steps || []).some((s) => s.contract === c.id));
  return `${closeButton()}${editable('contract', c.id, `${pencil()}<h2>${esc(c.title)}</h2><p class="ends">${from ? link(url('architecture', from.id), esc(from.name)) : miss()}<span aria-label="${esc(w('sendsWord'))}">→</span>${to ? link(url('architecture', to.id), esc(to.name)) : miss()}</p>${c.words ? `<p>${inline(c.words)}</p>` : ''}
    ${messages.length ? `<div class="folds">${messages.map((m) => messageHtml(m, m.name === shown)).join('')}</div>` : `<p>${miss('noMessages')}</p>`}`)}
    ${own.length ? `<h3>${esc(L('decisions'))}</h3>${decisionList(own)}` : ''}${adder('contract', c.id)}${c.notes ? `<h3>${esc(L('notes'))}</h3>${notesHtml(c.notes)}` : ''}${linksOf(c.links)}
    ${stories.length ? `<h3>${esc(w('inStories'))}</h3><ul class="lines">${stories.map((p) => `<li>${link(url('paths', p.id), esc(p.name))}</li>`).join('')}</ul>` : ''}`;
}
const contractRow = (c) => `<li>${link(url('contracts', c.id), esc(c.title))}<small>${esc(nameOf(sideOf(c).from))} → ${esc(nameOf(sideOf(c).to))}</small></li>`;
function elementSheet(e) {
  const list = (title, key) => { const of = CONTRACTS.filter((c) => c[key] === e.id); return of.length ? `<h3>${esc(title)}</h3><ul class="lines">${of.map((c) => `<li>${link(url('contracts', c.id), esc(c.title))}<small>${esc(nameOf(by(ELEMENTS, c[key === 'from' ? 'to' : 'from'])))}</small></li>`).join('')}</ul>` : ''; };
  return `${closeButton()}<h2>${esc(e.name)}</h2><p>${inline(e.words)}</p>${rows([[L('made_with'), e.to_choose ? miss('toChoose') : e.made_with && inline(e.made_with)]], 'small')}${list(w('sendsList'), 'from')}${list(w('getsList'), 'to')}<p>${link(url('architecture', e.id), esc(w('openElement')), 'more')}</p>`;
}
/** With nothing chosen: every contract by name, so that nothing is found only by its arrow. */
const restSheet = (list, tag = 'h2') => `<${tag}>${esc(many(list.length, 'nContracts'))}</${tag}><ul class="lines">${list.map(contractRow).join('')}</ul>`;

function sheetOf(selected, story) {
  if (selected) return contractSheet(selected);
  if (map.el && by(ELEMENTS, map.el)) return elementSheet(by(ELEMENTS, map.el));
  const pair = map.pair && pairs().find((p) => p.id === map.pair);
  if (pair) return `${closeButton()}${restSheet(pair.list)}`;
  if (story) return `<h2>${esc(story.name)}</h2>${story.words ? `<p>${inline(story.words)}</p>` : ''}${restSheet([...new Set(flat(story.steps || []).map((s) => s.contract))].map((id) => by(CONTRACTS, id)).filter(Boolean), 'h3')}`;
  return restSheet(CONTRACTS);
}

// ---------------------------------------------------------------- the page

function mapBar(story) {
  const views = PATHS.length ? `<div class="switch"><a href="${url('contracts')}"${story ? '' : ' aria-current="page"'}>${esc(w('map'))}</a><a href="${url('paths', PATHS[0].id)}"${story ? ' aria-current="page"' : ''}>${esc(w('asStory'))}</a></div>` : '';
  const choose = story && PATHS.length > 1 ? `<select data-story aria-label="${esc(w('chooseStory'))}">${PATHS.map((p) => `<option value="${esc(p.id)}"${p === story ? ' selected' : ''}>${esc(p.name)}</option>`).join('')}</select>` : story ? `<b>${esc(story.name)}</b>` : '';
  const groups = !story && GROUPS.length > 1 && !(ELEMENTS.length > MANY && !map.open.size) ? `<button type="button" class="ghost" data-groups>${esc(w(map.open.size ? 'shutGroups' : 'openGroups'))}</button>` : '';
  const count = (s) => CONTRACTS.filter((c) => contractState(c) === s).length;
  const legend = ['full', 'part', 'none'].filter(count).map((s) => `<span class="${s}"><i></i>${esc(w(`state_${s}`, { n: count(s) }))}</span>`).join('');
  return `<h1>${esc(L('contracts'))}</h1>${views}${choose}${groups}<div class="legend">${legend}</div>`;
}

/** What the keyboard is on, to give it back once everything is drawn again; shutting the sheet goes back to what opened it. */
const KEYS = ['el', 'pair', 'group', 'step', 'groups', 'story'];
function focused(place) {
  const el = document.activeElement;
  if (!el || !place.contains(el)) return '';
  const key = KEYS.find((k) => k in el.dataset);
  if (key) map.last = `[data-${key}="${CSS.escape(el.dataset[key])}"]`;
  return key || 'close' in el.dataset ? map.last : '';
}
function giveBack(place, to) {
  if (to && !place.contains(document.activeElement) && $(to, place)) $(to, place).focus({ preventScroll: true });
}

/** The page of the contracts, or of a story. `place` says where to draw; the sheet is drawn at once, the map when it is laid out. */
async function drawContracts(place, [kind, id]) {
  const turn = ++map.turn;
  const focus = focused(place);
  const story = kind === 'paths' ? by(PATHS, id) || PATHS[0] : null;
  const selected = kind === 'contracts' && id ? by(CONTRACTS, id) : map.step && story ? by(CONTRACTS, map.of) : null;
  if (selected && kind === 'contracts') map.el = '';
  const isShown = Boolean(selected || map.el || map.pair);
  if (!$('.bench', place)) place.innerHTML = '<div class="bench"><div class="mapbar"></div><div class="drawing"></div><aside class="sheet"></aside></div>';
  $('.mapbar', place).innerHTML = mapBar(story);
  const sheet = $('.sheet', place);
  sheet.innerHTML = sheetOf(selected, story);
  sheet.scrollTop = 0;
  $('.bench', place).classList.toggle('shown', isShown);
  const drawing = $('.drawing', place);
  const room = { w: drawing.clientWidth, h: Math.max(480, innerHeight - drawing.getBoundingClientRect().top - scrollY - 24) };
  const svgHtml = story ? drawPath(story, room) : await drawMap(room, selected && selected.id);
  if (turn !== map.turn) return; // the page was changed while the map was being laid out
  drawing.innerHTML = svgHtml;
  $('.mapbar', place).innerHTML = mapBar(story); // the groups may have been shut to make it readable
  giveBack(place, focus);
}
