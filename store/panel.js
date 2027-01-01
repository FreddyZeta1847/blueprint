/*
 * What the panel draws from: the project's data in any format, every value of the type the schema
 * says, without what the panel never shows (documents, reviews and counts it reads by itself, the
 * technical half of the plans), with the loops of the stages and what the child sessions ticked.
 *
 *   panelData(projectDir) → { context, plan, stages, plans, decisions, architecture, contracts, loops,
 *                             children: { <stage id>: { <part>: [ids ticked in its own copy] } },
 *                             folders: { <stage id>: its folder in stages/ }, null for a project still in Markdown
 *                             impact: { <decision id>: [names of the decisions and stages that rest on it] },
 *                             broken: [files that cannot be read] }
 *
 * A part is in `children` once its session has a worktree. Used by `node store/cli.js panel`, which
 * the panel runs when a file of the project changed (hooks/panel/project.ts).
 */
const fs = require('fs');
const files = require('./files');
const { loadAny } = require('./convert');
const { childDir, ticksIn } = require('./ops');
const { impactOf } = require('./impact');
const loops = require('../data/loops.json');

const only = (item, keys) => Object.fromEntries(keys.filter((k) => item[k] !== undefined).map((k) => [k, item[k]]));

/** The half of a plan people follow: what each task needs and gives is for who writes the code. */
function plainPlan(plan) {
  const task = (t) => only(t, ['id', 'title', 'words', 'steps']);
  const letter = (l) => ({ ...only(l, ['id', 'title', 'words', 'session', 'tests', 'no_tests', 'done_when']), tasks: (l.tasks || []).map(task) });
  return { ...only(plan, ['test_all']), letters: (plan.letters || []).map(letter) };
}

/** Whether a child has its worktree: a removal on Windows may leave the folder behind, empty. */
const isThere = (dir) => { try { return fs.readdirSync(dir).length > 0; } catch { return false; } };

function childrenOf(projectDir, stages, open) {
  const found = {};
  for (const id of open) for (const part of (stages[id] || {}).parts || []) {
    const copy = childDir(projectDir, part);
    if (files.isOwn(files.root(copy)) && isThere(copy)) (found[id] = found[id] || {})[part] = [...ticksIn(copy, id).keys()];
  }
  return found;
}

/** What rests on each decision, by name: the panel says it under the fields of the one being corrected. */
function impactsOf(data) {
  const nameOf = { decision: (id) => data.decisions.decisions.find((d) => d.id === id).title || id, stage: (id) => data.plan.stages.find((s) => s.id === id).name || id };
  return Object.fromEntries(data.decisions.decisions.map((d) => [d.id, impactOf(data, 'decision', d.id).map((x) => nameOf[x.kind](x.id))]).filter(([, on]) => on.length));
}

function panelData(projectDir) {
  const data = files.sound(loadAny(projectDir));
  const open = ((data.plan || {}).stages || []).filter((s) => s.status === 'in_progress').map((s) => s.id);
  return {
    ...only(data, ['context', 'plan', 'stages', 'decisions', 'architecture', 'contracts']),
    plans: Object.fromEntries(Object.entries(data.plans).map(([id, p]) => [id, plainPlan(p)])),
    loops: loops.types,
    folders: data.converted ? null : data.folders,
    impact: impactsOf(data),
    children: childrenOf(projectDir, data.stages, open),
    broken: data.broken.map((b) => b.file),
  };
}

module.exports = { panelData };
