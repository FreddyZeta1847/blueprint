/*
 * Blueprint hooks — the rules of an implementation phase, given to Claude when they serve (3.7.1).
 *
 * create-plan is split: SKILL.md is a short map, each phase has its file in phases/. A rule nobody
 * loads is a rule forgotten, so the hooks deliver it: file-watcher when plan.json moves a stage to a
 * new phase, orientation at the start of a session and after a compaction.
 *
 *   rulesOf(stage)                      the text of the stage's phase, or '' when it has none
 *   deliver(stages, { session, dir, always, room })   the lines to say: each stage's rules, or the
 *                                       file to read when they do not fit in `room` characters.
 *                                       Once per session, stage and phase, unless `always`.
 *
 * What was told is remembered in the temp folder, one file per session and project; without a
 * session id, or when it cannot be read, the rules are told again: twice is better than never.
 */
const os = require('os');
const path = require('path');
const crypto = require('crypto');
const { readPlan, readText, readJson, writeJson, toPosix } = require('./common');
const { loadLoops } = require('./plan');

const SKILLS = path.join(__dirname, '..', '..', 'skills');
const ROOM = 3400; // the longest text seen to arrive whole
const CORRECTIONS = 'create-plan/phases/corrections.md';
const MORE = {
  test: [CORRECTIONS],
  review: [CORRECTIONS, 'docs-management/formats/reviews.md'],
  first_use: [CORRECTIONS],
  integrate: [CORRECTIONS],
};

const isRunning = (stage) => Boolean(stage) && typeof stage === 'object' && stage.type === 'implementation' && stage.status === 'in_progress';
const filesOf = (phase) => [`create-plan/phases/${phase}.md`, ...(MORE[phase] || [])].map((f) => path.join(SKILLS, f));

/** The phases are the loop's: a name of another kind never becomes a path. */
function isPhase(phase) {
  const loops = loadLoops();
  return Boolean(loops) && loops.types.implementation.phases.some((p) => p.id === phase);
}

function rulesOf(stage) {
  if (!isRunning(stage) || !isPhase(stage.phase)) return '';
  const texts = filesOf(stage.phase).map((f) => readText(f) || '');
  if (!texts[0]) return '';
  return texts.map((t) => t.replace(/\r\n/g, '\n').replace(/^# .*\n+/, '').trim()).filter(Boolean).join('\n\n');
}

// ---------------------------------------------------------------- what was told

function memoryFile(session, dir) {
  const key = crypto.createHash('sha1').update(`${session} ${path.resolve(dir)}`).digest('hex').slice(0, 16);
  return path.join(os.tmpdir(), `blueprint-phase-${key}.json`);
}

function recall(session, dir) {
  const told = session ? readJson(memoryFile(session, dir), {}) : {};
  return told && typeof told === 'object' && !Array.isArray(told) ? told : {};
}

function remember(session, dir, told) {
  if (!session) return;
  try { writeJson(memoryFile(session, dir), told); } catch { /* told again next time */ }
}

// ---------------------------------------------------------------- what to say

function textOf(stage, room) {
  const head = `Stage «${stage.name || stage.id}» is in «${stage.phase}»: `;
  const whole = `${head}these are the rules of this phase (part of blueprint:create-plan: follow them).\n\n${rulesOf(stage)}`;
  if (whole.length <= room) return whole;
  return `${head}read ${filesOf(stage.phase).map((f) => `\`${toPosix(f)}\``).join(', ')} before working: the rules of this phase, part of blueprint:create-plan.`;
}

function deliver(stages, { session, dir, always = false, room = ROOM }) {
  const told = recall(session, dir);
  const due = stages.filter((s) => rulesOf(s) && (always || told[s.id] !== s.phase));
  if (!due.length) return [];
  let left = room;
  const lines = due.map((stage) => {
    const text = textOf(stage, left);
    left -= text.length;
    told[stage.id] = stage.phase;
    return text;
  });
  remember(session, dir, told);
  return lines;
}

/** For file-watcher: when the file just written is this project's plan. */
function planRules(projectDir, filePath, session) {
  if (path.relative(path.join(projectDir, 'blueprint', 'plan.json'), path.resolve(filePath)) !== '') return [];
  const plan = readPlan(projectDir);
  return plan && Array.isArray(plan.stages) ? deliver(plan.stages, { session, dir: projectDir }) : [];
}

module.exports = { rulesOf, deliver, planRules, ROOM };
