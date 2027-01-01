/*
 * Tests of the decisions of a stage (stage-decisions.ts, decisions-view.tsx): the ones taken in it and
 * the ones it changed, grouped by what they are about; in a discussion the numbered places and the
 * whole list, elsewhere the important ones and a closed row; what an open decision says, and where it
 * opens the reader's page; how its words are corrected there.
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

/** The panel on the discussion, with the decision «salvataggi» open and its fields shown. */
async function writing($: any, on: any, world = {}) {
  const pane = await openPane($, on, { ...holding(JSON.stringify(data())), ...world })
  await pane.ui.press({ key: 'stage:db' })
  await pane.ui.press({ key: 'dec:db:salvataggi' })
  await pane.ui.press({ key: 'decedit:db:salvataggi' })
  return pane
}
const fieldOf = (f: string) => ({ key: `decfield:dec:db:salvataggi:${f}` })

test('«Modifica» shows the words of a decision in their fields; «Annulla» writes nothing', async ($, on) => {
  const { seen, ui, has } = await writing($, on)
  expect((await ui.find(fieldOf('title')))?.props?.value).toBe('Copia ogni notte')
  expect((await ui.find(fieldOf('short')))?.props?.value).toBe('Restano sette giorni.')
  expect(await has(/^Che cosa abbiamo scelto$/, /^Perché$/, /^Ci si appoggiano/)).toEqual([true, true, false])
  await ui.press({ key: 'deccancel:dec:db:salvataggi' })
  expect(await ui.find(fieldOf('title'))).toBeUndefined()
  expect([seen.calls, seen.writes, seen.toasts]).toEqual([[], [], []])
  await ui.unmount()
})

test('under the fields, what rests on the decision: four names, and how many more', async ($, on) => {
  const { ui, has } = await writing($, on, holding(JSON.stringify({ ...data(), impact: { salvataggi: ['Ripristino', 'Spazio', 'Costi', 'Chiavi', 'Cloud', 'Prova'] } })))
  expect(await has(/^Ci si appoggiano: Ripristino, Spazio, Costi, Chiavi \(\+2\)$/)).toEqual([true])
  await ui.unmount()
})

test('saved: only what says something else goes to the store, with what it said before; the panel shows it at once', async ($, on) => {
  const { seen, ui, has } = await writing($, on)
  await ui.input({ ...fieldOf('short'), text: 'Restano dieci giorni.', kind: 'change' })
  const now = data(DECISIONS.map(d => (d.id === 'salvataggi' ? { ...d, short: 'Restano dieci giorni.' } : d)))
  seen.files['blueprint/plan.json'] = JSON.stringify(now)
  await ui.press({ key: 'decsave:dec:db:salvataggi' })
  expect(seen.calls).toEqual([{ id: 'salvataggi', fields: { short: 'Restano dieci giorni.' }, was: { short: 'Restano sette giorni.' } }])
  expect(seen.toasts).toEqual(['Decisione modificata.'])
  expect(await ui.find(fieldOf('short'))).toBeUndefined()
  expect(await has(/^Restano dieci giorni\.$/)).toEqual([true])
  expect(seen.prompts).toEqual([]) // nothing goes to the chat
  await ui.unmount()
})

test('Enter in a field saves too; nothing new only shuts it, and an empty one is told', async ($, on) => {
  const { seen, ui } = await writing($, on)
  await ui.input({ ...fieldOf('title'), text: '  ' })
  expect(seen.toasts).toEqual(['«Titolo» non può restare vuoto.'])
  await ui.input({ ...fieldOf('title'), text: 'Copia ogni notte' })
  expect(seen.calls).toEqual([])
  expect(await ui.find(fieldOf('title'))).toBeUndefined()
  await ui.press({ key: 'decedit:db:salvataggi' })
  await ui.input({ ...fieldOf('title'), text: 'Le copie' })
  expect(seen.calls.map(c => c.fields)).toEqual([{ title: 'Le copie' }])
  await ui.unmount()
})

test('rewritten by somebody else meanwhile: it is told, and the second time the person\'s words are kept', async ($, on) => {
  const { seen, ui } = await writing($, on, { edits: [{ ok: false, text: 'x', now: { short: 'Restano tre giorni.' } }, { ok: false, text: 'Not saved:\n too long' }] })
  await ui.input({ ...fieldOf('short'), text: 'Restano dieci giorni.', kind: 'change' })
  await ui.press({ key: 'decsave:dec:db:salvataggi' })
  expect(seen.toasts[0]).toMatch(/intanto «In breve» è cambiato e ora dice «Restano tre giorni\.»/)
  await ui.press({ key: 'decsave:dec:db:salvataggi' })
  expect(seen.calls[1]).toEqual({ id: 'salvataggi', fields: { short: 'Restano dieci giorni.' }, was: { short: 'Restano tre giorni.' } })
  expect(seen.toasts[1]).toBe('Non salvata: Not saved: too long')
  expect(await ui.find(fieldOf('short'))).toBeDefined() // refused: the words are still there
  await ui.unmount()
})

test('a project still in Markdown is not written from here', async ($, on) => {
  const { ui } = await openPane($, on, holding(JSON.stringify({ ...data(), folders: null })))
  await ui.press({ key: 'stage:db' })
  await ui.press({ key: 'dec:db:salvataggi' })
  expect(await ui.find({ key: 'decedit:db:salvataggi' })).toBeUndefined()
  expect(await ui.find({ key: 'decgo:db:salvataggi' })).toBeDefined()
  await ui.unmount()
})
