/*
 * Tests of the stages with no build plan (work-view.tsx): what each phase of a quick task and of a
 * delivery says, with everything written and with nothing.
 * Run: claude plugin test .   (from the repository root)
 */
import { expect, test } from 'claude-code/testing'
import { holding, openPane, withStage } from './harness'
import type { StageMore } from '../project'

const quick = (phase: string, more: StageMore = {}, status = 'in_progress') => holding(withStage({ type: 'quick_task', phase, status }, more))
const delivery = (phase: string, more: StageMore = {}, status = 'in_progress') => holding(withStage({ type: 'delivery', phase, status }, more))

const TOPICS = [{ name: 'Trovare i servizi', done: true }, { name: 'Fare i conti', text: 'Duemila email al mese.' }, { name: 'I limiti gratuiti' }]
const CHECKS: StageMore['checks'] = [{ what: 'Arriva a telefono bloccato', how: 'Provato su due telefoni.', outcome: 'ok' }, { what: 'Non arriva di notte', outcome: 'failed' }, { what: 'Funziona senza rete', outcome: 'not_tried' }]

test('a quick task at work: the job in hand in the box, the list ticked one by one', async ($, on) => {
  const { ui, has } = await openPane($, on, quick('do', { topics: TOPICS }))
  expect(await has(/^Adesso: Fare i conti$/, /^Duemila email al mese\.$/, /^Che cosa c’è da fare$/, /^1 di 3$/)).toEqual([true, true, true, true])
  expect(await has(/^✓ Trovare i servizi$/, /^● Fare i conti$/, /^○ I limiti gratuiti$/)).toEqual([true, true, true])
  await ui.unmount()
})

test('a quick task checked: each check with how it went, one that says no word too', async ($, on) => {
  const { ui, has } = await openPane($, on, quick('check', { checks: CHECKS }))
  expect(await has(/^Claude controlla il risultato$/, /Arriva a telefono bloccato$/, /^Provato su due telefoni\.$/, /^non è riuscito$/, /^non provato$/)).toEqual([true, true, true, true, true])
  await ui.unmount()
})

test('a finished quick task: how it went, what changed (closed rows), what was checked, what is ready', async ($, on) => {
  const more: StageMore = { outcome: 'Le notifiche arrivano. Servono dieci righe.', changes: [{ title: 'Un avviso prima', text: 'Due ore prima.' }, { title: 'Una riga sola' }], checks: CHECKS, files: [{ name: 'I conti', at: 'conti.xlsx' }, { name: 'La pagina', at: 'https://example.org/' }] }
  const { seen, ui, has } = await openPane($, on, quick('report', more, 'done'))
  await ui.press({ key: 'stage:fb' })
  expect(await has(/^Le notifiche arrivano\.$/, /^Servono dieci righe\.$/, /^2 cose$/, /^Due ore prima\.$/, /^Una riga sola$/)).toEqual([true, true, true, false, true])
  await ui.press({ key: 'fold:change:fb:0' })
  expect(await has(/^Due ore prima\.$/)).toEqual([true])
  await ui.press({ key: 'file:fb:0' }) // a file of the project opens from the reader's page
  expect(seen.runs[0]!.slice(2)).toEqual(['C:/proj', '--at=stages/fb/files'])
  expect((await ui.find({ type: 'Link' }))?.props?.href).toBe('https://example.org/')
  await ui.unmount()
})

test('a finished quick task that wrote no changes shows what it was about', async ($, on) => {
  const { ui, has } = await openPane($, on, quick('report', { topics: TOPICS }, 'done'))
  await ui.press({ key: 'stage:fb' })
  expect(await has(/^Di che cosa si tratta$/, /^▸ Fare i conti$/, /^Che cosa è cambiato$/)).toEqual([true, true, false])
  await ui.unmount()
})

test('a quick task with nothing written: every phase still says something', async ($, on) => {
  const { ui, has } = await openPane($, on, quick('do'))
  expect(await has(/^Claude sta facendo il lavoro$/)).toEqual([true])
  await ui.press({ key: 'phase-next:fb' })
  expect(await has(/^I controlli compaiono qui quando il lavoro è pronto\.$/)).toEqual([true])
  await ui.press({ key: 'phase-next:fb' })
  expect(await has(/^Alla fine trovi qui com’è andata e che cosa è cambiato\.$/)).toEqual([true])
  await ui.unmount()
})

const DEMO: StageMore = {
  audience: 'La titolare', format: 'Una dimostrazione', length: 'dieci minuti', place: 'In palestra', message: 'Costa meno tempo', plan_b: 'Il video sul telefono.',
  pieces: [{ name: 'La dimostrazione', words: 'Una prenotazione vera.', state: 'done' }, { name: 'Un foglio', state: 'doing' }, { name: 'Le risposte', state: 'todo' }],
  files: [{ name: 'Il foglio', at: 'foglio.pdf' }],
}

test('a delivery being prepared: for whom, in which form, the pieces with their state', async ($, on) => {
  const { ui, has } = await openPane($, on, delivery('prepare', DEMO))
  expect(await has(/^La titolare$/, /^Una dimostrazione, dieci minuti$/, /^A che punto è$/, /^1 di 3$/, /^✓ La dimostrazione$/, /^● Un foglio$/, /^○ Le risposte$/)).toEqual([true, true, true, true, true, true, true])
  expect(await ui.find({ key: 'notice' })).toBeUndefined() // the piece in hand says what Claude is doing
  await ui.unmount()
})

test('a delivery rehearsed, shown, and waiting for what people said', async ($, on) => {
  const { ui, has } = await openPane($, on, delivery('rehearse', DEMO))
  expect(await has(/^È il momento della prova generale$/, /^Il video sul telefono\.$/)).toEqual([true, true])
  await ui.press({ key: 'phase-next:fb' })
  expect(await has(/^Che cosa è pronto$/, /^Il foglio$/)).toEqual([true, true])
  await ui.press({ key: 'phase-next:fb' })
  expect(await has(/^I commenti di chi lo vede compaiono qui\.$/)).toEqual([true])
  await ui.unmount()
})

test('a delivery to show is the user\'s turn: the amber box', async ($, on) => {
  const { ui, has } = await openPane($, on, delivery('deliver', DEMO), 'desktop')
  expect(await has(/^È pronto: guardalo$/, /^consegna · tocca a te$/)).toEqual([true, true])
  expect((await ui.find({ key: 'notice' }))?.props?.borderColor).toBe('#E5AC52')
  await ui.unmount()
})

test('a delivery over: how it ended, every comment with where it went, for whom it was behind a row', async ($, on) => {
  const comments: StageMore['comments'] = [{ text: 'Il finale è veloce', by: 'Titolare', then: 'done', answer: 'allungato' }, { text: 'Anche in inglese', then: 'stage' }, { text: 'Musica diversa', then: 'dropped' }]
  const { ui, has } = await openPane($, on, delivery('feedback', { ...DEMO, outcome: 'Accettato.', comments }, 'done'))
  await ui.press({ key: 'stage:fb' })
  expect(await has(/^Accettato\.$/, /^3 commenti$/, /«Il finale è veloce»$/, /^Titolare · fatto: allungato$/, /^diventa una tappa$/, /^lasciato cadere$/)).toEqual([true, true, true, true, true, true])
  expect(await has(/^La titolare$/)).toEqual([false])
  await ui.press({ key: 'fold:brief:fb' })
  expect(await has(/^La titolare$/)).toEqual([true])
  await ui.unmount()
})

test('a delivery over that wrote no outcome says when it was delivered', async ($, on) => {
  const { ui, has } = await openPane($, on, delivery('feedback', { closed: '2026-11-07T18:00:00Z' }, 'done'))
  await ui.press({ key: 'stage:fb' })
  expect(await has(/^Consegnato il 7 nov$/)).toEqual([true])
  await ui.unmount()
})

test('who must move in a delivery comes from the loops: the rehearsal is the user\'s, the comments Claude\'s', async ($, on) => {
  const { seen, ui } = await openPane($, on, delivery('rehearse', DEMO), 'desktop')
  const frame = async () => (await ui.find({ key: 'notice' }))?.props?.borderColor
  expect(await frame()).toBe('#E5AC52')
  seen.files['blueprint/plan.json'] = delivery('feedback', DEMO).files!['blueprint/plan.json']
  await seen.clock.advance(5000)
  expect(await frame()).not.toBe('#E5AC52')
  await ui.unmount()
})

test('a phase that was skipped says why, not what it will do', async ($, on) => {
  const { ui, has } = await openPane($, on, holding(withStage({ phase: 'integrate' }, { skipped: [{ id: 'first_use', reason: 'Non c’è niente da usare.' }] })))
  await ui.press({ key: 'phase-prev:fb' })
  expect(await has(/^prova d’uso · saltata$/, /^Saltata: Non c’è niente da usare\.$/, /lo usa come faresti tu/)).toEqual([true, true, false])
  await ui.unmount()
})
