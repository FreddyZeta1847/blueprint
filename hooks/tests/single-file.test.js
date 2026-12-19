/*
 * Integration tests for hooks/lib/single-file.js through the file-watcher (PostToolUse): what Claude
 * is told when it has just written blueprint/decisions.md (a section that is no stage of the plan,
 * a file that holds too many decisions).
 *
 * Run: node --test hooks/tests/*.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { makeProject, write, runHook, contextOf, cleanup } = require('./helpers');

test.after(cleanup);

const decisions = (n) => Array.from({ length: n }, (_, i) => `- **Scelta ${i}** — perché; facile da cambiare; Claude; 2026-12-19`).join('\n');

function told(text) {
  const { dir } = makeProject({ vault: null });
  write(path.join(dir, 'blueprint', 'plan.json'), JSON.stringify({ version: 3, project: 'Palestra', stages: [{ id: 'albero', name: 'Albero del lavoro: lettere e task', type: 'discussion', status: 'todo' }] }));
  const file = write(path.join(dir, 'blueprint', 'decisions.md'), text);
  return contextOf(runHook('file-watcher.js', { cwd: dir, tool_name: 'Write', tool_input: { file_path: file } }));
}

test('a small file under its stage\'s exact name is fine', () => {
  assert.equal(told(`# Decisioni\n\n## Albero del lavoro: lettere e task\n\n${decisions(29)}\n\n## Note\n\nsolo testo\n`), '');
});

test('decisions under a title that is no stage: they would show nowhere', () => {
  const ctx = told(`# Decisioni\n\n## Albero del lavoro\n\n${decisions(2)}\n\n\`\`\`\n## Esempio\n- **x**\n\`\`\`\n`);
  assert.match(ctx, /«Albero del lavoro»\. The panel/);
  assert.doesNotMatch(ctx, /Esempio/);
});

test('from thirty decisions the folder is proposed, and the rules it names exist', () => {
  const ctx = told(`## Albero del lavoro: lettere e task\n${decisions(30)}\n`);
  assert.match(ctx, /holds 30 decisions: .*propose the decisions folder/);
  const rules = require('fs').readFileSync(/§3 of (.+?\.md)/.exec(ctx)[1], 'utf8');
  assert.ok(rules.includes('**From the single file to the folder.**'));
});
