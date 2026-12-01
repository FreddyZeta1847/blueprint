/*
 * The text inside a block (bold, italic, struck, code, links), for the page and for Node. One scan
 * from left to right makes a list of tokens, emphasis is matched on that list (the CommonMark way),
 * and the list is drawn as safe HTML or as plain words. Every step is linear, or stops after a
 * number of tries; a text longer than any real one (LONG) is shown as it is, without being read.
 *
 * - inline(text, ctx) → HTML. ctx: { path, paths, onLink }. Everything goes through esc(); only the
 *   reader's own files and http/https addresses become links; a link never holds another.
 * - plain(text) → its words. resolve(target, from, paths) → the reader's file a target names.
 * - codeSpans(text) → where its code is: the blocks need it for the comments.
 */
(function (root) {
  const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ESCAPES[c]);
  const slugOf = (s) => String(s).toLowerCase().normalize('NFD').replace(/\p{M}/gu, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  const LONG = 200_000;
  const addTo = (map, key, value) => { if (!map.has(key)) map.set(key, []); map.get(key).push(value); };
  const decoded = (s) => { try { return decodeURIComponent(s); } catch { return null; } };

  // -------------------------------------------------------------- which file a target names

  const dirOf = (p) => p.slice(0, Math.max(0, p.lastIndexOf('/')));
  const stemOf = (p) => p.slice(p.lastIndexOf('/') + 1).replace(/\.md$/i, '').toLowerCase();
  function normal(p) {
    const out = [];
    for (const part of p.split('/')) {
      if (part === '..') { if (!out.length) return null; out.pop(); } else if (part && part !== '.') out.push(part);
    }
    return out.join('/');
  }

  const indexes = new WeakMap(); // one per list of files
  function indexOf(paths) {
    if (!indexes.has(paths)) {
      const byStem = new Map();
      for (const p of [...paths].sort()) for (const key of [stemOf(p), `${dirOf(p)}/${stemOf(p)}`]) if (!byStem.has(key)) byStem.set(key, p);
      indexes.set(paths, { all: new Set(paths), byStem });
    }
    return indexes.get(paths);
  }

  /** By path (from the file, then from blueprint/), then by name: the same folder first. */
  function resolve(target, from, paths) {
    if (target.length > 500) return null;
    const clean = decoded(target.split('#')[0].trim().replace(/\\/g, '/'));
    if (!clean) return null;
    const index = indexOf(paths);
    for (const name of /\.md$/i.test(clean) ? [clean] : [clean, `${clean}.md`]) {
      for (const p of [normal(`${dirOf(from)}/${name}`), normal(name), normal(name.replace(/^\.?\/?blueprint\//, ''))]) if (p && index.all.has(p)) return p;
    }
    if (clean.includes('/')) return null;
    return index.byStem.get(`${dirOf(from)}/${stemOf(clean)}`) || index.byStem.get(stemOf(clean)) || null;
  }

  /** What a target opens: { url } outside, { path, anchor } inside, or nothing. */
  function placeOf(target, ctx) {
    if (!ctx.paths) return null; // only the words are wanted
    const url = target.trim();
    if (/^https?:\/\//i.test(url)) return { url };
    if (/^[a-z][a-z0-9+.-]*:/i.test(url)) return null;
    const anchor = url.includes('#') ? decoded(url.slice(url.indexOf('#') + 1)) || '' : '';
    const path = url.startsWith('#') ? ctx.path : resolve(url, ctx.path, ctx.paths);
    return path ? { path, anchor } : null;
  }

  // -------------------------------------------------------------- code

  /** [start, end, length of the backticks] of every code span; a run with no twin, or behind a «\», is text. */
  function codeSpans(s) {
    const runs = [...s.matchAll(/`+/g)].map((m) => [m.index, m[0].length]);
    const byLength = new Map();
    runs.forEach(([, n], i) => addTo(byLength, n, i));
    const next = new Map(); // how far each length has been used: no twin is looked at twice
    const spans = [];
    for (let i = 0; i < runs.length; i++) {
      let [from, n] = runs[i];
      let bars = 0;
      while (s[from - 1 - bars] === '\\') bars++;
      if (bars % 2) { from++; n--; }
      const twins = byLength.get(n) || [];
      let k = next.get(n) || 0;
      while (k < twins.length && twins[k] <= i) k++;
      next.set(n, k);
      if (k === twins.length) continue;
      spans.push([from, runs[twins[k]][0] + n, n]);
      i = twins[k];
    }
    return spans;
  }

  function codeToken(raw, ctx) {
    const text = raw.trim();
    const path = ctx.paths && text.length < 500 && /\.md$/i.test(text) ? resolve(text, ctx.path, ctx.paths) : null;
    const code = { type: 'code', text };
    return path && path !== ctx.path ? { type: 'link', place: { path, anchor: '' }, body: [code] } : code;
  }

  // -------------------------------------------------------------- the scan

  const WIKI = /\[\[([^[\]|#\n]{1,300})(?:#([^[\]|\n]{0,300}))?(?:\|([^[\]\n]{0,300}))?\]\]/y;
  const AUTO = /<(https?:\/\/[^\s<>]{1,2000})>/iy;
  const URL = /https?:\/\/[^\s<>"'`]{1,2000}/iy;
  const ESCAPED = /[!-/:-@[-`{-~]/;
  const PUNCT = /[\p{P}\p{S}]/u;
  const at = (re, s, i) => { re.lastIndex = i; return re.exec(s); };
  const isWord = (c) => c !== undefined && /[\p{L}\p{N}]/u.test(c);

  function delimiter(s, i) {
    let n = 1;
    while (s[i + n] === s[i]) n++;
    const before = s[i - 1]; const after = s[i + n];
    const blank = (c) => c === undefined || /\s/.test(c);
    const punct = (c) => c !== undefined && PUNCT.test(c);
    const left = !blank(after) && (!punct(after) || blank(before) || punct(before));
    const right = !blank(before) && (!punct(before) || blank(after) || punct(after));
    const under = s[i] === '_';
    return { type: 'delim', ch: s[i], n, size: n, opens: under ? left && (!right || punct(before)) : left, closes: under ? right && (!left || punct(after)) : right, before: '', after: '' };
  }

  /** An address ends before its closing marks, and before a «)» that closes nothing in it. */
  function trimUrl(whole) {
    const url = whole.split('](')[0]; // it was the text of a link
    let end = url.length;
    let open = 0;
    for (const c of url) open += c === '(' ? 1 : c === ')' ? -1 : 0;
    for (; end > 0; end--) {
      const c = url[end - 1];
      if (c === ')' && open < 0) open++;
      else if (!'.,;:!?*_~»]'.includes(c)) break;
    }
    return url.slice(0, end);
  }

  /** What follows «](»: the target and where the link ends, or null. */
  function targetAt(s, from) {
    const stop = Math.min(s.length, from + 2000);
    let i = from;
    while (i < stop && /\s/.test(s[i])) i++;
    let target;
    if (s[i] === '<') {
      const end = s.slice(i, stop).indexOf('>');
      if (end < 0) return null;
      target = s.slice(i + 1, i + end);
      i += end + 1;
    } else {
      const start = i;
      for (let depth = 0; i < stop && !/\s/.test(s[i]); i++) {
        if (s[i] === '(') depth++;
        else if (s[i] === ')' && depth-- === 0) break;
      }
      target = s.slice(start, i);
    }
    while (i < stop && /\s/.test(s[i])) i++;
    const quote = { '"': '"', "'": "'", '(': ')' }[s[i]];
    if (quote && /\s/.test(s[i - 1])) {
      const end = s.slice(i + 1, stop).indexOf(quote);
      if (end < 0) return null;
      i += end + 2;
      while (i < stop && /\s/.test(s[i])) i++;
    }
    return s[i] === ')' && i < stop ? { target, end: i + 1 } : null;
  }

  function scan(s, ctx) {
    const out = []; const openers = [];
    let dead = 0; // the openers below this one hold a link already: no link in a link, and never a deep tree of them
    const spans = codeSpans(s);
    let span = 0; let text = '';
    const flush = () => { if (text) out.push({ type: 'text', text }); text = ''; };
    const push = (token) => { flush(); out.push(token); };
    let tries = 0; // targets read in vain: a text full of them is not worth reading further

    const closeBracket = (i) => {
      const opener = openers.pop();
      const alive = opener && (opener.image || openers.length >= dead);
      dead = Math.min(dead, openers.length);
      if (!alive) return 0;
      const found = s[i + 1] === '(' && tries < 200 ? targetAt(s, i + 2) : null;
      if (!found) { tries += s[i + 1] === '(' ? 1 : 0; return 0; }
      flush();
      const body = match(out.splice(opener.index + 1));
      out.pop();
      if (opener.image) out.push({ type: 'text', text: words(body) });
      else {
        out.push({ type: 'link', place: placeOf(found.target, ctx), body });
        dead = openers.length;
      }
      return found.end - i;
    };

    for (let i = 0; i < s.length;) {
      const c = s[i];
      while (span < spans.length && spans[span][0] < i) span++;
      if (c === '`') {
        const here = spans[span] && spans[span][0] === i ? spans[span] : null;
        if (here) { push(codeToken(s.slice(i + here[2], here[1] - here[2]), ctx)); i = here[1]; continue; }
        while (s[i] === '`') { text += '`'; i++; }
      } else if (c === '\\' && i + 1 < s.length && ESCAPED.test(s[i + 1]) && !(s[i + 1] === '.' && isWord(s[i - 1]) && isWord(s[i + 2]))) {
        text += s[i + 1];
        i += 2;
      } else if (c === '[' && s[i + 1] === '[' && at(WIKI, s, i)) {
        const m = at(WIKI, s, i);
        const path = ctx.paths ? resolve(m[1], ctx.path, ctx.paths) : null;
        push({ type: 'link', place: path ? { path, anchor: m[2] || '' } : null, body: [{ type: 'text', text: (m[3] || m[1]).trim() }] });
        i += m[0].length;
      } else if (c === '[' || (c === '!' && s[i + 1] === '[')) {
        push({ type: 'text', text: c === '!' ? '![' : '[' });
        openers.push({ index: out.length - 1, image: c === '!' });
        i += c === '!' ? 2 : 1;
      } else if (c === ']') {
        const length = closeBracket(i);
        if (!length) text += ']';
        i += length || 1;
      } else if (c === '<' && at(AUTO, s, i)) {
        const m = at(AUTO, s, i);
        push({ type: 'link', place: { url: m[1] }, body: [{ type: 'text', text: m[1] }] });
        i += m[0].length;
      } else if ((c === 'h' || c === 'H') && !isWord(s[i - 1]) && at(URL, s, i)) {
        const url = trimUrl(at(URL, s, i)[0]);
        if (url.length > 8) push({ type: 'link', place: { url }, body: [{ type: 'text', text: url }] }); else text += url || c;
        i += url.length || 1;
      } else if (c === '*' || c === '_' || c === '~') {
        const d = delimiter(s, i);
        push(d);
        i += d.n;
      } else { text += c; i++; }
    }
    flush();
    return match(out);
  }

  // -------------------------------------------------------------- emphasis

  const TAG = { 1: 'em', 2: 'strong' };
  const fits = (o, c) => o.ch === c.ch && o.opens && (c.ch === '~' ? o.n === 2 && c.n === 2 : !((o.closes || c.opens) && (o.size + c.size) % 3 === 0 && (o.size % 3 || c.size % 3)));

  /** Pairs the delimiters of a list of tokens; each keeps the tags it opens and closes. */
  function match(tokens) {
    const ds = tokens.filter((t) => t.type === 'delim' && !t.done);
    ds.forEach((d, i) => { d.prev = ds[i - 1] || null; d.next = ds[i + 1] || null; d.at = i; });
    const bottom = new Map();
    const drop = (d) => { if (d.prev) d.prev.next = d.next; if (d.next) d.next.prev = d.prev; };
    for (let c = ds[0]; c;) {
      if (!c.closes) { c = c.next; continue; }
      const key = `${c.ch}${c.opens}${c.size % 3}`;
      const floor = bottom.has(key) ? bottom.get(key) : -1;
      let o = c.prev;
      while (o && o.at > floor && !fits(o, c)) o = o.prev;
      if (!o || o.at <= floor) {
        bottom.set(key, c.prev ? c.prev.at : -1);
        const next = c.next;
        if (!c.opens) drop(c);
        c = next;
        continue;
      }
      const n = c.ch === '~' ? 2 : Math.min(2, o.n, c.n);
      const tag = c.ch === '~' ? 'del' : TAG[n];
      o.after = `<${tag}>${o.after}`;
      c.before += `</${tag}>`;
      o.n -= n;
      c.n -= n;
      o.next = c;
      c.prev = o;
      if (!o.n) drop(o);
      if (!c.n) { const next = c.next; drop(c); c = next; }
    }
    for (const d of ds) { d.done = true; d.prev = d.next = null; }
    return tokens;
  }

  // -------------------------------------------------------------- drawing

  function words(tokens) {
    return tokens.map((t) => (t.type === 'delim' ? t.ch.repeat(t.n) : t.type === 'link' ? words(t.body) : t.text)).join('');
  }

  function linkHtml(place, body, ctx) {
    if (!place) return body;
    if (place.url) return `<a href="${esc(place.url)}" target="_blank" rel="noopener noreferrer">${body}</a>`;
    if (ctx.onLink && place.path !== ctx.path) ctx.onLink(place.path);
    return `<a href="#${esc(encodeURIComponent(place.path))}" data-open="${esc(place.path)}"${place.anchor ? ` data-at="${esc(slugOf(place.anchor))}"` : ''}>${body}</a>`;
  }

  function draw(tokens, ctx, inLink) {
    return tokens.map((t) => {
      if (t.type === 'text') return esc(t.text);
      if (t.type === 'code') return `<code>${esc(t.text)}</code>`;
      if (t.type === 'delim') return t.before + esc(t.ch.repeat(t.n)) + t.after;
      const isLink = !inLink && t.place;
      const body = draw(t.body, ctx, inLink || isLink);
      return isLink ? linkHtml(t.place, body, ctx) : body;
    }).join('');
  }

  const inline = (s, ctx) => (s.length > LONG ? esc(s) : draw(scan(s, ctx), ctx, false));
  const plain = (s) => (s.length > LONG ? s : words(scan(s, {}))).trim();

  const api = { inline, plain, resolve, codeSpans, esc, slugOf };
  if (typeof module !== 'undefined') module.exports = api;
  else root.BlueprintInline = api;
})(typeof self !== 'undefined' ? self : this);
