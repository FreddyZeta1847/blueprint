/*
 * The reader's search and «Cited by», a plain script for the page (reader/page/app.js) and for Node
 * (reader/build.js, the tests).
 * - search(pages, q, limit) → { hits: { path, line, text, heading }, total }: the lines that hold
 *   every word of q (accents, case and underscores ignored), headings first.
 * - highlight(text, q) → safe HTML with the words in <mark>, cut around the first one.
 * - backlinks(pages) → for each file that is named, the files that name it.
 */
(function (root) {
  const md = typeof module !== 'undefined' ? require('./markdown') : root.BlueprintMarkdown;
  const foldChar = (c) => c.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  const fold = (s) => [...String(s)].map(foldChar).join('');
  const wordsOf = (q) => fold(q).replace(/_/g, ' ').split(/\s+/).filter(Boolean);

  /** A line as it is shown: without its list mark, box, heading marks, table bars, inline marks and decision id. */
  function shown(t) {
    const body = t.replace(/^\s*(?:#{1,6}\s+|>\s*|(?:[-*+]|\d+[.)])\s+(?:\[[ xX]\]\s+)?)+/, '').replace(/^\s*\|/, '').replace(/\|\s*$/, '').replace(/\s*\|\s*/g, ' · ');
    return md.plain(body).replace(/^[a-z0-9]+(?:-[a-z0-9]+)+ — /, '');
  }

  function linesOf(page) {
    let heading = ''; let inFence = false;
    return md.lines(page.text).map(({ t, n }) => {
      if (md.isFence(t)) inFence = !inFence;
      const isHeading = !inFence && /^ {0,3}#{1,6}\s/.test(t);
      const text = shown(t);
      if (isHeading) heading = text;
      return { n, text, isHeading, heading: isHeading ? '' : heading, key: fold(t).replace(/_/g, ' ') + ' ' + fold(text) };
    });
  }

  // one search per key pressed: the lines of a file are prepared once
  const cache = new WeakMap();
  function prepared(page) {
    if (!cache.has(page)) cache.set(page, linesOf(page));
    return cache.get(page);
  }

  function search(pages, q, limit = 40) {
    const words = wordsOf(q);
    if (!words.length) return { hits: [], total: 0 };
    const titles = []; const others = [];
    for (const page of pages) {
      for (const l of prepared(page)) {
        if (!l.text || !words.every((w) => l.key.includes(w))) continue;
        (l.isHeading ? titles : others).push({ path: page.path, line: l.n, text: l.text, heading: l.heading });
      }
    }
    const all = [...titles, ...others];
    return { hits: all.slice(0, limit), total: all.length };
  }

  /** Where each word sits in the text, letter by letter: folding may shorten or lengthen a letter. */
  function marksOf(chars, words) {
    const on = new Array(chars.length).fill(false);
    const folded = chars.map(foldChar);
    for (let i = 0; i < chars.length; i++) {
      for (const w of words) {
        let k = i; let got = '';
        while (k < chars.length && got.length < w.length) got += folded[k++];
        if (got === w && folded[i]) on.fill(true, i, k);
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

  function backlinks(pages) {
    const paths = pages.map((p) => p.path);
    const found = new Map();
    for (const page of pages) for (const to of md.links(page.text, page.path, paths)) found.set(to, [...(found.get(to) || []), page.path]);
    return Object.fromEntries(found);
  }

  const api = { search, highlight, backlinks, fold };
  if (typeof module !== 'undefined') module.exports = api;
  else root.BlueprintSearch = api;
})(typeof self !== 'undefined' ? self : this);
