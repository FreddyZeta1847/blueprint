/*
 * Tests of the work tree (tree-view.tsx): session → letter → task → step in the build phase; the step
 * in progress colours its task, letter and session (blue, or «!» when the session waits for the
 * user); the plain words show only on that path; the finished letters are one line; every letter and
 * task opens and shuts with its button; one with nothing inside has no button.
 * Run: claude plugin test .   (from the repository root)
 */
import { expect, test } from 'claude-code/testing'
import { holding, oneSession, openPane, project, sessionsWorld, twoParts, withStage } from './harness'
import { twoLines } from '../tree-view'

const building = () => holding(withStage({}, {}, oneSession()))

test('one session: the path in progress open and marked, plain words only on it', async ($, on) => {
  const { ui, has } = await openPane($, on, building())
  expect(await has(/^● Sessione principale · 1 di 4$/, /^● A Lettore$/, /^Legge il piano\.$/, /^●○$/)).toEqual([true, true, true, true]) // one bead per task
  expect(await has(/^● A1 Livelli$/, /^Ogni livello ha un nome\.$/)).toEqual([true, true])
  expect(await has(/^✓ A1\.1 Titoli$/, /^I titoli con il nome\.$/)).toEqual([true, false]) // done: no words
  expect(await has(/^● A1\.2 Spiegazioni$/)).toEqual([true])
  expect((await ui.findAll({ text: /^Le righe sotto i titoli\.$/ })).length).toBeGreaterThan(1) // in the box and in the tree
  expect(await has(/^○ A2 Stato$/, /^Lo stato risale\.$/, /^○ A2\.1 Risale$/)).toEqual([true, false, false]) // shut
  expect(await has(/^○ B Albero$/, /B1 Righe/)).toEqual([true, false]) // a letter to do is one line
  await ui.unmount()
})

test('letters and tasks open and shut with their button', async ($, on) => {
  const { ui, has } = await openPane($, on, building())
  await ui.press({ key: 'tree:fb:A2' })
  expect(await has(/^○ A2\.1 Risale$/)).toEqual([true])
  await ui.press({ key: 'tree:fb:A1' })
  expect(await has(/^● A1\.2 Spiegazioni$/)).toEqual([false])
  await ui.press({ key: 'tree:fb:A1' })
  expect(await has(/^● A1\.2 Spiegazioni$/)).toEqual([true])
  await ui.press({ key: 'tree:fb:A' })
  expect(await has(/^● A Lettore$/, /^● A1 Livelli$/)).toEqual([true, false])
  await ui.press({ key: 'tree:fb:B' })
  expect(await has(/^○ B1 Righe$/, /^○ B2 Vuoto$/)).toEqual([true, true])
  expect(await ui.find({ key: 'tree:fb:B1' })).toBeUndefined() // no step inside, no button
  await ui.unmount()
})

test('two sessions: a child waiting for the user is «!» up to its name, the words on its path', async ($, on) => {
  const p = project()
  p.plans.fb = twoParts()
  p.children = { fb: { 'Area admin': ['A1.2'], 'Area clienti': [] } }
  const world = sessionsWorld()
  const { ui, has } = await openPane($, on, { ...world, files: { ...world.files, 'blueprint/plan.json': JSON.stringify(p) } })
  expect(await has(/^✓ Area admin · 2 di 2$/, /^✓ A Corsi$/)).toEqual([true, true])
  expect(await has(/^! Area clienti · 0 di 1$/, /^! C Calendario$/, /^! C1 Settimana$/, /^! C1\.1 Sette colonne$/)).toEqual([true, true, true, true])
  expect(await has(/^La settimana del socio\.$/, /^Una per giorno\.$/)).toEqual([true, true])
  expect(await has(/^○ Madre · 0 di 1$/, /^○ M Unione$/)).toEqual([true, true]) // the main session waits for the children
  await ui.unmount()
})

test('desktop: names are real text that wraps, the marks are drawn, a child\'s name is teal', async ($, on) => {
  const long = 'Calendario della settimana e prenotazione dal telefono, sul contratto della tappa quattro'
  const p = project()
  p.plans.fb = twoParts()
  p.plans.fb.letters[1]!.title = long
  const { ui } = await openPane($, on, holding(JSON.stringify(p)), 'desktop')
  const text = await ui.find({ type: 'Text', text: `C ${long}` })
  expect(text?.props?.wrap).toBe('wrap') // whole, not cut
  expect((await ui.find({ type: 'Text', text: /^Area clienti · 0 di 1$/ }))?.props?.color).toBe('#4FB8A8')
  expect(JSON.stringify(await ui.find({ key: 'beads:fb:A' }))).toContain('<svg')
  await ui.unmount()
})

test('a long plain-words line is cut to about two lines while building, whole in the plan', async ($, on) => {
  const long = 'Il socio apre la pagina dei corsi dal telefono, vede la settimana con i posti liberi di ogni corso e ne prenota uno con un tocco solo.'
  const plan = oneSession()
  plan.letters[0]!.words = long
  const { seen, ui, has } = await openPane($, on, holding(withStage({}, {}, plan)))
  expect(await has(/^Il socio apre .{0,60}…$/)).toEqual([true])
  expect(await ui.find({ text: long })).toBeUndefined()
  seen.files['blueprint/plan.json'] = withStage({ phase: 'plan' }, {}, plan)
  await seen.clock.advance(5000)
  expect(await ui.find({ text: long })).toBeDefined()
  await ui.unmount()
})

test('twoLines: short text whole; a cut ends at a word, keeps its last letter and drops the punctuation', () => {
  expect(twoLines('Legge il piano.', 48)).toBe('Legge il piano.')
  expect(twoLines('Reads the plan and writes the tests, for all the parts of the work.', 30)).toBe('Reads the plan and writes the tests…')
  expect(twoLines('x'.repeat(80), 30)).toBe(`${'x'.repeat(39)}…`)
})
