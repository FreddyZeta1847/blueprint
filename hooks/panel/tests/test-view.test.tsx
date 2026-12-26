/*
 * Tests of the test phase (test-view.tsx): how it went in one line, every letter with what its tests
 * cover, the red ones first with the name of what fails, «*» for a number Claude wrote, a letter
 * with no test, and the newest result winning per letter.
 * Run: claude plugin test .   (from the repository root)
 */
import { expect, test } from 'claude-code/testing'
import { holding, openPane, PANE, twoParts, withStage } from './harness'

const r = (passed: number, total: number, at: string, extra: object = {}) => ({ passed, total, failed: [], source: 'seen', at: `2026-11-16T${at}:00.000Z`, ...extra })
const counts = (groups: object) => JSON.stringify({ v: 1, groups })
const testing = (files: Record<string, string> = {}) => holding(withStage({ phase: 'test' }, { parts: ['Area admin', 'Area clienti'] }, twoParts()), files)

test('red tests: how many, which, the red letter first; the newest result wins; «*» for a told number', async ($, on) => {
  const files = {
    'blueprint/stages/03-fb/tests.json': counts({ 'A. Corsi': r(14, 14, '09:50') }),
    // a child ran its letters earlier: its older A loses to the main session's
    'blueprint/stages/03-fb/tests--area-clienti.json': counts({ 'A. Corsi': r(3, 14, '08:00'), 'C. Calendario': r(3, 4, '08:10', { source: 'told', failed: ['il lunedì manca'] }) }),
  }
  const { ui: first } = await openPane($, on, testing(files))
  await first.unmount()
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount(PANE(surface))
    const has = async (...texts: RegExp[]) => { const out: boolean[] = []; for (const t of texts) out.push((await ui.find({ text: t })) !== undefined); return out }
    expect(await has(/^Una prova su 18 non passa$/, /^Claude la sta correggendo\. Ultimo giro: /, /^3 parti$/)).toEqual([true, true, true])
    expect(await has(/^14 di 14$/, /^3 di 4 \*$/, /^Non passa: il lunedì manca$/, /^un corso chiuso non si prenota$/, /^\* numero scritto da Claude/)).toEqual([true, true, true, true, true])
    expect(await has(/^non provato$/, /^Nessuna prova automatica: si controlla nella prova d’uso\.$/)).toEqual([true, true]) // M has no test
    const names = (await ui.findAll({ type: 'Text', text: /^(\S )?[ACM]\. / })).map((t: any) => t.text.replace(/^\S (?=[ACM]\.)/, ''))
    expect(names).toEqual(['C. Calendario', 'A. Corsi', 'M. Unione'])
    await ui.unmount()
  }
})

test('all green, in one line', async ($, on) => {
  const { ui, has } = await openPane($, on, testing({ 'blueprint/stages/03-fb/tests.json': counts({ 'A. Corsi': r(14, 14, '09:50') }) }))
  expect(await has(/^Tutte le 14 prove passano$/, /non passa/)).toEqual([true, false])
  await ui.unmount()
})

test('no result yet: the tests are running, every letter not tried', async ($, on) => {
  const { ui, has } = await openPane($, on, testing())
  expect(await has(/^Claude sta rilanciando tutte le prove$/, /^Le sue prove non sono ancora partite\.$|^un corso chiuso/)).toEqual([true, true])
  expect((await ui.findAll({ type: 'Text', text: /^non provato$/ })).length).toBe(3)
  await ui.unmount()
})

test('a count of a letter the plan no longer has is still shown; a hand-written file with a missing field too', async ($, on) => {
  const bad = counts({ 'Z. Vecchia': { passed: 2, total: 3, source: 'told', at: '2026-11-16T09:00:00.000Z' }, 'A. Corsi': { passed: 'tanti' } })
  const { ui, has } = await openPane($, on, testing({ 'blueprint/stages/03-fb/tests.json': bad }))
  expect(await has(/(^|\s)Z$/, /^2 di 3 \*$/, /^Non passa: \?$/)).toEqual([true, true, true])
  await ui.unmount()
})

test('a run with no test in it is not a green one', async ($, on) => {
  const { ui, has } = await openPane($, on, testing({ 'blueprint/stages/03-fb/tests.json': counts({ 'A. Corsi': r(0, 0, '09:50'), 'C. Calendario': r(4, 4, '09:50') }) }))
  expect(await has(/^La prova passa$|^Tutte le 4 prove passano$/, /^0 di 0/, /^– A\. Corsi$|A\. Corsi$/)).toEqual([true, false, true])
  await ui.unmount()
})

test('every test together is one row, and the first line; a letter with no test says why', async ($, on) => {
  const plan = twoParts()
  plan.letters[2]!.no_tests = 'È un’unione: la provano gli altri.'
  const files = { 'blueprint/stages/03-fb/tests.json': counts({ A: r(14, 14, '09:50'), C: r(4, 4, '09:50'), all: r(512, 512, '09:55') }) }
  const { ui, has } = await openPane($, on, holding(withStage({ phase: 'test' }, {}, plan), files))
  expect(await has(/^Tutte le 512 prove passano$/, /Tutte le prove insieme$/, /^512 di 512$/, /^È un’unione: la provano gli altri\.$/, /^3 parti$/)).toEqual([true, true, true, true, true])
  await ui.unmount()
})

test('a red letter is said even when every test together was green before', async ($, on) => {
  const files = { 'blueprint/stages/03-fb/tests.json': counts({ A: r(13, 14, '09:58', { failed: ['x'] }), all: r(512, 512, '09:55') }) }
  const { ui, has } = await openPane($, on, testing(files))
  expect(await has(/^Una prova su 14 non passa$/)).toEqual([true])
  await ui.unmount()
})

test('the counts another stage left in the folder are not shown', async ($, on) => {
  const left = (stage: string) => JSON.stringify({ stage, v: 1, groups: { A: r(13, 14, '09:58', { failed: ['x'] }) } })
  const { ui, has } = await openPane($, on, testing({ 'blueprint/stages/03-fb/tests.json': left('altra'), 'blueprint/stages/03-fb/tests--area-clienti.json': counts({ A: r(2, 2, '08:00') }) }))
  expect(await has(/^Tutte le 2 prove passano$/, /^13 di 14$/)).toEqual([true, false])
  await ui.unmount()
})
