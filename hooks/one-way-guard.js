/*
 * PreToolUse hook — Blueprint's one-way floor (v2).
 *
 * Blocks exactly one thing: a decision that is hard to undo (`Reversibility: one-way`) being
 * saved as decided by Claude (`Decided by: claude`) instead of by the user. This is the safety
 * net behind "the user picks which areas the user agent handles": even in an area handed to
 * Claude, a one-way decision always comes back to the user.
 *
 * v2 (Markdown is the source): for a .md inside foundations/, contracts/, sections/ or legacy
 * features/, the hook rebuilds the file as it will be AFTER this tool call — Write = the new
 * content; Edit / MultiEdit = the current file with the replacements applied — parses the
 * decision blocks and denies the call if any block is one-way + claude. Rebuilding the whole
 * file means a one-line edit cannot slip past the floor.
 * The single file blueprint/decisions.md (3.7.1) has bullets and no blocks: refused is a bullet this
 * write adds that says it is hard to change and that Claude decided it.
 * v1 (kept for old vaults): an atoms.json write carrying `one-way` + `agent-approved`.
 *
 * Every block is appended to the vault's _audit.md. PreToolUse fires before any permission
 * mode check, so no mode can outrun it. Bad or unexpected input fails open (exit 0, no output).
 *
 * Usage: PreToolUse hook in hooks/hooks.json, matcher "Write|Edit|MultiEdit".
 */

const path = require('path');
const { readStdinJson, projectDirOf, findVaultRoot, relInside, readText, readJson, toPosix, auditWho, nowStamp, appendAudit, isNear } = require('./lib/common');
const { parseDecisionBlocks, proseLines, unitOf } = require('./lib/decisions');
const { contentAfter } = require('./lib/edits');

function deny(reason) {
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'deny', permissionDecisionReason: reason },
  }));
}

// ---------------------------------------------------------------- v2: Markdown blocks

function oneWayByClaude(markdown, source) {
  // Any block with a choice counts, even if other fields are missing: it would be saved as a decision.
  const { atoms } = parseDecisionBlocks(markdown, { source });
  return atoms.filter((a) => a.reversibility === 'one-way' && a.decided_by === 'claude').map((a) => a.id);
}

function blockMarkdown(input, vaultRoot, projectDir, rel, ids) {
  audit(vaultRoot, projectDir, input.session_id, rel, ids);
  const list = ids.map((id) => `\`${id}\``).join(', ');
  deny(
    `[Blueprint] One-way floor: blocked saving ${list} in \`${rel}\` as decided by Claude. ` +
    'A decision that is hard to change later (Reversibility: one-way) always needs the user\'s clear OK — ' +
    'even in an area the user handed to Claude, and in every permission mode.\n\n' +
    'Nothing in this write was saved. Ask the user about this decision in plain words (what it is, why it is hard to undo, ' +
    'what you recommend). When they agree, write the block again with `Decided by: user` (`Deciso da: utente` in Italian decisions). If it is really easy to change ' +
    'later, correct `Reversibility` as its own explained decision — never relabel it just to get past this check.'
  );
}

// ---------------------------------------------------------------- the single decisions file (3.7.1)

// Hard or easy to change, as the line says it; the last thing said wins: «one-way data flow. Easy to
// change» is easy, «keeps the sync two-way; one-way» is hard, «isn't hard to change» is easy.
const HARD_WORDS = String.raw`one[ -]?way|hard[ -]to[ -]change|difficile da (?:cambiare|modificare)|irreversib\w*`;
const SAID = new RegExp(String.raw`(?<easy>(?:\bnot|n't|\bnon(?: è)?|\bniente di|\bnothing|\bnever|\bmai)(?:\s+[\p{L}']+){0,2}?\s+(?:${HARD_WORDS})`
  + String.raw`|\btwo[ -]?way|\beasy to change|\bfacile da (?:cambiare|modificare)|\breversib)|(?<hard>\b(?:${HARD_WORDS}))`, 'giu');
const EXPLICIT = /\b(?:decided by|decis[ao] da) ?:? ?([\p{L}][\p{L}'-]*)/giu;
const DATE = /\b\d{1,4}(?:[-/.]\d{1,2}){1,2}\b|\b\d{1,2} \p{L}+ \d{4}\b/gu;
const NAME = /^([\p{L}][\p{L}'-]*)\s*(?:$|\(|:\s*$|on\s*$)/u; // «Claude», «Claude (…)», «Claude:», «Claude on»
const NAME_AND_MORE = /^([\p{L}][\p{L}'-]*)\s*,/u; // «Claude, detto a Federico»

function isHard(text) {
  let last = null;
  for (const m of text.matchAll(SAID)) last = m.groups.hard ? 'hard' : 'easy';
  return last === 'hard';
}

/** Each bullet of the list: its own lines (wrapped ones too), and its sub-bullets apart. */
function bulletsOf(markdown) {
  const bullets = [];
  let open = null;
  for (const line of proseLines(markdown)) {
    const bullet = /^(\s*)[-*+]\s+([^]*)$/.exec(line);
    if (bullet && (!open || bullet[1].length <= open.indent)) {
      open = bullet[2].trimStart().startsWith('**') ? { indent: bullet[1].length, own: bullet[2], sub: '' } : null;
      if (open) bullets.push(open);
    } else if (open && bullet) open.sub += `; ${bullet[2]}`;
    else if (open && /^\s+\S/.test(line)) open[open.sub ? 'sub' : 'own'] += ` ${line.trim()}`;
    else if (line.trim()) open = null;
  }
  return bullets;
}

const lastSaid = (text) => ([...text.matchAll(EXPLICIT)].pop() || [])[1] || '';

/** The name a part begins with, looking from its last piece between dashes: «Hard to change — Claude». */
function nameIn(part, re) {
  const pieces = part.split(/\s+[—–-]\s+/);
  for (let i = pieces.length - 1; i >= 0; i--) {
    const m = re.exec(pieces[i].trim());
    if (m) return m[1];
  }
  return '';
}

/**
 * Who decided, from the words after the title: «decided by X» in the last part, then in the
 * sub-bullets, then the name the last part is («…; Federico; 2026-12-01» even when Claude is named
 * before), then «decided by X» anywhere. The first part is the why, never a name.
 */
function deciderOf(own, sub) {
  const parts = own.replace(DATE, ' ').split(/;|\.(?=\s|$)/).map((p) => p.trim()).filter((p) => /\p{L}/u.test(p));
  const last = parts.length > 1 ? parts[parts.length - 1] : '';
  return lastSaid(last) || lastSaid(sub) || nameIn(last, NAME) || lastSaid(own) || nameIn(last, NAME_AND_MORE);
}

// 3.8.0: the marks of a change name a stage, never who decided («· cambiata in «…» (date)», «(dalla tappa «…»)»)
const CHANGE_MARKS = /·\s*(?:cambiat[ao]|changed)\s+in\s+«[^»]*»(?:\s*\(\d{4}-\d{2}-\d{2}\))?|\((?:dalla tappa|from stage)\s+«[^»]*»\)/gi; // no leading \s*: it is quadratic on long blank runs
const flat = (s) => s.replace(CHANGE_MARKS, '').replace(/[*`]/g, '').replace(/\s+/g, ' ').trim();

/** Each hard-to-change bullet decided by Claude: its bold words and the rest of it. */
function hardByClaude(markdown) {
  return bulletsOf(markdown).flatMap(({ own, sub }) => {
    const title = flat((/\*\*([^]+?)\*\*/.exec(own) || [])[1] || own.slice(0, 80));
    const after = (s) => { const f = flat(s); const at = f.indexOf(title); return f.slice(at < 0 ? 0 : at + title.length); };
    const body = after(own);
    const hard = isHard(`${body} ${flat(sub)}`);
    return hard && deciderOf(body, flat(sub)).toLowerCase() === 'claude' ? [{ title, body }] : [];
  });
}

/** Only what this write adds: a line that already was hard and Claude's may be read again or corrected. */
function checkSingleFile(input, abs) {
  const after = contentAfter(input.tool_name, input.tool_input, abs);
  if (after === null) return;
  const old = new Set(hardByClaude(readText(abs)).flatMap((b) => [b.title, b.body])); // a typo fixed in one of the two
  const added = hardByClaude(after).filter((b) => !old.has(b.title) && !old.has(b.body)).map((b) => b.title);
  if (added.length) {
    deny(
      `[Blueprint] One-way floor: blocked saving ${added.map((t) => `«${t}»`).join(', ')} in \`blueprint/decisions.md\` as decided by Claude. ` +
      'A decision that is hard to change later always needs the user\'s clear OK. Nothing in this write was saved. Ask the user about it in plain ' +
      'words (what it is, why it is hard to undo, what you recommend); when they agree, write the line again with the user as who decided. If it ' +
      'is really easy to change later, say so and why — never relabel it just to get past this check.'
    );
  }
}

// ---------------------------------------------------------------- v1: atoms.json fragments

function scanFragments(text) {
  const findField = (field) => {
    const hits = [];
    const re = new RegExp(`"${field}"\\s*:\\s*"([^"]*)"`, 'g');
    let m;
    while ((m = re.exec(text)) !== null) hits.push(m[1]);
    return hits;
  };
  return { statuses: findField('status'), reversibilities: findField('reversibility'), ids: findField('id'), axes: findField('axis') };
}

function storedReversibility(vaultRoot, ids) {
  const index = readJson(path.join(vaultRoot, '_index', 'decisions.json'), null);
  for (const body of Object.values((index && index.features) || {})) {
    for (const atom of (body && body.atoms) || []) if (atom && ids.includes(atom.id) && atom.reversibility) return atom.reversibility;
  }
  return null;
}

function checkLegacyAtoms(input, vaultRoot, projectDir, rel) {
  const t = input.tool_input;
  const text = input.tool_name === 'Write' ? t.content : input.tool_name === 'Edit' ? t.new_string : null;
  if (typeof text !== 'string') return;
  const { statuses, reversibilities, ids, axes } = scanFragments(text);
  if (!statuses.includes('agent-approved')) return;
  const oneWay = reversibilities.includes('one-way')
    || (reversibilities.length === 0 && storedReversibility(vaultRoot, ids) === 'one-way');
  if (!oneWay) return;
  const subjects = axes.length ? axes : ids;
  audit(vaultRoot, projectDir, input.session_id, rel, subjects);
  deny(
    `[Blueprint] One-way floor: blocked an agent-assist lock on ${subjects.map((s) => `\`${s}\``).join(', ') || 'this decision'}. ` +
    'A one-way decision can never be saved as `agent-approved` — it needs the user\'s confirmation first. Nothing was saved. ' +
    'Ask the user in plain words, then save it again as `ratified`.'
  );
}

// ---------------------------------------------------------------- audit + entry point

function audit(vaultRoot, projectDir, sessionId, rel, subjects) {
  try {
    appendAudit(vaultRoot, [
      '',
      `## ${nowStamp()} — ${rel} / ${subjects.join(', ') || '?'}`,
      '- **what:** BLOCKED by the one-way floor — a one-way decision saved as decided by Claude (not saved)',
      `- **who:** ${auditWho(projectDir)}`,
      `- **session:** \`${sessionId || 'unknown'}\``,
    ]);
  } catch (e) {
    process.stderr.write(`Blueprint one-way guard: could not write _audit.md (${e && e.message})\n`);
  }
}

function main() {
  const input = readStdinJson();
  if (!input || !input.tool_input || typeof input.tool_input.file_path !== 'string') return;
  const abs = path.resolve(input.tool_input.file_path);
  if (!isNear(abs, projectDirOf(input))) return; // the plan-guard refuses it
  if (/\/blueprint\/decisions\.md$/i.test(toPosix(abs))) return checkSingleFile(input, abs);

  // the file says whose decisions they are, wherever the session is; a legacy vault needs its folder
  const own = /^(.*)\/blueprint\/decisions\//i.exec(toPosix(abs));
  const projectDir = own ? own[1] : projectDirOf(input);
  const vaultRoot = own ? path.join(projectDir, 'blueprint', 'decisions') : findVaultRoot(projectDir);
  if (!vaultRoot) return;

  const rel = relInside(vaultRoot, abs);
  if (!rel) return;
  const meta = unitOf(rel);
  if (!meta) return;

  if (path.basename(rel) === 'atoms.json') return checkLegacyAtoms(input, vaultRoot, projectDir, rel);

  const after = contentAfter(input.tool_name, input.tool_input, abs);
  if (after === null) return;
  const ids = oneWayByClaude(after, rel);
  if (ids.length) blockMarkdown(input, vaultRoot, projectDir, rel, ids);
}

try {
  main();
} catch (e) {
  // Fail open rather than wedging the session: a crashed guard must not block every write.
  process.stderr.write(`Blueprint one-way guard error: ${e && e.message}\n`);
}
