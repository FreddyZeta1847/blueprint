/*
 * Tests of the test recorder (checks.ts): a command run in the build or
 * test phase writes its group's counts; outside those phases, or with a command of no group,
 * nothing; the last run wins; one run whose output is split per file fills each file's group;
 * a child writes its own file (the reader's «newest wins» is tested in the test-phase view).
 * Run: claude plugin test .   (from the repository root)
 */
import { expect, test } from 'claude-code/testing'
import { engine, MAIN, defaultFiles, project } from './harness'
import type { Letter, Project } from '../project'
import { missNote } from '../checks'

const letter = (id: string, title: string, session: string, run: string): Letter => ({ id, title, session, tests: [{ run, covers: 'x' }], tasks: [{ id: `${id}1`, steps: [{ id: `${id}1.1`, title: 'x' }] }] })
const LETTERS = (): Letter[] => [letter('A', 'Corsi', 'Area admin', 'npm test -- corsi'), letter('B', 'Chiusure', 'Area admin', 'chiusure.test.ts'), letter('C', 'Calendario', 'Area clienti', 'test/calendario.test.ts'), letter('D', 'Integrazione', 'Madre', 'npm run e2e')]
/** The sample project with a build plan at a phase; `parts` empty for a stage built by one session. */
function planned(phase: string, parts = ['Area admin', 'Area clienti'], letters = LETTERS()): Project {
  const p = project(phase)
  p.stages.fb = { parts }
  p.plans.fb = { letters }
  return p
}
const TAP = (pass: number, fail: number) => `# tests ${pass + fail}\n# pass ${pass}\n# fail ${fail}\n`
const SPLIT = 'test\\chiusure.test.ts:\n(pass) avviso [1ms]\n(fail) ordine [1ms]\n\ntest\\calendario.test.ts:\n(pass) settimana [1ms]\n\n 2 pass\n 1 fail\n'

function world(phase: string, extra: Record<string, string> = {}) {
  return { files: { ...defaultFiles(), 'blueprint/plan.json': JSON.stringify(planned(phase)), ...extra },
    toolOut: { 'npm test -- corsi': TAP(3, 0), 'rtk npm test -- corsi': TAP(2, 1), 'bun test': SPLIT, 'ls': 'a\nb\n' } }
}
/** The project with the stage built by one session (no parts), at a phase. */
const singleSession = (phase: string) => JSON.stringify(planned(phase, []))
const file = (seen: any, who = 'main') => {
  const text = seen.files[`blueprint/stages/03-fb/tests${who === 'main' ? '' : `--${who}`}.json`]
  return text ? JSON.parse(text).groups : undefined
}

test('in the test phase a group\'s command writes its counts; the last run wins; rtk\'s prefix is ignored', async ($, on) => {
  const seen = engine(on, world('test'))
  await $.session.start({ cwd: MAIN, surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Bash', command: 'npm test -- corsi' })
  expect(file(seen).A).toMatchObject({ passed: 3, total: 3, failed: [], source: 'seen' })
  await seen.clock.advance(1000)
  await $.tool.call({ tool: 'PowerShell', command: 'rtk npm test -- corsi' })
  expect(file(seen).A).toMatchObject({ passed: 2, total: 3 })
  expect(JSON.parse(seen.files['blueprint/stages/03-fb/tests.json']!).stage).toBe('fb')
})

test('one run split per file fills each file\'s group, in the build phase too', async ($, on) => {
  // a stage built in one session: the main session builds it, so its runs count while building
  const seen = engine(on, { ...world('build'), files: { ...world('build').files, 'blueprint/plan.json': singleSession('build') } })
  await $.session.start({ cwd: MAIN, surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Bash', command: 'bun test' })
  expect(file(seen).B).toMatchObject({ passed: 1, total: 2, failed: ['ordine'] })
  expect(file(seen).C).toMatchObject({ passed: 1, total: 1 })
  expect(file(seen).A).toBe(undefined)
})

test('while children build a parallel stage, the main session\'s runs are not that stage\'s (review round 1)', async ($, on) => {
  // a child's worktree exists: the children are building it
  const seen = engine(on, { ...world('build'), files: { ...world('build').files, '.claude/worktrees/area-admin': '' } })
  await $.session.start({ cwd: MAIN, surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Bash', command: 'bun test' })
  expect(file(seen)).toBe(undefined)
})

test('outside build, test and review, or with a command of no group, nothing is written', async ($, on) => {
  const plan = engine(on, world('plan'))
  await $.session.start({ cwd: MAIN, surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Bash', command: 'npm test -- corsi' })
  await $.tool.call({ tool: 'Bash', command: 'ls' })
  expect(file(plan)).toBe(undefined)
})

test('a run during the review counts too: review findings are fixed in place, and so are the tests they break (3.6.0, review round 4)', async ($, on) => {
  const review = engine(on, world('review'))
  await $.session.start({ cwd: MAIN, surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Bash', command: 'npm test -- corsi' })
  expect(file(review)).toBeDefined()
})

test('a command is a group\'s only when it runs exactly its key: a launcher, flags and a «cd … &&» are fine, a longer path or another file is not', async ($, on) => {
  const seen = engine(on, { ...world('test'), toolOut: { 'npm test -- corsi-extra': TAP(1, 0), 'npm test -- corsi x.js': TAP(1, 0), 'cd app && npx npm test -- corsi --reporter=tap': TAP(5, 0) } })
  await $.session.start({ cwd: MAIN, surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Bash', command: 'npm test -- corsi-extra' })
  await $.tool.call({ tool: 'Bash', command: 'npm test -- corsi x.js' })
  expect(file(seen)).toBe(undefined)
  await $.tool.call({ tool: 'Bash', command: 'cd app && npx npm test -- corsi --reporter=tap' })
  expect(file(seen).A).toMatchObject({ passed: 5, total: 5 })
})

test('pipes and redirections after a group\'s command still count', async ($, on) => {
  const seen = engine(on, { ...world('test'), toolOut: { 'npm test -- corsi 2>&1 | tail -5': TAP(4, 0), 'npm test -- corsi > out.txt; cat out.txt': TAP(6, 0) } })
  await $.session.start({ cwd: MAIN, surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Bash', command: 'npm test -- corsi 2>&1 | tail -5' })
  expect(file(seen).A).toMatchObject({ passed: 4, total: 4 })
  await seen.clock.advance(1000)
  await $.tool.call({ tool: 'PowerShell', command: 'npm test -- corsi > out.txt; cat out.txt' })
  expect(file(seen).A).toMatchObject({ passed: 6, total: 6 })
})

test('a test run that belongs to no group is told to Claude, so it is never silently uncounted', async ($, on) => {
  // the note travels in the tool result's context, which a test's own $.tool.call does not carry back:
  // here the text and the fact that nothing was written; the hook returns missNote as context
  const seen = engine(on, { ...world('test'), toolOut: { 'npm test -- altro': TAP(2, 0) } })
  await $.session.start({ cwd: MAIN, surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Bash', command: 'npm test -- altro' })
  expect(file(seen)).toBe(undefined)
  expect(missNote('fb', { passed: 2, total: 2, failed: [] })).toMatch(/^\[Blueprint\] .*2 of 2 passed.*not the test command of any letter of the plan of «fb»/)
})

test('a child writes its own file, next to the main session\'s', async ($, on) => {
  const older = JSON.stringify({ v: 1, groups: { 'A. Corsi': { passed: 1, total: 3, failed: [], source: 'seen', at: '2026-11-16T09:00:00.000Z' } } })
  const seen = engine(on, { ...world('build', { 'blueprint/stages/03-fb/tests.json': older }), gitFile: `gitdir: ${MAIN}/.git/worktrees/area-admin\n`, cwd: `${MAIN}/.claude/worktrees/area-admin` })
  await $.session.start({ cwd: `${MAIN}/.claude/worktrees/area-admin`, surface: 'terminal', isInteractive: false })
  await $.tool.call({ tool: 'Bash', command: 'npm test -- corsi' })
  expect(file(seen, 'area-admin').A).toMatchObject({ passed: 3, total: 3 })
  expect(file(seen)['A. Corsi']).toMatchObject({ passed: 1, total: 3 }) // the main session's file is untouched
})

test('a flag with its value after the key counts; a flag followed by another test file does not (review round 1)', async ($, on) => {
  const seen = engine(on, { ...world('test'), toolOut: { 'npm test -- corsi -k smoke': TAP(1, 0), 'npm test -- corsi --seed smoke --timeout 20000': TAP(2, 0), 'npm test -- corsi --lf tests/altro.py': TAP(9, 0) } })
  await $.session.start({ cwd: MAIN, surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Bash', command: 'npm test -- corsi --lf tests/altro.py' })
  await $.tool.call({ tool: 'Bash', command: 'npm test -- corsi -k smoke' }) // some of its tests are not its tests
  expect(file(seen)).toBe(undefined)
  await $.tool.call({ tool: 'Bash', command: 'npm test -- corsi --seed smoke --timeout 20000' })
  expect(file(seen).A).toMatchObject({ passed: 2, total: 2 })
})

test('a stage id that is not kebab-case is never used in a file name (review round 1)', async ($, on) => {
  const p = planned('test', [])
  p.plan!.stages[2]!.id = '../../fuori'
  p.plans['../../fuori'] = p.plans.fb!
  const seen = engine(on, { ...world('test'), files: { ...world('test').files, 'blueprint/plan.json': JSON.stringify(p) } })
  await $.session.start({ cwd: MAIN, surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Bash', command: 'npm test -- corsi' })
  expect(Object.keys(seen.files).filter(k => k.includes('fuori') && k.endsWith('.json'))).toEqual([])
})

test('an earlier stage waiting at «integrate» does not take the counts: they go to the stage in test', async ($, on) => {
  const p = planned('integrate')
  p.plan!.stages[3] = { id: 'sec', name: 'Controllo', type: 'implementation', status: 'in_progress', phase: 'test' }
  p.plans.sec = { letters: LETTERS() }
  const seen = engine(on, { ...world('test'), files: { ...world('test').files, 'blueprint/plan.json': JSON.stringify(p) } })
  await $.session.start({ cwd: MAIN, surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Bash', command: 'npm test -- corsi' })
  expect(seen.files['blueprint/stages/03-fb/tests.json']).toBe(undefined)
  expect(JSON.parse(seen.files['blueprint/stages/04-sec/tests.json'] ?? '{}').groups.A).toMatchObject({ passed: 3, total: 3 })
})

test('a parallel stage built by one session (no child worktree) counts the main session\'s runs (review round 2)', async ($, on) => {
  const seen = engine(on, { ...world('build'), toolOut: { 'npm test -- corsi': TAP(4, 0) } })
  await $.session.start({ cwd: MAIN, surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Bash', command: 'npm test -- corsi' })
  expect(file(seen).A).toMatchObject({ passed: 4, total: 4 })
})

test('a command that ends with an error and prints red tests still counts for its group (3.5.1)', async ($, on) => {
  // claude plugin test, and most runners, end with an error exactly when a test is red
  const seen = engine(on, { files: { ...world('build').files, 'blueprint/plan.json': singleSession('build') }, toolErr: { 'bun test': `Exit code 1\n${SPLIT}` } })
  await $.session.start({ cwd: MAIN, surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Bash', command: 'bun test' })
  expect(file(seen).B).toMatchObject({ passed: 1, total: 2, failed: ['ordine'] })
  expect(file(seen).C).toMatchObject({ passed: 1, total: 1 })
})

test('a command that ends with an error and prints no test summary writes nothing (3.5.1)', async ($, on) => {
  const seen = engine(on, { files: { ...world('build').files, 'blueprint/plan.json': singleSession('build') }, toolErr: { 'ls nope': 'Exit code 2\nls: cannot access \'nope\': No such file or directory' } })
  await $.session.start({ cwd: MAIN, surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Bash', command: 'ls nope' })
  expect(file(seen)).toBe(undefined)
})

test('in the review of a parallel stage the main session\'s runs count, even with the children\'s worktrees still there (review round 5)', async ($, on) => {
  const seen = engine(on, { ...world('review'), files: { ...world('review').files, '.claude/worktrees/area-admin': '' } })
  await $.session.start({ cwd: MAIN, surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Bash', command: 'npm test -- corsi' })
  expect(file(seen)).toBeDefined()
})

test('a letter with several test files adds up the ones that ran; one command run whole is its count', async ($, on) => {
  const letters = [{ ...letter('B', 'Chiusure', '', ''), tests: [{ run: 'chiusure.test.ts' }, { run: 'test/calendario.test.ts' }, { run: 'npm run tutto' }] }]
  const seen = engine(on, { files: { ...defaultFiles(), 'blueprint/plan.json': JSON.stringify(planned('build', [], letters)) }, toolOut: { 'bun test': SPLIT, 'npm run tutto': TAP(9, 0) } })
  await $.session.start({ cwd: MAIN, surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Bash', command: 'bun test' })
  expect(file(seen).B).toMatchObject({ passed: 2, total: 3, failed: ['ordine'] })
  await $.tool.call({ tool: 'Bash', command: 'npm run tutto' })
  // each command keeps its own: what the first left red stays so until it is run again
  expect(file(seen).B).toMatchObject({ passed: 11, total: 12, failed: ['ordine'] })
  expect(Object.keys(file(seen).B.runs)).toEqual(['chiusure.test.ts', 'test/calendario.test.ts', 'npm run tutto'])
})

test('the counts of another stage left in the folder are not added to', async ($, on) => {
  const left = JSON.stringify({ stage: 'altra', v: 1, groups: { Z: { passed: 1, total: 3, failed: [], source: 'seen', at: '2026-11-16T09:00:00.000Z' } } })
  const seen = engine(on, world('build', { 'blueprint/stages/03-fb/tests.json': left }))
  await $.session.start({ cwd: MAIN, surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Bash', command: 'npm test -- corsi' })
  expect(Object.keys(file(seen))).toEqual(['A'])
})

test('the counts are not written where a link leads', async ($, on) => {
  const seen = engine(on, { links: ['blueprint/stages'], files: { ...defaultFiles(), 'blueprint/plan.json': JSON.stringify(planned('build', [], [{ ...letter('A', 'Corsi', '', ''), tests: [{ run: 'pytest' }] }])) }, toolOut: { pytest: TAP(2, 0) } })
  await $.session.start({ cwd: MAIN, surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Bash', command: 'pytest' })
  expect(seen.writes.filter(w => /tests/.test(w.path))).toEqual([])
})

test('a letter\'s own command, the one for everything with a filter, is not the count of everything', async ($, on) => {
  const p = planned('build', [], [{ ...letter('A', 'Corsi', '', ''), tests: [{ run: 'pytest -k corsi' }] }])
  p.plans.fb!.test_all = 'pytest'
  const seen = engine(on, { files: { ...defaultFiles(), 'blueprint/plan.json': JSON.stringify(p) }, toolOut: { 'pytest -k corsi': TAP(2, 0), 'pytest -q': TAP(9, 0) } })
  await $.session.start({ cwd: MAIN, surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Bash', command: 'pytest -k corsi' })
  expect(file(seen).A).toMatchObject({ passed: 2, total: 2 })
  expect(file(seen).all).toBeUndefined()
  await $.tool.call({ tool: 'Bash', command: 'pytest -q' })
  expect(file(seen).all).toMatchObject({ passed: 9, total: 9 })
})

test('the command that runs everything counts for no letter; a project still in Markdown keeps its files where they were', async ($, on) => {
  const p = planned('build', [])
  p.plans.fb!.test_all = 'npm run tutto'
  const older = JSON.stringify({ v: 1, groups: { 'A. Corsi': { passed: 1, total: 3, failed: [], source: 'seen', at: '2026-11-16T09:00:00.000Z' } } })
  const seen = engine(on, { files: { ...defaultFiles(), 'blueprint/plan.json': JSON.stringify({ ...p, folders: null }), 'blueprint/checks/fb--main.json': older }, toolOut: { 'npm run tutto': TAP(9, 0) } })
  await $.session.start({ cwd: MAIN, surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Bash', command: 'npm run tutto' })
  const { groups } = JSON.parse(seen.files['blueprint/checks/fb--main.json']!)
  expect(groups.all).toMatchObject({ passed: 9, total: 9 })
  expect(groups['A. Corsi']).toMatchObject({ passed: 1 })
  expect(seen.files['blueprint/checks/.gitignore']).toBe('*\n')
  expect(Object.keys(seen.files).some(k => k.startsWith('blueprint/stages/'))).toBe(false)
})

test('a filter is told from a flag that looks like one', async ($, on) => {
  const own = (id: string, run: string) => ({ ...letter(id, id, '', ''), tests: [{ run }] })
  const p = planned('build', [], [own('A', 'mvn test'), own('B', 'pytest tests'), own('C', 'bun test test/chiusure.test.ts')])
  const seen = engine(on, { files: { ...defaultFiles(), 'blueprint/plan.json': JSON.stringify(p) }, toolOut: {
    'mvn test -T 1C': TAP(4, 0), 'pytest tests -kfoo': TAP(1, 0), 'python -m pytest tests -q': TAP(5, 0), 'bun test test/chiusure.test.ts -t avviso': SPLIT, 'bun test test/chiusure.test.ts': SPLIT } })
  await $.session.start({ cwd: MAIN, surface: 'desktop', isInteractive: true })
  await $.tool.call({ tool: 'Bash', command: 'pytest tests -kfoo' })
  await $.tool.call({ tool: 'Bash', command: 'bun test test/chiusure.test.ts -t avviso' })
  expect(file(seen)).toBe(undefined)
  await $.tool.call({ tool: 'Bash', command: 'mvn test -T 1C' }) // Maven's threads
  await $.tool.call({ tool: 'Bash', command: 'python -m pytest tests -q' })
  await $.tool.call({ tool: 'Bash', command: 'bun test test/chiusure.test.ts' })
  expect(file(seen)).toMatchObject({ A: { passed: 4 }, B: { passed: 5 }, C: { passed: 1, total: 2 } })
})
