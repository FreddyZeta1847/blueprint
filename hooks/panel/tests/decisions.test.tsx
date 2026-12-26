/*
 * Tests of the decisions of a stage (stage-decisions.ts, decisions-view.tsx): the ones taken in it and
 * the ones it changed, grouped by what they are about; in a discussion the numbered places and the
 * whole list, elsewhere the important ones and a closed row; what an open decision says, and where it
 * opens the reader's page.
 * Run: claude plugin test .   (from the repository root)
 */
import { expect, test } from 'claude-code/testing'
import { holding, MAIN, openPane, project } from './harness'
import { stageDecisions } from '../stage-decisions'
import { planOf } from '../plan-data'
import type { Project, StoredDecision } from '../project'

const DECISIONS: StoredDecision[] = [
  { id: 'dove', type: 'architecture', about: 'server', title: 'Dove gira', short: 'In un contenitore.', more: 'Parte solo quando serve.', important: true, hard: true, by: 'user', date: '2026-11-04', stage: 'db',
    changes: [{ stage: 'fb', date: '2026-11-16', before: 'Un server sempre acceso', why: 'Costava troppo.' }] },
  { id: 'salvataggi', type: 'behaviour', about: 'dati', title: 'Copia ogni notte', short: 'Restano sette giorni.', by: 'claude', date: '2026-11-04', stage: 'db' },
  { id: 'prenota', type: 'contract', about: 'posti', title: 'Chiedere i posti', short: 'Una domanda, una risposta.', stage: 'db' },
  { id: 'vecchia', type: 'behaviour', about: 'dati', choice: 'Un foglio di calcolo condiviso fra tutte le persone della segreteria', why: 'Lo sanno usare tutti. Ma si rompe spesso.', stage: 'db', retired: true },
]
function data(decisions = DECISIONS): Project {
  const p = project()
  p.decisions = { areas: [{ id: 'dati', name: 'I dati' }], decisions }
  p.architecture = { elements: [{ id: 'server', name: 'Il server' }] }
  p.contracts = { contracts: [{ id: 'posti', title: 'I posti liberi' }] }
  return p
}
const of = (p: Project, i: number) => stageDecisions(p, planOf(p)!.stages[i]!)

test('grouped by what they are about, each place with its name; a change is told on both sides', async () => {
  expect(of(data(), 1).map(g => [g.kind, g.name, g.items.map(d => d.id)])).toEqual([
    ['architecture', 'Il server', ['dove']], ['behaviour', 'I dati', ['salvataggi', 'vecchia']], ['contract', 'I posti liberi', ['prenota']],
  ])
  expect(of(data(), 1)[0]!.items[0]).toMatchObject({ before: 'Un server sempre acceso', changedIn: 'Frontend e backend in parallelo' })
  const [changed] = of(data(), 2)
  expect(changed!.items).toMatchObject([{ id: 'dove', before: 'Un server sempre acceso', from: 'Database: scelte' }])
  expect(changed!.items[0]!.changedIn).toBeUndefined()
})

test('a place or a stage that is not in the data keeps its id: nothing is lost', async () => {
  const groups = of(data([{ id: 'x', type: 'behaviour', about: 'sparita', title: 'X', stage: 'db', changes: [{ stage: 'altrove', before: 'Y' }] }, { id: 'z', title: 'Z', stage: 'db' }]), 1)
  expect(groups.map(g => [g.name, g.items[0]!.changedIn])).toEqual([['sparita', 'altrove'], ['', undefined]])
})

test('a discussion: the places numbered with their titles, then the list all shut', async ($, on) => {
  const { seen, ui, has } = await openPane($, on, holding(JSON.stringify(data())), 'desktop')
  await ui.press({ key: 'stage:db' })
  expect(await has(/^Di che cosa parlano$/, /^4, di cui 1 importante$/, /^architettura$/, /^funzionamento$/, /^contratto$/)).toEqual([true, true, true, true, true])
  expect((await ui.find({ key: 'decplace:db:1' }))?.text).toBe('I dati')
  expect(await has(/^Dove gira {2}▸$/, /^In un contenitore\.$/, /^Parte solo quando serve\.$/)).toEqual([true, true, false])
  // one written before titles existed: its choice, cut to a line, and the first sentence of its why; retired, struck
  expect(await has(/^Un foglio di calcolo.*… {2}▸$/, /^Lo sanno usare tutti\.$/)).toEqual([true, true])
  expect((await ui.findAll({ type: 'Text', text: /^Un foglio di calcolo/ })).every((t: any) => t.props.strikethrough)).toBe(true)
  for (const [i, at] of ['architecture/server', 'decisions/behaviour/dati', 'contracts/posti'].entries()) {
    await ui.press({ key: `decplace:db:${i}` })
    expect(seen.runs[i]!.slice(2)).toEqual([MAIN, `--at=${at}`])
  }
  await ui.unmount()
})

test('open, a decision tells the rest and goes to its page; pressed again it shuts', async ($, on) => {
  const { seen, ui, has } = await openPane($, on, holding(JSON.stringify(data())))
  await ui.press({ key: 'stage:db' })
  await ui.press({ key: 'dec:db:dove' })
  expect(await has(/^Parte solo quando serve\.$/, /^decisa da te il 4 nov · difficile da cambiare$/, /^cambiata in «Frontend e backend in parallelo» · prima Un server sempre acceso$/)).toEqual([true, true, true])
  await ui.press({ key: 'decgo:db:dove' })
  expect(seen.runs[0]!.slice(2)).toEqual([MAIN, '--at=decision/dove'])
  await ui.press({ key: 'dec:db:dove' })
  expect(await has(/difficile da cambiare/)).toEqual([false])
  await ui.press({ key: 'dec:db:vecchia' }) // the title that was cut is told whole
  expect(await has(/^Un foglio di calcolo condiviso fra tutte le persone della segreteria\. Ma si rompe spesso\.$/)).toEqual([true])
  await ui.unmount()
})

test('elsewhere: the important ones, the others behind a row', async ($, on) => {
  const { ui, has } = await openPane($, on)
  expect(await has(/^2, di cui 1 importante$/, /^Salone chiaro {2}▸$/, /^Le porte delle figlie/)).toEqual([true, true, false])
  await ui.press({ key: 'fold:decs:fb' })
  expect(await has(/^Le porte delle figlie {2}▸$/)).toEqual([true])
  await ui.unmount()
})
