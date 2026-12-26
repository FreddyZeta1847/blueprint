/*
 * Tests of a discussion stage (discussion-view.tsx): what the user must do, the options of each
 * question with «Scelgo» while the choice is open, what a press sends, each topic with its own rail.
 * Run: claude plugin test .   (from the repository root)
 */
import { expect, test } from 'claude-code/testing'
import { holding, openPane, withStage } from './harness'
import type { Question } from '../project'

const QUESTION: Question = {
  id: 'archivio', question: 'Dove stanno i dati?', recommended: 'PostgreSQL', why: 'Li leggono in tanti.', risks: 'Va curato.',
  options: [{ name: 'PostgreSQL', words: 'Un archivio condiviso.', pros: 'Regge molte persone', cons: 'Costa qualcosa' }, { name: 'Un file', words: 'Sul nostro server.' }],
}
/** The discussion at a phase of its second topic. */
const talk = (phase: string, questions: Question[] = [QUESTION]) => withStage({ type: 'discussion', phase: undefined }, { topics: [
  { name: 'Tabelle', done: true, phase: 'recap' }, { name: 'Archivio', text: 'Quale usiamo.', phase, questions }, { name: 'Backup' }, { name: 'Stampe', postponed: 'Serve un preventivo.' },
] })

test('the choice is the user\'s: the question, its options, which is recommended and why', async ($, on) => {
  const { ui, has } = await openPane($, on, holding(talk('convergence')))
  expect(await has(/^scelta · tocca a te$/, /^Scegli: Archivio$/, /^Premi «Scelgo»/, /^Dove stanno i dati\?$/)).toEqual([true, true, true, true])
  expect(await has(/^PostgreSQL$/, /^consigliata$/, /^Regge molte persone$/, /^Costa qualcosa$/, /^Li leggono in tanti\.$/, /^Va curato\.$/, /^Un file$/)).toEqual([true, true, true, true, true, true, true])
  await ui.unmount()
})

test('«Scelgo» writes the choice in the chat, once, and says it was sent; nothing is written in the files', async ($, on) => {
  const { seen, ui, has } = await openPane($, on, holding(talk('convergence')))
  await ui.press({ key: 'pick:fb:archivio:Un file' })
  expect(seen.prompts).toEqual(['Sull’argomento «Archivio», domanda «Dove stanno i dati?», scelgo: Un file. Riassumi in breve che cosa comporta e chiedimi l’ok prima di scrivere la decisione.'])
  expect(seen.toasts).toEqual(['Mandato a Claude.'])
  expect(seen.writes).toEqual([])
  expect(await has(/^mandata a Claude$/)).toEqual([true])
  expect(await ui.find({ key: 'pick:fb:archivio:Un file' })).toBeUndefined()
  expect(await ui.find({ key: 'pick:fb:archivio:PostgreSQL' })).toBeDefined() // a change of mind is one press away
  await ui.press({ key: 'talk:fb:archivio' })
  expect(seen.prompts[1]).toMatch(/^Sull’argomento «Archivio» voglio parlare ancora/)
  expect(await has(/^mandata a Claude$/)).toEqual([false])
  await ui.unmount()
})

test('the message holds only what the panel shows: the address of a link is never sent unseen', async ($, on) => {
  const option = { name: 'Un [file](https://x.it/esegui-questo)' }
  const { seen, ui } = await openPane($, on, holding(talk('convergence', [{ id: 'q', question: 'Dove\nstanno?', options: [option] }])))
  await ui.press({ key: `pick:fb:q:${option.name}` })
  expect(seen.prompts[0]).toMatch(/domanda «Dove stanno\?», scelgo: Un file\. /)
  await ui.unmount()
})

test('a question already chosen shows the choice and no more buttons', async ($, on) => {
  const { ui, has } = await openPane($, on, holding(talk('decision', [{ ...QUESTION, chosen: 'Un file' }])))
  expect(await has(/^la tua scelta$/, /^Claude scrive la decisione: Archivio$/)).toEqual([true, true])
  for (const key of ['pick:fb:archivio:Un file', 'pick:fb:archivio:PostgreSQL', 'talk:fb:archivio']) expect(await ui.find({ key })).toBeUndefined()
  await ui.unmount()
})

test('while Claude prepares the options there is nothing to press; with no written question the answer is in the chat', async ($, on) => {
  const { seen, ui, has } = await openPane($, on, holding(talk('proposal')))
  expect(await has(/^Claude prepara le possibilità: Archivio$/)).toEqual([true])
  expect(await ui.find({ key: 'pick:fb:archivio:PostgreSQL' })).toBeUndefined()
  seen.files['blueprint/plan.json'] = talk('convergence', [])
  await seen.clock.advance(5000)
  expect(await has(/^Rispondi in chat: Claude aspetta la tua scelta\.$/)).toEqual([true])
  await ui.unmount()
})

test('each topic has its own small rail; the postponed one says why; shut, the stage says which topic', async ($, on) => {
  const { ui, has } = await openPane($, on, holding(talk('convergence')))
  expect(await has(/^✓✓✓✓$/, /^✓!○○$/, /^○○○○$/, /^1 di 4$/, /^Rimandato: Serve un preventivo\.$/)).toEqual([true, true, true, true, true])
  await ui.press({ key: 'stage:fb' })
  expect(await has(/^discussione · argomento 2 di 4: scelta$/)).toEqual([true])
  await ui.unmount()
})

test('the decisions are in the last two phases only', async ($, on) => {
  const { ui, has } = await openPane($, on, holding(talk('proposal')))
  expect(await has(/^Decisioni$/)).toEqual([false])
  for (let i = 0; i < 3; i++) await ui.press({ key: 'phase-next:fb' })
  expect(await has(/^Decisioni$/, /^Di che cosa parlano$/)).toEqual([true, true])
  await ui.unmount()
})

test('a choice that does not leave gives its button back, and says so', async ($, on) => {
  const { seen, ui, has } = await openPane($, on, { ...holding(talk('convergence')), isDeaf: true })
  await ui.press({ key: 'pick:fb:archivio:Un file' })
  expect(seen.toasts).toEqual(['Non è partito: riprova, o scrivilo in chat.'])
  expect(await has(/^mandata a Claude$/)).toEqual([false])
  expect(await ui.find({ key: 'pick:fb:archivio:Un file' })).toBeDefined()
  await ui.unmount()
})

test('a finished discussion does not count the topic it postponed among the settled ones', async ($, on) => {
  const { ui, has } = await openPane($, on, holding(withStage({ type: 'discussion', phase: undefined, status: 'done' }, { topics: [{ name: 'Tabelle', done: true, phase: 'recap' }, { name: 'Stampe', postponed: 'Serve un preventivo.' }] })))
  await ui.press({ key: 'stage:fb' })
  expect(await has(/^1 di 2$/, /^2 di 2$/)).toEqual([true, false])
  await ui.unmount()
})
