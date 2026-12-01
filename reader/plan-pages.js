/*
 * The data of the two pages the reader makes by itself.
 * - stagesOf(plan, loops, pages): the stages of plan.json, each with one segment per phase of its
 *   loop (the rules of the panel's hooks/panel/plan-data.ts), its topics, deadline and plain plan.
 * - hardOf(pages): the hard-to-change decisions — the one-way blocks of blueprint/decisions/, and the
 *   bold bullets of decisions.md and of the card's decisions that say so (the panel's rule) — each
 *   with the line it is on.
 * A missing or broken plan gives no stages: nothing here throws.
 */
const { parseDecisionBlocks } = require('../hooks/lib/decisions');
const { lines, plain, isFence } = require('./page/markdown');

const HARD = /one-way|difficile da cambiare|irreversibil|hard to change/i;
const NOT_HARD = /two-way/i;
const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);

// ---------------------------------------------------------------- the stages

/** The phase a stage has reached: its own, or that of the topic being discussed. */
function phaseOf(stage, loop) {
  if (!loop || loop.cycle !== 'per_step') return stage.phase || '';
  const lead = list(stage.topics).find((t) => !t.done && t.phase);
  return lead ? lead.phase : '';
}

function segmentsOf(stage, loop) {
  const phases = loop ? loop.phases : [];
  const perStep = loop && loop.cycle === 'per_step';
  const skipped = new Set(list(stage.skipped).map((s) => s.id));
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
    const loop = loops && loops.types && loops.types[stage.type];
    const file = `plans/${stage.id}.md`;
    return {
      name: String(stage.name || stage.id || ''), type: String(stage.type || ''), status: String(stage.status || 'todo'),
      segments: segmentsOf(stage, loop), phases: loop ? loop.phases.map((p) => p.id) : [], phase: stage.status === 'in_progress' ? phaseOf(stage, loop) : '',
      topics: list(stage.topics).map((t) => ({ name: String(t.name || ''), done: t.done === true, postponed: String(t.postponed || '') })),
      deadline: String(stage.deadline || ''), plan: paths.has(file) ? file : '',
    };
  });
}

// ---------------------------------------------------------------- the hard-to-change decisions

/** The file's lines outside code fences, with their numbers. */
function openLines(text) {
  let mark = null;
  return lines(text).filter(({ t }) => {
    const fence = /^\s*(`{3,}|~{3,})/.exec(t);
    if (mark) { if (fence && fence[1].startsWith(mark)) mark = null; return false; }
    if (fence && isFence(t)) { mark = fence[1]; return false; }
    return true;
  });
}

function fromBlocks(page) {
  const open = openLines(page.text);
  return parseDecisionBlocks(page.text).atoms.filter((a) => a.reversibility === 'one-way').map((a) => {
    const at = open.find(({ t }) => t.startsWith('### ') && t.slice(4).trim().split(/\s/)[0] === a.id);
    return { path: page.path, line: at ? at.n : 1, title: plain(a.question), choice: plain(a.choice), by: a.decided_by || '', date: (/\d{4}-\d{2}-\d{2}/.exec(a.decided_on || '') || [''])[0] };
  });
}

const isHardBullet = (line) => /^\s*[-*]\s+\*\*/.test(line) && HARD.test(line) && !NOT_HARD.test(line);

function fromBullets(page, rows) {
  return rows.filter(({ t }) => isHardBullet(t)).map(({ t, n }) => ({
    path: page.path, line: n, title: plain((/\*\*(.+?)\*\*/.exec(t) || ['', ''])[1]), choice: '', by: '',
    date: (/(\d{4}-\d{2}-\d{2})[^\d]*$/.exec(t) || ['', ''])[1],
  }));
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

module.exports = { stagesOf, hardOf, isHardBullet, HARD, NOT_HARD };
