/*
 * Tests of the signals at the top of the Piano view (signals.tsx): failed tests, problems left open and
 * a session stopped for long, only when the phase in progress does not show them itself; a press opens
 * the stage on the phase that does.
 * Run: claude plugin test .   (from the repository root)
 */
import { expect, test } from 'claude-code/testing'
import { holding, NOW, openPane, planJson, project, sessionsWorld, twoParts, withStage } from './harness'

const AT = '2026-11-16T09:00:00.000Z'
const RED = JSON.stringify({ v: 1, groups: { 'A. Corsi': { passed: 2, total: 3, failed: ['x'], source: 'seen', at: AT } } })
const OPEN = JSON.stringify({ v: 1, round: 1, foundAt: AT, findings: [{ id: 'f1', tool: 't', severity: 'low', text: 'x', status: 'open' }, { id: 'f2', tool: 't', severity: 'low', text: 'y', status: 'open' }] })

test('red tests and open problems while building: a press opens the phase that shows them', async ($, on) => {
  const { ui, has } = await openPane($, on, holding(withStage({}, {}, twoParts()), { 'blueprint/stages/03-fb/tests.json': RED, 'blueprint/stages/03-fb/review.json': OPEN }))
  expect(await has(/^✕ 1 prova non passa in «A\. Corsi»$/, /^! 2 problemi da correggere$/)).toEqual([true, true])
  await ui.press({ key: 'signal:fb:test:A' })
  expect(await has(/^test · da fare$/)).toEqual([true])
  await ui.unmount()
})

test('a press opens the stage when it was shut', async ($, on) => {
  const { ui, has } = await openPane($, on, { files: { 'blueprint/stages/03-fb/review.json': OPEN } })
  await ui.press({ key: 'stage:fb' })
  await ui.press({ key: 'signal:fb:review' })
  expect(await has(/^revisione · da fare$/)).toEqual([true])
  await ui.unmount()
})

test('nothing wrong, or the phase in progress says it itself: no signal', async ($, on) => {
  const { seen, ui } = await openPane($, on)
  expect(await ui.find({ key: 'signals' })).toBeUndefined()
  seen.files['blueprint/plan.json'] = planJson({ phase: 'review' })
  seen.files['blueprint/stages/03-fb/review.json'] = OPEN
  await seen.clock.advance(5000)
  expect(await ui.find({ key: 'signals' })).toBeUndefined()
  await ui.unmount()
})

test('a later stage in review still signals while an earlier one waits for the user (review round 6)', async ($, on) => {
  const p = project('integrate')
  p.plan!.stages[3] = { id: 'sec', name: 'Controllo', type: 'implementation', status: 'in_progress', phase: 'build' }
  const { ui, has } = await openPane($, on, holding(JSON.stringify(p), { 'blueprint/stages/04-sec/review.json': OPEN }))
  expect(await has(/^! 2 problemi da correggere$/)).toEqual([true])
  await ui.unmount()
})

test('a child stopped for more than ten minutes, seen from another phase', async ($, on) => {
  const world = sessionsWorld()
  const file = 'blueprint/sessions/area-clienti.json'
  const old = { ...JSON.parse(world.files![file]!), updatedAt: new Date(NOW - 25 * 60_000).toISOString() }
  const { ui, has } = await openPane($, on, { ...world, files: { ...world.files, 'blueprint/plan.json': planJson({ phase: 'test' }), [file]: JSON.stringify(old) } })
  expect(await has(/^✕ .*è ferma da 25 min$/)).toEqual([true])
  await ui.unmount()
})

test('a red count of a letter the plan no longer has is no signal', async ($, on) => {
  const { ui } = await openPane($, on, holding(withStage({}, { parts: ['Area admin', 'Area clienti'] }, twoParts()), { 'blueprint/stages/03-fb/tests.json': RED.replace('A. Corsi', 'Z. Lezioni') }))
  expect(await ui.find({ key: 'signals' })).toBeUndefined()
  await ui.unmount()
})
