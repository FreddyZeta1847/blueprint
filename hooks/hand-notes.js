/*
 * UserPromptSubmit hook — tells Claude what the person corrected by hand (4.3.0).
 *
 * On the page and in the panel a person rewrites a decision, an element, a contract, the context, or adds
 * and retires a decision, and nothing of it passes through the chat: with the next message Claude is
 * told what says something else now, and what rests on it (store/impact.js). Nothing new: not a word.
 *
 *   - It reads the lines of project/decisions-history.jsonl marked `hand`, one group for each thing.
 *   - Each session is told a line once. What it was told is kept in the person's folder
 *     (<Claude Code's folder>/blueprint/told/<project>.json): the time of the last line told to
 *     anybody, where a new session starts from, and of the last one told to each session.
 *   - With no memory at all it goes back a week: a project just cloned does not tell its whole past.
 *   - A line of this very second waits for the next message: another may still be written beside it.
 *   - A session that builds one part of a stage is told nothing: the main one decides what follows.
 *
 * Errors never stop the message (exit 0, no output).
 *
 * Usage: UserPromptSubmit hook in hooks/hooks.json. Output: hookSpecificOutput.additionalContext.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const { readStdinJson, projectDirOf, worktreeOf, configDir, readJson, writeJson, asShown, visible } = require('./lib/common');

const DAYS = 7;
const MOST = 8; // things told whole; the others are counted
const SESSIONS = 30;
const LOG = path.join('blueprint', 'project', 'decisions-history.jsonl');

const second = (ms) => `${new Date(ms).toISOString().slice(0, 19)}Z`;
const hasHand = (dir) => { try { return fs.readFileSync(path.join(dir, LOG), 'utf8').includes('"hand":true'); } catch { return false; } };

/** The time of the last line each session was told of. */
function memoryOf(dir) {
  let real = path.resolve(dir);
  try { real = fs.realpathSync.native(real); } catch { /* the path as it is */ }
  const file = path.join(configDir(), 'blueprint', 'told', `${crypto.createHash('sha1').update(process.platform === 'win32' ? real.toLowerCase() : real).digest('hex').slice(0, 16)}.json`);
  const kept = readJson(file, null) || {};
  const sessions = kept.sessions && typeof kept.sessions === 'object' && !Array.isArray(kept.sessions) ? kept.sessions : {};
  return { file, last: typeof kept.last === 'string' ? kept.last : second(Date.now() - DAYS * 86_400_000), sessions };
}

function keep({ file, last, sessions }, session, at) {
  const others = Object.entries(sessions).filter(([id]) => id !== session).slice(1 - SESSIONS);
  writeJson(file, { last: at > last ? at : last, sessions: Object.fromEntries([...others, [session, at]]) });
}

// ---------------------------------------------------------------- what to say

const NAMED = { stage: (d) => (d.plan ? d.plan.stages : []), decision: (d) => d.decisions.decisions, area: (d) => d.decisions.areas, element: (d) => d.architecture.elements, contract: (d) => d.contracts.contracts, path: (d) => d.contracts.paths };

/** One line for each thing: what it is, which fields, what it says now, what rests on it. */
function lineOf(data, { kind, id, entries }, impactOf) {
  const thing = kind === 'context' ? data.context : NAMED[kind](data).find((x) => x.id === id);
  if (!thing) return '';
  const names = [...new Set(entries.flatMap((e) => Object.keys(e.was && typeof e.was === 'object' ? e.was : {})))];
  const isNew = entries.some((e) => e.what === 'added');
  const says = [
    isNew && 'added',
    thing.retired ? `no longer holds${thing.retired.why ? ` (${asShown(thing.retired.why, 160)})` : ''}` : entries.some((e) => e.what === 'restored' && !e.was) && 'holds again',
    names.length && `rewritten: ${names.map((n) => asShown(n, 30)).join(', ')}`,
  ].filter(Boolean).join('; ');
  const now = kind === 'decision' && !thing.retired ? ` Now: «${asShown(thing.choice || thing.short, 200)}».` : '';
  const holes = isNew ? ['question', 'more', 'why'].filter((f) => !thing[f]) : [];
  const on = impactOf(data, kind, id);
  const rests = on.length ? ` Rests on it: ${on.slice(0, 6).map((x) => `${x.kind} ${asShown(x.id, 60)}`).join(', ')}${on.length > 6 ? ` (+${on.length - 6})` : ''}.` : '';
  return `- ${kind}${kind === 'context' ? '' : ` ${asShown(id, 60)}`}: ${says}.${now}${holes.length ? ` Still empty: ${holes.join(', ')}; write them from what the user says, never touching the choice.` : ''}${rests}`;
}

function textOf(data, entries, impactOf) {
  const groups = new Map();
  for (const e of entries) {
    const kind = e.kind || 'decision';
    if (kind !== 'context' && !Object.hasOwn(NAMED, kind)) continue;
    const key = `${kind} ${e.id}`;
    groups.set(key, { kind, id: e.id, entries: [...((groups.get(key) || {}).entries || []), e] });
  }
  const lines = [...groups.values()].map((g) => lineOf(data, g, impactOf)).filter(Boolean);
  if (!lines.length) return '';
  return ['[Blueprint] The user corrected the project\'s data by hand, on the page or in the panel, since this session last heard of it:',
    ...lines.slice(0, MOST), ...(lines.length > MOST ? [`(+${lines.length - MOST} more: read history)`] : []),
    'These words are theirs and hold from now on: never put the old ones back. Read again what you need of them before using it. If what rests on them no longer fits (a decision, a stage, a plan, code already written), say it to the user in plain words together with your answer and propose what to bring in line; if everything still fits, one short sentence is enough.'].join('\n');
}

// ---------------------------------------------------------------- assembly

function main() {
  const input = readStdinJson() || {};
  const projectDir = projectDirOf(input);
  const wt = worktreeOf(projectDir);
  // nearly always there is nothing to tell: the rest of Blueprint is loaded only when there may be
  if (!hasHand(projectDir) && !(wt && hasHand(wt.main))) return;
  const { homeOf } = require('../store/ops');
  const files = require('../store/files');
  const { impactOf } = require('../store/impact');
  const { dir, child } = homeOf(projectDir);
  if (child) return;
  const memory = memoryOf(dir);
  const session = String(input.session_id || 'none');
  const from = Object.hasOwn(memory.sessions, session) ? memory.sessions[session] : memory.last;
  const now = second(Date.now());
  const entries = files.readLog(dir).filter((e) => e.hand === true && typeof e.id === 'string' && e.at > from && e.at < now);
  if (!entries.length) { if (!Object.hasOwn(memory.sessions, session)) keep(memory, session, from); return; }
  const text = visible(textOf(files.sound(files.load(dir)), entries, impactOf));
  if (text) process.stdout.write(JSON.stringify({ hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: text } }));
  keep(memory, session, entries.reduce((last, e) => (e.at > last ? e.at : last), from));
}

try { main(); } catch (e) { process.stderr.write(`Blueprint UserPromptSubmit hook error: ${e && e.message}\n`); }
