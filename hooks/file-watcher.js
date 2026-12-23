/*
 * PostToolUse hook — Blueprint's file-watcher (v3).
 *
 * One script, dispatched by WHICH file was just written:
 *
 *   foundations/ contracts/ sections/ *.md -> read the decision blocks of the whole vault in
 *     (and legacy features/ *.md with blocks)  memory (Markdown is the only source), recompile
 *                                            _index/decisions.json, report unreadable blocks in
 *                                            the written folder, run the scoped Review checks
 *                                            and the Stage check, audit
 *   management-info.md (legacy)           -> same cascade for `Decided by: rule` blocks
 *   <folder>/atoms.json                   -> v1 features/: compile + checks; anywhere else, a
 *                                            reminder that atoms.json is no longer used
 *   Vocabulary/registry.json              -> orphan-check (registry direction)
 *   any other project file                -> module map: unowned source files are recorded;
 *                                            blueprint/, docs, Markdown, lock files and tool
 *                                            folders ignored
 *   Bash / PowerShell (no file_path)      -> cheap mtime check: re-read the vault when a shell
 *                                            command changed decision files
 *   blueprint/plans/ *.md, `claude --bg`  -> with or without a vault: the names that tie a child to
 *                                            its part of the plan (lib/parts.js)
 *   blueprint/decisions.md                -> sections that are no stage; the folder is to be proposed
 *                                            (lib/single-file.js)
 *   blueprint/plan.json                   -> the rules of the phase a stage has just entered
 *                                            (lib/phase-rules.js), and the topics with no sentence
 *   always, at the end                    -> the reader's page, when the person asked for one and it
 *                                            is old (lib/reader-refresh.js), in silence
 *
 * The decisions folder (the "vault" in the code) is blueprint/decisions/ (legacy: vault-<project>/ at the root). No atoms.json and no
 * _full-context.md are written any more: the atoms live only in memory and in the index, and
 * git + _current-task.md keep the conversation record.
 *
 * Findings reach Claude only as JSON hookSpecificOutput.additionalContext, prefixed [Blueprint].
 * Every check is real code; none asks a model to compare anything. Errors never break a session.
 *
 * Usage: PostToolUse hook in hooks/hooks.json, matcher "Write|Edit|MultiEdit|Bash|PowerShell".
 */

const path = require('path');
const { readStdinJson, projectDirOf, findVaultRoot, relInside, readJson, writeJson } = require('./lib/common');
const { unitOf } = require('./lib/decisions');
const { isIgnoredSourcePath } = require('./lib/ignore');
const vault = require('./lib/vault');
const { titleNotes, launchNotes } = require('./lib/parts');
const { singleFileNotes } = require('./lib/single-file');
const { planRules, textNotes } = require('./lib/phase-rules');
const { refreshReader } = require('./lib/reader-refresh');

const SHELL_TOOLS = new Set(['Bash', 'PowerShell']);

function emit(lines) {
  if (!lines.length) return;
  process.stdout.write(JSON.stringify({
    hookSpecificOutput: { hookEventName: 'PostToolUse', additionalContext: ['[Blueprint]', ...lines].join('\n') },
  }));
}

// ---------------------------------------------------------------- module map (H6)

function refreshModuleMap(vaultRoot, projectDir, filePath) {
  const rel = relInside(projectDir, filePath);
  if (!rel || isIgnoredSourcePath(rel)) return [];

  const ownership = vault.loadOwnership(vaultRoot);
  if (vault.ownerOf(rel, ownership)) return [];

  const file = path.join(vaultRoot, '_index', 'unassigned.json');
  const unassigned = readJson(file, { files: [] });
  if (!Array.isArray(unassigned.files)) unassigned.files = [];
  if (unassigned.files.includes(rel)) return [];
  unassigned.files.push(rel);
  writeJson(file, unassigned);

  // Only speak when the project actually uses ownership maps; otherwise this is pure noise.
  if (!ownership.length) return [];
  return [`${unassigned.files.length} source file(s) belong to no part of the project yet (latest: \`${rel}\`). Offer to add them to the right modules.json — the hook cannot guess an owner.`];
}

// ---------------------------------------------------------------- dispatch

function registryOrphans(vaultRoot) {
  const entries = vault.flattenIndex(vault.compileIndex(vaultRoot));
  return vault.registryOrphanCheck(entries, vault.registryIdsOf(vaultRoot)).map((f) => `ORPHAN CHECK: ${f}`);
}

function handleAtomsJson(input, vaultRoot, projectDir, rel, meta) {
  if (meta.scope === 'feature') return vault.processDecisionChange(vaultRoot, projectDir, input.session_id, [meta.folder]);
  return [`\`${rel}\` is not used: decisions live only in the Markdown decision blocks of this folder. Delete this file and edit the Markdown instead.`];
}

function handleFileWrite(input, vaultRoot, projectDir) {
  const filePath = path.resolve(input.tool_input.file_path);
  const rel = relInside(vaultRoot, filePath);
  if (rel === null) return refreshModuleMap(vaultRoot, projectDir, filePath);

  const sessionId = input.session_id;
  if (rel === vault.MANAGEMENT_INFO) {
    return vault.processDecisionChange(vaultRoot, projectDir, sessionId, [''], [
      'management-info.md changed. Rules are decision blocks with `Decided by: rule`; preferences stay plain text and never become decisions. Show the user what you understood before relying on it.',
    ]);
  }
  if (rel === 'Vocabulary/registry.json') return registryOrphans(vaultRoot);

  const meta = unitOf(rel);
  if (!meta) return [];
  const base = path.basename(rel);
  if (base === 'atoms.json') return handleAtomsJson(input, vaultRoot, projectDir, rel, meta);
  if (base === 'modules.json') return [];
  return vault.processDecisionChange(vaultRoot, projectDir, sessionId, [meta.folder]);
}

/** H8: a shell command may have written vault files without Write/Edit. Cheap mtime checks only. */
function handleShell(input, vaultRoot, projectDir) {
  const stale = vault.staleFolders(vaultRoot);
  if (!stale.length) return [];
  return vault.processDecisionChange(vaultRoot, projectDir, input.session_id, stale);
}

/** The names' checks never stop the watcher's own work. */
function notesOf(check, ...args) {
  try { return check(...args); } catch { return []; }
}

/** The plan may be moved by a shell command too (seen in 3.9.0's trial): its rules still come. */
function shellPlanRules(projectDir, command, session) {
  return /plan\.json/.test(command || '') ? planRules(projectDir, path.join(projectDir, 'blueprint', 'plan.json'), session) : [];
}

function main(input) {
  const projectDir = projectDirOf(input);
  const vaultRoot = findVaultRoot(projectDir);   // no vault — only the plan's names are checked
  const toolInput = input.tool_input || {};
  if (typeof toolInput.file_path === 'string' && toolInput.file_path) {
    emit([...notesOf(planRules, projectDir, toolInput.file_path, input.session_id), ...notesOf(textNotes, projectDir, toolInput.file_path), ...notesOf(titleNotes, projectDir, toolInput.file_path), ...notesOf(singleFileNotes, projectDir, toolInput.file_path), ...(vaultRoot ? handleFileWrite({ ...input, tool_input: toolInput }, vaultRoot, projectDir) : [])]);
  } else if (SHELL_TOOLS.has(input.tool_name)) {
    emit([...notesOf(shellPlanRules, projectDir, toolInput.command, input.session_id), ...notesOf(launchNotes, projectDir, toolInput.command), ...(vaultRoot ? handleShell(input, vaultRoot, projectDir) : [])]);
  }
}

const input = readStdinJson();
try {
  if (input) main(input);
} catch (e) {
  // Never let a hook failure interrupt the session. PostToolUse cannot block anyway.
  process.stderr.write(`Blueprint file-watcher error: ${e && e.message}\n`);
}
if (input) refreshReader(projectDirOf(input)); // last, and whatever happened before
