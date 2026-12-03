/*
 * Integration tests for hooks/one-way-guard.js (PreToolUse, H9): the one-way floor on Markdown
 * decision blocks — Write, Edit (reconstructing the file after the replacement), MultiEdit —
 * plus the legacy v1 atoms.json check, the audit entry of a block, and fail-open on bad input.
 *
 * Run: node --test hooks/tests/*.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { makeProject, write, read, runHook, cleanup } = require('./helpers');

test.after(cleanup);

const ONE_WAY = (by) => [
  '### db-engine — Which database engine?',
  '- **Choice:** PostgreSQL',
  '- **Reversibility:** one-way',
  `- **Decided by:** ${by}`,
  '- **Rejected:** MySQL — less familiar',
  '- **Why:** relational data',
  '',
].join('\n');

const payload = (dir, file, tool, toolInput) => ({
  session_id: 's1', hook_event_name: 'PreToolUse', tool_name: tool, cwd: dir, tool_input: { file_path: file, ...toolInput },
});

function denied(res) {
  const out = res.json && res.json.hookSpecificOutput;
  return out && out.permissionDecision === 'deny' ? out.permissionDecisionReason : null;
}

test('blocks a Write that saves a one-way decision decided by claude', () => {
  const { dir, vault } = makeProject();
  const file = path.join(vault, 'foundations', 'DB', 'DB.md');
  const res = runHook('one-way-guard.js', payload(dir, file, 'Write', { content: ONE_WAY('claude') }));
  const reason = denied(res);
  assert.ok(reason, res.stdout);
  assert.ok(reason.startsWith('[Blueprint]'), reason);
  assert.match(reason, /db-engine/);
  assert.match(reason, /Decided by: user/);
  assert.match(read(path.join(vault, '_audit.md')), /BLOCKED/);
});

test('blocks the same one-way decision written with Italian keys (vault in Italian)', () => {
  const { dir, vault } = makeProject();
  const file = path.join(vault, 'foundations', 'DB', 'DB.md');
  const italian = (by) => [
    '### db-engine — Quale database usiamo?',
    '- **Scelta:** PostgreSQL',
    '- **Reversibilità:** one-way',
    `- **Deciso da:** ${by}`,
    '- **Alternative scartate:** MySQL — meno conosciuto',
    '- **Perché:** dati relazionali',
    '',
  ].join('\n');
  assert.ok(denied(runHook('one-way-guard.js', payload(dir, file, 'Write', { content: italian('claude') }))));
  assert.equal(runHook('one-way-guard.js', payload(dir, file, 'Write', { content: italian('utente') })).stdout, '');
});

test('lets the same decision through when the user decided it', () => {
  const { dir, vault } = makeProject();
  const file = path.join(vault, 'foundations', 'DB', 'DB.md');
  const res = runHook('one-way-guard.js', payload(dir, file, 'Write', { content: ONE_WAY('user') }));
  assert.equal(res.stdout, '');
});

test('reconstructs the file for an Edit: flipping user → claude on a one-way block is blocked', () => {
  const { dir, vault } = makeProject();
  const file = write(path.join(vault, 'sections', 'SIGNUP', 'SIGNUP.md'), '# SIGNUP\n\n' + ONE_WAY('user'));
  const res = runHook('one-way-guard.js', payload(dir, file, 'Edit', {
    old_string: '- **Decided by:** user', new_string: '- **Decided by:** claude',
  }));
  assert.ok(denied(res));
});

test('an Edit that only touches the claude line of a block whose one-way is stored elsewhere in the block is still blocked', () => {
  const { dir, vault } = makeProject();
  const file = write(path.join(vault, 'foundations', 'DB', 'DB--details.md'), ONE_WAY('user'));
  const res = runHook('one-way-guard.js', payload(dir, file, 'Edit', { old_string: 'user', new_string: 'claude', replace_all: true }));
  assert.ok(denied(res));
});

test('MultiEdit is applied in order before checking', () => {
  const { dir, vault } = makeProject();
  const file = write(path.join(vault, 'contracts', 'ORDERS-API.md'), ONE_WAY('user').replace('one-way', 'two-way'));
  const res = runHook('one-way-guard.js', payload(dir, file, 'MultiEdit', {
    edits: [
      { old_string: 'two-way', new_string: 'one-way' },
      { old_string: 'Decided by:** user', new_string: 'Decided by:** claude' },
    ],
  }));
  assert.ok(denied(res));
});

test('two-way decisions by claude and files outside the decision folders pass', () => {
  const { dir, vault } = makeProject();
  const twoWay = ONE_WAY('claude').replace('one-way', 'two-way');
  assert.equal(runHook('one-way-guard.js', payload(dir, path.join(vault, 'foundations', 'DB', 'DB.md'), 'Write', { content: twoWay })).stdout, '');
  assert.equal(runHook('one-way-guard.js', payload(dir, path.join(vault, '_current-task.md'), 'Write', { content: ONE_WAY('claude') })).stdout, '');
  assert.equal(runHook('one-way-guard.js', payload(dir, path.join(dir, 'docs', 'x.md'), 'Write', { content: ONE_WAY('claude') })).stdout, '');
});

test('legacy v1: an atoms.json with one-way + agent-approved is still blocked', () => {
  const { dir, vault } = makeProject();
  const file = path.join(vault, 'features', 'APP', 'atoms.json');
  const content = JSON.stringify({ atoms: [{ id: 'a1', axis: 'page-structure', choice: 'x', reversibility: 'one-way', status: 'agent-approved' }] });
  assert.ok(denied(runHook('one-way-guard.js', payload(dir, file, 'Write', { content }))));
});

// ---------------------------------------------------------------- the single decisions file (3.7.1)

const HARD = '- **Solo GitHub** — si installa da lì. Difficile da cambiare: chi lo installa dipende dal posto. Claude; 2026-12-01';
const EASY = '- **Font dentro la pagina** — senza internet. Facile da cambiare: solo stile. Claude; 2026-12-01';

/** Writes `after` over a decisions.md that holds `before`; the reason of the refusal, or null. */
function single(after, before, file = ['blueprint', 'decisions.md']) {
  const { dir } = makeProject({ vault: null });
  const abs = path.join(dir, ...file);
  if (before !== undefined) write(abs, before);
  return denied(runHook('one-way-guard.js', payload(dir, abs, 'Write', { content: after })));
}

test('the single file: a hard decision decided by Claude is refused, and named', () => {
  const reason = single(`# Decisioni\n\n## Lettore\n\n${EASY}\n${HARD}\n`);
  assert.match(reason, /^\[Blueprint\] One-way floor/);
  assert.match(reason, /«Solo GitHub»/);
  assert.doesNotMatch(reason, /Font/);
});

test('the single file: every way Claude is written as who decided', () => {
  const who = (tail) => single(`- **Solo GitHub** — perché sì. ${tail}\n`);
  for (const tail of [
    'Difficile da cambiare; Claude; 2026-12-01', 'Difficile da cambiare. Deciso da Claude; 2026-12-01', 'Difficile da cambiare; decisa da Claude, detto a Federico; 2026-12-01',
    'one-way; decided by Claude; 2026-12-01', 'One-way; Decided by: claude; 2026-12-01', 'Hard to change — Claude (2026-12-01)', 'Difficile da cambiare; Claude.', 'Difficile da cambiare; Claude',
  ]) assert.ok(who(tail), tail);
});

test('the single file: what must pass passes', () => {
  const line = (tail) => `- **Solo GitHub** — perché sì. ${tail}\n`;
  for (const tail of [
    'Difficile da cambiare; Federico; 2026-12-01', 'Difficile da cambiare; Federico, proposto da Claude; 2026-12-01', 'one-way; decided by user; 2026-12-01',
    'two-way; decided by Claude; 2026-12-01', 'Difficile da cambiare: Claude lo legge a ogni avvio; Federico; 2026-12-01', 'Difficile da cambiare. Claude Code lo chiede; Federico',
    'Facile da cambiare; Claude; 2026-12-01',
  ]) assert.equal(single(line(tail)), null, tail);
  assert.equal(single('Difficile da cambiare; Claude; 2026-12-01\n'), null, 'no bullet, no decision');
  assert.equal(single(`\`\`\`\n${HARD}\n\`\`\`\n`), null, 'an example');
});

test('the single file: only what this write adds; an old line may be read again or corrected', () => {
  assert.equal(single(`${HARD}\n${EASY}\n`, `${HARD}\n`), null);
  assert.equal(single(`${HARD.replace('si installa', 'si scarica')}\n`, `${HARD}\n`), null);
  assert.match(single(`${HARD}\n- **Altro** — x. Difficile da cambiare; Claude\n`, `${HARD}\n`), /«Altro»/);
  assert.ok(single(`${HARD}\n`, `${HARD.replace('Claude;', 'Federico;')}\n`), 'the decider changed into Claude');
  assert.ok(single(`${HARD}\n`, `${HARD.replace('Difficile', 'Facile')}\n`), 'it became hard to change');
});

test('the single file: the marks of a change name a stage, never who decided (3.8.0)', () => {
  const changed = '- **Solo GitHub** — x. Difficile da cambiare; Federico; 2026-12-01 · cambiata in «Claude ovunque» (2026-12-03)\n';
  const from = '- **Solo npm** (dalla tappa «Claude ovunque») — x. Difficile da cambiare; Federico; 2026-12-03\n';
  assert.equal(single(changed), null);
  assert.equal(single(from), null);
  assert.ok(single(from.replace('Federico', 'Claude')), 'Claude is still seen beside the mark');
  assert.equal(single(changed, changed.replace(/ · cambiata.*\n/, '\n')), null, 'marking an old line is no new decision');
});

test('the single file: an Edit is checked on the file it makes; another decisions.md is not ours', () => {
  const { dir } = makeProject({ vault: null });
  const file = write(path.join(dir, 'blueprint', 'decisions.md'), `${EASY}\n`);
  const edit = { old_string: 'Facile da cambiare: solo stile', new_string: 'Difficile da cambiare' };
  assert.ok(denied(runHook('one-way-guard.js', payload(dir, file, 'Edit', edit))));
  assert.equal(single(`${HARD}\n`, undefined, ['docs', 'decisions.md']), null);
  assert.equal(single(`${HARD}\n`, undefined, ['blueprint', 'ripresa.md']), null);
});

test('the single file: a user\'s decision that names Claude passes (review round 1)', () => {
  for (const line of [
    '- **LLM provider** — Claude; one-way; decided by user; 2026-12-01',
    '- **Modello** — Claude, non GPT: qualità; difficile da cambiare; Federico; 2026-12-01',
    '- **Strumenti** — Cursor; Claude; Copilot. Difficile da cambiare; Federico; 2026-12-01',
    '- **X** — y; one-way; decided by user. Claude, asked, recommended B; 2026-12-01',
    '- **X** — y. Claude; poi Federico ha scelto. Difficile da cambiare; Federico; 2026-12-01',
    '- **LLM (one-way)** — Claude',
    '- **X** — y. Difficile da cambiare; deciso da Federico, proposto da Claude; 2026-12-01',
  ]) assert.equal(single(`${line}\n`), null, line);
});

test('the single file: what is said not to be hard is not hard', () => {
  for (const tail of ['not hard to change; decided by Claude', 'niente di irreversibile; decided by Claude', 'non è difficile da cambiare; Claude', 'non difficile da cambiare; Claude; 2026', 'reversible, not one-way; decided by Claude', 'nothing irreversible; decided by Claude']) {
    assert.equal(single(`- **X** — y; ${tail}\n`), null, tail);
  }
  assert.ok(single('- **X** — non serve altro; difficile da cambiare; Claude\n'));
});

test('the single file: ordinary ways of writing it do not slip past', () => {
  for (const text of [
    '- **X** — perché sì;\n  one-way; decided by Claude; 2026-12-01', '- **X** — y (one-way, decided by Claude)', '- **X** — y, one-way, decided by Claude, 2026-12-01',
    '- **X** — y; one-way; decided by **Claude**', '- **X** — y; one-way; decided by `claude`', '- **X** — y; one-way; **decided by:** Claude',
    '- **X** — y; one-way; decided by Claude — 2026-12-01', '- **X** — y; one-way; decided by Claude on 2026-12-01',
    '- **X** — y\n  - Reversibility: one-way\n  - Decided by: Claude', '* **X** — y.\n  Difficile da cambiare;\n  Claude; 2026-12-01', '- **X** — y. **Difficile da cambiare**; Claude; 2026-12-01',
  ]) assert.ok(single(`${text}\n`), text);
  assert.equal(single('- **X** — y; one-way; Federico; 2026-12-01\n- **Y** — z; two-way; Claude; 2026-12-01\n'), null, 'two bullets are two decisions');
  assert.equal(single('- **X** — y; one-way; Federico\n\nClaude; 2026-12-01\n'), null, 'a paragraph after the list is not the bullet');
});

test('the single file: the decider is who the line ends with; the last thing said of the change wins (review round 2)', () => {
  const pass = [
    '- **Usare Postgres** — sostituisce lo schema deciso da Claude in A1. Difficile da cambiare: i dati. Federico; 2026-12-01',
    '- **Redux** — one-way data flow. Easy to change. Claude; 2026-12-01',
    '- **bcrypt** — hash irreversibile delle password. Facile da cambiare: una libreria. Claude; 2026-12-01',
    '- **X** — y; isn\'t hard to change; Claude', '- **X** — y; not a one-way door; Claude', '- **X** — y; non è affatto difficile da cambiare; Claude',
    '- **X** — y. Difficile da cambiare: chi lo usa. Federico; 2026-12-01\n  - Claude, Codex e Gemini lo leggono',
  ];
  for (const text of pass) assert.equal(single(`${text}\n`), null, text);
  const refused = [
    '- **X** — y. Difficile da cambiare: z. Claude (detto a Federico); 2026-12-01', '- **X** — y. Difficile da cambiare: z. Claude — detto a Federico',
    '- **X** — y. Difficile da cambiare: z. Claude 2026-12-01', '- **X** — y. Difficile da cambiare: z. Claude: 2026-12-01',
    '- **X** — y. Difficile da cambiare: z. Claude; 1/12/2026', '- **X** — y. Difficile da cambiare: z. Claude; 1 dicembre 2026',
    '- **X** — y. Irreversible. Claude', '- **X** — y. One way. Claude', '- **X** — y. Hard-to-change. Claude', '- **X** — y. Difficile da modificare. Claude',
    '- **X** — keeps the sync two-way; one-way; decided by Claude', '- **X** — y. One-way.\n  - Decided by: Claude',
  ];
  for (const text of refused) assert.ok(single(`${text}\n`), text);
});

test('the single file: a typo fixed in the title of an old line passes (review round 2)', () => {
  const old = '- **Solo GitHib** — y. Difficile da cambiare: z. Claude; 2026-12-01\n';
  assert.equal(single(old.replace('GitHib', 'GitHub'), old), null);
});

test('the single file: an arrow after a quoted «<!--» hides nothing (review round 2)', () => {
  assert.ok(single(`Scrivi \`<!--\` per un commento.\n\n${HARD}\n\nbuild --> test\n`));
});

test('the single file: a rule at the top, an unclosed fence, odd line ends hide nothing; long lines are quick', () => {
  for (const text of [`---\nx\n${HARD}\n---\n`, `---\n${HARD}\n`, `\`\`\`\n${HARD}\n`, `# D\r${HARD}\r`, `# D\r\r\n${HARD}\r\r\n`]) assert.ok(single(text), JSON.stringify(text.slice(0, 12)));
  const from = Date.now();
  single(`- **X** — one-way; decided by${' '.repeat(200000)}x\n- **Y** — ${'non è '.repeat(40000)}\n`);
  assert.ok(Date.now() - from < 1500, `${Date.now() - from} ms`);
});

test('blocks: one-way and claude are seen however they are dressed (review round 1)', () => {
  const { dir, vault } = makeProject();
  const file = path.join(vault, 'foundations', 'DB', 'DB.md');
  const way = (w, by = 'claude') => ONE_WAY(by).replace('**Reversibility:** one-way', `**Reversibility:** ${w}`);
  for (const content of [way('`one-way`'), way('**one-way**'), way('one-way (data migration)'), way('one-way.'), way('One way'), way('one-way', '**claude**'), way('one-way', '`claude` (2026-12-01)'), ONE_WAY('claude').replace('###', '  ###')]) {
    assert.ok(denied(runHook('one-way-guard.js', payload(dir, file, 'Write', { content }))), content.slice(0, 120));
  }
});

test('a CRLF file and an Edit on several lines: the guard sees the file as it will be', () => {
  const { dir, vault } = makeProject();
  const file = write(path.join(vault, 'foundations', 'DB', 'DB.md'), ONE_WAY('user').replace(/\n/g, '\r\n'));
  const edit = { old_string: '- **Reversibility:** one-way\n- **Decided by:** user', new_string: '- **Reversibility:** one-way\n- **Decided by:** claude' };
  assert.ok(denied(runHook('one-way-guard.js', payload(dir, file, 'Edit', edit))));
  assert.ok(denied(runHook('one-way-guard.js', payload(dir, file, 'MultiEdit', { edits: [edit] }))));
});

test('issue 20: no text hides a one-way decision of claude from the guard', () => {
  const { dir, vault } = makeProject();
  const file = path.join(vault, 'foundations', 'DB', 'DB.md');
  const block = ONE_WAY('claude');
  const texts = {
    'code closed on its own line': `\`\`\`npm i\`\`\`\n${block}`,
    'a fence never closed': `~~~\nx\n${block}`,
    'closed by a different mark': `\`\`\`\`\n\`\`\`\n\`\`\`\`\n${block}`,
    'lone CR': block.replace(/\n/g, '\r'),
    'CR CR LF': block.replace(/\n/g, '\r\r\n'),
    'U+2028 in the title': block.replace('Which database', `Which${String.fromCharCode(0x2028)}database`),
  };
  for (const [name, content] of Object.entries(texts)) assert.ok(denied(runHook('one-way-guard.js', payload(dir, file, 'Write', { content }))), name);
});

test('fails open on malformed input', () => {
  for (const raw of ['', 'nope', '﻿{']) {
    const res = runHook('one-way-guard.js', null, { raw });
    assert.equal(res.status, 0);
    assert.equal(res.stdout, '');
  }
});

test('invisible line ends and very long rows hide no one-way decision of claude (3.7.0)', () => {
  const { dir, vault } = makeProject();
  const file = path.join(vault, 'foundations', 'DB', 'DB.md');
  const separators = [0x2028, 0x2029].map((c) => ONE_WAY('claude').replace('engine?\n', `engine?${String.fromCharCode(c)}\n`));
  const far = ONE_WAY('claude').replace('**Decided by:** claude', `**Decided by:**${' '.repeat(8100)}claude`);
  for (const content of [...separators, far]) assert.ok(denied(runHook('one-way-guard.js', payload(dir, file, 'Write', { content }))));
});
