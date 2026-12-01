/*
 * The reader's Markdown, written for the files of a blueprint/ folder: a plain script that runs in
 * the page (reader/page/app.js) and in Node (reader/build.js finds who cites whom; the tests).
 *
 * - render(text, ctx) → { html, toc }. ctx: { path, paths, words, hard, onLink } — the file being
 *   read, every file of the reader, the words, the lines that hold a hard-to-change decision, and a
 *   callback for every link that leads to another file.
 * - Every block, item and row carries `data-l`, its line in the file, so that a search result can
 *   be reached.
 * - Safety: every piece of text goes through esc(); only the reader's own files and http/https
 *   addresses become links; HTML and images are never interpreted.
 */
(function (root) {
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const slugOf = (s) => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
  const LOCK = '<svg class="i" viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 7.5h9v7h-9z M5.5 7.5v-3a2.5 2.5 0 0 1 5 0v3"/></svg>';

  // -------------------------------------------------------------- the lines

  const FENCE = /^(\s*)(`{3,}|~{3,})(.*)$/;
  const closes = (line, mark) => { const t = line.trim(); return t.length >= mark.length && t === mark[0].repeat(t.length); };

  /** The file's lines, with the frontmatter and the HTML comments emptied: numbers stay the file's. */
  function lines(text) {
    const out = String(text).split('\n').map((t, i) => ({ t: t.replace(/\r$/, ''), n: i + 1 }));
    if (/^---\s*$/.test(out[0].t)) {
      const end = out.findIndex((l, i) => i > 0 && /^---\s*$/.test(l.t));
      if (end > 0) for (let i = 0; i <= end; i++) out[i].t = '';
    }
    let mark = null;
    for (let i = 0; i < out.length; i++) {
      const fence = FENCE.exec(out[i].t);
      if (mark) { if (closes(out[i].t, mark)) mark = null; continue; }
      if (fence) { mark = fence[2]; continue; }
      if (!/^\s*<!--/.test(out[i].t)) continue;
      let end = i;
      while (end < out.length && !out[end].t.includes('-->')) end++;
      if (end === out.length) continue; // never closed: it is text
      const after = out[end].t.slice(out[end].t.indexOf('-->') + 3);
      for (let k = i; k <= end; k++) out[k].t = '';
      out[end].t = after;
      i = end;
    }
    return out;
  }

  // -------------------------------------------------------------- links

  function normal(p) {
    const out = [];
    for (const part of p.split('/')) {
      if (part === '..') { if (!out.length) return null; out.pop(); } else if (part && part !== '.') out.push(part);
    }
    return out.join('/');
  }
  const dirOf = (p) => p.split('/').slice(0, -1).join('/');
  const stemOf = (p) => p.split('/').pop().replace(/\.md$/i, '').toLowerCase();
  function decoded(s) { try { return decodeURIComponent(s); } catch { return null; } }

  /** The reader's file a target names: by path (from the file, or from blueprint/), then by name. */
  function resolve(target, from, paths) {
    const clean = decoded(String(target).split('#')[0].trim().replace(/\\/g, '/'));
    if (!clean) return null;
    const names = /\.md$/i.test(clean) ? [clean] : [clean, `${clean}.md`];
    for (const name of names) {
      for (const p of [normal(`${dirOf(from)}/${name}`), normal(name), normal(name.replace(/^\.?\/?blueprint\//, ''))]) {
        if (p && paths.includes(p)) return p;
      }
    }
    if (clean.includes('/')) return null;
    const same = paths.filter((p) => stemOf(p) === stemOf(clean)).sort();
    return same.find((p) => dirOf(p) === dirOf(from)) || same[0] || null;
  }

  function fileLink(path, anchor, body, ctx) {
    if (ctx.onLink && path !== ctx.path) ctx.onLink(path);
    return `<a href="#${esc(encodeURIComponent(path))}" data-open="${esc(path)}"${anchor ? ` data-at="${esc(slugOf(anchor))}"` : ''}>${body}</a>`;
  }

  function linkTo(target, body, ctx) {
    const url = target.trim();
    if (/^https?:\/\//i.test(url)) return `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${body}</a>`;
    if (/^[a-z][a-z0-9+.-]*:/i.test(url)) return body;
    if (url.startsWith('#')) return fileLink(ctx.path, url.slice(1), body, ctx);
    const path = resolve(url, ctx.path, ctx.paths);
    return path ? fileLink(path, url.split('#')[1], body, ctx) : body;
  }

  // -------------------------------------------------------------- inside a block

  /** Each rule is tried where its first character is; the first that matches wins. */
  const RULES = [
    ['\\', /\\([\\`*_{}[\]()#+\-.!|~>])/y, (m) => esc(m[1])],
    ['`', /(`+)(?!`)([\s\S]*?[^`])\1(?!`)/y, (m, ctx) => codeOf(m[2], ctx)],
    ['!', /!\[([^\]]*)\]\([^)]*\)/y, (m) => esc(m[1])],
    ['[', /\[\[([^\]|#\n]+)(?:#([^\]|\n]*))?(?:\|([^\]\n]*))?\]\]/y, (m, ctx) => {
      const path = resolve(m[1], ctx.path, ctx.paths);
      const body = esc((m[3] || m[1]).trim());
      return path ? fileLink(path, m[2], body, ctx) : body;
    }],
    ['[', /\[([^[\]]*(?:\[[^[\]]*\][^[\]]*)*)\]\(\s*<?([^()<>\s]*(?:[ \t]+[^()<>\s"]+)*(?:\([^()\s]*\)[^()\s]*)?)>?(?:\s+"[^"]*")?\s*\)/y, (m, ctx) => linkTo(m[2], inline(m[1], ctx), ctx)],
    ['h', /https?:\/\/[^\s<>()[\]`"']+/y, (m) => {
      const url = m[0].replace(/[.,;:!?*_~»]+$/, '');
      return linkTo(url, esc(url), {}) + esc(m[0].slice(url.length));
    }],
    ['*', /\*\*(?=[^\s*])((?:[^*]|\*(?!\*))*?[^\s])\*\*(?!\*)/y, (m, ctx) => `<strong>${inline(m[1], ctx)}</strong>`],
    ['*', /\*(?=[^\s*])([^*]*(?:\*\*[^*]+\*\*[^*]*)*)\*(?!\*)/y, (m, ctx) => (/\s$/.test(m[1]) ? null : `<em>${inline(m[1], ctx)}</em>`)],
    ['~', /~~(?=\S)((?:[^~]|~(?!~))*?\S)~~/y, (m, ctx) => `<del>${inline(m[1], ctx)}</del>`],
    ['_', /_(?=[^\s_])([^_]*[^\s_])_(?![\p{L}\p{N}])/yu, (m, ctx) => `<em>${inline(m[1], ctx)}</em>`],
  ];
  const SPECIAL = /[\\`![h*~_]/g;

  function codeOf(raw, ctx) {
    const text = /^ .*\S.* $/s.test(raw) ? raw.slice(1, -1) : raw;
    const path = /\.md$/i.test(text.trim()) ? resolve(text.trim(), ctx.path, ctx.paths) : null;
    const body = `<code>${esc(text.trim())}</code>`;
    return path && path !== ctx.path ? fileLink(path, '', body, ctx) : body;
  }

  function inline(s, ctx) {
    let out = ''; let from = 0; let i = 0;
    while (i < s.length) {
      SPECIAL.lastIndex = i;
      const hit = SPECIAL.exec(s);
      if (!hit) break;
      i = hit.index;
      const found = tryRules(s, i, ctx);
      if (!found) { i += s[i] === '`' ? /^`+/.exec(s.slice(i, i + 4096))[0].length : 1; continue; }
      out += esc(s.slice(from, i)) + found.html;
      i = from = i + found.length;
    }
    return out + esc(s.slice(from));
  }

  function tryRules(s, i, ctx) {
    // a word character before «_» or «http» makes it part of the word
    if ((s[i] === '_' || s[i] === 'h') && i > 0 && /[\p{L}\p{N}]/u.test(s[i - 1])) return null;
    for (const [first, re, make] of RULES) {
      if (first !== s[i]) continue;
      re.lastIndex = i;
      const m = re.exec(s);
      const html = m ? make(m, ctx) : null;
      if (html !== null) return { html, length: m[0].length };
    }
    return null;
  }

  /** The words of a line, without its marks (the index of the page, the search results). */
  const plain = (s) => s.replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]*))?\]\]/g, (_, a, b) => b || a)
    .replace(/\*\*|~~|`|(?<![\p{L}\p{N}])[*_](?=\S)|(?<=\S)[*_](?![\p{L}\p{N}])/gu, '').trim();

  // -------------------------------------------------------------- blocks

  const HEADING = /^ {0,3}(#{1,6})\s+(.*?)(?:\s+#+)?\s*$/;
  const ITEM = /^(\s*)([-*+]|\d{1,9}[.)])(?:\s+(.*)|\s*)$/;
  const RULE = /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/;
  const ROW_RULE = /^\s*\|?\s*:?-+:?\s*(?:\|\s*:?-+:?\s*)*\|?\s*$/;
  const DECISION = /^([a-z0-9]+(?:-[a-z0-9]+)*)\s+(?:—|–|-{1,2})\s+(.+)$/;
  const FIELD = /^\*\*([^*]+?):\*\*\s*([\s\S]*)$/;
  const CHOICE = /^\s*[-*+]\s+\*\*(?:Choice|Scelta|Reversibility|Reversibilità):\*\*/i;
  const indentOf = (t) => /^\s*/.exec(t.replace(/\t/g, '    '))[0].length;
  const isTable = (L, i) => i + 1 < L.length && L[i].t.includes('|') && L[i + 1].t.includes('|') && ROW_RULE.test(L[i + 1].t);
  const startsBlock = (L, i) => HEADING.test(L[i].t) || FENCE.test(L[i].t) || ITEM.test(L[i].t) && !RULE.test(L[i].t) || RULE.test(L[i].t) || /^\s*>/.test(L[i].t) || isTable(L, i);
  const isHard = (st, n) => (st.ctx.hard || []).includes(n);
  const lockHtml = (st) => `<span class="oneway">${LOCK}${esc(st.ctx.words.hard)}</span>`;

  function heading(L, i, st) {
    const [, marks, raw] = HEADING.exec(L[i].t);
    const n = marks.length;
    const decision = n === 3 ? DECISION.exec(raw) : null;
    let isDecision = false;
    for (let k = i + 1; decision && k < L.length && !HEADING.test(L[k].t); k++) if (CHOICE.test(L[k].t)) isDecision = true;
    const text = isDecision ? decision[2] : raw;
    const base = isDecision ? decision[1] : slugOf(plain(raw)) || 'p';
    let id = base;
    for (let k = 2; st.ids.has(id); k++) id = `${base}-${k}`;
    st.ids.add(id);
    if (n > 1 && n < 5) st.toc.push({ n, id, text: plain(text) });
    st.hidesReversibility = isDecision && isHard(st, L[i].n);
    st.out.push(`<h${n} id="${esc(id)}" data-l="${L[i].n}">${inline(text, st.ctx)}${st.hidesReversibility ? lockHtml(st) : ''}</h${n}>`);
    return i + 1;
  }

  function fence(L, i, st) {
    const [, pad, mark] = FENCE.exec(L[i].t);
    const body = [];
    let k = i + 1;
    while (k < L.length && !closes(L[k].t, mark)) body.push(L[k++].t.replace(new RegExp(`^\\s{0,${pad.length}}`), ''));
    st.out.push(`<pre data-l="${L[i].n}"><code>${esc(body.join('\n'))}</code></pre>`);
    return Math.min(k + 1, L.length);
  }

  /** The cells of a row; `\|` is a bar inside a cell. */
  function cells(line) {
    const row = line.trim().replace(/^\|/, '').replace(/(^|[^\\])\|$/, '$1');
    return row.split(/(?<!\\)\|/).map((c) => c.trim().replace(/\\\|/g, '|'));
  }

  function table(L, i, st) {
    const head = cells(L[i].t);
    const row = (l, tag) => head.map((_, k) => `<${tag}>${inline(cells(l.t)[k] || '', st.ctx)}</${tag}>`).join('');
    let k = i + 2; let body = '';
    for (; k < L.length && L[k].t.trim() && L[k].t.includes('|'); k++) body += `<tr data-l="${L[k].n}">${row(L[k], 'td')}</tr>`;
    st.out.push(`<div class="tab"><table><thead><tr data-l="${L[i].n}">${row(L[i], 'th')}</tr></thead><tbody>${body}</tbody></table></div>`);
    return k;
  }

  function quote(L, i, st) {
    const inner = [];
    let k = i;
    for (; k < L.length && /^\s*>/.test(L[k].t); k++) inner.push({ t: L[k].t.replace(/^\s*> ?/, ''), n: L[k].n });
    st.out.push(`<blockquote>${nested(inner, st)}</blockquote>`);
    return k;
  }

  function paragraph(L, i, st) {
    const text = [L[i].t.trim()];
    let k = i + 1;
    while (k < L.length && L[k].t.trim() && !startsBlock(L, k)) text.push(L[k++].t.trim());
    st.out.push(`<p data-l="${L[i].n}">${inline(text.join(' '), st.ctx)}</p>`);
    return k;
  }

  /** The lines of one item: its own, then those written deeper than its mark (blank ones included). */
  function itemLines(L, i) {
    const m = ITEM.exec(L[i].t);
    const depth = indentOf(L[i].t);
    const inner = [{ t: m[3] || '', n: L[i].n }];
    let k = i + 1;
    for (; k < L.length; k++) {
      if (!L[k].t.trim()) { inner.push({ t: '', n: L[k].n }); continue; }
      const deeper = indentOf(L[k].t) > depth;
      const goesOn = L[k - 1].t.trim() && !startsBlock(L, k);
      if (!deeper && !goesOn) break;
      inner.push({ t: deeper ? L[k].t.replace(new RegExp(`^\\s{1,${m[1].length + m[2].length + 1}}`), '') : L[k].t, n: L[k].n });
    }
    while (inner.length > 1 && !inner[inner.length - 1].t) { inner.pop(); k--; }
    return { inner, next: k };
  }

  function itemOf(inner, st) {
    let k = 1;
    while (k < inner.length && inner[k].t.trim() && !startsBlock(inner, k)) k++;
    const own = inner.slice(0, k).map((l) => l.t.trim());
    const text = own.join(' ').trim();
    const box = /^\[([ xX])\]\s+(.*)$/.exec(own[0]);
    return { n: inner[0].n, text, own, box, field: box ? null : FIELD.exec(text), rest: inner.slice(k) };
  }

  function fieldHtml(it, st) {
    const key = it.field[1].trim();
    if (st.hidesReversibility && /^reversibilit/i.test(key)) return '';
    const kind = /^(choice|scelta)$/i.test(key) ? ' pick' : '';
    return `<li class="field${kind}" data-l="${it.n}"><span>${esc(key)}</span><div>${inline(it.field[2], st.ctx)}${nested(it.rest, st)}</div></li>`;
  }

  function taskHtml(it, st) {
    const done = it.box[1] !== ' ';
    const more = it.own.slice(1).join(' ');
    const svg = `<svg class="box" viewBox="0 0 16 16" aria-hidden="true"><rect x="1.5" y="1.5" width="13" height="13"/>${done ? '<path d="M4 8.2l2.8 2.8L12 5"/>' : ''}</svg>`;
    return `<li class="task${done ? ' done' : ''}" data-l="${it.n}">${svg}<div><span class="sr">${esc(done ? st.ctx.words.done : st.ctx.words.todo)}</span>${inline(it.box[2], st.ctx)}${more ? `<small>${inline(more, st.ctx)}</small>` : ''}${nested(it.rest, st)}</div></li>`;
  }

  function itemHtml(it, st) {
    if (it.box) return taskHtml(it, st);
    let body = inline(it.text, st.ctx);
    if (isHard(st, it.n)) body = body.replace('</strong>', `</strong>${lockHtml(st)}`);
    return `<li data-l="${it.n}">${body}${nested(it.rest, st)}</li>`;
  }

  function list(L, i, st) {
    const first = ITEM.exec(L[i].t);
    const depth = indentOf(L[i].t);
    const ordered = /\d/.test(first[2]);
    const items = [];
    let k = i;
    for (;;) {
      const { inner, next } = itemLines(L, k);
      items.push(itemOf(inner, st));
      k = next;
      let j = k;
      while (j < L.length && !L[j].t.trim()) j++;
      const m = j < L.length && !RULE.test(L[j].t) ? ITEM.exec(L[j].t) : null;
      if (!m || indentOf(L[j].t) < depth || /\d/.test(m[2]) !== ordered) break;
      k = j;
    }
    const fields = items.every((it) => it.field);
    const tasks = !fields && items.some((it) => it.box);
    const html = items.map((it) => (fields ? fieldHtml(it, st) : itemHtml(it, st))).join('');
    const start = ordered ? Number.parseInt(first[2], 10) : 1;
    const attr = fields ? ' class="fields"' : tasks ? ' class="tasks"' : start !== 1 ? ` start="${start}"` : '';
    const tag = ordered ? 'ol' : 'ul';
    st.out.push(`<${tag}${attr}>${html}</${tag}>`);
    return k;
  }

  function nested(L, st) {
    if (!L.length) return '';
    const inner = { ...st, out: [] };
    walk(L, inner);
    return inner.out.join('');
  }

  function walk(L, st) {
    let i = 0;
    while (i < L.length) {
      const { t } = L[i];
      if (!t.trim()) i++;
      else if (FENCE.test(t)) i = fence(L, i, st);
      else if (HEADING.test(t)) i = heading(L, i, st);
      else if (RULE.test(t)) { st.out.push('<hr>'); i++; }
      else if (isTable(L, i)) i = table(L, i, st);
      else if (/^\s*>/.test(t)) i = quote(L, i, st);
      else if (ITEM.test(t)) i = list(L, i, st);
      else i = paragraph(L, i, st);
    }
  }

  function render(text, ctx) {
    const st = { ctx, out: [], toc: [], ids: new Set(), hidesReversibility: false };
    walk(lines(text), st);
    return { html: st.out.join('\n'), toc: st.toc };
  }

  /** The other files a text names, once each. */
  function links(text, from, paths) {
    const found = new Set();
    render(text, { path: from, paths, words: { hard: '', done: '', todo: '' }, onLink: (p) => found.add(p) });
    return [...found];
  }

  const api = { render, inline, resolve, links, lines, plain, esc, slugOf, isFence: (t) => FENCE.test(t) };
  if (typeof module !== 'undefined') module.exports = api;
  else root.BlueprintMarkdown = api;
})(typeof self !== 'undefined' ? self : this);
