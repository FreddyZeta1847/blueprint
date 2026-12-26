/*
 * Stop hook — Blueprint's end-of-step question (D12 / P7, v3).
 *
 * When Claude is about to finish its turn, this hook looks at the source files the session
 * changed (`git status`; blueprint/, the legacy vault, docs, Markdown, lock files and tool folders
 * are ignored) and may block the stop with up to two reminders, each ONCE per stage and phase
 * (3.10.0; with no stage running, the second one once per set of changed files):
 * Since 4.0.0 the data is JSON (store/): the reminders are the same, with the tools to use; the parts
 * with decisions are the elements of the architecture, by the paths in their `where`.
 *   1. plan (v3): blueprint/plan.json has an `in_progress` stage → "if a phase of stage «X» is
 *      finished, record it in blueprint/plan.json (the plan-guard checks the order); tick the
 *      topics that are done";
 *   2. vault: the changes touch parts of the project with recorded decisions → Claude checks by
 *      itself whether one changed, and asks the user only when one really did.
 *      With ownership maps (modules.json in foundations/ / sections/ folders) only files owned
 *      by a part with at least one decision count; without any map, any changed source file
 *      counts as long as the vault holds at least one decision.
 * Before both: a draft context card (no `Confirmed:` line) → remind once per version of the card
 * that get-context is not finished (lib/card.js) — but not when Claude's last message already ends
 * with a question to the user (it is waiting; the reminder would only cause a duplicate message).
 * Then: a stage still at `clarify`, or the next one left unopened by the turn that closed the one before,
 * with no question asked → Claude announced it and stopped: send it on,
 * once per stage, even with no file changed (3.10.0).
 * Nothing changed → no other reminder, and none after a question to the user. What was said is remembered by hash (vault:
 * _index/step-close.json; no vault: blueprint-step-close.json inside the git dir), so the same
 * reminder never blocks twice. `stop_hook_active` always exits.
 *
 * Output: {"decision":"block","reason":"[Blueprint] ..."} on stdout, or nothing. Never breaks a
 * session: any error → exit 0, no output.
 *
 * Usage: Stop hook in hooks/hooks.json.
 */

const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { readStdinJson, projectDirOf, findVaultRoot, formatOf, readPlan, relInside, readJson, writeJson, asShown, SAFE_GIT } = require('./lib/common');
const { isIgnoredSourcePath } = require('./lib/ignore');
const vault = require('./lib/vault');
const store = require('../store/files');
const { readCard, openList } = require('./lib/card');
const os = require('os');

const MAX_REMEMBERED = 50;
const MAX_LISTED = 5;

function git(args, cwd) {
  // from this folder: on Windows a git.exe left in the project's one would run instead
  return execFileSync('git', [...SAFE_GIT, '-C', cwd, ...args], { cwd: __dirname, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 32 * 1024 * 1024 });
}

/** { files, gitDir }: project-relative POSIX paths of every changed source file, or null without git. */
function changedFiles(projectDir) {
  let top;
  let out;
  let gitDir;
  try {
    top = git(['rev-parse', '--show-toplevel'], projectDir).trim();
    gitDir = git(['rev-parse', '--absolute-git-dir'], projectDir).trim();
    out = git(['status', '--porcelain=v1', '-z', '-uall'], top);
  } catch {
    return null;   // not a git repository, or git missing
  }
  const fields = out.split('\0');
  const files = [];
  for (let i = 0; i < fields.length; i++) {
    const rec = fields[i];
    if (!rec || rec.length < 4) continue;
    const xy = rec.slice(0, 2);
    files.push(rec.slice(3));
    if (xy[0] === 'R' || xy[0] === 'C') i++;   // the next field is the original path
  }
  const relevant = files
    .map((p) => relInside(projectDir, path.join(top, p)))
    .filter((rel) => rel && !isIgnoredSourcePath(rel));
  return { files: relevant.sort(), gitDir };
}

function filesWithDecisions(vaultRoot, files) {
  const index = readJson(path.join(vaultRoot, '_index', 'decisions.json'), null) || vault.compileIndex(vaultRoot);
  const counts = {};
  let total = 0;
  for (const [unit, body] of Object.entries(index.features || {})) {
    const n = ((body && body.atoms) || []).length;
    counts[unit] = n;
    total += n;
  }
  if (!total) return [];
  const ownership = vault.loadOwnership(vaultRoot);
  if (!ownership.length) return files;
  return files.filter((f) => {
    const unit = vault.ownerOf(f, ownership);
    return unit && counts[unit] > 0;
  });
}

/** The same in the JSON format: the elements say where their files are; until none does, any file counts. */
function filesOfElements(projectDir, files) {
  const { architecture, decisions } = store.sound(store.load(projectDir));
  if (!decisions.decisions.length) return [];
  const places = architecture.elements.flatMap((e) => e.where || []).map((p) => p.replace(/\\/g, '/').replace(/^\.\//, '').replace(/\/+$/, ''));
  return places.length ? files.filter((f) => places.some((p) => f === p || f.startsWith(`${p}/`))) : files;
}

function activeStages(plan) {
  if (!plan || plan.unreadable) return [];
  return plan.stages.filter((s) => s && typeof s === 'object' && s.status === 'in_progress');
}

function alreadyAsked(stateFile, hash) {
  const state = readJson(stateFile, { asked: [] });
  const asked = Array.isArray(state.asked) ? state.asked : [];
  if (asked.includes(hash)) return true;
  writeJson(stateFile, { asked: [...asked, hash].slice(-MAX_REMEMBERED) });
  return false;
}

const named = (s) => `«${asShown(s.name || s.id, 80)}»`;

function planReason(stages, isJson) {
  const how = isJson ? 'record it with `move`; tick what is done with `tick`.' : 'record it in blueprint/plan.json (the plan-guard checks the order); tick the topics that are done.';
  return `If a phase of stage ${stages.slice(0, MAX_LISTED).map(named).join(', ')} is finished, ${how}`;
}

/** Where the running stages are: id and phase (a discussion has no phase of its own: once is enough). */
function placeOf(stages) {
  return stages.map((s) => `${s.id}:${s.phase || ''}`).join('|');
}

function vaultReason(files, isJson) {
  const listed = files.slice(0, MAX_LISTED).map((f) => `\`${asShown(f, 120)}\``).join(', ');
  const more = files.length > MAX_LISTED ? ` and ${files.length - MAX_LISTED} more` : '';
  return (
    `This session changed files covered by recorded decisions (${listed}${more}). ` +
    'Check it yourself, without asking the user: did the work change something that was decided — a shared choice, a contract or the architecture? ' +
    'Nothing changed: end your turn without mentioning it. ' +
    `A two-way decision of yours changed: write the correction ${isJson ? 'with \`save\` (kind decision, with its new choice and "because")' : 'in the decisions folder (foundations/, contracts/ or sections/)'} and say so in one line. ` +
    'A one-way decision, or one the user took, changed: tell the user what and why, and ask the user before writing it.'
  );
}

/** Where the "asked once" memory lives: the decisions folder's index, else the git dir, else a temp file. */
function stateFileFor(projectDir, vaultRoot) {
  if (vaultRoot) return path.join(vaultRoot, '_index', 'step-close.json');
  try {
    return path.join(git(['rev-parse', '--absolute-git-dir'], projectDir).trim(), 'blueprint-step-close.json');
  } catch {
    const id = crypto.createHash('sha1').update(path.resolve(projectDir)).digest('hex').slice(0, 12);
    return path.join(os.tmpdir(), `blueprint-step-close-${id}.json`);
  }
}

/** Claude's last text in this turn: `last_assistant_message` when the host sends it, else the transcript's tail. */
function lastAssistantText(input) {
  if (typeof input.last_assistant_message === 'string') return input.last_assistant_message;
  if (!input.transcript_path) return '';
  try {
    const lines = fs.readFileSync(input.transcript_path, 'utf8').trimEnd().split('\n').slice(-200).reverse();
    for (const line of lines) {
      let entry;
      try { entry = JSON.parse(line); } catch { continue; }
      const content = entry && entry.type === 'assistant' && entry.message && entry.message.content;
      const texts = Array.isArray(content) ? content.filter((b) => b && b.type === 'text' && b.text.trim()) : [];
      if (texts.length) return texts[texts.length - 1].text;
    }
  } catch { /* unreadable transcript: no text */ }
  return '';
}

/** True when the text ends by asking the user something (markdown and closing quotes ignored). */
function endsWithQuestion(text) {
  return /\?\s*$/.test(String(text).replace(/[\s*_`»”"')\]]+$/u, ''));
}

/**
 * A draft context card means get-context is not finished. After a Discovery, a search or a long
 * detour Claude may forget it: remind once per version of the card. Not while Claude has just asked
 * the user something (it is waiting, the reminder would only produce a duplicate message): in that
 * case nothing is remembered, so the reminder can still come on a later turn. Returns true when it spoke.
 */
function draftCardReminder(projectDir, vaultRoot, input = {}) {
  const card = readCard(projectDir);
  if (!card || card.confirmed) return false;
  if (endsWithQuestion(lastAssistantText(input))) return false;
  const hash = crypto.createHash('sha1').update(`card:\n${card.text}`).digest('hex');
  if (alreadyAsked(stateFileFor(projectDir, vaultRoot), hash)) return false;
  const open = openList(card);
  const reason =
    `[Blueprint] Before you finish: get-context is not finished — blueprint/${card.file} is still a draft` +
    `${open ? ` (open points: ${open})` : ''}. If you just came back from Discovery, a search or another detour, ` +
    'go back to `blueprint:get-context` now: fill the points the results answer, ask what is still missing, then draw the conclusions and ask for the confirmation. ' +
    "If you are already waiting for the user's answer, just end your turn. This reminder appears only once for this version of the card.";
  process.stdout.write(JSON.stringify({ decision: 'block', reason }));
  return true;
}

/** Moved with the tool, from the shell, or (Markdown projects) by writing the file. */
function movesPlan({ name = '', input = {} }) {
  const { kind, command, file_path: file } = input || {};
  return name === 'mcp__blueprint__move' || (name === 'mcp__blueprint__save' && /^stages?$/.test(kind))
    || /store[\\/]cli\.js["']?\s+(?:move|save\s+stages?)\b/.test(command || '') || /blueprint[\\/]plan\.json$/.test(file || '');
}

/** True when Claude changed the plan after the user's last message (skill texts and tool results are not one). */
function planWrittenThisTurn(input) {
  try {
    for (const line of fs.readFileSync(input.transcript_path, 'utf8').trimEnd().split('\n').reverse()) {
      let entry;
      try { entry = JSON.parse(line); } catch { continue; }
      const content = entry && entry.message && entry.message.content;
      const blocks = Array.isArray(content) ? content.filter(Boolean) : [];
      if (entry.type === 'user' && !entry.isMeta && !blocks.some((b) => b.type === 'tool_result')) return false;
      if (blocks.some((b) => b.type === 'tool_use' && movesPlan(b))) return true;
    }
  } catch { /* unreadable transcript: not known */ }
  return false;
}

/**
 * Claude ends its turn without a question on a stage it only announced: still at `clarify`, or, with the
 * stage before closed in this turn, not even opened. Send it on, once per stage. Returns true when it spoke.
 */
function openedNotStarted(projectDir, vaultRoot, plan, input) {
  const running = activeStages(plan);
  const opened = running.find((s) => s.phase === 'clarify');
  const next = !running.length && plan && !plan.unreadable && plan.stages.find((s) => s && s.status === 'todo');
  const stage = opened || (next && planWrittenThisTurn(input) ? next : null);
  if (!stage || alreadyAsked(stateFileFor(projectDir, vaultRoot), `opened:${stage.id}`)) return false;
  const name = `stage ${named(stage)}`;
  const reason =
    `[Blueprint] Before you finish: ${opened ? `you opened ${name} and stopped` : `${name} comes next and you did not open it`}. Go on now, unless the user said to stop or you are waiting for them: ` +
    'if the context is enough, move to its next phase and work until the first thing that needs the user. ' +
    'Open your final message with what you had just told them (a recap, a result), in short. This reminder appears only once per stage.';
  process.stdout.write(JSON.stringify({ decision: 'block', reason }));
  return true;
}

function main() {
  const input = readStdinJson();
  if (!input || input.stop_hook_active) return;
  const projectDir = projectDirOf(input);
  const vaultRoot = findVaultRoot(projectDir);
  if (draftCardReminder(projectDir, vaultRoot, input)) return;
  const plan = readPlan(projectDir);
  const stages = activeStages(plan);
  const isJson = formatOf(projectDir) === 'json';
  if (!vaultRoot && !plan && !isJson) return;
  if (endsWithQuestion(lastAssistantText(input))) return; // waiting for the user: nothing is remembered, it can come later
  if (openedNotStarted(projectDir, vaultRoot, plan, input)) return;

  const changed = changedFiles(projectDir);
  if (!changed || !changed.files.length) return;
  const covered = isJson ? filesOfElements(projectDir, changed.files) : vaultRoot ? filesWithDecisions(vaultRoot, changed.files) : [];
  if (!stages.length && !covered.length) return;

  const stateFile = vaultRoot ? path.join(vaultRoot, '_index', 'step-close.json') : path.join(changed.gitDir, 'blueprint-step-close.json');
  const isNew = (key) => !alreadyAsked(stateFile, crypto.createHash('sha1').update(key).digest('hex'));
  const parts = [
    stages.length && isNew(`plan:${placeOf(stages)}`) ? planReason(stages, isJson) : null,
    covered.length && isNew(`vault:${stages.length ? placeOf(stages) : covered.join('\n')}`) ? vaultReason(covered, isJson) : null,
  ].filter(Boolean);
  if (!parts.length) return;
  const reason = `[Blueprint] Before you finish: ${parts.join(' ')} This reminder appears only once ${stages.length ? 'per phase' : 'for this set of changes'}.`;
  process.stdout.write(JSON.stringify({ decision: 'block', reason }));
}

try {
  main();
} catch (e) {
  process.stderr.write(`Blueprint step-close error: ${e && e.message}\n`);
}
