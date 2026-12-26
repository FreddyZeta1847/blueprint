/*
 * What the panel draws from: the project's data in any format, every value of the type the schema
 * says, without what the panel never shows (documents, reviews and counts it reads by itself, the
 * technical half of the plans), with the loops of the stages and what the child sessions ticked.
 *
 *   panelData(projectDir) → { context, plan, stages, plans, decisions, architecture, contracts, loops,
 *                             children: { <stage id>: { <part>: [ids ticked in its own copy] } },
 *                             broken: [files that cannot be read] }
 *
 * A part is in `children` once its session has a worktree. Used by `node store/cli.js panel`, which
 * the panel runs when a file of the project changed (hooks/panel/project.ts).
 */
const fs = require('fs');
const path = require('path');
const files = require('./files');
const { loadAny, readPlanFile } = require('./convert');
const { childCopy, stepsOf } = require('./ops');
const loops = require('../data/loops.json');

const only = (item, keys) => Object.fromEntries(keys.filter((k) => item[k] !== undefined).map((k) => [k, item[k]]));

/** The half of a plan people follow: what each task needs and gives is for who writes the code. */
function plainPlan(plan) {
  const task = (t) => only(t, ['id', 'title', 'words', 'steps']);
  const letter = (l) => ({ ...only(l, ['id', 'title', 'words', 'session', 'correction', 'tests', 'done_when']), tasks: (l.tasks || []).map(task) });
  return { ...only(plan, ['words', 'goal', 'approach']), letters: (plan.letters || []).map(letter) };
}

/** Whether a child has its worktree: a removal on Windows may leave the folder behind, empty. */
const isThere = (dir) => { try { return fs.readdirSync(dir).length > 0; } catch { return false; } };

function ticked(projectDir, part, stage) {
  const copy = childCopy(projectDir, part, stage);
  let plan = null;
  try { plan = JSON.parse(files.textOf(copy)); } catch { /* half written: at the next look */ }
  plan = plan || readPlanFile(copy.replace(/\.json$/, '.md'));
  return stepsOf(plan).filter((s) => s.done).map((s) => s.id);
}

function childrenOf(projectDir, stages, open) {
  const found = {};
  for (const id of open) for (const part of (stages[id] || {}).parts || []) {
    const worktree = path.resolve(childCopy(projectDir, part, id), '..', '..', '..');
    if (isThere(worktree)) (found[id] = found[id] || {})[part] = ticked(projectDir, part, id);
  }
  return found;
}

function panelData(projectDir) {
  const data = files.sound(loadAny(projectDir));
  const open = ((data.plan || {}).stages || []).filter((s) => s.status === 'in_progress').map((s) => s.id);
  return {
    ...only(data, ['context', 'plan', 'stages', 'decisions', 'architecture', 'contracts']),
    plans: Object.fromEntries(Object.entries(data.plans).map(([id, p]) => [id, plainPlan(p)])),
    loops: loops.types,
    children: childrenOf(projectDir, data.stages, open),
    broken: data.broken.map((b) => b.file),
  };
}

module.exports = { panelData };
