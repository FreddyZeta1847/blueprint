/*
 * The reader's Markdown, written for the files of a blueprint/ folder: a plain script that runs in
 * the page (reader/page/app.js) and in Node (the search, the generated pages, the tests). This file
 * knows the blocks; the text inside them is inline.js's.
 *
 * - render(text, ctx) → { html, toc }. ctx: { path, paths, words, hard, onLink } — the file being
 *   read, every file of the reader, the words, the lines that hold a hard-to-change decision, and a
 *   callback for every link that leads to another file.
 * - lines(text) → { t, n, code }: the lines with their number, the frontmatter and the HTML comments
 *   emptied, and which ones are code. The only place that knows what a fence is.
 * - Every block, item and row carries `data-l`, its line in the file, so that a search result can
 *   be reached. Every step is linear in the text, and nothing nests deeper than twenty levels.
 */
(function (root) {
  const text = typeof module !== 'undefined' ? require('./inline') : root.BlueprintInline;
  const { inline, plain, codeSpans, esc, slugOf } = text;
  const LOCK = '<svg class="i" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 7.5h9v7h-9z M5.5 7.5v-3a2.5 2.5 0 0 1 5 0v3"/></svg>';
  const DEEP = 20;
  const WIDE = 100; // more columns than this is no table

  // -------------------------------------------------------------- the lines

  // the marks of the items and quotes it may sit on, then the fence; backticks closed on the same line are code
  const FENCE = /^\s*((?:(?:>|(?:[-*+]|\d{1,9}[.)])(?=\s))\s*){0,9})(`{3,}(?=[^`]*$)|~{3,})/;
  const closes = (t, mark) => { const s = t.trim(); return s.length >= mark.length && s === mark[0].repeat(s.length); };

  function dropFrontmatter(out) {
    if (!/^---\s*$/.test(out[0].t)) return;
    const end = out.findIndex((l, i) => i > 0 && /^---\s*$/.test(l.t));
    for (let i = 0; i <= end; i++) out[i].t = '';
  }

  /** The comments of a line: each call says where the next one is from a point on, outside its code; -1 when there is none. */
  function commentsOf(t) {
    const spans = codeSpans(t);
    let k = 0; // the code left behind is not looked at again
    return (from) => {
      let at = t.indexOf('<!--', from);
      while (at >= 0) {
        while (k < spans.length && spans[k][1] <= at) k++;
        if (k === spans.length || spans[k][0] > at) return at;
        at = t.indexOf('<!--', spans[k][1]);
      }
      return -1;
    };
  }

  // nothing before it but the marks of an item, of its box, of a quote
  const STARTS = /^\s*(?:(?:[-*+]|\d{1,9}[.)])\s+(?:\[[ xX]\]\s+)?|>\s*){0,9}$/;
  const reachOf = (before, isFirst) => (isFirst && !before.trim() ? 'line' : before.length < 200 && STARTS.test(before) ? 'mark' : 'middle');

  /** The last line with «-->» after line i and before one that stops; every stretch of lines is looked at once. */
  function lastClose(out, i, reach) {
    if (reach.end <= i) {
      reach.close = -1;
      for (reach.end = i + 1; reach.end < out.length && !reach.stops(out[reach.end].t); reach.end++) if (out[reach.end].t.includes('-->')) reach.close = reach.end;
    }
    return reach.close;
  }

  /** How far a comment may look for its end: from a line's beginning to the file's end; after a mark or another comment not past a fence; in the middle of a line not past its paragraph. */
  const reaches = () => Object.fromEntries(Object.entries({ line: () => false, mark: (t) => FENCE.test(t), middle: (t) => !t.trim() || FENCE.test(t) })
    .map(([name, stops]) => [name, { stops, end: 0, close: -1 }]));

  /** Empties the comments that start on line i; returns the last line they reach. */
  function dropComments(out, i, memo) {
    let { t } = out[i];
    let next = commentsOf(t);
    let kept = '';
    let from = 0;
    let isFirst = true;
    for (;;) {
      const at = next(from);
      const end = at < 0 ? -1 : t.indexOf('-->', at + 4);
      if (at < 0 || (end < 0 && lastClose(out, i, memo[reachOf(kept + t.slice(from, at), isFirst)]) <= i)) { out[i].t = kept + t.slice(from); return i; } // never closed: it is text
      isFirst = false;
      kept += t.slice(from, at);
      if (end >= 0) { from = end + 3; continue; }
      out[i].t = kept;
      for (i++; !out[i].t.includes('-->'); i++) out[i].t = '';
      t = out[i].t.slice(out[i].t.indexOf('-->') + 3);
      next = commentsOf(t);
      kept = '';
      from = 0;
    }
  }

  function lines(source) {
    const out = String(source).split('\n').map((t, i) => ({ t: t.replace(/\r$/, ''), n: i + 1, code: false }));
    dropFrontmatter(out);
    const memo = reaches();
    let open = null;
    for (let i = 0; i < out.length; i++) {
      if (open && open.quoted && !/^\s*>/.test(out[i].t)) open = null; // a fence in a quote ends with it
      if (open) {
        out[i].code = true;
        if (closes(open.quoted ? out[i].t.replace(/^[\s>]+/, '') : out[i].t, open.mark)) open = null;
        continue;
      }
      const fence = FENCE.exec(out[i].t);
      if (fence) { open = { mark: fence[2], quoted: fence[1].includes('>') }; out[i].code = true; } else if (out[i].t.includes('<!--')) i = dropComments(out, i, memo);
    }
    return out;
  }

  // -------------------------------------------------------------- what a line begins

  // [^] and not a dot: a dot stops at U+2028, which a text copied from a chat may hold
  const HEADING = /^ {0,3}(#{1,6})\s+(\S[^]*)$/;
  const ITEM = /^(\s*)([-*+]|\d{1,9}[.)])(\s+|$)([^]*)$/;
  const DECISION = /^([a-z0-9]+(?:-[a-z0-9]+)*)\s+(?:—|–|--?)\s+(\S[^]*)$/;
  const FIELD = /^\*\*([^*]{1,200}):\*\*\s*([^]*)$/;
  const CHOICE = /^\s*[-*+]\s+\*\*(?:Choice|Scelta|Reversibility|Reversibilità):\*\*/i;
  const indentOf = (t) => t.length - t.trimStart().length;
  const isFence = (t) => /^\s*(?:`{3,}[^`]*|~{3,}[^]*)$/.test(t);
  const isRule = (t) => indentOf(t) < 4 && /^(?:-{3,}|\*{3,}|_{3,})$/.test(t.replace(/\s+/g, ''));
  const isQuote = (t) => /^\s*>/.test(t);
  const isItem = (t) => ITEM.test(t) && !isRule(t);
  function headingOf(t) {
    const m = HEADING.exec(t);
    if (!m) return null;
    const body = m[2].trimEnd();
    let end = body.length;
    while (body[end - 1] === '#') end--;
    const closed = end < body.length && (end === 0 || /\s/.test(body[end - 1]));
    return { level: m[1].length, body: closed ? body.slice(0, end).trimEnd() : body };
  }

  /** The cells of a row; `\|` is a bar inside a cell. */
  function cells(line) {
    let row = line.trim();
    if (row[0] === '|') row = row.slice(1);
    if (row.endsWith('|') && !row.endsWith('\\|')) row = row.slice(0, -1);
    return row.split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
  }
  function isTable(L, i) {
    if (i + 1 >= L.length || !L[i].t.includes('|') || !L[i + 1].t.includes('|') || !/^[\s|:-]+$/.test(L[i + 1].t)) return false;
    const rule = cells(L[i + 1].t);
    return rule.length <= WIDE && rule.every((c) => /^:?-+:?$/.test(c));
  }
  const beginsBlock = (t) => HEADING.test(t) || isFence(t) || isItem(t) || isRule(t) || isQuote(t);
  const startsBlock = (L, i) => beginsBlock(L[i].t) || isTable(L, i);

  // -------------------------------------------------------------- the blocks

  const isHard = (st, n) => st.hard.has(n);
  const lockHtml = (st) => `<span class="oneway">${LOCK}${esc(st.ctx.words.hard)}</span>`;

  function uniqueId(st, base) {
    let k = st.ids.get(base) || 1;
    let id = k === 1 ? base : `${base}-${k}`;
    while (st.used.has(id)) id = `${base}-${++k}`;
    st.ids.set(base, k);
    st.used.add(id);
    return id;
  }

  /** The lines whose heading is a decision: its fields come before the next heading. */
  function decisionsOf(L) {
    const found = new Set();
    let has = false;
    for (let k = L.length - 1; k >= 0; k--) {
      if (HEADING.test(L[k].t)) { if (has) found.add(L[k].n); has = false; } else if (CHOICE.test(L[k].t)) has = true;
    }
    return found;
  }

  function heading(L, i, st) {
    const { level, body } = headingOf(L[i].t);
    const decision = level === 3 && st.decisions.has(L[i].n) ? DECISION.exec(body) : null;
    const shown = decision ? decision[2] : body;
    const words = plain(shown);
    const id = uniqueId(st, decision ? decision[1] : slugOf(words) || 'p');
    const hard = isHard(st, L[i].n);
    if (level === 2 || level === 3) st.toc.push({ n: level, id, text: words });
    st.page.hidesReversibility = Boolean(decision) && hard;
    st.out.push(`<h${level} id="${esc(id)}"${decision ? ` data-full="${slugOf(plain(body))}"` : ''} data-l="${L[i].n}">${inline(shown, st.ctx)}${hard ? lockHtml(st) : ''}</h${level}>`);
    return i + 1;
  }

  function fence(L, i, st) {
    const pad = indentOf(L[i].t);
    const mark = /^(?:`+|~+)/.exec(L[i].t.trimStart())[0];
    const body = [];
    let k = i + 1;
    for (; k < L.length && !closes(L[k].t, mark); k++) body.push(L[k].t.slice(Math.min(pad, indentOf(L[k].t))));
    st.out.push(`<pre data-l="${L[i].n}"><code>${esc(body.join('\n'))}</code></pre>`);
    return Math.min(k + 1, L.length);
  }

  function table(L, i, st) {
    const head = cells(L[i].t).slice(0, WIDE);
    const row = (l, tag) => { const c = cells(l.t); return head.map((_, k) => `<${tag}>${c[k] ? inline(c[k], st.ctx) : ''}</${tag}>`).join(''); };
    const body = [];
    let k = i + 2;
    for (; k < L.length && L[k].t.includes('|') && !beginsBlock(L[k].t); k++) body.push(`<tr data-l="${L[k].n}">${row(L[k], 'td')}</tr>`);
    st.out.push(`<div class="tab"><table><thead><tr data-l="${L[i].n}">${row(L[i], 'th')}</tr></thead><tbody>${body.join('')}</tbody></table></div>`);
    return k;
  }

  function quote(L, i, st) {
    const inner = [];
    let k = i;
    for (; k < L.length && isQuote(L[k].t); k++) inner.push({ ...L[k], t: L[k].t.replace(/^\s*> ?/, '') });
    st.out.push(`<blockquote>${nested(inner, st)}</blockquote>`);
    return k;
  }

  // «Size: medium», «**Date:** today»: the lines a card begins with
  const KEYED = /^(?:\*\*)?\p{L}[\p{L}\p{N} ]{0,30}(?::\*\*|\*\*:|:)\s/u;

  /** The rows of a paragraph: one, unless it begins with a key; then every key begins its own (and no mark is cut in two). */
  function rowsOf(words) {
    const whole = words.join(' ');
    if (!KEYED.test(words[0])) return [whole];
    const parts = [];
    for (const w of words) if (KEYED.test(w)) parts.push([w]); else parts[parts.length - 1].push(w);
    const rows = parts.map((r) => r.join(' '));
    return plain(whole) === rows.map(plain).join(' ') ? rows : [whole];
  }

  function paragraph(L, i, st) {
    const words = [L[i].t.trim()];
    let k = i + 1;
    while (k < L.length && L[k].t.trim() && !startsBlock(L, k)) words.push(L[k++].t.trim());
    st.out.push(`<p data-l="${L[i].n}">${rowsOf(words).map((r) => inline(r, st.ctx)).join('<br>')}</p>`);
    return k;
  }

  /** One item: its own line, then the lines written deeper than its mark (blank ones included). */
  function itemLines(L, i) {
    const [, pad, mark, space, rest] = ITEM.exec(L[i].t);
    const inner = [{ ...L[i], t: rest }];
    let shift = -1; // what the deeper lines lose: never more than the mark takes
    let k = i + 1;
    for (; k < L.length; k++) {
      const { t } = L[k];
      if (!t.trim()) { inner.push(L[k]); continue; }
      const deeper = indentOf(t) > pad.length;
      const inCode = L[k].code && L[k - 1].code; // badly indented code is still this item's
      if (!deeper && !inCode && (!L[k - 1].t.trim() || startsBlock(L, k))) break;
      if (deeper && shift < 0) shift = Math.min(indentOf(t), pad.length + mark.length + Math.min(space.length, 4));
      inner.push({ ...L[k], t: deeper ? t.slice(Math.min(shift, indentOf(t))) : t });
    }
    while (inner.length > 1 && !inner[inner.length - 1].t.trim()) { inner.pop(); k--; }
    return { inner, next: k };
  }

  function itemOf(inner, ordered) {
    const first = inner[0].t;
    let k = isFence(first) || isQuote(first) || /^[-*+]\s/.test(first) ? 0 : 1;
    while (k > 0 && k < inner.length && inner[k].t.trim() && !startsBlock(inner, k)) k++;
    const own = inner.slice(0, k).map((l) => l.t.trim());
    const words = own.join(' ').trim();
    const box = k ? /^\[([ xX])\]\s+([^]*)$/.exec(own[0]) : null;
    return { n: inner[0].n, words, own, box, field: box || ordered ? null : FIELD.exec(words), rest: inner.slice(k) };
  }

  function fieldHtml(it, st) {
    const key = it.field[1].trim();
    if (st.page.hidesReversibility && /^reversibilit/i.test(key)) return '';
    const kind = /^(choice|scelta)$/i.test(key) ? ' pick' : '';
    return `<li class="field${kind}" data-l="${it.n}"><span>${inline(key, st.ctx)}</span><div>${inline(it.field[2], st.ctx)}${isHard(st, it.n) ? lockHtml(st) : ''}${nested(it.rest, st)}</div></li>`;
  }

  /** The words of a box, its explanation smaller below — unless a mark opens in one and closes in the other. */
  function boxHtml(it, st) {
    const more = it.own.slice(1).join(' ');
    if (!more) return inline(it.box[2], st.ctx);
    const whole = `${it.box[2]} ${more}`;
    if (plain(whole) !== `${plain(it.box[2])} ${plain(more)}`) return inline(whole, st.ctx);
    return `${inline(it.box[2], st.ctx)}<small>${inline(more, st.ctx)}</small>`;
  }

  function taskHtml(it, st) {
    const done = it.box[1] !== ' ';
    const svg = `<svg class="box" viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="1.5" width="13" height="13"/>${done ? '<path d="M4 8.2l2.8 2.8L12 5"/>' : ''}</svg>`;
    return `<li class="task${done ? ' done' : ''}" data-l="${it.n}">${svg}<div><span class="sr">${esc(done ? st.ctx.words.done : st.ctx.words.todo)}</span>${boxHtml(it, st)}${nested(it.rest, st)}</div></li>`;
  }

  function itemHtml(it, st) {
    if (it.box) return taskHtml(it, st);
    let body = inline(it.words, st.ctx);
    if (isHard(st, it.n)) body = body.includes('</strong>') ? body.replace('</strong>', () => `</strong>${lockHtml(st)}`) : body + lockHtml(st);
    return `<li data-l="${it.n}">${body}${nested(it.rest, st)}</li>`;
  }

  function list(L, i, st) {
    const [, pad, mark] = ITEM.exec(L[i].t);
    const ordered = /\d/.test(mark);
    const items = [];
    let k = i;
    for (;;) {
      const { inner, next } = itemLines(L, k);
      items.push(itemOf(inner, ordered));
      k = next;
      let j = k;
      while (j < L.length && !L[j].t.trim()) j++;
      const m = j < L.length && isItem(L[j].t) ? ITEM.exec(L[j].t) : null;
      if (!m || m[1].length < pad.length || /\d/.test(m[2]) !== ordered) break;
      k = j;
    }
    const fields = items.every((it) => it.field);
    const tasks = items.some((it) => it.box);
    const start = ordered ? Number.parseInt(mark, 10) : 1;
    const attr = fields ? ' class="fields"' : tasks ? ' class="tasks"' : start !== 1 ? ` start="${start}"` : '';
    const tag = ordered ? 'ol' : 'ul';
    st.out.push(`<${tag}${attr}>${items.map((it) => (fields ? fieldHtml(it, st) : itemHtml(it, st))).join('')}</${tag}>`);
    return k;
  }

  function nested(L, st) {
    if (!L.length) return '';
    if (st.depth >= DEEP) return `<p>${esc(L.map((l) => l.t.trim()).join(' '))}</p>`;
    const inner = { ...st, out: [], depth: st.depth + 1 };
    walk(L, inner);
    return inner.out.join('');
  }

  function walk(L, st) {
    for (let i = 0; i < L.length;) {
      const { t } = L[i];
      if (!t.trim()) i++;
      else if (isFence(t)) i = fence(L, i, st);
      else if (HEADING.test(t)) i = heading(L, i, st);
      else if (isRule(t)) { st.out.push('<hr>'); i++; } else if (isTable(L, i)) i = table(L, i, st);
      else if (isQuote(t)) i = quote(L, i, st);
      else if (isItem(t)) i = list(L, i, st);
      else i = paragraph(L, i, st);
    }
  }

  /** A tab counts up to the next multiple of four, at the beginning of a line only. */
  function spaced(t) {
    if (!/^ *\t/.test(t)) return t;
    const lead = /^[ \t]*/.exec(t)[0];
    let n = 0;
    for (const c of lead) n += c === '\t' ? 4 - (n % 4) : 1;
    return ' '.repeat(n) + t.slice(lead.length);
  }

  function render(source, ctx) {
    const L = lines(source).map((l) => ({ ...l, t: l.code ? l.t : spaced(l.t) }));
    const st = { ctx, out: [], toc: [], ids: new Map(), used: new Set(), hard: new Set(ctx.hard), decisions: decisionsOf(L), depth: 0, page: { hidesReversibility: false } };
    walk(L, st);
    return { html: st.out.join('\n'), toc: st.toc };
  }

  /** The other files a text names, once each. */
  function links(source, from, paths) {
    const found = new Set();
    render(source, { path: from, paths, words: { hard: '', done: '', todo: '' }, onLink: (p) => found.add(p) });
    return [...found];
  }

  /** The title a link asks for, among the elements with an id; GitHub writes «larea» what is «l-area» here. */
  function titleAt(all, id) {
    const bare = (s) => s.replace(/-/g, '');
    return all.find((e) => e.id === id) || all.find((e) => e.dataset.full === id) || all.find((e) => bare(e.id) === bare(id));
  }

  const api = { ...text, render, links, lines, headingOf, titleAt, LOCK };
  if (typeof module !== 'undefined') module.exports = api;
  else root.BlueprintMarkdown = api;
})(typeof self !== 'undefined' ? self : this);
