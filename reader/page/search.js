/*
 * The reader's search, over everything the project knows: stages, decisions, plans, architecture,
 * contracts, context and documents. A plain script for the page (reader/page/app.js) and for Node
 * (the tests).
 * - entriesOf(data, words) → [{ kind, title, text, to }]: what can be found, and the address of each
 *   (`words`: how the questions of the context and the architecture are called on the page).
 * - find(entries, q, limit) → { hits, total }: those that hold every word of q (accents, case and
 *   underscores ignored); first the ones whose title does.
 * - highlight(text, q) → safe HTML with the words in <mark>, cut around the first one.
 */
(function (root) {
  const md = typeof module !== 'undefined' ? require('./markdown') : root.BlueprintMarkdown;
  const foldChar = (c) => c.toLowerCase().normalize('NFD').replace(/\p{M}/gu, '');
  const fold = (s) => foldChar(String(s)).replace(/_/g, ' ');
  const wordsOf = (q) => fold(q).split(/\s+/).filter(Boolean);
  const address = (...parts) => `#/${parts.map(encodeURIComponent).join('/')}`;

  /** Every text inside a value, joined: nothing written in the data is out of reach. */
  function textsIn(value) {
    if (typeof value === 'string') return [value];
    if (Array.isArray(value)) return value.flatMap(textsIn);
    return value && typeof value === 'object' ? Object.values(value).flatMap(textsIn) : [];
  }

  function entriesOf(data, words = {}) {
    const out = [];
    const add = (kind, title, value, ...to) => { if (title) out.push({ kind, title: md.plain(String(title)), texts: textsIn(value), to: address(...to) }); };
    for (const s of (data.plan && data.plan.stages) || []) {
      add('stage', s.name, data.stages[s.id], 'stages', s.id);
      const { letters = [], ...plan } = data.plans[s.id] || {};
      if (textsIn(plan).length) add('letter', s.name, plan, 'stages', s.id, 'plan');
      for (const l of letters) {
        const { tasks, ...letter } = l;
        add('letter', `${l.id}. ${l.title}`, [s.name, letter], 'stages', s.id, 'plan');
        for (const t of tasks || []) add('task', `${t.id}. ${t.title}`, [s.name, t], 'stages', s.id, 'plan');
      }
    }
    for (const d of data.decisions.decisions) add('decision', d.title || d.question, d, 'decision', d.id);
    for (const a of data.decisions.areas) add('area', a.name, a, 'decisions', 'behaviour', a.id);
    const { elements, groups, ...whole } = data.architecture;
    if (textsIn(whole).length) add('element', words.architecture || 'architecture', whole, 'architecture');
    for (const e of elements) add('element', e.name, e, 'architecture', e.id);
    for (const c of data.contracts.contracts) add('contract', c.title, c, 'contracts', c.id);
    for (const p of data.contracts.paths) add('path', p.name, p, 'paths', p.id);
    for (const a of (data.context && data.context.answers) || []) add('context', a.title || words[`q_${a.id}`] || a.id, [a.text, a.id], 'context');
    for (const [id, d] of Object.entries(data.documents)) {
      add('document', d.title, [d.words, d.stage], 'documents', id);
      (d.sections || []).forEach((s, i) => add('document', s.title ? `${d.title}: ${s.title}` : d.title, s.text, 'documents', id, `s${i}`));
    }
    return out;
  }

  // one search per key pressed: the texts are folded once
  const cache = new WeakMap();
  function prepared(e) {
    if (!cache.has(e)) cache.set(e, { title: fold(e.title), whole: fold([e.title, ...e.texts].join('\n')) });
    return cache.get(e);
  }

  /** The piece of text to show under a title: the one that holds most of the words asked for. */
  function pieceOf(e, words) {
    let best = ''; let most = 0;
    for (const t of e.texts) for (const line of t.split('\n')) {
      const n = words.filter((x) => fold(line).includes(x)).length;
      if (n > most) { most = n; best = line; }
    }
    return md.plain((best || e.texts.find((t) => t.includes(' ')) || '').slice(0, 2000));
  }

  function find(entries, q, limit = 40) {
    const words = wordsOf(q);
    if (!words.length) return { hits: [], total: 0 };
    const rank = (e) => { const p = prepared(e); return words.every((x) => p.title.includes(x)) ? (p.title.startsWith(words[0]) ? 0 : 1) : 2; };
    const all = entries.filter((e) => words.every((x) => prepared(e).whole.includes(x))).map((e) => [rank(e), e]).sort((a, b) => a[0] - b[0]).map(([, e]) => e);
    return { hits: all.slice(0, limit).map((e) => ({ kind: e.kind, title: e.title, to: e.to, text: pieceOf(e, words) })), total: all.length };
  }

  /** Where each word sits in the text, letter by letter: folding may shorten or lengthen a letter. */
  function marksOf(chars, words) {
    const on = new Array(chars.length).fill(false);
    const folded = chars.map((c) => fold(c));
    for (let i = 0; i < chars.length; i++) {
      for (const x of words) {
        let k = i; let got = '';
        while (k < chars.length && got.length < x.length) got += folded[k++];
        if (got === x && folded[i]) on.fill(true, i, k);
      }
    }
    return on;
  }

  function highlight(text, q) {
    const chars = [...text];
    const on = marksOf(chars, wordsOf(q));
    const first = Math.max(0, on.indexOf(true));
    let from = 0;
    if (first > 60) { const space = chars.lastIndexOf(' ', first - 40); from = space < 0 ? first : space + 1; }
    const to = Math.min(chars.length, from + 140);
    let out = from ? '… ' : '';
    for (let i = from; i < to;) {
      let k = i;
      while (k < to && on[k] === on[i]) k++;
      const piece = md.esc(chars.slice(i, k).join(''));
      out += on[i] ? `<mark>${piece}</mark>` : piece;
      i = k;
    }
    return to < chars.length ? `${out} …` : out;
  }

  const api = { entriesOf, find, highlight };
  if (typeof module !== 'undefined') module.exports = api;
  else root.BlueprintSearch = api;
})(typeof self !== 'undefined' ? self : this);
