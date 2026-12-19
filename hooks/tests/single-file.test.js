/*
 * Integration tests for hooks/lib/single-file.js through the file-watcher (PostToolUse): what Claude
 * is told of blueprint/decisions.md, the single file of projects begun before 3.9.0, when it has just
 * written it and at the start of a session (hooks/orientation.js).
 *
 * Run: node --test hooks/tests/*.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { makeProject, write, runHook, contextOf, cleanup } = require('./helpers');

test.after(cleanup);

const decisions = (n) => Array.from({ length: n }, (_, i) => `- **Scelta ${i}** — perché; facile da cambiare; Claude; 2026-12-19`).join('\n');

const STAGE = 'Albero del lavoro: lettere e task';
const MOVE = /still keeps decisions in the single file/;

function project(files) {
  const { dir } = makeProject({ vault: null });
  write(path.join(dir, 'blueprint', 'plan.json'), JSON.stringify({ version: 3, project: 'Palestra', stages: [{ id: 'albero', name: STAGE, type: 'discussion', status: 'todo' }] }));
  for (const [name, text] of Object.entries(files)) write(path.join(dir, 'blueprint', name), text);
  return dir;
}
const atStart = (files) => contextOf(runHook('orientation.js', { cwd: project(files), hook_event_name: 'SessionStart', source: 'startup' }));

function told(text) {
  const dir = project({ 'decisions.md': text });
  return contextOf(runHook('file-watcher.js', { cwd: dir, tool_name: 'Write', tool_input: { file_path: path.join(dir, 'blueprint', 'decisions.md') } }));
}

test('decisions under a title that is no stage: they would show nowhere', () => {
  const ctx = told(`# Decisioni\n\n## Albero del lavoro\n\n${decisions(2)}\n\n\`\`\`\n## Esempio\n- **x**\n\`\`\`\n`);
  assert.match(ctx, /«Albero del lavoro»\. The panel/);
  assert.doesNotMatch(ctx, /Esempio/);
  assert.doesNotMatch(told(`## ${STAGE}\n\n${decisions(2)}\n`), /no stage of the plan/);
});

test('one decision in the single file is enough to propose the folder, when written and at the start', () => {
  for (const ctx of [told(`## ${STAGE}\n${decisions(1)}\n`), atStart({ 'decisions.md': `## ${STAGE}\n${decisions(1)}\n` })]) {
    assert.match(ctx, MOVE);
    assert.doesNotMatch(ctx, /\[Blueprint\]\s*\[Blueprint\]/);
    const rules = require('fs').readFileSync(/§3 of (.+?\.md)/.exec(ctx)[1], 'utf8');
    assert.ok(rules.includes('**From the single file to the folder.**'));
  }
});

test('at the start the proposal comes after the card, which is never cut for it', () => {
  const ctx = atStart({ 'decisions.md': `## ${STAGE}\n${decisions(1)}\n`, 'context.md': '# C\n\n- **goal** · open — ?\n' });
  assert.ok(ctx.indexOf('is a draft') > 0 && ctx.indexOf('is a draft') < ctx.search(MOVE), ctx);
});

test('no proposal without decisions, nor when the user chose to keep the single file', () => {
  assert.doesNotMatch(atStart({ 'decisions.md': '# Decisioni\n' }), MOVE);
  for (const kept of ["single file, the user's choice", 'Single file, the user’s choice']) {
    assert.doesNotMatch(atStart({ 'decisions.md': `## ${STAGE}\n${decisions(1)}\n`, 'context.md': `# C\nConfirmed: 2026-12-19\n\n- **documentation** · user — ${kept}\n` }), MOVE);
  }
});

test('a _current-task.md with nothing under its title is no discussion to resume', () => {
  assert.doesNotMatch(atStart({ 'decisions/_current-task.md': '---\ntags: [index]\n---\n\n# Current Task\n' }), /Open discussion/);
  assert.match(atStart({ 'decisions/_current-task.md': '# Current Task\n\n## Now discussing — DB\n' }), /Open discussion/);
});
