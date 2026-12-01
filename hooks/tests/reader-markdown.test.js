/*
 * Tests of the reader's Markdown (reader/page/markdown.js): every element the real blueprint/
 * folders use, the three kinds of links between files, and the safety rules (a text never becomes
 * HTML or code, only http/https addresses and the reader's own files can be clicked).
 *
 * Run: node --test hooks/tests/reader-markdown.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { render, inline, resolve, links, esc, slugOf, lines, titleAt } = require('../../reader/page/markdown');

const PATHS = ['context.md', 'decisions.md', 'plans/soci.md', 'decisions/foundations/DB/DB.md', 'decisions/foundations/DB/DB--details.md', 'decisions/contracts/API.md', 'a/NOTE.md', 'b/NOTE.md', 'perché no.md'];
const ctx = (over = {}) => ({ path: 'context.md', paths: PATHS, words: { hard: 'difficile da cambiare', done: 'fatto', todo: 'da fare' }, ...over });
const html = (text, over) => render(text, ctx(over)).html;
/** The HTML without line numbers, for short expectations. */
const bare = (text, over) => html(text, over).replace(/ data-l="\d+"/g, '').replace(/\n/g, '');
const at = (s, over) => inline(s, ctx(over));

// ---------------------------------------------------------------- blocks

test('headings: ids, unique ids, the index of the page', () => {
  const r = render('# Uno\n## Due è qui\n## Due è qui\n##### Cinque\n', ctx());
  assert.deepEqual(r.toc, [{ n: 2, id: 'due-e-qui', text: 'Due è qui' }, { n: 2, id: 'due-e-qui-2', text: 'Due è qui' }]);
  assert.match(r.html, /<h1 id="uno" data-l="1">Uno<\/h1>/);
  assert.match(r.html, /<h5 id="cinque" data-l="4">/);
  assert.equal(new Set(r.html.match(/id="[^"]+"/g)).size, 4);
});

test('ids stay unique when a heading already carries a number', () => {
  const ids = render('## A\n## A 2\n## A\n', ctx()).toc.map((t) => t.id);
  assert.equal(new Set(ids).size, 3);
});

test('the index shows plain words, not markup', () => {
  assert.equal(render('## **A** `b` [c](x) [[DB]]\n', ctx()).toc[0].text, 'A b c DB');
});

test('paragraphs join their lines; a blank line ends them', () => {
  assert.equal(bare('uno\ndue\n\ntre'), '<p>uno due</p><p>tre</p>');
});

test('lines that begin with a key («Size: medium») keep their own line; any other paragraph does not', () => {
  assert.equal(bare('Confirmed: 2026-11-16\nSize: medium — una mod\n  più un pezzo\nPerché no: **x**'), '<p>Confirmed: 2026-11-16<br>Size: medium — una mod più un pezzo<br>Perché no: <strong>x</strong></p>');
  assert.equal(bare('**Data:** oggi\n**Decisa da**: me'), '<p><strong>Data:</strong> oggi<br><strong>Decisa da</strong>: me</p>');
  for (const text of ['Nota: una riga\nche continua', 'testo\nNota: una riga\nAltra: due', 'alle 10:30\ne alle 11:30', 'vai su https://a.it\nhttps://b.it']) assert.ok(!bare(text).includes('<br>'), text);
  assert.equal(bare('Nota: **a\nb: c** x'), '<p>Nota: <strong>a b: c</strong> x</p>', 'a mark that spans two keys is not cut');
  const t = Date.now();
  html(`${'a '.repeat(100_000)}:\n`.repeat(5));
  html('Size: medium **x**\n'.repeat(20_000));
  assert.ok(Date.now() - t < 1500, `${Date.now() - t} ms`);
});

test('lists: bullets, numbers with their start, three levels', () => {
  assert.equal(bare('- a\n- b'), '<ul><li>a</li><li>b</li></ul>');
  assert.equal(bare('1. a\n2. b'), '<ol><li>a</li><li>b</li></ol>');
  assert.equal(bare('3. a'), '<ol start="3"><li>a</li></ol>');
  assert.equal(bare('- a\n  - b\n    - c\n- d'), '<ul><li>a<ul><li>b<ul><li>c</li></ul></li></ul></li><li>d</li></ul>');
  assert.equal(bare('1. a\n   - b\n2. c'), '<ol><li>a<ul><li>b</li></ul></li><li>c</li></ol>');
});

test('lists: wrapped lines, a blank line between items, the paragraph after', () => {
  assert.equal(bare('- a\n  continua\n- b'), '<ul><li>a continua</li><li>b</li></ul>');
  assert.equal(bare('- a\n\n- b\n\nfine'), '<ul><li>a</li><li>b</li></ul><p>fine</p>');
  assert.equal(bare('testo\n- a'), '<p>testo</p><ul><li>a</li></ul>');
  assert.equal(bare('- a\n## T'), '<ul><li>a</li></ul><h2 id="t">T</h2>');
});

test('a list item may hold a fence', () => {
  assert.equal(bare('- a\n  ```js\n  x < 1\n  ```\n- b'), '<ul><li>a<pre><code>x &lt; 1</code></pre></li><li>b</li></ul>');
});

test('boxes: done and to do are told by words too, the explanation goes below', () => {
  const out = bare('- [x] A1.1 Fatto\n  spiegazione\n- [ ] A1.2 **No**');
  assert.match(out, /^<ul class="tasks"><li class="task done">.*<span class="sr">fatto<\/span>.*A1\.1 Fatto<small>spiegazione<\/small>/);
  assert.match(out, /<li class="task">.*<span class="sr">da fare<\/span>.*A1\.2 <strong>No<\/strong>/);
});

test('a decision: question as title, its id as anchor, its fields in a frame', () => {
  const text = '### db-engine — Quale database?\n- **Scelta:** PostgreSQL\n- **Reversibilità:** one-way\n- **Perché:** relazionale\n  davvero\n';
  const r = render(text, ctx({ hard: [1] }));
  assert.match(r.html, /<h3 id="db-engine" data-full="db-engine-quale-database" data-l="1">Quale database\?<span class="oneway">/);
  assert.match(r.html, /<li class="field pick" data-l="2"><span>Scelta<\/span><div>PostgreSQL<\/div><\/li>/);
  assert.ok(!r.html.includes('one-way'), 'the mark already says it');
  assert.match(r.html, /relazionale davvero/);
  assert.match(html(text), /one-way/); // without the mark the line stays
});

test('a title that only looks like a decision keeps its words', () => {
  assert.match(html('### regole — sezione due\ntesto'), /<h3 id="regole-sezione-due"[^>]*>regole — sezione due<\/h3>/);
});

test('a hard bullet of the single decisions file carries the mark', () => {
  assert.match(html('- **Dati in Italia** — perché', { hard: [1] }), /<strong>Dati in Italia<\/strong><span class="oneway">/);
  assert.ok(!html('- **Dati in Italia** — perché').includes('oneway'));
});

test('tables: cells, escaped bars, bars in code, missing cells', () => {
  assert.equal(bare('| A | B |\n|---|:-:|\n| 1 | a\\|b |\n| `x\\|y` |'),
    '<div class="tab"><table><thead><tr><th>A</th><th>B</th></tr></thead><tbody><tr><td>1</td><td>a|b</td></tr><tr><td><code>x|y</code></td><td></td></tr></tbody></table></div>');
  assert.equal(bare('una | riga\nnormale'), '<p>una | riga normale</p>');
});

test('quotes, rules and fences', () => {
  assert.equal(bare('> a\n> - b'), '<blockquote><p>a</p><ul><li>b</li></ul></blockquote>');
  assert.equal(bare('a\n\n---\n\nb'), '<p>a</p><hr><p>b</p>');
  assert.equal(bare('```mermaid\ngraph <x>\n# no\n```'), '<pre><code>graph &lt;x&gt;# no</code></pre>');
  assert.equal(bare('~~~\n```\n~~~'), '<pre><code>```</code></pre>');
  assert.equal(bare('````\n```\n````'), '<pre><code>```</code></pre>');
  assert.equal(bare('```\nmai chiuso'), '<pre><code>mai chiuso</code></pre>');
});

test('the frontmatter and the HTML comments are not shown; line numbers stay those of the file', () => {
  const text = '---\ntags: [index]\n---\n\n# T\n<!-- nota\nlunga -->\ntesto';
  assert.equal(bare(text), '<h1 id="t">T</h1><p>testo</p>');
  assert.match(html(text), /<h1 id="t" data-l="5">/);
  assert.match(html(text), /<p data-l="8">/);
  assert.match(bare('---\nmai chiuso'), /<hr><p>mai chiuso<\/p>/);
  assert.match(bare('<!-- mai chiuso\ntesto'), /mai chiuso/);
  assert.match(bare('```\n<!-- codice -->\n```'), /&lt;!-- codice --&gt;/);
});

test('every block, item and row carries its line', () => {
  const out = html('# T\n\n- a\n- b\n\n| A |\n|---|\n| 1 |\n\n> q\n\np');
  for (const n of [1, 3, 4, 8, 10, 12]) assert.ok(out.includes(`data-l="${n}"`), `line ${n}`);
});

test('nothing to show', () => {
  assert.deepEqual(render('', ctx()), { html: '', toc: [] });
  assert.equal(lines('a\nb').length, 2);
});

// ---------------------------------------------------------------- inside the blocks

test('bold, italic, struck, code, one inside the other', () => {
  assert.equal(at('**a *b* c** e *d*'), '<strong>a <em>b</em> c</strong> e <em>d</em>');
  assert.equal(at('~~**a**~~'), '<del><strong>a</strong></del>');
  assert.equal(at('`**x** <b>`'), '<code>**x** &lt;b&gt;</code>');
  assert.equal(at('`` a`b ``'), '<code>a`b</code>');
  assert.equal(at('2 * 3 * 4, a_b_c, _si_'), '2 * 3 * 4, a_b_c, <em>si</em>');
  assert.equal(at('**a'), '**a');
  assert.equal(at('\\*no\\*'), '*no*');
});

test('links between the files: Markdown, [[name]], a path in backticks', () => {
  const to = (p) => `<a href="#${encodeURIComponent(p)}" data-open="${p}"`;
  assert.equal(at('[il piano](plans/soci.md)'), `${to('plans/soci.md')}>il piano</a>`);
  assert.equal(at('[x](blueprint/plans/soci.md)'), `${to('plans/soci.md')}>x</a>`);
  assert.equal(at('[x](../plans/soci.md)', { path: 'decisions/x.md' }), `${to('plans/soci.md')}>x</a>`);
  assert.equal(at('[[DB]]'), `${to('decisions/foundations/DB/DB.md')}>DB</a>`);
  assert.equal(at('[[db--details|i dettagli]]'), `${to('decisions/foundations/DB/DB--details.md')}>i dettagli</a>`);
  assert.equal(at('[[API#Forma dei dati]]'), `${to('decisions/contracts/API.md')} data-at="forma-dei-dati">API</a>`);
  assert.equal(at('`plans/soci.md`'), `${to('plans/soci.md')}><code>plans/soci.md</code></a>`);
  assert.equal(at('[x](perch%C3%A9%20no.md)'), `${to('perché no.md')}>x</a>`);
  assert.equal(at('[x](#due-e-qui)'), `${to('context.md')} data-at="due-e-qui">x</a>`);
});

test('the same name in two folders: the same folder first, then the first path', () => {
  assert.equal(resolve('NOTE', 'b/altro.md', PATHS), 'b/NOTE.md');
  assert.equal(resolve('NOTE', 'context.md', PATHS), 'a/NOTE.md');
});

test('a link that leads nowhere is only text', () => {
  assert.equal(at('[[MANCA]] [x](manca.md) `manca.md`'), 'MANCA x <code>manca.md</code>');
  assert.equal(at('[x](%E0%A4%A)'), 'x');
});

test('addresses: http and https open outside, every other scheme is only text', () => {
  const out = '<a href="https://a.it/x?b=1&amp;c=2" target="_blank" rel="noopener noreferrer">';
  assert.equal(at('[sito](https://a.it/x?b=1&c=2)'), `${out}sito</a>`);
  assert.equal(at('vai su https://a.it/x?b=1&c=2.'), `vai su ${out}https://a.it/x?b=1&amp;c=2</a>.`);
  for (const bad of ['javascript:alert(1)', 'JaVaScRiPt:alert(1)', 'data:text/html,x', 'vbscript:x', 'file:///c:/x', ' javascript:x', 'java\tscript:x']) {
    assert.ok(!at(`[x](${bad})`).includes('href'), bad);
  }
});

test('a text never becomes HTML', () => {
  assert.equal(at('<img src=x onerror=alert(1)>'), '&lt;img src=x onerror=alert(1)&gt;');
  assert.ok(!at('[x](https://a.it/"onmouseover="x)').includes('"onmouseover'));
  assert.ok(!at('[[DB|<b>x</b>]]').includes('<b>'));
  assert.ok(!at('![<script>](x)').includes('<script>'));
  assert.ok(!html('# <script>x</script>').includes('<script>'));
  assert.ok(!html('| <b> |\n|---|\n| "<i>" |').includes('<i>'));
  assert.ok(!html('- **<u>k</u>:** v').includes('<u>'));
  // before, between and after a mark too
  assert.equal(at('<b> **x** <i> `y` <u>'), '&lt;b&gt; <strong>x</strong> &lt;i&gt; <code>y</code> &lt;u&gt;');
  assert.equal(at('<b> https://a.it/ <i>').match(/<[biu]>/), null);
  // an address with a scheme is never looked up among the files, even if one is called so
  assert.ok(!at('[x](javascript:x.md)', { paths: ['javascript:x.md'] }).includes('href'));
  assert.equal(esc('<>&"\''),'&lt;&gt;&amp;&quot;&#39;');
});

test('an image is only its words', () => {
  assert.equal(at('![il logo](logo.png)'), 'il logo');
});

test('links: the files a text names, once each, code fences left out', () => {
  const text = '[[DB]] e `plans/soci.md` e [x](decisions.md) e [[DB]]\n```\n[[API]]\n```\n| [[API]] |\n|---|\n- `context.md`';
  assert.deepEqual(links(text, 'context.md', PATHS).sort(), ['decisions.md', 'decisions/contracts/API.md', 'decisions/foundations/DB/DB.md', 'plans/soci.md'].sort());
});

// ---------------------------------------------------------------- review round 1

test('three backticks closed on their own line are code, not an open fence', () => {
  assert.equal(bare('```npm i```\n\n## T'), '<p><code>npm i</code></p><h2 id="t">T</h2>');
});

test('no link inside a link: the outer one wins', () => {
  const one = (s) => (s.match(/<a /g) || []).length;
  const out = at('[`decisions.md`](plans/soci.md)');
  assert.equal(one(out), 1);
  assert.match(out, /data-open="plans\/soci\.md"/);
  assert.equal(one(at('[vai su https://a.it](plans/soci.md)')), 1);
  assert.equal(one(at('[[[DB]]](plans/soci.md)')), 1);
});

test('anchors: percent-encoded and in GitHub\'s style', () => {
  assert.match(at('[x](decisions.md#perch%C3%A9)'), /data-at="perche"/);
  assert.match(at('[x](#larea-admin)'), /data-at="larea-admin"/);
});

test('emphasis never closes inside code', () => {
  assert.equal(at('**`a/**/b.js`**'), '<strong><code>a/**/b.js</code></strong>');
  assert.equal(at('*see `a/*.js` x*'), '<em>see <code>a/*.js</code> x</em>');
  assert.equal(at('_see `a_b` x_'), '<em>see <code>a_b</code> x</em>');
});

test('nested lists with tabs and with two-digit numbers', () => {
  assert.equal(bare('- a\n\t- b\n\t\t- c'), '<ul><li>a<ul><li>b<ul><li>c</li></ul></li></ul></li></ul>');
  assert.equal(bare('10. a\n  - b\n    - c'), '<ol start="10"><li>a<ul><li>b<ul><li>c</li></ul></li></ul></li></ol>');
});

test('a numbered list of bold keys keeps its numbers', () => {
  assert.equal(bare('1. **Chi:** io\n2. **Cosa:** x'), '<ol><li><strong>Chi:</strong> io</li><li><strong>Cosa:</strong> x</li></ol>');
});

test('a frame row that is hard to change carries the mark, and its key keeps its code', () => {
  assert.match(html('- **Titolo:** x one-way', { hard: [1] }), /class="oneway"/);
  assert.match(bare('- **`foo`:** x'), /<span><code>foo<\/code><\/span>/);
});

test('bold across the two lines of a box', () => {
  const out = bare('- [ ] **A long\n  bold** text');
  assert.ok(!out.includes('**'), out);
  assert.match(out, /<strong>A long bold<\/strong> text/);
});

test('a fence on the line of its item', () => {
  assert.equal(bare('- ```js\n  x\n  ```\n- b'), '<ul><li><pre><code>x</code></pre></li><li>b</li></ul>');
});

test('comments in the middle of a line, two on a line, and in an item', () => {
  assert.equal(bare('a <!-- x --> b <!-- y --> c'), '<p>a  b  c</p>');
  assert.equal(bare('- a <!-- x\ny --> b'), '<ul><li>a b</li></ul>');
  assert.equal(at('`<!-- x -->`'), '<code>&lt;!-- x --&gt;</code>');
  assert.equal(bare('`<!-- x -->` fine'), '<p><code>&lt;!-- x --&gt;</code> fine</p>');
});

test('common forms', () => {
  assert.equal(at('***x***'), '<em><strong>x</strong></em>');
  assert.equal(at('__x__'), '<strong>x</strong>');
  assert.equal(at('\\< \\" \\$ \\:'), '&lt; &quot; $ :');
  assert.equal(at('Projects\\.claude'), 'Projects\\.claude'); // a Windows path, not an escape
  assert.match(at('<https://a.it/x>'), /^<a href="https:\/\/a\.it\/x"[^>]*>https:\/\/a\.it\/x<\/a>$/);
  assert.match(at('https://x.it/a_(b)'), /href="https:\/\/x\.it\/a_\(b\)"/);
  assert.match(at('(https://x.it/a)'), /href="https:\/\/x\.it\/a"/);
  assert.match(at("[t](decisions.md 'titolo')"), /data-open="decisions\.md"/);
  assert.match(at('[t](<perché no.md>)'), /data-open="perché no\.md"/);
});

test('the rows of a table end where another block begins', () => {
  assert.match(bare('| A |\n|---|\n| 1 |\n## H | y'), /<\/table><\/div><h2/);
  assert.match(bare('| A |\n|---|\n| 1 |\n- x | y'), /<\/table><\/div><ul>/);
});

test('every quote in an attribute is escaped, in a file name too', () => {
  const name = 'a"onmouseover="x.md';
  const out = at('[[a"onmouseover="x]]', { paths: [name] });
  assert.ok(!out.includes('"onmouseover="'), out);
});

test('lines() says which lines are code, whatever the fence', () => {
  const code = (text) => lines(text).filter((l) => l.code).map((l) => l.n);
  assert.deepEqual(code('a\n````\n```\nb\n````\nc'), [2, 3, 4, 5]);
  assert.deepEqual(code('~~~\n```\n~~~\nb'), [1, 2, 3]);
  assert.deepEqual(code('```\n```js\n```\nb'), [1, 2, 3]);
  assert.deepEqual(code('- ```js\n  x\n  ```\nb'), [1, 2, 3]);
  assert.deepEqual(code('```npm i```\nb'), []);
});

test('the index of the page holds levels 2 and 3 only', () => {
  assert.deepEqual(render('## A\n### B\n#### C\n', ctx()).toc.map((t) => t.n), [2, 3]);
});

// ---------------------------------------------------------------- review round 2

test('a short line of marks and spaces is read at once', () => {
  const t = Date.now();
  for (const [mark, n, gap] of [['+', 10, 8], ['-', 12, 8], ['*', 8, 13], ['-', 9, 10], ['1.', 12, 8], ['>', 40, 8]]) lines(`${`${mark}${' '.repeat(gap)}`.repeat(n)}x`);
  lines(`-${' '.repeat(100_000)}x`);
  lines(`- ${' '.repeat(1000)}\n`.repeat(1000));
  assert.ok(Date.now() - t < 500, `${Date.now() - t} ms`);
});

test('an address in the text of a link does not eat the link', () => {
  assert.match(at('[https://example.com](https://example.com)'), /^<a href="https:\/\/example\.com" [^>]*>https:\/\/example\.com<\/a>$/);
  assert.match(at('[see https://a.com](plans/soci.md)'), /^<a href="#plans%2Fsoci\.md" data-open="plans\/soci\.md">see https:\/\/a\.com<\/a>$/);
  assert.equal(at('![https://a.com](x.png)'), 'https://a.com');
  assert.deepEqual(links('| [https://a.com](plans/soci.md) |\n|---|', 'context.md', PATHS), ['plans/soci.md']);
});

test('a backtick after a backslash opens no code', () => {
  assert.equal(at('usa \\` e poi `codice` fine'), 'usa ` e poi <code>codice</code> fine');
  assert.equal(at('\\``x`'), '`<code>x</code>');
  assert.equal(at('`a\\` b'), '<code>a\\</code> b');
  assert.equal(at('\\\\`x`'), '\\<code>x</code>', 'an even number of them hides nothing');
});

test('a comment begun in the middle of a line never swallows the rest', () => {
  const text = 'Intro <!-- todo\n\n```mermaid\nA --> B\n```\n\ntesto dopo\n';
  const out = bare(text);
  assert.match(out, /Intro &lt;!-- todo/);
  assert.match(out, /<pre><code>A --&gt; B<\/code><\/pre><p>testo dopo<\/p>/);
  assert.equal(bare('a <!-- b\nc --> d'), '<p>a d</p>'); // the same paragraph: it is one
  assert.equal(bare('<!--\n\n# no\n\n-->\nsi'), '<p>si</p>'); // from the beginning of a line it may be long
  assert.match(bare('a <!-- b\n\nc --> d'), /a &lt;!-- b/, 'a blank line ends the paragraph');
  assert.match(bare('a <!-- b\n```\nc --> d\n```'), /a &lt;!-- b/, 'a fence does too');
});

test('a comment at the beginning of an item, of a box, of a quote or after another comment may be long', () => {
  for (const before of ['1. ', '10) ', '- ', '- [ ] ', '* [x] ', '> ', '<!-- y --> ']) {
    const out = bare(`${before}<!-- a\n\nb -->\n\nfine`);
    assert.ok(!/&lt;!--|b --/.test(out) && out.endsWith('<p>fine</p>'), `${before}: ${out}`);
  }
});

test('a comment after a mark, never closed, does not reach past a code block', () => {
  for (const before of ['1. ', '- ', '- [ ] ', '> ', '> > ', '<!-- y --> ']) {
    const out = bare(`${before}<!-- x\n\n### Titolo\n\n\`\`\`mermaid\nA --> B\n\`\`\`\n`);
    assert.match(out, /<h3 id="titolo">Titolo<\/h3><pre><code>A --&gt; B/, before);
  }
  const many = '- <!-- x\n'.repeat(60_000);
  const t = Date.now();
  lines(many);
  assert.ok(Date.now() - t < 1000, `${Date.now() - t} ms`);
});

test('the title a link asks for: the same id, then the whole title, then without dashes', () => {
  const title = (id, full) => ({ id, dataset: { full } });
  const all = [title('x', 'a-b'), title('ab', 'q'), title('a-b', 'r'), title('l-area', undefined)];
  assert.equal(titleAt(all, 'a-b'), all[2]);
  assert.equal(titleAt(all.slice(0, 2), 'a-b'), all[0]);
  assert.equal(titleAt(all, 'larea'), all[3]);
  assert.equal(titleAt(all, 'manca'), undefined);
});

test('a separator inside a line (copied from a chat) hides neither a title nor an item', () => {
  const LS = String.fromCharCode(0x2028);
  assert.match(html(`## a${LS}b`), /^<h2 /);
  assert.match(html(`## a${LS}`), /^<h2 /);
  assert.match(html(`- a${LS}b`), /^<ul><li /);
  assert.equal(bare(`~~~ a${LS}b\nx\n~~~\ny`), '<pre><code>x</code></pre><p>y</p>');
  assert.match(html(`- [x] a${LS}b`), /class="task done"/);
  assert.match(html(`### a-b — Q${LS}x\n- **Choice:** c\n`), /<h3 id="a-b"/);
});

test('links inside links, without end, never exhaust the memory of the calls', () => {
  const out = at(`${'['.repeat(20_000)}x${'](#)'.repeat(20_000)}`);
  assert.equal((out.match(/<a /g) || []).length, 1);
});

test('a long paragraph and a deep list keep their links and never become HTML', () => {
  const long = `<img src=x> [[DB]] ${'parola '.repeat(5000)}`;
  assert.match(at(long), /data-open="decisions\/foundations\/DB\/DB\.md"/);
  for (const text of [long, `<img src=x>${'a'.repeat(300_000)}`]) assert.ok(!at(text).includes('<img'));
  const deep = html(`${'- '.repeat(40)}<img src=x> in fondo`);
  assert.ok(!deep.includes('<img'));
  assert.match(deep, /in fondo/);
});

test('a field with no space after its key is still a field', () => {
  assert.equal(bare('- **Choice:**x\n- **Why:** y'), '<ul class="fields"><li class="field pick"><span>Choice</span><div>x</div></li><li class="field"><span>Why</span><div>y</div></li></ul>');
});

test('a fence in a quote keeps what it holds, and ends with the quote', () => {
  assert.equal(bare('> ```\n> <!-- x -->\n> ```\ntesto'), '<blockquote><pre><code>&lt;!-- x --&gt;</code></pre></blockquote><p>testo</p>');
  assert.deepEqual(lines('> ```\n> a\nfuori <!-- c -->\n').map((l) => l.code), [true, true, false, false]);
  assert.equal(lines('> ```\n> a\nfuori <!-- c -->\n')[2].t, 'fuori ');
  assert.deepEqual(lines('> ```\n> a\n> ```\n> dopo').map((l) => l.code), [true, true, true, false]);
});

test('a decision can be reached by its whole title too', () => {
  const out = html('### db-engine — Quale database?\n- **Scelta:** x\n');
  assert.match(out, /<h3 id="db-engine" data-full="db-engine-quale-database"/);
});

test('after a hard decision, the «two-way» of the next one is shown', () => {
  const block = (id, rev) => `### ${id} — Q?\n- **Scelta:** x\n- **Reversibilità:** ${rev}\n`;
  const out = html(block('a-b', 'one-way') + block('c-d', 'two-way'), { hard: [1] });
  assert.ok(!out.includes('one-way<') && out.includes('two-way'));
});

test('small forms', () => {
  assert.equal(bare('## A ##'), '<h2 id="a">A</h2>');
  assert.equal(bare('# C#'), '<h1 id="c">C#</h1>');
  assert.equal(bare('- a\nb'), '<ul><li>a b</li></ul>');
  assert.equal(bare('- a\n1. b'), '<ul><li>a</li></ul><ol><li>b</li></ol>');
  assert.equal(html('  ```\n    a\n   b\n  ```').match(/<code>([^]*)<\/code>/)[1], '  a\n b');
  assert.equal(html('- a\n  ```\nx\n  ```\n- b').match(/<code>([^]*?)<\/code>/)[1], 'x');
  assert.match(html('### a-b — T\ntesto\n### c-d — D\n- **Scelta:** x\n'), /<h3 id="a-b-t"[^>]*>a-b — T<\/h3>/);
  assert.equal(resolve('NOTE', 'b/x.md', [...PATHS].reverse()), 'b/NOTE.md');
  assert.equal(resolve('note', 'b/x.md', PATHS), 'b/NOTE.md');
  assert.equal((at('[a [b](plans/soci.md) c](decisions.md)').match(/<a /g) || []).length, 1);
});

test('many pieces of code before a comment, many files with one name: quick', () => {
  const t = Date.now();
  lines(`${'`a` '.repeat(25_000)}<!-- x -->`);
  const same = Array.from({ length: 3000 }, (_, i) => `d${i}/x.md`);
  links('[[x]] '.repeat(30_000), 'd1500/y.md', same);
  lines('<!-- a --> `x` '.repeat(70_000)); // a megabyte of comments and code on one line
  assert.ok(Date.now() - t < 2500, `${Date.now() - t} ms`);
});

test('hostile texts: linear, never a stack overflow', () => {
  const N = 100_000;
  const hostile = {
    heading: `# a${' '.repeat(N)}b`, dashes: `${'- '.repeat(N / 2)}x`, rowRule: `|\n${'|-'.repeat(N / 2)}x`, url: `https://${'.'.repeat(N)}a`,
    link: `[a](${' '.repeat(N)}`, wiki: '[[a'.repeat(N / 3), brackets: '['.repeat(N), closed: '[a]('.repeat(N / 4), image: '!['.repeat(N / 2), bold: '**a '.repeat(N / 4),
    mixed: '*a_b~~c'.repeat(N / 7), ticks: Array.from({ length: 400 }, (_, i) => '`'.repeat(i + 1)).join(' '), comments: '<!-- a\n'.repeat(N / 7), inline: 'a <!-- '.repeat(N / 7),
    titles: '# a\n'.repeat(N / 4), decisions: '### a — b\n'.repeat(N / 10), wide: `${'|a'.repeat(5000)}\n${'|-'.repeat(5000)}\n${'|\n'.repeat(5000)}`,
    up: `\`${'../'.repeat(N / 3)}a.md\``, quotes: '>'.repeat(5000), nested: `${'- '.repeat(5000)}a`, deep: Array.from({ length: 1500 }, (_, i) => `${' '.repeat(i)}- a`).join('\n'),
    // just under the length that is shown as it is: they are really read
    pairs: '*a '.repeat(33_000) + 'b_ '.repeat(30_000), apart: '` \''.repeat(66_000), open: '[a]('.repeat(49_000),
    under: '_a '.repeat(N / 3), tilde: '~~a '.repeat(N / 4), html: '<'.repeat(N), slash: '\\'.repeat(N), plain: `## ${'!['.repeat(N / 2)}`,
  };
  for (const [name, text] of Object.entries(hostile)) {
    const t = Date.now();
    render(text, ctx());
    assert.ok(Date.now() - t < 1500, `${name}: ${Date.now() - t} ms`);
  }
});

test('slugOf', () => {
  assert.equal(slugOf('Perché «no»? 3.7.0'), 'perche-no-3-7-0');
});

test('a long text with many marks is quick', () => {
  const t = Date.now();
  html('**a'.repeat(3000));
  html('[a'.repeat(3000));
  html('`'.repeat(3000) + 'x');
  html(('- a\n' + '  '.repeat(20) + '- b\n').repeat(300));
  assert.ok(Date.now() - t < 3000, `${Date.now() - t} ms`);
});
