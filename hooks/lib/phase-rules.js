/*
 * Blueprint hooks — the rules of an implementation phase, given to Claude when they serve (3.7.1).
 *
 * create-plan is split: SKILL.md is a short map, each phase has its file in phases/. A rule nobody
 * loads is a rule forgotten, so the hooks deliver it: file-watcher when plan.json moves a stage to a
 * new phase, orientation at the start of a session and after a compaction.
 *
 *   rulesOf(stage)                      the text of the stage's phase, or '' when it has none
 *   deliver(stages, { session, dir, always, room, child })   the lines to say: each stage's rules, or
 *                                       the file to read when they do not fit in `room` characters.
 *                                       Once per session, stage and phase, unless `always`. A child
 *                                       session gets its own rules (3.9.0); the main one is told to
 *                                       read parallel.md when a stage with independent parts is built.
 *
 *   textNotes(projectDir, filePath)     3.11.0: the topics of the stages in progress with no sentence
 *
 * What was told is remembered in the temp folder, one file per session and project; without a
 * session id, or when it cannot be read, the rules are told again: twice is better than never.
 */
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');
const { readPlan, readText, readJson, writeJson, tempFile, toPosix, worktreeOf, slug, formatOf, asShown } = require('./common');
const { loadLoops } = require('./plan');

const SKILLS = path.join(__dirname, '..', '..', 'skills');
const ROOM = 3400; // the longest text seen to arrive whole
const CORRECTIONS = 'create-plan/phases/corrections.md';
const CHILD = 'implementation-planning/child.md';
const PARALLEL = 'implementation-planning/parallel.md';
const MORE = {
  build: [CORRECTIONS], // a correction is built here
  test: [CORRECTIONS],
  review: [CORRECTIONS],
  first_use: [CORRECTIONS],
  integrate: [CORRECTIONS],
};

const isRunning = (stage) => Boolean(stage) && typeof stage === 'object' && stage.type === 'implementation' && stage.status === 'in_progress';
const filesOf = (phase, child) => (child ? [CHILD] : [`create-plan/phases/${phase}.md`, ...(MORE[phase] || [])]).map((f) => path.join(SKILLS, f));
const hasParts = (stage) => Array.isArray(stage.independent_parts) && stage.independent_parts.length > 0;

/** The phases are the loop's: a name of another kind never becomes a path. */
function isPhase(phase) {
  const loops = loadLoops();
  return Boolean(loops) && loops.types.implementation.phases.some((p) => p.id === phase);
}

function rulesOf(stage, child) {
  if (!isRunning(stage) || !isPhase(stage.phase)) return '';
  const texts = filesOf(stage.phase, child).map((f) => readText(f) || '');
  if (!texts[0]) return '';
  return texts.map((t) => t.replace(/\r\n/g, '\n').replace(/^# .*\n+/, '').trim()).filter(Boolean).join('\n\n');
}

// ---------------------------------------------------------------- what was told

function memoryFile(session, dir) {
  const key = crypto.createHash('sha1').update(`${session} ${path.resolve(dir)}`).digest('hex').slice(0, 16);
  return tempFile(`phase-${key}.json`);
}

function recall(session, dir) {
  let told = {};
  try { if (session) told = readJson(memoryFile(session, dir), {}); } catch { /* told again */ }
  return told && typeof told === 'object' && !Array.isArray(told) ? told : {};
}

function remember(session, dir, told) {
  if (!session) return;
  try { writeJson(memoryFile(session, dir), told); } catch { /* told again next time */ }
}

// ---------------------------------------------------------------- what to say

/** What the main session needs before building a stage with independent parts. */
function parallelLine(stage, child) {
  if (child || stage.phase !== 'build' || !hasParts(stage)) return '';
  return ` (independent parts: before building them read \`${toPosix(path.join(SKILLS, PARALLEL))}\`, one session per part)`;
}

const IN_MARKDOWN = '\n\nThis project is still in Markdown: where a rule names a tool (`save`, `tick`, `move`), write the old file by hand (blueprint:docs-management §7).';

function textOf(stage, room, child, isOld) {
  const head = `Stage «${asShown(stage.name || stage.id, 80)}» is in «${stage.phase}»${parallelLine(stage, child)}: `;
  const whole = `${head}these are the rules of this phase (part of blueprint:create-plan: follow them).\n\n${rulesOf(stage, child)}${isOld ? IN_MARKDOWN : ''}`;
  if (whole.length <= room) return whole;
  return `${head}read ${filesOf(stage.phase, child).map((f) => `\`${toPosix(f)}\``).join(', ')} before working: the rules of this phase, part of blueprint:create-plan.`;
}

function deliver(stages, { session, dir, always = false, room = ROOM, prefix = '', child = false }) {
  const told = recall(session, dir);
  const due = stages.filter((s) => rulesOf(s, child) && (always || told[s.id] !== s.phase));
  if (!due.length) return [];
  const more = (n) => `${prefix}(+${n} more: create-plan/phases/<phase>.md)`;
  const isOld = formatOf(dir) === 'markdown';
  let left = room - more(due.length).length;
  const lines = [];
  for (const [i, stage] of due.entries()) {
    const text = prefix + textOf(stage, left - prefix.length, child, isOld);
    if (text.length > left) { lines.push(more(due.length - i)); break; } // not told: the next start tells them
    lines.push(text);
    left -= text.length + 1;
    told[stage.id] = stage.phase;
  }
  remember(session, dir, told);
  return lines;
}

/** A session that builds one part: the phases are the main session's, it got its own rules at the start. */
function isPart(projectDir, plan) {
  const own = worktreeOf(projectDir);
  return Boolean(own) && plan.stages.some((s) => s && s.status === 'in_progress' && hasParts(s) && s.independent_parts.some((p) => slug(p) === own.name));
}

/** The plan just written, when it is this project's and this session is not building one of its parts. */
function planWritten(projectDir, filePath) {
  const wt = fs.existsSync(path.join(projectDir, 'blueprint')) ? null : worktreeOf(projectDir); // a worktree without blueprint/ works on the main plan
  const home = [projectDir, wt && wt.main].find((dir) => dir && path.relative(path.join(dir, 'blueprint', 'plan.json'), path.resolve(filePath)) === '');
  const plan = home && readPlan(home);
  return plan && Array.isArray(plan.stages) && !isPart(projectDir, plan) ? plan : null;
}

/** For file-watcher: the rules of the phase a stage has just entered. */
function planRules(projectDir, filePath, session) {
  const plan = planWritten(projectDir, filePath);
  return plan ? deliver(plan.stages, { session, dir: projectDir }) : [];
}

/** For file-watcher: the panel shows each topic with a sentence. */
function textNotes(projectDir, filePath) {
  const plan = planWritten(projectDir, filePath);
  const bare = (plan ? plan.stages : []).filter((s) => s && s.status === 'in_progress' && Array.isArray(s.topics))
    .map((s) => ({ name: s.name, topics: s.topics.filter((t) => t && t.name && !t.text).map((t) => `«${t.name}»`) })).filter((s) => s.topics.length);
  return bare.map((s) => `Stage «${s.name}»: no "text" on ${s.topics.join(', ')}. Add one plain sentence to each, for someone who did not follow the work (create-plan/planning.md, Topics); nothing to ask the user.`);
}

module.exports = { rulesOf, deliver, planRules, textNotes, ROOM };
