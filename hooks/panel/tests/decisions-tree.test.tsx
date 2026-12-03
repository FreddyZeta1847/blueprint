/*
 * Tests of the decisions by stage (3.8.0, mockup A): each stage shows its decisions by topic; one
 * changed later shows the old choice struck and «cambiata in «…»»; in the stage of the change it
 * comes «dalla tappa «…»». The panel finds the same decisions as the reader's page: both read
 * hooks/tests/decisions-by-stage.fixture.mjs.
 * Run: claude plugin test .   (from the repository root)
 */
import { expect, test } from 'claude-code/testing'
import { engine, MAIN, PANE, defaultFiles, planJson } from './harness'
import { decisionsByStage } from '../plan-extras'

import FIXTURE from '../../tests/decisions-by-stage.fixture.mjs'
const names = new Map<string, string>(FIXTURE.stages.map((s: { id: string; name: string }) => [s.id, s.name]))

/** Only what the reader finds too: the panel's cards know more (who, why, the date). */
function shared(groups: ReturnType<typeof decisionsByStage>) {
  return groups.map(g => ({ topic: g.topic, path: g.path, items: g.items.map(d => ({
    title: d.text, ...(d.choice ? { choice: d.choice } : {}), hard: d.oneWay,
    ...(d.before ? { before: d.before } : {}), ...(d.changedIn ? { changedIn: d.changedIn } : {}), ...(d.from ? { from: d.from } : {}),
  })) }))
}

test('the panel finds the same decisions by stage as the reader', async () => {
  for (const s of FIXTURE.stages) expect(shared(decisionsByStage(s, names, FIXTURE.files))).toEqual(FIXTURE.expected[s.id])
  // the mark of a change is no part of the why
  const [single] = decisionsByStage(FIXTURE.stages[1], names, FIXTURE.files)
  expect(single!.items[0]!.why).toBe('App Service non si spegne di notte.')
})

/** Fondamenta (done) and Migrazione (a build), with the fixture's files in the project. */
function files() {
  const p = JSON.parse(planJson())
  p.stages = [
    { ...FIXTURE.stages[0], type: 'discussion', status: 'done', topics: [{ name: 'Dati', done: true, phase: 'recap' }, { name: 'Hosting', done: true, phase: 'recap' }] },
    { ...FIXTURE.stages[1], type: 'quick_task', status: 'in_progress', phase: 'do', topics: [{ name: 'Spostare l\'app', done: false }] },
  ]
  const out: Record<string, string> = { ...defaultFiles(), 'blueprint/plan.json': JSON.stringify(p) }
  for (const f of FIXTURE.files) out[`blueprint/${f.path}`] = f.text
  return out
}

test('a stage shows its decisions by topic, with where they changed', async ($, on) => {
  engine(on, { files: files() })
  await $.session.start({ cwd: MAIN, surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount(PANE('terminal'))
  const has = async (re: RegExp) => (await ui.find({ text: re })) !== undefined
  await ui.press({ key: 'stage:basi' })
  await ui.press({ key: 'decfilter:basi:all' })
  expect([await has(/^Dati$/), await has(/^Hosting e rilascio$/), await has(/^Dove gira l'app$/)]).toEqual([true, true, true])
  expect([await has(/^cambiata in «Migrazione a container»$/), await has(/^Container Apps$/)]).toEqual([true, true])
  expect(await has(/^Cambiate 2$/)).toBe(true)
  await ui.press({ key: 'decfilter:basi:changed' })
  expect([await has(/^PostgreSQL gestito$/), await has(/^App Service$/)]).toEqual([false, true])
  await ui.unmount()
})

test('a stage that is no discussion shows the decisions it changed, «dalla tappa»', async ($, on) => {
  engine(on, { files: files() })
  await $.session.start({ cwd: MAIN, surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount(PANE('terminal'))
  const has = async (re: RegExp) => (await ui.find({ text: re })) !== undefined
  await ui.press({ key: 'decfilter:migrazione:all' })
  expect(await has(/^dalla tappa «Fondamenta e contratti» · prima App Service$/)).toBe(true)
  await ui.unmount()
})
