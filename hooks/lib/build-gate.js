/*
 * Blueprint hooks — the gate at the end of the build (3.7.1), rule 7 of plan-guard.
 *
 * Ticking the plain plan is the rule Claude forgets most, and nothing checked it. An implementation
 * stage leaves `build` only when blueprint/plans/<stage id>.md has no open box, and every box a
 * child ticked in its copy (.claude/worktrees/<part>/blueprint/plans/<stage id>.md) is ticked there.
 *
 *   gateProblems(next, previous, projectDir, loops) -> string[]   the reasons to refuse the write
 *
 * It checks facts, not the truth of a tick. No plain plan, or no boxes in it: nothing to check.
 */
const path = require('path');
const { readText, slug } = require('./common');
const { proseLines } = require('./decisions');

const MAX_NAMES = 4;
const BOX = /^\s*[-*+]\s+\[([ xX])\]\s+(\S[^]*)$/;
// a line of the letter with a box by mistake, not a sub-task: its Test and «Finita quando» lines
const NO_TASK = /^\**\s*(?:finita quando|done when|test\b)[^:]{0,80}:/i;

/** Map: a box's name («A1.2», or its words) → ticked. A name written twice is ticked when all are. */
function boxesOf(text) {
  const boxes = new Map();
  for (const line of proseLines(text || '')) {
    const m = BOX.exec(line);
    if (!m || NO_TASK.test(m[2])) continue;
    const named = /^([A-Z]+\d+(?:\.\d+)*)\b/.exec(m[2]);
    const name = named ? named[1] : `«${m[2].trim().slice(0, 60)}»`;
    boxes.set(name, m[1] !== ' ' && boxes.get(name) !== false);
  }
  return boxes;
}

function listed(names) {
  const more = names.length > MAX_NAMES ? ` (+${names.length - MAX_NAMES} more)` : '';
  return names.slice(0, MAX_NAMES).join(', ') + more;
}

const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const stagesOf = (plan) => (isObject(plan) && Array.isArray(plan.stages) ? plan.stages.filter(isObject) : []);

function leavesBuild(stage, before, loops) {
  if (stage.type !== 'implementation' || !before || before.type !== stage.type || before.phase !== 'build') return false;
  const ids = loops.types.implementation.phases.map((p) => p.id);
  return ids.indexOf(stage.phase) > ids.indexOf('build');
}

function problemsOf(stage, projectDir) {
  const plain = `blueprint/plans/${stage.id}.md`;
  const boxes = boxesOf(readText(path.join(projectDir, plain)));
  const open = new Set([...boxes].filter(([, ticked]) => !ticked).map(([name]) => name));
  const who = `rule 7: stage «${stage.name || stage.id}» cannot leave build`;
  const problems = [];
  for (const part of (Array.isArray(stage.independent_parts) ? stage.independent_parts : []).map(slug)) {
    const copy = `.claude/worktrees/${part}/${plain}`;
    const ticked = [...boxesOf(readText(path.join(projectDir, copy)))].filter(([, t]) => t).map(([name]) => name);
    const missing = ticked.filter((name) => open.delete(name));
    if (missing.length) problems.push(`${who}: the child «${part}» ticked ${listed(missing)} in ${copy}. Check its work and carry the ticks into ${plain}.`);
  }
  if (open.size) {
    problems.push(`${who}: ${listed([...open])} not ticked in ${plain}. Tick a box when its work is done; if the work was dropped, remove the box with the user's OK; a box that is not work of the build (tests, review, first use, the pull request) becomes a plain line.`);
  }
  return problems;
}

function gateProblems(next, previous, projectDir, loops) {
  const before = new Map(stagesOf(previous).map((s) => [s.id, s]));
  return stagesOf(next).filter((s) => leavesBuild(s, before.get(s.id), loops)).flatMap((s) => problemsOf(s, projectDir));
}

module.exports = { gateProblems };
