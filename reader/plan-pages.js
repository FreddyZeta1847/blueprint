/*
 * The data of the two pages the reader makes by itself.
 * - stagesOf(plan, loops, pages): the stages of plan.json, each with one segment per phase of its
 *   loop (the rules of the panel's hooks/panel/plan-data.ts), its topics, deadline and plain plan.
 * - hardOf(pages): the hard-to-change decisions — the one-way blocks of blueprint/decisions/, and the
 *   bold bullets of decisions.md and of the card's decisions that say so (the panel's rule) — each
 *   with the line it is on. Code and comments are left out.
 * A missing or broken plan gives no stages: nothing here throws.
 */
const { parseDecisionBlocks } = require('../hooks/lib/decisions');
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

function fromBlocks(page) {
  const open = lines(page.text).map(({ t, n, code }) => ({ t: code ? '' : t, n }));
  const where = new Map(); // each id, the lines it has: the same id may come twice
  for (const { t, n } of open) {
    const id = (/^###\s+(\S+)\s/.exec(t) || [])[1];
    if (id) where.set(id, [...(where.get(id) || []).slice(-50), n]);
  }
  return parseDecisionBlocks(open.map(({ t }) => t).join('\n')).atoms.flatMap((a) => {
    const line = (where.get(a.id) || []).shift();
    if (!line || !/^one-way/.test(a.reversibility || '')) return [];
    return [{ path: page.path, line, title: plain(a.question), choice: plain(a.choice), date: dateIn(a.decided_on || '', /(\d{4}-\d{2}-\d{2})/) }];
  });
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
