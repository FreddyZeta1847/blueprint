/*
 * Tests of the phases where an implementation is planned, built, used and published (build-view.tsx):
 * the first line says where we are or what the user must do, then what each phase holds.
 * Run: claude plugin test .   (from the repository root)
 */
import { expect, test } from 'claude-code/testing'
import { holding, NOW, oneSession, openPane, project, sessionsWorld, twoParts, withStage } from './harness'
import type { BuildPlan, StageMore } from '../project'

const at = (phase: string, more: StageMore = {}, plan: BuildPlan | undefined = oneSession(), files = {}) => holding(withStage({ phase }, more, plan), files)
const skeleton = (): BuildPlan => ({ letters: oneSession().letters.map(l => ({ ...l, tasks: [] })) })

test('the plan phase waits for the user on the letters alone, not while Claude writes before and after (3.10.0)', async ($, on) => {
  const { seen, ui, has } = await openPane($, on, holding(withStage({ phase: 'plan' })))
  const turn = [/^piano · tocca a te$/, /^Guarda le 2 parti e rispondi in chat$/]
  expect(await has(...turn, /^Claude sta scrivendo il piano$/)).toEqual([false, false, true])
  seen.files['blueprint/plan.json'] = withStage({ phase: 'plan' }, {}, skeleton())
  await seen.clock.advance(5000)
  expect(await has(...turn, /^2 parti$/, /^○ A Lettore$/, /^Legge il piano\.$/)).toEqual([true, true, true, true, true])
  seen.files['blueprint/plan.json'] = withStage({ phase: 'plan' }, {}, oneSession())
  await seen.clock.advance(5000)
  expect(await has(...turn, /^Claude divide le parti in passi$/)).toEqual([false, false, true]) // and goes on to build with no second ok
  await ui.unmount()
})

test('the plan phase shows the same tree with nothing in progress, the first letter open, and opens the whole plan', async ($, on) => {
  const { seen, ui, has } = await openPane($, on, at('plan'))
  expect(await has(/^2 parti · 4 passi$/, /^○ A1 Livelli$/, /^○ A1\.1 Titoli$/, /^○ B Albero$/, /B1 Righe/, /^● /)).toEqual([true, true, true, true, false, false])
  await ui.press({ key: 'plan-open:fb' })
  expect(seen.runs[0]!.slice(2)).toEqual(['C:/proj', '--at=stages/fb/plan'])
  await ui.unmount()
})

test('building: the step in progress and the next one, how far the work is', async ($, on) => {
  const { ui, has } = await openPane($, on, at('build'))
  expect(await has(/^Adesso: A1\.2 Spiegazioni$/, /^Dopo: A2\.1 Risale$/, /^1 passi su 4$/)).toEqual([true, true, true])
  await ui.unmount()
})

test('building with every step ticked, and with no plan written', async ($, on) => {
  const all = oneSession()
  for (const l of all.letters) for (const t of l.tasks ?? []) for (const s of t.steps ?? []) s.done = true
  const { seen, ui, has } = await openPane($, on, at('build', {}, all))
  expect(await has(/^Tutti i passi sono fatti$/)).toEqual([true])
  seen.files['blueprint/plan.json'] = withStage({ phase: 'build' })
  await seen.clock.advance(5000)
  expect(await has(/^Claude sta costruendo$/)).toEqual([true])
  await ui.unmount()
})

test('several sessions: one row each, the main one waits; a stopped one is the user\'s turn', async ($, on) => {
  const p = project()
  p.plans.fb = twoParts()
  p.children = { fb: { 'Area admin': ['A1.2'], 'Area clienti': [] } }
  const world = sessionsWorld()
  const { seen, ui, has } = await openPane($, on, { ...world, files: { ...world.files, 'blueprint/plan.json': JSON.stringify(p) } })
  expect(await has(/^area-clienti aspetta una tua risposta in chat$/, /^costruzione · tocca a te$/, /^aspetta le altre per unire il lavoro$/, /^ferma da 1 min$|^ferma da \d+ min$|^ferma da/)).toEqual([true, true, true, true])
  const running = JSON.parse(seen.files['blueprint/sessions/area-clienti.json']!)
  world.agents![1]!.state = 'running'
  seen.files['blueprint/sessions/area-clienti.json'] = JSON.stringify({ ...running, tool: null, since: null, updatedAt: new Date(NOW + 5000).toISOString() })
  await seen.clock.advance(10_000)
  expect(await has(/^Adesso: 1 sessione al lavoro, 1 in attesa$/, /^C1\.1 Sette colonne$/, /^al lavoro$/)).toEqual([true, true, true])
  await ui.unmount()
})

test('first use: each «done when» of the plan with its check, then the checks nobody planned', async ($, on) => {
  const { ui, has } = await openPane($, on, at('first_use', { checks: [{ what: 'La pagina si apre', how: 'Dal telefono.', outcome: 'ok' }] }))
  expect(await has(/^Claude lo sta usando come faresti tu$/, /^1 controlli su 2 riusciti\./, /^● Il piano si legge\.$/, /La pagina si apre$/, /^Dal telefono\.$/)).toEqual([true, true, true, true, true])
  await ui.unmount()
})

test('first use of a finished stage whose checks were never written one by one: its lines held', async ($, on) => {
  const { ui, has } = await openPane($, on, holding(withStage({ status: 'done', phase: 'integrate' }, {}, oneSession())))
  await ui.press({ key: 'stage:fb' })
  await ui.press({ key: 'phase-prev:fb' })
  expect(await has(/^✓ Il piano si legge\.$/, /controlli d’uso/)).toEqual([true, false])
  await ui.unmount()
})

test('publishing: how to try it, what changes, the checks in one line, the pull request', async ($, on) => {
  const more: StageMore = {
    start: ['Scrivi npm start'], tries: ['Prenota una lezione'], changes: [{ title: 'Prenoti dal telefono', text: 'Prima si chiamava.' }],
    checks: [{ what: 'Si apre', outcome: 'ok' }], pull_request: 'https://github.com/x/y/pull/1',
  }
  const counts = JSON.stringify({ v: 1, groups: { 'A. Lettore': { passed: 24, total: 24, failed: [], source: 'seen', at: '2026-11-16T09:00:00.000Z' } } })
  const { ui, has } = await openPane($, on, at('integrate', more, oneSession(), { 'blueprint/stages/03-fb/tests.json': counts }))
  expect(await has(/^Provalo, poi scrivi «tutto ok, pubblica»$/, /^Scrivi npm start$/, /^Prenota una lezione$/, /Prenoti dal telefono$/, /^24 prove passate · 1 controllo d’uso riuscito$/)).toEqual([true, true, true, true, true])
  expect((await ui.find({ type: 'Link' }))?.props?.href).toBe('https://github.com/x/y/pull/1')
  await ui.unmount()
})

test('published: how it ended and the version; an address that is not https is never a link', async ($, on) => {
  const more: StageMore = { outcome: 'Si prenota dal telefono.', release: { version: '1.2.0', date: '2026-11-08', at: 'javascript:alert(1)' }, pull_request: 'http://insecure.example', start: ['Scrivi npm start'], topics: [{ name: 'Prenotare', done: true }] }
  const { ui, has } = await openPane($, on, holding(withStage({ status: 'done', phase: 'integrate' }, more, oneSession())))
  await ui.press({ key: 'stage:fb' })
  expect(await has(/^Si prenota dal telefono\.$/, /^Versione 1\.2\.0 · 8 nov$/, /^Prenotare$/, /npm start/)).toEqual([true, true, true, false])
  expect(await ui.find({ type: 'Link' })).toBeUndefined()
  await ui.unmount()
})
