/*
 * Integration tests for hooks/lib/parts.js through the file-watcher (PostToolUse): the panel ties a
 * child session to its part by name, so a plain plan whose `## ` titles are not parts, or a child
 * launched in a worktree that is no part, gets a [Blueprint] note: for example
 * «## Figlia area-admin» for the part «Area admin», or the worktree `corsi-orari` for «Corsi e orari».
 * A doubtful command or a section the panel does not draw gets none: a wrong note is worse.
 *
 * Run: node --test hooks/tests/*.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { makeProject, makeWorktree, write, runHook, contextOf, cleanup } = require('./helpers');

test.after(cleanup);

const STAGE = { id: 'soci', name: 'Soci', type: 'implementation', status: 'in_progress', phase: 'build', independent_parts: ['Area admin', 'Corsi e orari'] };
const LETTER = '\n### A. Corsi\n- [ ] A1.1 Elenco\n';

function project(stages = [STAGE]) {
  const { dir } = makeProject({ vault: null });
  write(path.join(dir, 'blueprint', 'plan.json'), JSON.stringify({ version: 3, project: 'Palestra', stages }));
  return dir;
}

function noteOnPlan(dir, titles, { id = 'soci', cwd = dir } = {}) {
  const text = `# Piano\n${titles.map((t) => `\n## ${t}${LETTER}`).join('')}`;
  const file = write(path.join(cwd, 'blueprint', 'plans', `${id}.md`), text);
  return contextOf(runHook('file-watcher.js', { cwd, tool_name: 'Write', tool_input: { file_path: file } }));
}

const noteOnCommand = (dir, command, tool_name = 'PowerShell') => contextOf(runHook('file-watcher.js', { cwd: dir, tool_name, tool_input: { command } }));

test('titles that are no part are named, with the titles they should be', () => {
  const note = noteOnPlan(project(), ['Madre', 'Figlia area-admin', 'Corsi e orari']);
  assert.match(note, /^\[Blueprint\]/);
  assert.match(note, /«Figlia area-admin»/);
  assert.match(note, /«Area admin», «Corsi e orari»/);
  assert.match(note, /parts of the stage: «Figlia area-admin». /); // the mother's title and the right one are not listed
});

test('silent when every title is a part or the mother (also with CRLF, marks, another case)', () => {
  assert.equal(noteOnPlan(project(), ['Madre', 'Area admin', 'Corsi e orari']), '');
  assert.equal(noteOnPlan(project(), ['Mother', '**Area Admin**', 'corsi-e-orari\r']), '');
});

test('silent for a stage in one session, a finished stage, an unknown stage and an unreadable plan', () => {
  assert.equal(noteOnPlan(project([{ ...STAGE, independent_parts: [] }]), ['Prima parte']), '');
  assert.equal(noteOnPlan(project([{ ...STAGE, status: 'done' }]), ['Figlia area-admin']), '');
  assert.equal(noteOnPlan(project(), ['Figlia area-admin'], { id: 'altra' }), '');
  const dir = project();
  write(path.join(dir, 'blueprint', 'plan.json'), '{ not json');
  assert.equal(noteOnPlan(dir, ['Figlia area-admin']), '');
});

test('a child that ticks its own copy is not told: only the main session writes the titles', () => {
  const dir = project();
  const wt = makeWorktree(dir, 'area-admin');
  write(path.join(wt, 'blueprint', 'plan.json'), JSON.stringify({ version: 3, stages: [STAGE] }));
  assert.equal(noteOnPlan(dir, ['Figlia area-admin'], { cwd: wt }), '');
});

test('a child launched in a worktree that is no part: the note gives the right names', () => {
  for (const command of ['claude --bg -w corsi-orari -n figlia "Leggi"', 'claude --worktree=corsi-orari --bg "Leggi"', 'git status; claude --background -w "corsi-orari" "Leggi"', 'rtk claude --bg --worktree corsi-orari x']) {
    const note = noteOnCommand(project(), command);
    assert.match(note, /`corsi-orari`/, command);
    assert.match(note, /area-admin, corsi-e-orari/, command);
  }
  assert.match(noteOnCommand(project(), 'claude --bg -w corsi-orari x', 'Bash'), /`corsi-orari`/);
});

test('every launch of a command with several is checked', () => {
  const note = noteOnCommand(project(), 'claude --bg -w area-admin "uno"; claude --bg -w corsi-orari "due"');
  assert.match(note, /`corsi-orari`/);
  assert.doesNotMatch(note, /`area-admin`/);
});

test('silent for the right worktree, a variable, no --bg, another command or no parallel stage', () => {
  for (const command of ['claude --bg -w area-admin "Leggi"', 'claude --bg -w $parte "Leggi"', 'claude -w prova', 'claude --bg "Leggi -w prova"', 'git log -w prova --bg', 'echo claude; grep --bg -w prova']) {
    assert.equal(noteOnCommand(project(), command), '', command);
  }
  assert.equal(noteOnCommand(project([{ ...STAGE, status: 'todo' }]), 'claude --bg -w corsi-orari x'), '');
});

test('with two parallel stages in progress a part of either one is right', () => {
  const dir = project([STAGE, { ...STAGE, id: 'due', independent_parts: ['Pagamenti'] }]);
  assert.equal(noteOnCommand(dir, 'claude --bg -w pagamenti x'), '');
});

test('with a decisions folder the note comes together with the watcher\'s own work', () => {
  const dir = project();
  write(path.join(dir, 'blueprint', 'decisions', '_architecture.md'), '# A\n');
  assert.match(noteOnPlan(dir, ['Figlia area-admin']), /«Figlia area-admin»/);
});

// ---------------------------------------------------------------- review

function noteOnText(text, stages) {
  const dir = project(stages);
  const file = write(path.join(dir, 'blueprint', 'plans', 'soci.md'), text);
  return contextOf(runHook('file-watcher.js', { cwd: dir, tool_name: 'Write', tool_input: { file_path: file } }));
}

test('a section the panel does not draw gets no note; a skeleton of letters does', () => {
  assert.equal(noteOnText('# Piano\n## Note\nSolo testo.\n## Area admin\n### A. Corsi\n- [ ] A1.1 x\n'), '');
  assert.equal(noteOnText('# Piano\n## Area admin\n### A. Corsi\n```\n## avvia il server\nnpm start\n```\n'), '');
  assert.match(noteOnText('# Piano\n## Figlia area-admin\n### A. Corsi\nSpiegazione.\n'), /«Figlia area-admin»/);
  assert.match(noteOnText('# Piano\n## Figlia area-admin\n- [x] Passo\n'), /«Figlia area-admin»/);
  assert.match(noteOnText('# Piano\n## Figlia area-admin\n- Test (npm test): ok\n'), /«Figlia area-admin»/);
  assert.match(noteOnText('# Piano\n## Figlia area-admin\n- Finita quando: ok\n'), /«Figlia area-admin»/);
});

test('Markdown marks in a title are read as the panel reads them', () => {
  for (const title of ['**Madre**', '*Madre*', '_Mother_', '[Madre](#m)', '** Madre **', '`Madre`', '[Area admin](a.md)']) {
    assert.equal(noteOnText(`## ${title}${LETTER}`), '', title);
  }
});

test('only the plain plan of the stage is read: not another Markdown file', () => {
  const dir = project();
  for (const rel of ['soci.md', 'blueprint/soci.md', 'blueprint/plans/old/soci.md']) {
    const file = write(path.join(dir, rel), `## Figlia area-admin${LETTER}`);
    assert.equal(contextOf(runHook('file-watcher.js', { cwd: dir, tool_name: 'Write', tool_input: { file_path: file } })), '', rel);
  }
});

test('a very long title and a thousand wrong ones stay quick and short', () => {
  const start = Date.now();
  noteOnText(`## a${' '.repeat(100000)}b${LETTER}`);
  assert.ok(Date.now() - start < 3000, `${Date.now() - start} ms`);
  assert.ok(noteOnText(Array.from({ length: 1000 }, (_, i) => `## x${i}${LETTER}`).join('')).length < 1500);
});

test('a doubtful command gets no note', () => {
  for (const command of [
    "cat > d.md <<'EOF'\nclaude --bg -w esempio\nEOF",
    '@"\nUsa "questo:\nclaude --bg -w esempio\n"@ | Set-Content d.md',
    'echo "a \\" b; claude --bg -w esempio"',
    "printf '%s' 'it'\\''s; claude --bg -w esempio'",
    '# vedi; claude --bg -w esempio',
    'grep -e foo\\|claude --bg -w esempio',
    'claude --bg -w corsi-"$i" x',
    "claude --bg -w area-'admin' x",
    'claude --bg -w "area"-admin x',
    'claude --bg -w "" x',
    'claude --bg -w',
    'claude --bg -w --model opus',
    'notclaude --bg -w esempio',
    'claude --bg -w <parte> x',
  ]) assert.equal(noteOnCommand(project(), command), '', command);
});

test('a launch after a cd elsewhere belongs to another project; a cd into this one does not', () => {
  const dir = project();
  for (const cd of ['cd ..', 'cd /c/altro', 'Set-Location "C:\\altro"', 'cd sub']) {
    assert.equal(noteOnCommand(dir, `${cd}; claude --bg -w corsi-orari x`), '', cd);
  }
  const posix = dir.split(path.sep).join('/');
  assert.match(noteOnCommand(dir, `cd "${posix}" && claude --bg -w corsi-orari x`), /corsi-orari/);
  if (process.platform === 'win32') {
    const unix = posix.replace(/^(\w):/, (m, d) => `/${d.toLowerCase()}`);
    assert.match(noteOnCommand(dir, `cd ${unix} && claude --bg -w corsi-orari x`), /corsi-orari/);
  }
});

test('claude by its path, with an extension, after a line break or on a continued line', () => {
  for (const command of [
    '& "C:\\Program Files\\claude\\claude.exe" --bg -w corsi-orari x',
    '/usr/bin/claude --bg -w corsi-orari',
    'claude.cmd --bg -w corsi-orari',
    'git status\nclaude --bg -w corsi-orari',
    'claude --bg `\r\n  -w corsi-orari x',
    "claude --bg -w 'corsi-orari' x",
  ]) assert.match(noteOnCommand(project(), command), /`corsi-orari`/, command);
});

test('odd plans and payloads are silent, and never stop the watcher\'s own work', () => {
  for (const stages of [[null, { ...STAGE, independent_parts: 'Area admin' }], [], [{ ...STAGE, independent_parts: null }]]) {
    const dir = project(stages);
    assert.equal(noteOnCommand(dir, 'claude --bg -w corsi-orari'), '');
    assert.equal(noteOnPlan(dir, ['Figlia area-admin']), '');
  }
  // an odd stage does not hide the good one
  for (const odd of [null, { ...STAGE, independent_parts: 'Area admin' }]) {
    assert.match(noteOnCommand(project([odd, STAGE]), 'claude --bg -w corsi-orari'), /corsi-orari/);
  }
  const { dir: bare } = makeProject({ vault: null });
  assert.equal(noteOnCommand(bare, 'claude --bg -w corsi-orari'), '');
  for (const command of [undefined, null, {}, 3]) {
    const res = runHook('file-watcher.js', { cwd: project(), tool_name: 'Bash', tool_input: { command } });
    assert.deepEqual([res.status, res.stdout, res.stderr], [0, '', '']);
  }
  const broken = project([{ ...STAGE, independent_parts: [{ toString: 1, valueOf: 1 }] }]);
  const res = runHook('file-watcher.js', { cwd: broken, tool_name: 'Bash', tool_input: { command: 'claude --bg -w corsi-orari' } });
  assert.deepEqual([res.status, res.stderr], [0, '']);
});

test('with a decisions folder a launch is checked too', () => {
  const dir = project();
  write(path.join(dir, 'blueprint', 'decisions', '_architecture.md'), '# A\n');
  assert.match(noteOnCommand(dir, 'claude --bg -w corsi-orari x'), /`corsi-orari`/);
});
