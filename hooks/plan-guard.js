/*
 * PreToolUse hook — Blueprint's plan-guard (v3).
 *
 * Acts only on writes to `.../blueprint/plan.json`. It rebuilds the plan as it will be after this
 * tool call (Write = the new content; Edit / MultiEdit = the current file with the replacements
 * applied), compares it with the plan on disk and enforces the stage loops of data/loops.json:
 * valid shape, known types and phases, phases that move in order (optional ones skipped only
 * with a written reason, going back only to `back_to`), `done` only after the last mandatory
 * phase, done stages untouched, no stage born done. The rules live in hooks/lib/plan.js. Rule 7
 * (3.7.1, hooks/lib/build-gate.js): no stage leaves `build` with an open box in its plain plan or
 * with a child's ticks not carried over.
 *
 * Since 4.0.0 the data is JSON written by Blueprint's tools, which hold these same rules: there, and in a
 * project with no data yet, a write by hand of any data file is denied (hooks/lib/store-guard.js).
 *
 * Output (stdout, PreToolUse JSON): permissionDecision "deny" with the broken rules and how to
 * fix them; or "ask" when only a done stage would change (the user may have asked for it);
 * nothing when the plan is fine. Bad input, a missing loops.json or any crash → exit 0 silently.
 *
 * Usage: PreToolUse hook in hooks/hooks.json, matcher "Write|Edit|MultiEdit".
 */

const path = require('path');
const { readStdinJson, projectDirOf, toPosix, readText, isNear, formatOf } = require('./lib/common');
const { contentAfter } = require('./lib/edits');
const { loadLoops, validatePlan } = require('./lib/plan');
const { gateProblems } = require('./lib/build-gate');
const { storeGuard, mayBeData } = require('./lib/store-guard');
const { problems, isRecord } = require('../store/rules');
const { load } = require('../store/files');
const { FILES } = require('../store/schema');

const MAX_LISTED = 4;

function isPlanFile(filePath) {
  return toPosix(path.resolve(filePath)).toLowerCase().endsWith('/blueprint/plan.json');
}

function answer(permissionDecision, permissionDecisionReason) {
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision, permissionDecisionReason },
  }));
}

function decide(permissionDecision, lines) {
  const shown = lines.slice(0, MAX_LISTED);
  if (lines.length > MAX_LISTED) shown.push(`(+${lines.length - MAX_LISTED} more)`);
  answer(permissionDecision, ['[Blueprint] plan-guard — blueprint/plan.json:', ...shown.map((l) => `- ${l}`)].join('\n'));
}

function parse(text) {
  try {
    return { value: JSON.parse(String(text).replace(/^﻿/, '')) };
  } catch (e) {
    return { error: e && e.message };
  }
}

/** A broken plan of the new format, written again by hand: with nothing to compare it with, its fields, its phases, and every stage that has its own file. */
function mendProblems(plan, projectDir, loops) {
  if (!isRecord(plan) || !Array.isArray(plan.stages)) return ['the plan needs "version", "project" and the list "stages".'];
  const wrong = problems(FILES['plan.json'], plan, { fresh: true });
  if (wrong.length) return wrong;
  const lost = Object.entries(load(projectDir).stages).filter(([id, s]) => !s.removed && !plan.stages.some((x) => x.id === id)).map(([id]) => id);
  const phases = plan.stages.filter((s) => s.phase && !loops.types[s.type].phases.some((p) => p.id === s.phase));
  return [...lost.map((id) => `the stage «${id}» has its folder in stages/ and is not in the list.`), ...phases.map((s) => `stage «${s.id}»: a ${s.type} has no phase «${s.phase}».`)];
}

function main() {
  const input = readStdinJson();
  if (!input || !input.tool_input || typeof input.tool_input.file_path !== 'string') return;
  if (!isNear(input.tool_input.file_path, projectDirOf(input))) {
    // nothing is looked at there, not even to know whose file it is
    return mayBeData(input.tool_input.file_path) ? answer('ask', '[Blueprint] This may be a file of Blueprint on another computer, or behind a link that leads to one: its rules cannot be checked from here. If it is, use a session started in that project.') : undefined;
  }
  const refused = storeGuard(input.tool_input.file_path, projectDirOf(input));
  if (refused) return answer('deny', refused);
  if (!isPlanFile(input.tool_input.file_path)) return;
  const loops = loadLoops();
  if (!loops) return;

  const abs = path.resolve(input.tool_input.file_path);
  const after = contentAfter(input.tool_name, input.tool_input, abs);
  if (after === null) return;
  const next = parse(after);
  if (next.error) return decide('deny', [`rule 1: the result is not valid JSON (${next.error}). Write the whole plan as valid JSON.`]);

  const onDisk = readText(abs);
  const there = onDisk === null ? {} : parse(onDisk);
  const projectDir = path.dirname(path.dirname(abs));
  if (formatOf(projectDir) === 'json') { // a good one is written only by the tools: this one could not be read
    const wrong = mendProblems(next.value, projectDir, loops);
    return wrong.length ? decide('deny', wrong) : undefined;
  }
  const previous = there.value || null;
  const { deny, ask } = validatePlan(next.value, previous, loops);
  if (deny.length) return decide('deny', deny);
  const gate = gateProblems(next.value, previous, projectDir, loops);
  if (gate.length) return decide('deny', gate);
  if (ask.length) return decide('ask', ask);
  return undefined;
}

try {
  main();
} catch (e) {
  // Fail open: a crashed guard must not block every write.
  process.stderr.write(`Blueprint plan-guard error: ${e && e.message}\n`);
}
