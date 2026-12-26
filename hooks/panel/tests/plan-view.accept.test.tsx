/*
 * Tests of the Piano view as a whole: the running stage open at the top in its frame, the others in
 * order under their heading, what a press opens, the phases ◀ ▶, the notes, the legend.
 * Keys: Button `stage:<id>` per stage; a Box around each Svg (Svg takes no key): `bar:<id>`,
 * `rail:<id>`, `pill:turn:<id>`; Input `note:<id>`. What each phase says is in the tests of its view.
 * Run: claude plugin test .   (from the repository root)
 */
import { expect, test } from 'claude-code/testing'
import { engine, holding, LONG_NAME, MAIN, NOTES, openPane, PANE, planJson, project, twoParts, withStage } from './harness'

const SURFACES = ['terminal', 'desktop'] as const

async function open($: any, on: any, world: Parameters<typeof engine>[1] = {}) {
  const seen = engine(on, world)
  await $.session.start({ cwd: MAIN, surface: 'desktop', isInteractive: true })
  return seen
}

test('one row per stage, its number and name alone: the bar says the state', async ($, on) => {
  await open($, on)
  for (const surface of SURFACES) {
    const ui = await $.ui.mount(PANE(surface))
    for (const id of ['repo', 'db', 'fb', 'sec', 'end']) expect(await ui.find({ key: `stage:${id}` })).toBeDefined()
    expect((await ui.find({ key: 'stage:repo' }))?.text).toBe('1. Repository e struttura')
    expect((await ui.find({ key: 'stage:fb' }))?.text).toBe('3. Frontend e backend in parallelo')
    expect(await ui.find({ text: /\bfatta\b/ })).toBeUndefined()
    if (surface === 'desktop') {
      expect(JSON.stringify(await ui.find({ key: 'bar:repo' }))).toContain('<path') // ticked circle
      expect(JSON.stringify(await ui.find({ key: 'bar:sec' }))).not.toContain('<path') // to do: no tick
    }
    await ui.unmount()
  }
})

test('the running stage is at the top, open; the others follow in the plan\'s order, the finished ones too', async ($, on) => {
  const { ui, has } = await openPane($, on)
  const rows = (await ui.findAll({ type: 'Button' })).map((b: any) => b.key).filter((k: string) => k?.startsWith('stage:'))
  expect(rows).toEqual(['stage:fb', 'stage:repo', 'stage:db', 'stage:sec', 'stage:end'])
  expect(await has(/^Le altre tappe$/, /^2 di 5 finite$/, /^attività breve · da fare$/)).toEqual([true, true, true])
  await ui.unmount()
})

test('several stages running: all at the top, the first one open', async ($, on) => {
  const p = project()
  p.plan!.stages[3] = { ...p.plan!.stages[3]!, status: 'in_progress', phase: 'do' }
  const { ui, has } = await openPane($, on, holding(JSON.stringify(p)))
  expect(await ui.find({ key: 'phase-next:fb' })).toBeDefined()
  expect(await ui.find({ key: 'phase-next:sec' })).toBeUndefined()
  expect(await has(/^attività breve · fase 1 di 3: fare$/)).toEqual([true])
  await ui.unmount()
})

test('a plan done to the end is one list, with nothing at the top', async ($, on) => {
  const p = project()
  for (const s of p.plan!.stages) s.status = 'done'
  const { ui, has } = await openPane($, on, holding(JSON.stringify(p)))
  expect(await has(/^Le tappe$/, /^5 di 5 finite$/, /^Le altre tappe$/)).toEqual([true, true, false])
  await ui.unmount()
})

test('the deadline pill on «Chiusura»; no «tocca a te» while nothing waits', async ($, on) => {
  const { ui, has } = await openPane($, on)
  expect(await has(/^\[entro 20 nov\]$/, /tocca a te/)).toEqual([true, false])
  await ui.unmount()
})

test('a very long stage name is cut with «…» on one row; open, it is whole', async ($, on) => {
  await open($, on, holding(planJson({ longName: true })))
  for (const surface of SURFACES) {
    const ui = await $.ui.mount(PANE(surface))
    expect((await ui.find({ key: 'stage:sec' }))?.text).toMatch(/^4\. Una tappa.*…$/)
    await ui.press({ key: 'stage:sec' })
    expect((await ui.find({ key: 'stage:sec' }))?.text).toBe(`4. ${LONG_NAME}`)
    await ui.press({ key: 'stage:sec' })
    await ui.unmount()
  }
})

test('a press opens a stage and another one shuts it, the running one too', async ($, on) => {
  const { ui } = await openPane($, on, {}, 'desktop')
  for (const [id, isOpenNow] of [['repo', false], ['fb', true]] as const) {
    for (const wanted of [isOpenNow, !isOpenNow, isOpenNow]) {
      expect((await ui.find({ key: `phase-next:${id}` })) !== undefined).toBe(wanted)
      await ui.press({ key: `stage:${id}` })
    }
    await ui.press({ key: `stage:${id}` })
  }
  await ui.unmount()
})

test('a phase that waits for the user: amber, «tocca a te» on the phase and, shut, on the row', async ($, on) => {
  const { ui, has } = await openPane($, on, holding(planJson({ phase: 'integrate' })))
  expect(await has(/^pubblicazione · tocca a te$/)).toEqual([true])
  expect(await ui.find({ key: 'pill:turn:fb' })).toBeUndefined() // open, the phase and the box say it
  await ui.press({ key: 'stage:fb' })
  expect(await ui.find({ key: 'pill:turn:fb' })).toBeDefined()
  await ui.unmount()
})

test('◀ ▶ move the view between the phases, never past the ends, without touching the plan', async ($, on) => {
  const seen = await open($, on)
  for (const surface of SURFACES) {
    const ui = await $.ui.mount(PANE(surface))
    expect(await ui.find({ text: /^costruzione · in corso$/ })).toBeDefined() // starts on the running phase
    await ui.press({ key: 'phase-prev:fb' })
    expect(await ui.find({ text: /^piano · fatta$/ })).toBeDefined()
    if (surface === 'desktop') expect(JSON.stringify(await ui.find({ key: 'rail:fb' }))).toContain('stroke-dasharray') // the ring on the dot looked at
    for (let i = 0; i < 9; i++) await ui.press({ key: 'phase-next:fb' })
    expect(await ui.find({ text: /^pubblicazione · da fare$/ })).toBeDefined()
    for (let i = 0; i < 9; i++) await ui.press({ key: 'phase-prev:fb' })
    expect(await ui.find({ text: /^piano · fatta$/ })).toBeDefined() // the context phase is not there
    await ui.press({ key: 'phase-next:fb' }) // back to «costruzione» for the next surface
    await ui.unmount()
  }
  expect(seen.writes).toEqual([])
})

test('when the stage moves to another phase, the view goes back to the running one', async ($, on) => {
  const { seen, ui } = await openPane($, on)
  await ui.press({ key: 'phase-prev:fb' })
  await ui.unmount()
  seen.files['blueprint/plan.json'] = planJson({ phase: 'test' })
  await seen.clock.advance(5000) // the next refresh reads the plan again
  const again = await $.ui.mount(PANE('terminal'))
  expect(await again.find({ text: /^test · in corso$/ })).toBeDefined()
  await again.unmount()
})

test('a finished stage opens on the last phase it did', async ($, on) => {
  const { ui, has } = await openPane($, on)
  await ui.press({ key: 'stage:repo' })
  expect(await has(/^resoconto · fatta$/)).toEqual([true])
  await ui.unmount()
})

test('a stage to do says what it is for; one that says nothing, that it is one job', async ($, on) => {
  const p = project()
  p.stages.end = { goal: 'Il sito è online.', topics: [{ name: 'Dominio', text: 'Il nome del sito.' }] }
  const { ui, has } = await openPane($, on, holding(JSON.stringify(p)))
  await ui.press({ key: 'stage:end' })
  expect(await has(/^Il sito è online\.$/, /^Di che cosa si tratta$/, /^Dominio$/, /^Il nome del sito\.$/)).toEqual([true, true, true, true])
  await ui.press({ key: 'stage:sec' })
  expect(await has(/^Nessun elenco: è un lavoro unico\.$/)).toEqual([true])
  await ui.unmount()
})

test('a stage of a type the plugin does not know still opens', async ($, on) => {
  const { ui, has } = await openPane($, on, holding(withStage({ type: 'workshop', phase: 'warmup' }, { goal: 'Un pomeriggio insieme.' })))
  expect(await has(/^Un pomeriggio insieme\.$/, /^Note$/)).toEqual([true, true])
  await ui.unmount()
})

test('files that cannot be read: a line says which, or why, and the last good plan stays', async ($, on) => {
  const { seen, ui, has } = await openPane($, on)
  seen.files['blueprint/plan.json'] = JSON.stringify({ ...project('test'), broken: ['stages/db.json'] })
  await seen.clock.advance(5000)
  expect(await has(/^Questi file non si leggono, il resto è aggiornato: stages\/db\.json$/, /^test · in corso$/)).toEqual([true, true])
  seen.files['blueprint/plan.json'] = '{ "plan": {'
  await seen.clock.advance(5000)
  expect(await has(/^I dati del progetto non si leggono in questo momento \(plan\.json cannot be read\)/, /^test · in corso$/)).toEqual([true, true])
  seen.files['blueprint/plan.json'] = planJson({ phase: 'review' })
  await seen.clock.advance(5000)
  expect(await has(/non si leggono/, /^revisione · in corso$/)).toEqual([false, true])
  await ui.unmount()
})

test('English labels when the language setting is English', async ($, on) => {
  const { ui, has } = await openPane($, on, { language: 'en' })
  await ui.press({ key: 'phase-prev:fb' })
  expect(await has(/^plan · done$/, /^Notes$/, /^implementation$/, /^Note$/)).toEqual([true, true, true, false])
  await ui.unmount()
})

const saved = (seen: { writes: { path: string; text: string }[] }) => seen.writes.filter(w => w.path === `${MAIN}/blueprint/notes.json`)
const savedNotes = (seen: Parameters<typeof saved>[0]) => JSON.parse(saved(seen).pop()!.text).notes

test('a note typed in the open stage is saved and shown at once; an empty one is not', async ($, on) => {
  const { seen, ui, has } = await openPane($, on, {}, 'desktop')
  await ui.input({ key: 'note:fb', text: 'Controllare il login sul telefono' })
  expect(savedNotes(seen)).toEqual([...JSON.parse(NOTES).notes, { stage: 'fb', text: 'Controllare il login sul telefono', read: false }])
  expect(seen.toasts).toContain('nota salvata')
  expect(await has(/Controllare il login sul telefono/)).toEqual([true])
  await ui.input({ key: 'note:fb', text: '   ' })
  expect(saved(seen).length).toBe(1)
  await ui.unmount()
})

test('✎ turns a note into a field holding its text; Enter saves it, unread again', async ($, on) => {
  const { seen, ui, has } = await openPane($, on)
  await ui.press({ key: 'note-edit:fb:0' })
  expect((await ui.find({ key: 'note-text:fb:0' }))?.props?.value).toBe('Provarlo anche sul telefono')
  await ui.input({ key: 'note-text:fb:0', text: 'Provarlo su telefono e tablet' })
  expect(await ui.find({ key: 'note-text:fb:0' })).toBeUndefined()
  expect(savedNotes(seen)).toEqual([{ stage: 'fb', text: 'Provarlo su telefono e tablet', read: false }])
  expect(seen.toasts).toContain('nota modificata')
  expect(await has(/• Provarlo su telefono e tablet/)).toEqual([true])
  await ui.unmount()
})

test('✕ deletes a note at once; nothing is written when the note, or its stage, changed meanwhile', async ($, on) => {
  const { seen, ui, has } = await openPane($, on)
  // each time the panel still shows the note as it was before the file changed
  for (const other of [{ stage: 'fb', text: 'Un altro testo' }, { stage: 'db', text: 'Un altro testo' }]) {
    seen.files['blueprint/notes.json'] = JSON.stringify({ notes: [{ ...other, read: true }] })
    await ui.press({ key: 'note-del:fb:0' })
  }
  expect(saved(seen)).toEqual([])
  expect(seen.toasts).toContain('la nota è cambiata nel frattempo: niente è stato toccato')
  seen.files['blueprint/notes.json'] = NOTES
  await seen.clock.advance(5000)
  await ui.press({ key: 'note-del:fb:0' })
  expect(savedNotes(seen)).toEqual([])
  expect(await has(/Provarlo anche/)).toEqual([false])
  await ui.unmount()
})

test('without notes.json the first note creates it', async ($, on) => {
  const { seen, ui } = await openPane($, on, { files: { 'blueprint/notes.json': undefined } })
  await ui.input({ key: 'note:fb', text: 'Prima nota' })
  expect(savedNotes(seen)).toEqual([{ stage: 'fb', text: 'Prima nota', read: false }])
  await ui.unmount()
})

test('each phase says its own thing, the notes are always there', async ($, on) => {
  const { ui, has } = await openPane($, on, holding(withStage({}, { parts: ['Area admin', 'Area clienti'] }, twoParts())))
  const notes = /Provarlo anche sul telefono/
  expect(await has(/^Avanzamento$/, notes)).toEqual([true, true])
  await ui.press({ key: 'phase-prev:fb' })
  expect(await has(/^Che cosa si costruisce$/, /^Avanzamento$/, notes)).toEqual([true, false, true])
  for (const text of [/^Avanzamento$/, /^Il risultato compare qui appena finiscono\.$/, /^La revisione comincia dopo le prove\.$/, /^Che cosa controllerà Claude$/, /^Alla fine lo provi tu$/]) {
    await ui.press({ key: 'phase-next:fb' })
    expect(await has(text, notes)).toEqual([true, true])
  }
  await ui.unmount()
})

test('Legenda: every stage type with its phases, read from the loops, and how Sessioni works', async ($, on) => {
  await open($, on)
  for (const surface of SURFACES) {
    const ui = await $.ui.mount(PANE(surface))
    await ui.press({ key: 'tab:legenda' })
    expect(await ui.find({ text: /^Le tappe e le loro fasi$/ })).toBeDefined()
    for (const type of ['discussione', 'implementazione', 'consegna', 'attività breve']) expect(await ui.find({ text: new RegExp(`^${type} — `) })).toBeDefined()
    expect(await ui.find({ text: /2\. scelta · tocca a te — / })).toBeDefined() // a phase that needs the user, read from the loops
    expect(await ui.find({ text: /2\. prova generale · facoltativa — / })).toBeDefined() // an optional one (in the test's loops it does not need the user)
    expect(await ui.find({ text: /contesto —/ })).toBeUndefined() // Claude's own: the panel does not show it
    expect(await ui.find({ text: /Come funziona Sessioni/ })).toBeDefined()
    await ui.press({ key: 'tab:piano' })
    await ui.unmount()
  }
})
