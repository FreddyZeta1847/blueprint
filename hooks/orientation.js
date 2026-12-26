/*
 * SessionStart hook — Blueprint orientation (v3, short on purpose).
 *
 * Injects at most ~1.5 KB, because every byte here is paid in every session and an oversized
 * injection gets truncated to a preview (TEST-FINDINGS R1-04). Claude must never have to
 * remember where the work stands: it reads it from blueprint/plan.json here.
 *
 *   - with blueprint/plan.json (at most ~3 lines): project · stage i/n «name» (type) · phase and/or
 *     topics done (no counter when the stage has no topics) · deadline (overdue?) · new notes the user left; then where the plan
 *     lives; and, when the current stage is still `todo`, the "not opened yet" instruction;
 *   - with a decisions folder (blueprint/decisions/, or a legacy vault-<project>/): the discussion to resume
 *     (_current-task.md) and a capped digest of confirmed one-way decisions;
 *   - since 4.0.0 all of this is JSON (store/): the lines are the same, with the tools that read and
 *     write it, and the digest of its decisions; a project still in Markdown is to be converted;
 *   - the context card (lib/card.js): a draft → resume
 *     get-context, with its open points; confirmed but no plan yet → go on with create-plan;
 *   - no plan and no card: one line — every new request starts with get-context (a tiny one: one
 *     line saying it is done directly, no files). Blueprint is the start of every piece of work, so this line
 *     appears in every project where the plugin is enabled.
 *   - in a linked worktree (lib/common.js worktreeOf): a child always reads the main folder's live
 *     plan; any other worktree its own plan, else the main folder's. A child session is a worktree named after a part of the
 *     stage built in parallel: one line says so and, while it builds without its copy of the plain
 *     plan, one line tells it to warn the main session (it cannot write outside its folder); with
 *     the copy, one line names its letters and the technical plan (3.9.0). With the JSON format there
 *     is nothing to copy: `tick` keeps its ticks in its folder. Any
 *     other worktree (the main session opened in one) only learns where the plan is;
 *   - apart from that budget, the rules of the phase an implementation stage is in (3.7.1,
 *     lib/phase-rules.js): a compaction takes them away, so they are told again after it.
 * The current stage is the first `in_progress` one, else the first `todo` one.
 * Errors never fail the session (exit 0).
 *
 * Usage: SessionStart hook in hooks/hooks.json. Reads the payload's `cwd` (or
 * CLAUDE_PROJECT_DIR) to find the project. Output: JSON hookSpecificOutput.additionalContext.
 */

const fs = require('fs');
const path = require('path');
const { readStdinJson, projectDirOf, findVaultRoot, formatOf, storeCommand, blueprintDirOf, worktreeOf, slug, readPlan, relInside, readText, readJson, asShown, visible, toPosix } = require('./lib/common');
const { loadLoops, currentStage } = require('./lib/plan');
const { readCard, openList } = require('./lib/card');
const { lettersOf } = require('./lib/parts');
const { deliver, ROOM } = require('./lib/phase-rules');
const files = require('../store/files');
const { ID } = require('../store/rules');

const BUDGET = 1500;
const LOAD_SKILL = 'Load `blueprint:using-blueprint` before any Blueprint step.';
const TOOLS = `Its data is JSON in blueprint/: never open or write those files, use the tools \`read\`, \`save\`, \`move\`, \`tick\` (or ${storeCommand()} help).`;
const TO_CONVERT = '[Blueprint] This project still keeps its data in Markdown; Blueprint now writes JSON. Before working on it propose to the user, in one line, to convert it (`/blueprint:convert`: nothing is lost, the old files stay in blueprint/archive/). If they say no, go on with the files as they are.';
const NOT_OPENED = 'Not opened yet: when the user goes on with the plan, say its name and topics (if any) and start; wait only if you need something from them (missing context, a real choice). Never list its phases or explain how you will work.';

// ---------------------------------------------------------------- the plan

function today() {
  const d = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const notesFile = (projectDir) => (formatOf(projectDir) === 'json' ? 'project/notes.json' : 'notes.json');

function unreadNotes(projectDir) {
  const notes = readJson(path.join(blueprintDirOf(projectDir), notesFile(projectDir)), null);
  const list = notes && Array.isArray(notes.notes) ? notes.notes : [];
  return list.filter((n) => n && n.read !== true).length;
}

function progressOf(stage, loops) {
  const topics = Array.isArray(stage.topics) ? stage.topics : [];
  const done = topics.filter((t) => t && t.done === true).length;
  const loop = loops && loops.types && loops.types[stage.type];
  const perStep = loop ? loop.cycle === 'per_step' : stage.phase === undefined;
  const parts = [];
  if (!perStep && stage.phase) parts.push(`phase ${asShown(stage.phase, 20)}`);
  if (topics.length) parts.push(`topics ${done}/${topics.length}`);
  return parts;
}

function deadlineOf(stage) {
  if (typeof stage.deadline !== 'string' || !stage.deadline) return [];
  const overdue = stage.status !== 'done' && stage.deadline < today();
  return [`deadline ${asShown(stage.deadline, 20)}${overdue ? ' (overdue)' : ''}`];
}

/** `where` names the plan file as this session reaches it; `focus` is a child's own stage. */
function planLines(projectDir, plan, where = 'blueprint/plan.json', focus = null) {
  if (plan.unreadable) {
    return [`[Blueprint] ${where} is unreadable (not valid JSON, or no "stages"). Fix it before relying on the plan.`, LOAD_SKILL];
  }
  const project = asShown(plan.project, 80) || 'This project';
  const notes = unreadNotes(projectDir);
  const noteLine = notes ? [`${notes} new note${notes > 1 ? 's' : ''} (${where.replace(/plan\.json$/, notesFile(projectDir))})`] : [];
  const current = focus ? { stage: focus, index: plan.stages.indexOf(focus), total: plan.stages.length } : currentStage(plan);
  if (!current) {
    return [[`[Blueprint] ${project} · every stage is done or postponed: ask the user what comes next`, ...noteLine].join(' · '), LOAD_SKILL];
  }
  const { stage, index, total } = current;
  const first = [
    `[Blueprint] ${project}`,
    `stage ${index + 1}/${total} «${asShown(stage.name || stage.id, 80)}» (${asShown(stage.type, 20)})`,
    ...progressOf(stage, loadLoops()),
    ...deadlineOf(stage),
    ...noteLine,
  ].join(' · ');
  const isJson = formatOf(projectDir) === 'json';
  const lines = [first, `${isJson ? TOOLS : `Plan: ${where} (written only by the main session, checked by the plan-guard).`} ${LOAD_SKILL}`];
  if (stage.status === 'todo') lines.push(NOT_OPENED);
  return lines;
}

// ---------------------------------------------------------------- the vault

function resumeHint(vaultRoot, vaultName) {
  const text = readText(path.join(vaultRoot, '_current-task.md'));
  if (!text) return [];
  const body = text.replace(/^---[\s\S]*?---\s*/, '').trim().replace(/^# Current Task$/, ''); // the scaffold's bare title is no discussion
  if (!body) return [];
  const heading = (body.match(/^#+\s*(.+)$/m) || [])[1];
  return [`Open discussion to resume: ${vaultName}/_current-task.md${heading ? ` (${heading.slice(0, 80)})` : ''}`];
}

/** What the user decided and is hard to change, the important ones first, in the JSON format. */
function hardOnes(projectDir) {
  const { decisions } = files.sound(files.load(projectDir)).decisions;
  return decisions.filter((d) => ID.test(d.id) && d.hard && ['user', 'rule'].includes(d.by) && !d.retired).sort((a, b) => Number(Boolean(b.important)) - Number(Boolean(a.important)))
    .map((d) => `${d.id.slice(0, 60)} → ${asShown(d.short || d.choice, 90)}`);
}

function confirmedOnes(vaultRoot) {
  const index = readJson(path.join(vaultRoot, '_index', 'decisions.json'), null);
  const items = [];
  for (const body of Object.values((index && index.features) || {})) {
    for (const a of (body && body.atoms) || []) {
      if (!a || !a.axis) continue;
      const confirmed = a.status === 'ratified' || a.status === 'locked';
      if ((confirmed && a.reversibility === 'one-way') || a.status === 'locked') items.push(`${asShown(a.axis, 60)} → ${asShown(a.choice, 60)}`);
    }
  }
  return items;
}

function digestLines(items, room, rest) {
  if (!items.length) return [];
  const header = 'Decisions hard to change, as recorded in this project (internal — never show raw):';
  const lines = [header];
  let used = header.length + 1;
  let shown = 0;
  for (const item of items) {
    const line = `- ${item}`;
    if (used + line.length + 1 + 40 > room) break;
    lines.push(line);
    used += line.length + 1;
    shown++;
  }
  if (shown < items.length) lines.push(`(+${items.length - shown} more${rest})`);
  return shown ? lines : [];
}

function vaultLines(projectDir, vaultRoot, hasPlan) {
  const vaultName = relInside(projectDir, vaultRoot) || path.basename(vaultRoot);
  const head = hasPlan ? [] : [`[Blueprint] This project keeps its decisions in ${vaultName}/. ${LOAD_SKILL}`];
  let resume = [];
  try { resume = resumeHint(vaultRoot, vaultName); } catch { resume = []; }
  return [...head, ...resume];
}

// ---------------------------------------------------------------- the context card

const NEW_REQUEST = '[Blueprint] No plan here: every new request starts with `blueprint:get-context` (a tiny one: one line saying it is done directly, no files).';

function cardLines(projectDir, hasPlan, hasHead) {
  const card = readCard(projectDir);
  const load = hasHead ? '' : ` ${LOAD_SKILL}`;
  if (card && !card.confirmed) {
    const open = openList(card);
    return [`[Blueprint] Context in progress: blueprint/${card.file} is a draft. Resume \`blueprint:get-context\`${open ? ` (open points: ${open})` : ' (draw the conclusions and ask for the confirmation)'}.${load}`];
  }
  if (hasPlan) return [];
  if (card) return [`[Blueprint] Context confirmed, no plan yet: go on with \`blueprint:create-plan\`.${load}`];
  return [`${NEW_REQUEST}${load}`];
}

// ---------------------------------------------------------------- child sessions

/**
 * The stage built in parallel: of the running ones with independent parts, the first being worked on
 * (one may only wait for the user's check, issue 13), else the first. The panel's rule (plan-data.ts).
 */
function parallelStage(plan) {
  const stages = plan && !plan.unreadable && Array.isArray(plan.stages) ? plan.stages : [];
  const running = stages.filter((s) => s && s.status === 'in_progress' && Array.isArray(s.independent_parts) && s.independent_parts.length > 0);
  return running.find((s) => ['build', 'test', 'review'].includes(s.phase)) || running[0] || null;
}

/** A child is a worktree named after a part of the parallel stage («Area admin» → area-admin). */
function isChild(wt, plan) {
  const stage = parallelStage(plan);
  return Boolean(wt && stage && stage.independent_parts.some((p) => slug(p) === wt.name));
}

/**
 * In a worktree: who it is and where the plan lives. Only a child is told to write inside its
 * folder alone; another worktree (the main session opened in one) only learns where the plan is.
 */
function worktreeLines(wt, own, plan) {
  if (!wt) return [];
  const where = own ? 'this folder' : `${toPosix(wt.main)}/blueprint`;
  if (isChild(wt, plan)) return [`[Blueprint] Child session «${wt.name}»: the plan lives in ${where} (read it; write only inside this folder).`];
  return own ? [] : [`[Blueprint] Worktree of ${toPosix(wt.main)}: the plan lives in ${where}.`];
}

/**
 * A child building a parallel stage needs its own copy of the plain plan to tick: it cannot write
 * outside its folder, and a worktree has no copy when blueprint/ is not committed.
 */
function copyLines(wt, plan) {
  if (!isChild(wt, plan) || formatOf(wt.main) === 'json') return [];
  const stage = parallelStage(plan);
  if (stage.type !== 'implementation' || stage.phase !== 'build') return [];
  const rel = `blueprint/plans/${stage.id}.md`;
  if (fs.existsSync(path.join(wt.root, rel))) return [];
  return [`[Blueprint] No copy of the plain plan in this folder (${rel}): you cannot tick your sub-tasks and must not write outside this folder. Say so in your report to the main session and stop.`];
}

/** What a child builds: its letters, and where the technical plan says how (3.9.0). */
function workLines(wt, plan) {
  if (!isChild(wt, plan)) return [];
  const { id } = parallelStage(plan);
  if (formatOf(wt.main) === 'json') {
    const mine = ((files.sound(files.load(wt.main)).plans[id] || {}).letters || []).filter((l) => /^[A-Z]{1,2}$/.test(l.id) && slug(l.session || '') === wt.name).map((l) => l.id);
    return mine.length ? [`[Blueprint] Your work: ${mine.join(', ')} of the plan of «${id}». For each: read plan (id: "${id}", part: "${mine[0]}"), then its tasks one by one (part: "${mine[0]}1"): files, names and steps are there. Mark every sub-task as done with \`tick\`; nothing else of blueprint/ is yours to write.`] : [];
  }
  const at = (dir, file) => path.join(dir, 'blueprint', 'plans', file);
  const letters = lettersOf(readText(at(wt.root, `${id}.md`)) || '', wt.name);
  if (!letters.length) return [];
  const technical = [wt.root, wt.main].map((dir) => at(dir, `${id}--technical.md`)).find((f) => fs.existsSync(f));
  const how = technical ? ` How to build them, and the files you may touch, are in the same chapters of ${toPosix(technical)}.` : '';
  return [`[Blueprint] Your work: ${letters.join(', ')} of blueprint/plans/${id}.md (tick them in this folder).${how}`];
}

// ---------------------------------------------------------------- assembly

/**
 * The plan this session goes by. A child reads the main folder's live plan (only the main session
 * writes it; its own copy, if blueprint/ is committed, is as old as its first commit). Any other
 * worktree (the main session opened in one) keeps its own plan, and falls back to the main folder's
 * when it has none.
 */
function planFor(projectDir) {
  const wt = worktreeOf(projectDir);
  const mainPlan = wt ? readPlan(wt.main) : null;
  const ownPlan = readPlan(projectDir);
  const plan = isChild(wt, mainPlan) ? mainPlan : ownPlan || mainPlan;
  return { wt, plan, own: Boolean(plan) && plan === ownPlan };
}

/** The rules of the phase the work is in (3.7.1): told at every start, and at a resume only if never told. */
function phaseRules(input, projectDir, { wt, plan }, room) {
  if (!plan || plan.unreadable) return [];
  const child = isChild(wt, plan);
  const stages = child ? [parallelStage(plan)] : plan.stages;
  const options = { session: input && input.session_id, dir: projectDir, always: !input || input.source !== 'resume', room, child };
  return deliver(stages, { ...options, prefix: '[Blueprint] ' });
}

const planDirOf = (projectDir, { wt, plan, own }) => (plan && !own ? wt.main : projectDir);

/** Where the work is. */
function whereLines(projectDir, found) {
  const { wt, plan, own } = found;
  const planDir = planDirOf(projectDir, found);
  const vaultRoot = findVaultRoot(projectDir);
  let lines = [];
  const where = planDir === projectDir ? undefined : `${toPosix(planDir)}/blueprint/plan.json`;
  const focus = isChild(wt, plan) ? parallelStage(plan) : null;
  try { if (plan) lines = [...worktreeLines(wt, own, plan), ...planLines(planDir, plan, where, focus), ...copyLines(wt, plan), ...workLines(wt, plan)]; } catch { lines = []; }
  if (vaultRoot) lines.push(...vaultLines(projectDir, vaultRoot, Boolean(plan)));
  try { lines.push(...cardLines(projectDir, Boolean(plan), Boolean(plan || vaultRoot))); } catch { /* never fail the session */ }
  if (!focus && formatOf(planDir) === 'markdown') lines.push(TO_CONVERT);
  const out = lines.join('\n');
  return out.length <= BUDGET ? out : out.slice(0, BUDGET - 1) + '…';
}

/** The decisions hard to change, as far as `room` goes; a session that builds a part has its contracts. */
function decisionLines(projectDir, found, room) {
  const planDir = planDirOf(projectDir, found);
  const vaultRoot = findVaultRoot(projectDir);
  try {
    if (formatOf(planDir) === 'json') return isChild(found.wt, found.plan) ? [] : digestLines(hardOnes(planDir), room, ': read decisions, hard: true');
    return vaultRoot ? digestLines(confirmedOnes(vaultRoot), room, ' in _index/decisions.json') : [];
  } catch { return []; }
}

try {
  const input = readStdinJson();
  const projectDir = projectDirOf(input);
  const found = planFor(projectDir);
  const where = whereLines(projectDir, found);
  let rules = [];
  const start = (input && input.cwd) || projectDir;
  const away = where && path.relative(path.resolve(start), projectDir) !== '' ? `[Blueprint] This session is in a subfolder: the project's blueprint/ is ${toPosix(projectDir)}/blueprint/.` : '';
  try { rules = phaseRules(input, projectDir, found, ROOM - where.length - away.length - 2); } catch { /* never fail the session */ }
  // the rules of the phase come first: the decisions have the room that is left
  const digest = decisionLines(projectDir, found, Math.min(BUDGET, ROOM - away.length - rules.join('\n').length - 2) - where.length - 1);
  // a name of the project may hold signs nobody sees: they never reach Claude
  const additionalContext = visible([where, ...digest, away, ...rules].filter(Boolean).join('\n'));
  if (additionalContext) {
    process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'SessionStart', additionalContext } }));
  }
} catch (e) {
  process.stderr.write(`Blueprint SessionStart hook error: ${e && e.message}\n`);
}
