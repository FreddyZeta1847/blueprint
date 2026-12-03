/*
 * The gate at the end of the build (3.7.1, hooks/lib/build-gate.js, in plan-guard as rule 7): an
 * implementation stage leaves `build` only with every box of its plain plan ticked, and with every
 * box its children ticked carried into the main plan. Each refusal has the case that must pass.
 *
 * Run: node --test hooks/tests/build-gate.test.js
 */

const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('path');
const { makeProject, write, runHook, cleanup } = require('./helpers');

test.after(cleanup);

const planText = (...stages) => JSON.stringify({ version: 3, project: 'Gym', stages });
const stageAt = (phase, more = {}) => ({ id: 'demo', name: 'Demo', type: 'implementation', status: 'in_progress', phase, ...more });
const PARTS = { independent_parts: ['Area admin', 'App dei soci'], topics: [{ name: 'Area admin', done: false }, { name: 'App dei soci', done: false }] };

/** A project whose plan on disk is `before`; `plain` is its plain plan, `copies` the children's. */
function project({ before = stageAt('build'), plain, copies = {} } = {}) {
  const { dir } = makeProject({ vault: null });
  write(path.join(dir, 'blueprint', 'plan.json'), planText(...[].concat(before)));
  if (plain !== undefined) write(path.join(dir, 'blueprint', 'plans', 'demo.md'), plain);
  for (const [name, text] of Object.entries(copies)) write(path.join(dir, '.claude', 'worktrees', name, 'blueprint', 'plans', 'demo.md'), text);
  return dir;
}

function moves(dir, ...stages) {
  const res = runHook('plan-guard.js', {
    session_id: 's', hook_event_name: 'PreToolUse', tool_name: 'Write', cwd: dir,
    tool_input: { file_path: path.join(dir, 'blueprint', 'plan.json'), content: planText(...stages) },
  });
  assert.equal(res.status, 0);
  const out = res.json && res.json.hookSpecificOutput;
  return out ? `${out.permissionDecision}: ${out.permissionDecisionReason}` : 'pass';
}
const toTest = (options) => moves(project(options), stageAt('test', options && options.more));

const PLAIN = '# Piano\n\n### A. Corsi\n#### A1. La settimana\n- [x] A1.1 Corsi dal server\n  Parole.\n- [ ] A1.2 Posti liberi\n';
const DONE = PLAIN.replace('[ ]', '[x]');

test('an open box keeps the stage in build, and is named', () => {
  const said = toTest({ plain: PLAIN });
  assert.match(said, /^deny: \[Blueprint\] plan-guard[^]*rule 7: stage «Demo» cannot leave build/);
  assert.match(said, /A1\.2/);
  assert.doesNotMatch(said, /A1\.1/);
  assert.match(said, /blueprint\/plans\/demo\.md/);
});

test('all ticked, with a small or a capital x: it passes', () => {
  assert.equal(toTest({ plain: DONE }), 'pass');
  assert.equal(toTest({ plain: PLAIN.replace('[ ]', '[X]') }), 'pass');
});

test('no plain plan, or one without boxes: nothing to check', () => {
  assert.equal(toTest({}), 'pass');
  assert.equal(toTest({ plain: '# Piano\n\nSolo parole.\n' }), 'pass');
  assert.equal(toTest({ plain: '' }), 'pass');
});

test('a box in an example (a fence) is no sub-task', () => {
  const example = (f, close = f) => `${DONE}\n${f}markdown\n- [ ] A9.9 Esempio\n${close}\n`;
  for (const text of [example('```'), example('~~~'), example('````'), `${DONE}\n\`\`\`\`\n\`\`\`\n- [ ] A9.9\n\`\`\`\`\n`]) assert.equal(toTest({ plain: text }), 'pass', text);
  assert.match(toTest({ plain: `${example('```')}- [ ] A2.1 Dopo l'esempio\n` }), /A2\.1/);
  assert.match(toTest({ plain: `\`\`\`npm i\`\`\`\n${PLAIN}` }), /A1\.2/, 'a fence closed on its own line opens nothing');
});

test('what is not a sub-task holds nothing (review round 1)', () => {
  for (const extra of [
    '- [ ] Finita quando: un socio prenota dal telefono.', '- [ ] **Finita quando**: si apre.', '- [ ] Done when: it opens.', '- [ ] Test (npm test -- soci): corso pieno.', '- [ ] Test: corso pieno.',
    '<!-- nota\n- [ ] A9.9 Esempio\n-->', '<!-- - [ ] A9.9 Esempio -->', '- [x] A1.3 Altro\n    ```\n    - [ ] A9.9 Esempio\n    ```', '- [ ] ', '- [ ]',
  ]) assert.equal(toTest({ plain: `${DONE}${extra}\n` }), 'pass', extra);
  assert.match(toTest({ plain: `${DONE}- [ ] A2.1 Test dei casi\n` }), /A2\.1/, 'a sub-task may speak of tests');
});

test('an unclosed fence or comment, a lone CR and U+2028 hide no box', () => {
  for (const text of [`\`\`\`\n${PLAIN}`, `<!-- mai chiuso\n${PLAIN}`, PLAIN.replace(/\n/g, '\r'), PLAIN.replace('Posti liberi', `Posti${String.fromCharCode(0x2028)}liberi`), `---\n${PLAIN}---\n`]) assert.match(toTest({ plain: text }), /A1\.2/, JSON.stringify(text.slice(0, 16)));
});

test('an old plan with a box for the PR: the refusal says what to do with it', () => {
  assert.match(toTest({ plain: `${DONE}- [ ] Apri la PR\n` }), /«Apri la PR»[^]*not work of the build[^]*plain line/);
});

test('a CRLF plan.json and an Edit on several lines', () => {
  const dir = project({ plain: PLAIN });
  const file = write(path.join(dir, 'blueprint', 'plan.json'), JSON.stringify({ version: 3, project: 'Gym', stages: [stageAt('build')] }, null, 2).replace(/\n/g, '\r\n'));
  const res = runHook('plan-guard.js', { session_id: 's', hook_event_name: 'PreToolUse', tool_name: 'Edit', cwd: dir, tool_input: { file_path: file, old_string: '"status": "in_progress",\n      "phase": "build"', new_string: '"status": "in_progress",\n      "phase": "test"' } });
  assert.match(res.json && res.json.hookSpecificOutput.permissionDecisionReason, /A1\.2/);
});

test('at most four names, then how many more; a box without a name is shown by its words', () => {
  const many = Array.from({ length: 6 }, (_, i) => `- [ ] B1.${i + 1} Titolo`).join('\n');
  const said = toTest({ plain: `### B. Altro\n${many}\n` });
  assert.match(said, /B1\.1, B1\.2, B1\.3, B1\.4 \(\+2 more\)/);
  assert.match(toTest({ plain: '### A. Vecchio formato\n- [ ] un passo senza nome\n' }), /«un passo senza nome»/);
});

test('Windows line endings, an indented box and a star are boxes too', () => {
  assert.match(toTest({ plain: PLAIN.replace(/\n/g, '\r\n') }), /A1\.2/);
  assert.match(toTest({ plain: '  - [ ] A1.2 x\n' }), /A1\.2/);
  assert.match(toTest({ plain: '* [ ] A1.2 x\n' }), /A1\.2/);
});

test('only leaving build is checked', () => {
  assert.equal(moves(project({ plain: PLAIN }), stageAt('build', { topics: [{ name: 'A', done: false }] })), 'pass', 'still building');
  assert.equal(moves(project({ plain: PLAIN, before: stageAt('first_use') }), stageAt('build')), 'pass', 'back to build');
  assert.equal(moves(project({ plain: PLAIN, before: stageAt('test') }), stageAt('review')), 'pass', 'already past it');
  assert.equal(moves(project({ plain: PLAIN, before: stageAt('plan') }), stageAt('build')), 'pass', 'entering it');
});

test('a stage in build does not hold another stage, nor another type', () => {
  const other = stageAt('plan', { id: 'other', name: 'Other' });
  assert.equal(moves(project({ plain: PLAIN, before: [stageAt('build'), other] }), stageAt('build'), { ...other, phase: 'build' }), 'pass');
  const quick = { id: 'demo', name: 'Demo', type: 'quick_task', status: 'in_progress', phase: 'do' };
  assert.equal(moves(project({ plain: PLAIN, before: quick }), { ...quick, phase: 'check' }), 'pass');
});

test('the other rules come first: a jump is refused for what it is', () => {
  assert.match(moves(project({ plain: PLAIN }), stageAt('review')), /rule 3/);
});

test('Edit is checked like Write', () => {
  const dir = project({ plain: PLAIN });
  const res = runHook('plan-guard.js', {
    session_id: 's', hook_event_name: 'PreToolUse', tool_name: 'Edit', cwd: dir,
    tool_input: { file_path: path.join(dir, 'blueprint', 'plan.json'), old_string: '"phase":"build"', new_string: '"phase":"test"' },
  });
  assert.match(res.json.hookSpecificOutput.permissionDecisionReason, /A1\.2/);
});

// ---------------------------------------------------------------- the children's ticks

const CHILDREN = { before: stageAt('build', PARTS), more: PARTS };

test('a box a child ticked and the main plan has not: refused, with the child and the box', () => {
  const said = toTest({ ...CHILDREN, plain: PLAIN, copies: { 'area-admin': DONE } });
  assert.match(said, /rule 7[^]*«area-admin»[^]*A1\.2[^]*\.claude\/worktrees\/area-admin\/blueprint\/plans\/demo\.md/);
  assert.doesNotMatch(said, /not ticked in blueprint/, 'said once: it is a tick to carry, not a box to do');
});

test('carried over, no copy, or a copy that is behind: it passes', () => {
  assert.equal(toTest({ ...CHILDREN, plain: DONE, copies: { 'area-admin': DONE } }), 'pass');
  assert.equal(toTest({ ...CHILDREN, plain: DONE }), 'pass');
  assert.equal(toTest({ ...CHILDREN, plain: DONE, copies: { 'area-admin': PLAIN } }), 'pass');
});

test('two children: only the one not carried is named', () => {
  const plain = '- [x] A1.1 a\n- [ ] B1.1 b\n';
  const said = toTest({ ...CHILDREN, plain, copies: { 'area-admin': '- [x] A1.1 a\n', 'app-dei-soci': '- [x] B1.1 b\n' } });
  assert.match(said, /«app-dei-soci»[^]*B1\.1/);
  assert.doesNotMatch(said, /area-admin/);
});

test('a box the main plan no longer has, and a worktree that is no part, are not asked for', () => {
  assert.equal(toTest({ ...CHILDREN, plain: DONE, copies: { 'area-admin': `${DONE}- [x] A1.3 Tolta\n` } }), 'pass');
  assert.equal(toTest({ ...CHILDREN, plain: DONE, copies: { altro: '- [x] A1.2 x\n' } }), 'pass');
});

test('a box open in both is the main plan\'s business; both kinds are told together', () => {
  const said = toTest({ ...CHILDREN, plain: '- [ ] A1.1 a\n- [ ] B1.1 b\n', copies: { 'area-admin': '- [x] A1.1 a\n- [ ] B1.1 b\n' } });
  assert.match(said, /«area-admin»[^]*A1\.1/);
  assert.match(said, /B1\.1[^]*not ticked in blueprint\/plans\/demo\.md/);
});

test('a child\'s copy with the same step written twice, unnamed: matched by its words', () => {
  const said = toTest({ ...CHILDREN, plain: '- [ ] un passo\n', copies: { 'area-admin': '- [x] un passo\n' } });
  assert.match(said, /«area-admin»[^]*«un passo»/);
});
