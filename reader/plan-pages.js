/*
 * The data of the two pages the reader makes by itself.
 * - stagesOf(plan, loops, pages): the stages of plan.json, each with one segment per phase of its
 *   loop (the rules of the panel's hooks/panel/plan-data.ts), its topics, deadline and plain plan.
 * - hardOf(pages): the hard-to-change decisions — the one-way blocks of blueprint/decisions/, and the
 *   bold bullets of decisions.md and of the card's decisions that say so (the panel's rule) — each
 *   with the line it is on. Code and comments are left out. (The hooks read the same blocks with
 *   hooks/lib/decisions.js, which knows neither lines nor every kind of fence.)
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

const KEYS = { choice: 'choice', scelta: 'choice', reversibility: 'reversibility', 'reversibilità': 'reversibility', reversibilita: 'reversibility', 'decided by': 'by', 'deciso da': 'by' };
const DECISION = /^([a-z0-9]+(?:-[a-z0-9]+)*)\s+(?:—|–|--?)\s+(\S.*)$/;

/** `- **Key:** value` → its value, under the name the reader uses; the rest of the bullets is not asked for. */
function fieldOf(t) {
  const bullet = /^\s*[-*+]\s+(\S.*)$/.exec(t);
  const colon = bullet ? bullet[1].slice(0, 80).indexOf(':') : -1;
  if (colon < 0) return null;
  const key = bullet[1].slice(0, colon).replace(/\*/g, '').trim().toLowerCase();
  return { key: Object.hasOwn(KEYS, key) ? KEYS[key] : '', value: bullet[1].slice(colon + 1).replace(/^\*+/, '').trim().slice(0, 2000) };
}

/** The blocks `### id — question` of a text, with their fields and the line they begin at. */
function blocksOf(text) {
  const blocks = [];
  let block = null;
  let last = '';
  for (const { t, n, code } of lines(text)) {
    const heading = code ? null : headingOf(t);
    if (heading) {
      const m = heading.level === 3 ? DECISION.exec(heading.body) : null;
      block = m ? { line: n, question: m[2] } : null;
      if (block) blocks.push(block);
      last = '';
    } else if (block && !code) {
      const field = fieldOf(t);
      if (field) { last = field.key; if (last) block[last] = field.value; } else if (last && /^\s{2,}\S/.test(t) && block[last].length < 2000) block[last] += ` ${t.trim().slice(0, 2000)}`;
    }
  }
  return blocks;
}

function fromBlocks(page) {
  return blocksOf(page.text).filter((b) => /^one-way/i.test(b.reversibility || '')).map((b) => (
    { path: page.path, line: b.line, title: plain(b.question), choice: plain(b.choice || ''), date: dateIn(b.by || '', /(\d{4}-\d{2}-\d{2})/) }));
}

const isHardBullet = (line) => /^\s*[-*]\s+\*\*/.test(line) && HARD.test(line) && !NOT_HARD.test(line);
const openLines = (text) => lines(text).filter((l) => !l.code);

/** The bold words of a bullet; «Reversibility: one-way» is said of the title above it. */
function titleOf(bullet, above) {
  const bold = plain((/\*\*(.+?)\*\*/.exec(bullet) || ['', ''])[1]).replace(/:$/, '');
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
