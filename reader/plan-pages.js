/*
 * The data of the two pages the reader makes by itself.
 * - stagesOf(plan, loops, pages): the stages of plan.json, each with one segment per phase of its
 *   loop (the rules of the panel's hooks/panel/plan-data.ts), its topics, deadline and plain plan.
 * - hardOf(pages): the hard-to-change decisions — the one-way blocks of blueprint/decisions/, and the
 *   bold bullets of decisions.md and of the card's decisions that say so (the panel's rule) — each
 *   with the line it is on. Code and comments are left out. The blocks are read by the rules of
 *   hooks/lib/decisions.js, written again here because that one knows neither lines, nor comments,
 *   nor the frontmatter, nor every kind of fence, and trips on U+2028; a test compares the two, text
 *   by text.
 * A missing or broken plan gives no stages: nothing here throws.
 */
const { str } = require('./project');
const { lines, headingOf, plain } = require('./page/markdown');

const HARD = /one-way|difficile da cambiare|irreversibil|hard to change/i;
const NOT_HARD = /two-way/i;
const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);

// ---------------------------------------------------------------- the stages

/** The phase a stage has reached: its own, or that of the topic being discussed. */
function phaseOf(stage, loop) {
  if (!loop || loop.cycle !== 'per_step') return str(stage.phase);
  const lead = list(stage.topics).find((t) => !t.done && t.phase);
  return lead ? str(lead.phase) : '';
}

function segmentsOf(stage, loop) {
  const phases = loop ? loop.phases : [];
  const perStep = loop && loop.cycle === 'per_step';
  const skipped = new Set(perStep ? [] : list(stage.skipped).map((s) => s.id));
  const at = phases.findIndex((p) => p.id === phaseOf(stage, loop));
  return phases.map((p, i) => {
    if (stage.status === 'done') return skipped.has(p.id) || (!perStep && at >= 0 && i > at) ? 'skipped' : 'done';
    if (stage.status !== 'in_progress' || at < 0 || i > at) return 'todo';
    return i === at ? 'now' : skipped.has(p.id) ? 'skipped' : 'done';
  });
}

function stagesOf(plan, loops, pages) {
  const paths = new Set(pages.map((p) => p.path));
  return list(plan && plan.stages).map((stage) => {
    const type = str(stage.type);
    const loop = loops && loops.types && Object.hasOwn(loops.types, type) ? loops.types[type] : null;
    const file = `plans/${str(stage.id)}.md`;
    return {
      name: str(stage.name) || str(stage.id), type, status: str(stage.status) || 'todo',
      segments: segmentsOf(stage, loop), phases: loop ? loop.phases.map((p) => p.id) : [], phase: stage.status === 'in_progress' ? phaseOf(stage, loop) : '',
      topics: list(stage.topics).map((t) => ({ name: str(t.name), done: t.done === true, postponed: str(t.postponed) })),
      deadline: str(stage.deadline), plan: paths.has(file) ? file : '',
    };
  });
}

// ---------------------------------------------------------------- the hard-to-change decisions

const dateIn = (s, re) => (re.exec(s) || ['', ''])[1];

// every key of a block: a deeper one, or one after a stranger, is told from the words of the key above
const KEYS = new Map([
  ['choice', 'choice'], ['scelta', 'choice'], ['decided by', 'by'], ['deciso da', 'by'],
  ['reversibility', 'reversibility'], ['reversibilità', 'reversibility'], ['reversibilita', 'reversibility'],
  ...['rejected', 'alternative scartate', 'why', 'perché', 'perche', 'perchè', 'depends on', 'dipende da', 'used by', 'usata da', 'usato da', 'facts', 'fatti', 'stage', 'tappa'].map((k) => [k, k]),
]);
const TITLE = /^\S+\s+(?:—|–|--?)\s+(\S[^]*)$/;
const LONGEST = 2000;

/** The key a bullet's words begin with, and its value; nothing when it is no key. */
function keyOf(words) {
  const m = /^\*{0,2}([^*:]{1,80}?)\*{0,2}\s{0,9}:/.exec(words.slice(0, 100));
  const key = m && KEYS.get(m[1].trim().toLowerCase().replace(/\s+/g, ' '));
  return key ? { key, value: words.slice(m[0].length).trimStart().replace(/^\*{1,2}/, '').trim() } : null;
}

/** One line of a block: a key, a point below the last key, a line that goes on, or a stranger. */
function readLine(block, t) {
  const bullet = /^(\s*)[-*+]\s+([^]*)$/.exec(t);
  const { last } = block;
  if (!bullet) {
    if (last && /^\s{2,}\S/.test(t)) last.words.push(t.trim());
    return;
  }
  const indent = bullet[1].length;
  const field = !last || indent <= last.indent ? keyOf(bullet[2]) : null;
  if (field) {
    block.last = { indent, words: [field.value], points: [] };
    block.fields[field.key] = block.last;
  } else if (last && indent > last.indent) last.points.push(bullet[2].trim());
  else block.last = null;
}

/** The decisions `### id — question` of a text: those with a choice, and the line each begins at. */
function blocksOf(text) {
  const blocks = [];
  let block = null;
  for (const { t, n, code } of lines(text)) {
    if (code) continue;
    if (/^ {0,3}#{1,6}\s/.test(t)) { // up to three spaces before it, as Markdown and the checks
      const heading = headingOf(t);
      const m = heading && heading.level === 3 ? TITLE.exec(heading.body) : null;
      block = m ? { line: n, question: m[1], fields: {}, last: null } : null;
      if (block) blocks.push(block);
    } else if (block) readLine(block, t);
  }
  const valueOf = ({ fields }, key) => (fields[key] ? [...fields[key].words, ...fields[key].points].join(' ').trim().slice(0, LONGEST) : '');
  return blocks.map((b) => ({ ...b, choice: valueOf(b, 'choice'), by: valueOf(b, 'by'), reversibility: valueOf(b, 'reversibility') })).filter((b) => b.choice);
}

function fromBlocks(page) {
  return blocksOf(page.text).filter((b) => /^one-way/.test(b.reversibility.toLowerCase().replace(/[`*]/g, '').replace(/[\s_]+/g, '-'))).map((b) => (
    { path: page.path, line: b.line, title: plain(b.question), choice: plain(b.choice), date: dateIn(b.by, /(\d{4}-\d{2}-\d{2})/) }));
}

const isHardBullet = (line) => /^\s*[-*]\s+\*\*/.test(line) && HARD.test(line) && !NOT_HARD.test(line);
const openLines = (text) => lines(text).filter((l) => !l.code);

/** The bold words of a bullet; «Reversibility: one-way» is said of the title above it. */
function titleOf(bullet, above) {
  const bold = plain((/\*\*([^]+?)\*\*/.exec(bullet) || ['', ''])[1]).replace(/:$/, '');
  return /^reversibilit/i.test(bold) && above ? above : bold;
}

function fromBullets(page, rows) {
  let above = '';
  return rows.flatMap(({ t, n }) => {
    const heading = headingOf(t);
    if (heading) above = plain(heading.body);
    if (!isHardBullet(t)) return [];
    return [{ path: page.path, line: n, title: titleOf(t, above), choice: '', date: dateIn(t, /(\d{4}-\d{2}-\d{2})\D*$/) }];
  });
}

/** The card's lines under «## Decisions» / «## Decisioni», up to the next level-2 title. */
function cardDecisions(text) {
  let inside = false;
  return openLines(text).filter(({ t }) => {
    if (/^##\s/.test(t)) { inside = /^##\s+(Decisions|Decisioni)\s*$/i.test(t); return false; }
    return inside;
  });
}

function hardOf(pages) {
  return pages.flatMap((page) => {
    if (page.path.startsWith('decisions/')) return fromBlocks(page);
    if (page.path === 'decisions.md') return fromBullets(page, openLines(page.text));
    return page.path === 'context.md' ? fromBullets(page, cardDecisions(page.text)) : [];
  });
}

module.exports = { stagesOf, hardOf, HARD, NOT_HARD };
