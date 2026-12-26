/*
 * Tests for the panel's entry (panel.tsx): what a session does at start (child: nothing visible;
 * mother with a plan: command, pane, status line), the toggle command, and the one-shot push
 * notification when it becomes the user's turn.
 * Run: claude plugin test .   (from the repository root)
 */
import { expect, test } from 'claude-code/testing'
import { defaultFiles, engine, holding, MAIN, PANE, planJson } from './harness'

test('a child session (worktree) shows nothing: no pane, no status line', async ($, on) => {
  const seen = engine(on, { gitFile: `gitdir: ${MAIN}/.git/worktrees/area-admin\n` })
  await $.session.start({ cwd: `${MAIN}/.claude/worktrees/area-admin`, surface: 'terminal', isInteractive: true })
  expect(seen.opened).toEqual([])
  expect(seen.status.filter(Boolean)).toEqual([])
})

test('the mother with a plan gets the command, the pane and the status line', async ($, on) => {
  const seen = engine(on, {})
  await $.session.start({ cwd: MAIN, surface: 'desktop', isInteractive: true })
  expect(seen.commands).toContain('blueprint-panel')
  expect(seen.opened).toEqual(['blueprint'])
  expect(seen.status).toContain('Blueprint · tappa 3/5')
})

test('autoOpen off: the command is there, the pane does not open by itself', { options: { autoOpen: false } }, async ($, on) => {
  const seen = engine(on, {})
  await $.session.start({ cwd: MAIN, surface: 'desktop', isInteractive: true })
  expect(seen.commands).toContain('blueprint-panel')
  expect(seen.opened).toEqual([])
})

test('no plan: no pane by itself, no status line', async ($, on) => {
  const seen = engine(on, { files: { 'blueprint/plan.json': undefined, 'blueprint/project/notes.json': undefined } })
  await $.session.start({ cwd: MAIN, surface: 'desktop', isInteractive: true })
  expect(seen.opened).toEqual([])
  expect(seen.status.filter(Boolean)).toEqual([])
})

test('your turn: status line says so, and one push when the option is on', { options: { notifyWhenWaiting: true } }, async ($, on) => {
  const seen = engine(on, holding(planJson({ phase: 'integrate' })))
  await $.session.start({ cwd: MAIN, surface: 'desktop', isInteractive: true })
  expect(seen.status).toContain('Blueprint · tocca a te: tappa 3')
  expect(seen.pushes).toEqual(['Blueprint: tocca a te nella tappa «Frontend e backend in parallelo»'])
})

test('your turn with the option off: no push', async ($, on) => {
  const seen = engine(on, holding(planJson({ phase: 'integrate' })))
  await $.session.start({ cwd: MAIN, surface: 'desktop', isInteractive: true })
  expect(seen.pushes).toEqual([])
})

test('/blueprint-panel closes an open pane, and with "sessioni" switches view instead', async ($, on) => {
  const seen = engine(on)
  await $.session.start({ cwd: MAIN, surface: 'desktop', isInteractive: true })
  await $.command.run({ command: 'blueprint-panel', args: 'sessioni' } as any)
  expect(seen.closed).toEqual([])
  await $.command.run({ command: 'blueprint-panel', args: '' } as any)
  expect(seen.closed).toEqual(['blueprint'])
})

test('a spare session moved into the project later: the panel finds the plan and opens by itself', async ($, on) => {
  const seen = engine(on, { cwd: 'C:/Users/me/.claude/spares/spare-1' })
  await $.session.start({ cwd: 'C:/Users/me/.claude/spares/spare-1', surface: 'desktop', isInteractive: true })
  expect(seen.opened).toEqual([]) // no plan in the spare folder
  seen.cwd = MAIN // the app moves the session into the project
  await seen.clock.advance(5000)
  expect(seen.opened).toEqual(['blueprint'])
  expect(seen.status.at(-1)).toMatch(/3\/5/)
})

test('the simulated first use sends no push: only publishing calls the user (3.6.0)', { options: { notifyWhenWaiting: true } }, async ($, on) => {
  const seen = engine(on, holding(planJson({ phase: 'first_use' })))
  await $.session.start({ cwd: MAIN, surface: 'desktop', isInteractive: true })
  expect(seen.pushes).toEqual([])
})

test('a view that cannot be drawn says why, and the tabs still work; notes out of place are left out', async ($, on) => {
  const p = JSON.parse(planJson())
  p.plans.fb = { letters: [null] } // no file the store lets through looks like this
  const seen = engine(on, { files: { ...defaultFiles(), 'blueprint/plan.json': JSON.stringify(p) } })
  await $.session.start({ cwd: MAIN, surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount(PANE('desktop'))
  expect(await ui.find({ text: /^Questa vista non si può mostrare: / })).toBeDefined()
  await ui.press({ key: 'tab:legenda' })
  expect(await ui.find({ text: /^Le tappe e le loro fasi$/ })).toBeDefined()
  await ui.press({ key: 'tab:piano' })
  seen.files['blueprint/plan.json'] = planJson()
  seen.files['blueprint/project/notes.json'] = '{"notes":[null,{"stage":"fb","text":3},{"stage":"fb","text":"Buona"}]}'
  await seen.clock.advance(5000)
  expect(await ui.find({ text: /^• Buona$/ })).toBeDefined()
  await ui.press({ key: 'note-del:fb:2' })
  expect(JSON.parse(seen.files['blueprint/project/notes.json']!).notes.length).toBe(2)
  await ui.unmount()
})
