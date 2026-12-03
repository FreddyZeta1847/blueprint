/*
 * Acceptance tests of the Piano view (Tasks A1–A3 of the panel plan), written by the mother
 * before the child «vista-piano» starts: the child makes them pass and does not edit them.
 * Contract of element keys: Button `stage:<id>` per stage row; a Box wrapping each Svg (Svg takes no key): `bar:<id>`, `rail:<id>`,
 * `pill:turn:<id>`; Input `note:<id>`. The open stage's phase is also a Text line
 * («Fase: …»), so it reads on every surface. Checked on the terminal and the desktop.
 * The «N figlie» pill needs the sessions part too: it is in integration.accept.test.tsx.
 */
import { expect, test } from 'claude-code/testing'
import { engine, MAIN, PANE, planJson, LONG_NAME, defaultFiles } from './harness'

const SURFACES = ['terminal', 'desktop'] as const

async function open($: any, on: any, world: Parameters<typeof engine>[1] = {}) {
  const seen = engine(on, world)
  await $.session.start({ cwd: MAIN, surface: 'desktop', isInteractive: true })
  return seen
}

test('A1: one row per stage with its glyph; done stages ticked, no word «fatta»', async ($, on) => {
  await open($, on)
  for (const surface of SURFACES) {
    const ui = await $.ui.mount(PANE(surface))
    for (const id of ['repo', 'db', 'fb', 'sec', 'end']) expect(await ui.find({ key: `stage:${id}` })).toBeDefined()
    expect((await ui.find({ key: 'stage:repo' }))?.text).toMatch(/✓\s*1\. Repository e struttura/)
    expect((await ui.find({ key: 'stage:fb' }))?.text).toMatch(/●\s*3\. Frontend e backend in parallelo/)
    expect((await ui.find({ key: 'stage:sec' }))?.text).toMatch(/○\s*4\. Controllo di sicurezza/)
    expect(await ui.find({ text: /\bfatta\b/ })).toBeUndefined()
    if (surface === 'desktop') {
      expect(JSON.stringify(await ui.find({ key: 'bar:repo' }))).toContain('<path') // ticked circle
      expect(JSON.stringify(await ui.find({ key: 'bar:sec' }))).not.toContain('<path') // to do: no tick
    }
    await ui.unmount()
  }
})

test('A1: the deadline pill on «Chiusura»; no «tocca a te» while nothing waits', async ($, on) => {
  await open($, on)
  for (const surface of SURFACES) {
    const ui = await $.ui.mount(PANE(surface))
    if (surface === 'desktop') expect(String((await ui.find({ key: 'stage:end' }))?.text) + JSON.stringify(await ui.findAll({ type: 'Svg' }))).toMatch(/20 nov|2026-11-20/)
    else expect(await ui.find({ text: /20 nov|2026-11-20/ })).toBeDefined()
    expect(await ui.find({ key: 'pill:turn:fb' })).toBeUndefined()
    expect(await ui.find({ text: /tocca a te/ })).toBeUndefined()
    await ui.unmount()
  }
})

test('A1: a very long stage name is cut with «…» on one row', async ($, on) => {
  await open($, on, { files: { ...defaultFiles(), 'blueprint/plan.json': planJson({ longName: true }) } })
  for (const surface of SURFACES) {
    const ui = await $.ui.mount(PANE(surface))
    const row = await ui.find({ key: 'stage:sec' })
    expect(row?.text).toContain('…')
    expect(row?.text.includes(LONG_NAME)).toBe(false)
    await ui.unmount()
  }
})

test('A2: the current stage starts open; a press toggles a stage', async ($, on) => {
  await open($, on)
  for (const surface of SURFACES) {
    const ui = await $.ui.mount(PANE(surface))
    expect(await ui.find({ text: /costruzione/ })).toBeDefined()
    expect(await ui.find({ text: /^Contenuto$/ })).toBeUndefined() // the topics belong to the context phase
    for (let i = 0; i < 2; i++) await ui.press({ key: 'phase-prev:fb' })
    expect(await ui.find({ text: /^Contenuto$/ })).toBeDefined()
    expect(await ui.find({ text: /Area clienti/ })).toBeDefined()
    for (let i = 0; i < 2; i++) await ui.press({ key: 'phase-next:fb' })
    if (surface === 'desktop') expect(await ui.find({ key: 'rail:fb' })).toBeDefined()
    expect(await ui.find({ key: 'phase-next:repo' })).toBeUndefined()
    await ui.press({ key: 'stage:repo' })
    expect(await ui.find({ key: 'phase-next:repo' })).toBeDefined()
    await ui.press({ key: 'stage:repo' })
    expect(await ui.find({ key: 'phase-next:repo' })).toBeUndefined()
    await ui.unmount()
  }
})

test('A2: an open implementation stage shows notes, the decisions it wrote (3.8.0) and no «Come»', async ($, on) => {
  await open($, on)
  const ui = await $.ui.mount(PANE('terminal'))
  expect(await ui.find({ text: /I file che contengono le decisioni/ })).toBeDefined() // 3.8.0: every stage shows the decisions it wrote
  expect(await ui.find({ text: /Grafica: direzione «salone chiaro»/ })).toBeDefined()
  expect(await ui.find({ text: /^Come$/ })).toBeUndefined()
  expect(await ui.find({ text: /madre \+ 2 figlie/ })).toBeUndefined()
  expect(await ui.find({ text: /Provarlo anche sul telefono/ })).toBeDefined()
  await ui.unmount()
})

test('A2: a discussion stage lists the files holding its decisions; a press copies the full path', async ($, on) => {
  const block = '### db-engine — Quale database usa il sito?\n- **Scelta:** SQLite\n- **Stage:** db\n'
  const other = '### porte — Quali porte?\n- **Scelta:** 3001\n- **Stage:** fb\n'
  const seen = await open($, on, { files: { ...defaultFiles(), 'blueprint/decisions.md': undefined, 'blueprint/decisions/foundations/DB/DB.md': block, 'blueprint/decisions/contracts/API.md': other } })
  const ui = await $.ui.mount(PANE('terminal'))
  await ui.press({ key: 'stage:db' })
  expect(await ui.find({ text: /^I file che contengono le decisioni di questa tappa sono:$/ })).toBeDefined()
  expect((await ui.find({ key: 'decfile:db:0' }))?.text).toContain('blueprint/decisions/foundations/DB/DB.md')
  expect(await ui.find({ key: 'decfile:db:1' })).toBeUndefined() // the other file holds another stage's decision
  await ui.press({ key: 'decfile:db:0' })
  expect(seen.copies).toContain(`${MAIN}/blueprint/decisions/foundations/DB/DB.md`)
  await ui.unmount()
})

test('A2: a discussion stage with no decision yet says where they will go', async ($, on) => {
  await open($, on)
  const ui = await $.ui.mount(PANE('terminal'))
  await ui.press({ key: 'stage:db' })
  expect(await ui.find({ text: /nessuno ancora: le decisioni andranno in blueprint\/decisions\.md/ })).toBeDefined()
  await ui.unmount()
})

test('A2: stopped at a phase that needs the user — «… · ferma» and «tocca a te»', async ($, on) => {
  await open($, on, { files: { ...defaultFiles(), 'blueprint/plan.json': planJson({ phase: 'integrate' }) } })
  for (const surface of SURFACES) {
    const ui = await $.ui.mount(PANE(surface))
    expect(await ui.find({ text: /controllo e pubblicazione · ferma/ })).toBeDefined()
    if (surface === 'desktop') expect(JSON.stringify(await ui.find({ key: 'pill:turn:fb' }))).toContain('tocca a te')
    else expect(await ui.find({ text: /tocca a te/ })).toBeDefined()
    await ui.unmount()
  }
})

test('A2: no card, no decisions, no notes — no summary line, no decisions heading, «Note» stays', async ($, on) => {
  await open($, on, { files: { ...defaultFiles(), 'blueprint/context.md': undefined, 'blueprint/decisions.md': undefined, 'blueprint/notes.json': undefined } })
  const ui = await $.ui.mount(PANE('terminal'))
  expect(await ui.find({ text: /I file che contengono le decisioni/ })).toBeUndefined()
  expect(await ui.find({ text: /ritmo|calma|Progetto ·/ })).toBeUndefined()
  expect(await ui.find({ text: /costruzione · in corso/ })).toBeDefined()
  expect(await ui.find({ text: /^Note$/ })).toBeDefined()
  await ui.unmount()
})

test('A2: English labels when the language setting is English', async ($, on) => {
  await open($, on, { language: 'en' })
  const ui = await $.ui.mount(PANE('terminal'))
  for (let i = 0; i < 2; i++) await ui.press({ key: 'phase-prev:fb' }) // the topics are in the context phase
  expect(await ui.find({ text: /^Content$/ })).toBeDefined()
  expect(await ui.find({ text: /^context · done$/ })).toBeDefined()
  expect(await ui.find({ text: /^Contenuto$/ })).toBeUndefined()
  await ui.unmount()
})

test('A3: a note typed in the open stage is saved and shown at once', async ($, on) => {
  const seen = await open($, on)
  const ui = await $.ui.mount(PANE('desktop'))
  await ui.input({ key: 'note:fb', text: 'Controllare il login sul telefono' })
  const write = seen.writes.filter(w => w.path === `${MAIN}/blueprint/notes.json`).pop()
  expect(write).toBeDefined()
  const notes = JSON.parse(write!.text).notes
  expect(notes).toContainEqual({ stage: 'fb', text: 'Controllare il login sul telefono', read: false })
  expect(notes).toContainEqual({ stage: 'fb', text: 'Provarlo anche sul telefono', read: false })
  expect(seen.toasts).toContain('nota salvata')
  expect(await ui.find({ text: /Controllare il login sul telefono/ })).toBeDefined()
  await ui.input({ key: 'note:fb', text: '   ' })
  expect(seen.writes.filter(w => w.path === `${MAIN}/blueprint/notes.json`).length).toBe(1)
  await ui.unmount()
})

const savedNotes = (seen: { writes: { path: string; text: string }[] }) =>
  JSON.parse(seen.writes.filter(w => w.path === `${MAIN}/blueprint/notes.json`).pop()!.text).notes

test('A3: ✎ turns a note into a field holding its text; Enter saves it, unread again', async ($, on) => {
  const seen = await open($, on)
  for (const surface of SURFACES) {
    const ui = await $.ui.mount(PANE(surface))
    await ui.press({ key: 'note-edit:fb:0' })
    expect((await ui.find({ key: 'note-text:fb:0' }))?.props?.value).toBe(surface === 'terminal' ? 'Provarlo anche sul telefono' : 'Provarlo su telefono e tablet')
    await ui.input({ key: 'note-text:fb:0', text: surface === 'terminal' ? 'Provarlo su telefono e tablet' : 'Provarlo sul tablet' })
    expect(await ui.find({ key: 'note-text:fb:0' })).toBeUndefined()
    expect(savedNotes(seen)).toEqual([{ stage: 'fb', text: surface === 'terminal' ? 'Provarlo su telefono e tablet' : 'Provarlo sul tablet', read: false }])
    expect(seen.toasts).toContain('nota modificata')
    await ui.unmount()
  }
  expect(await (await $.ui.mount(PANE('terminal'))).find({ text: /• Provarlo sul tablet/ })).toBeDefined()
})

test('A3: ✕ deletes a note at once; nothing is written when the note changed meanwhile', async ($, on) => {
  const seen = await open($, on)
  const ui = await $.ui.mount(PANE('terminal'))
  seen.files['blueprint/notes.json'] = JSON.stringify({ notes: [{ stage: 'fb', text: 'Un altro testo', read: true }] })
  await ui.press({ key: 'note-del:fb:0' }) // the panel still shows «Provarlo anche sul telefono»
  expect(seen.writes.filter(w => w.path.endsWith('notes.json'))).toEqual([])
  expect(seen.toasts).toContain('la nota è cambiata nel frattempo: niente è stato toccato')
  await seen.clock.advance(5000)
  await ui.press({ key: 'note-del:fb:0' })
  expect(savedNotes(seen)).toEqual([])
  expect(seen.toasts).toContain('nota cancellata')
  expect(await ui.find({ text: /Un altro testo/ })).toBeUndefined()
  await ui.unmount()
})

test('A3: without notes.json the first note creates it', async ($, on) => {
  const seen = await open($, on, { files: { ...defaultFiles(), 'blueprint/notes.json': undefined } })
  const ui = await $.ui.mount(PANE('terminal'))
  await ui.input({ key: 'note:fb', text: 'Prima nota' })
  const write = seen.writes.filter(w => w.path === `${MAIN}/blueprint/notes.json`).pop()
  expect(JSON.parse(write!.text)).toEqual({ notes: [{ stage: 'fb', text: 'Prima nota', read: false }] })
  await ui.unmount()
})

test('every stage shows its phases when opened — done, current and to do', async ($, on) => {
  await open($, on)
  const desktop = await $.ui.mount(PANE('desktop'))
  for (const id of ['repo', 'sec']) await desktop.press({ key: `stage:${id}` })
  for (const id of ['repo', 'fb', 'sec']) expect(await desktop.find({ key: `rail:${id}` })).toBeDefined()
  expect(JSON.stringify(await desktop.find({ key: 'rail:repo' }))).toContain('tappa completata')
  expect(JSON.stringify(await desktop.find({ key: 'rail:sec' }))).toContain('da fare')
  await desktop.unmount()
  const terminal = await $.ui.mount(PANE('terminal')) // the open stages are shared with the desktop: «sec» is open here too
  expect(await terminal.find({ text: /^Fasi$/ })).toBeDefined()
  expect(await terminal.find({ text: /○ resoconto/ })).toBeDefined() // the quick task's last phase, still to do
  await terminal.unmount()
})

test('the arrows under the rail move the view between the phases, without touching the plan', async ($, on) => {
  const seen = await open($, on)
  for (const surface of SURFACES) {
    const ui = await $.ui.mount(PANE(surface))
    expect(await ui.find({ text: /^costruzione · in corso$/ })).toBeDefined() // starts on the running phase
    await ui.press({ key: 'phase-prev:fb' })
    expect(await ui.find({ text: /^piano · fatta$/ })).toBeDefined()
    expect(await ui.find({ text: /^Il piano di costruzione\.$/ })).toBeUndefined() // a sentence that says nothing new is gone
    if (surface === 'desktop') expect(JSON.stringify(await ui.find({ key: 'rail:fb' }))).toContain('stroke-dasharray') // the ring on the dot looked at
    for (let i = 0; i < 9; i++) await ui.press({ key: 'phase-next:fb' }) // past the last phase it stays there
    expect(await ui.find({ text: /^controllo e pubblicazione · da fare$/ })).toBeDefined()
    for (let i = 0; i < 9; i++) await ui.press({ key: 'phase-prev:fb' })
    expect(await ui.find({ text: /^contesto · fatta$/ })).toBeDefined()
    await ui.press({ key: 'phase-next:fb' }); await ui.press({ key: 'phase-next:fb' }) // back to «costruzione» for the next surface
    await ui.unmount()
  }
  expect(seen.writes.filter(w => w.path.endsWith('plan.json'))).toEqual([])
})

test('the content follows the phase looked at: topics, plan, steps, tests, review, done-when in first use; the notes always', async ($, on) => {
  const plain = '# Piano\n\n## Area admin\n- [x] 1. Corsi.\n- Test: un corso chiuso non si prenota.\n- Finita quando: la reception crea un corso.\n\n## Area clienti\n- [ ] 1. Calendario.\n'
  const seen = await open($, on, { files: { ...defaultFiles(), 'blueprint/plans/fb.md': plain } })
  const ui = await $.ui.mount(PANE('terminal'))
  const has = async (re: RegExp) => (await ui.find({ text: re })) !== undefined
  const go = async (key: string, times: number) => { for (let i = 0; i < times; i++) await ui.press({ key: `${key}:fb` }) }
  // costruzione: the steps with their ticks
  expect([await has(/^Passi$/), await has(/^│ ✓ 1\. Corsi\.$/), await has(/^Contenuto$/), await has(/Provarlo anche sul telefono/)]).toEqual([true, true, false, true])
  await go('phase-prev', 1) // piano: the same steps as a plan, unticked, and the file to copy
  expect([await has(/^Piano spiegato$/), await has(/^│ ○ 1\. Corsi\.$/), await has(/^Passi$/)]).toEqual([true, true, false])
  await ui.press({ key: 'plan-file:fb' })
  expect(seen.copies).toContain(`${MAIN}/blueprint/plans/fb.md`)
  await go('phase-prev', 1) // contesto: the topics
  expect([await has(/^Contenuto$/), await has(/^Piano spiegato$/)]).toEqual([true, false])
  await go('phase-next', 3) // test: the «Test:» lines
  expect([await has(/^Test$/), await has(/un corso chiuso non si prenota/), await has(/la reception crea un corso/)]).toEqual([true, true, false])
  await go('phase-next', 1) // revisione, not started yet: a line saying so, no «Finita quando:» lines
  expect([await has(/^La revisione non è ancora partita/), await has(/^Finita quando$/), await has(/la reception crea un corso/)]).toEqual([true, false, false])
  await go('phase-next', 1) // prova primo utente: the «Finita quando:» lines, and the notes
  expect([await has(/^Passi$/), await has(/^Test$/), await has(/^Finita quando$/), await has(/la reception crea un corso/), await has(/Provarlo anche sul telefono/)])
    .toEqual([false, false, true, true, true])
  await ui.unmount()
})

test('a discussion: the topics in every phase, the decision files only in decision and recap', async ($, on) => {
  await open($, on)
  const ui = await $.ui.mount(PANE('terminal'))
  await ui.press({ key: 'stage:db' }) // done: it opens on its last phase, the recap
  expect(await ui.find({ text: /^I file che contengono le decisioni di questa tappa sono:$/ })).toBeDefined()
  expect(await ui.find({ text: /^✓ Tabelle e campi$/ })).toBeDefined()
  await ui.press({ key: 'phase-prev:db' }); await ui.press({ key: 'phase-prev:db' }); await ui.press({ key: 'phase-prev:db' }) // proposta
  expect(await ui.find({ key: 'decfile:db:0' })).toBeUndefined() // the open build stage «fb» shows its own (3.8.0)
  expect(await ui.find({ text: /^✓ Tabelle e campi$/ })).toBeDefined()
  await ui.unmount()
})

test('a finished implementation stage opens on its context phase, with its topics', async ($, on) => {
  const done = JSON.parse(planJson())
  done.stages[2] = { ...done.stages[2], status: 'done', phase: 'integrate', topics: [{ name: 'Area admin', done: true }, { name: 'Area clienti', done: true }] }
  done.stages[3].status = 'in_progress'
  await open($, on, { files: { ...defaultFiles(), 'blueprint/plan.json': JSON.stringify(done) } })
  const ui = await $.ui.mount(PANE('terminal'))
  await ui.press({ key: 'stage:fb' })
  expect(await ui.find({ text: /^contesto · fatta$/ })).toBeDefined()
  expect(await ui.find({ text: /^✓ Area clienti$/ })).toBeDefined()
  await ui.unmount()
})

test('a note is changed only if it is still the same note of the same stage', async ($, on) => {
  const notes = JSON.stringify({ notes: [{ stage: 'fb', text: 'Uguale', read: false }] })
  const seen = await open($, on, { files: { ...defaultFiles(), 'blueprint/notes.json': notes } })
  const ui = await $.ui.mount(PANE('terminal'))
  seen.files['blueprint/notes.json'] = JSON.stringify({ notes: [{ stage: 'db', text: 'Uguale', read: false }] }) // same text, another stage
  await ui.press({ key: 'note-del:fb:0' })
  expect(seen.writes.filter(w => w.path.endsWith('notes.json'))).toEqual([])
  await ui.unmount()
})

test('when the stage moves to another phase, the view goes back to the running one', async ($, on) => {
  const seen = await open($, on)
  const ui = await $.ui.mount(PANE('terminal'))
  await ui.press({ key: 'phase-prev:fb' })
  expect(await ui.find({ text: /^piano · fatta$/ })).toBeDefined()
  await ui.unmount()
  seen.files['blueprint/plan.json'] = planJson({ phase: 'test' })
  await seen.clock.advance(5000) // the next refresh reads the plan again
  const again = await $.ui.mount(PANE('terminal'))
  expect(await again.find({ text: /^test · in corso$/ })).toBeDefined()
  await again.unmount()
})

test('a stage without topics still has content: a line saying what its type is for', async ($, on) => {
  await open($, on)
  const ui = await $.ui.mount(PANE('terminal'))
  await ui.press({ key: 'stage:sec' }) // a quick task with no topics
  expect(await ui.find({ text: /^Nessun elenco: la tappa è un lavoro unico\.$/ })).toBeDefined()
  expect(await ui.find({ text: /^attività breve$/ })).toBeDefined() // the type, without the sentence repeated in every stage
  await ui.unmount()
})

test('Legenda: the third tab lists every stage type with its phases, and explains Sessioni', async ($, on) => {
  await open($, on)
  for (const surface of SURFACES) {
    const ui = await $.ui.mount(PANE(surface))
    await ui.press({ key: 'tab:legenda' })
    expect(await ui.find({ text: /^Le tappe e le loro fasi$/ })).toBeDefined()
    for (const type of ['discussione', 'implementazione', 'consegna', 'attività breve']) expect(await ui.find({ text: new RegExp(`^${type} — `) })).toBeDefined()
    expect(await ui.find({ text: /3\. scelta · tocca a te — / })).toBeDefined() // a phase that needs the user, read from loops.json
    expect(await ui.find({ text: /3\. prova generale · facoltativa — / })).toBeDefined() // an optional one (in the test's loops it does not need the user)
    expect(await ui.find({ text: /5\. rilettura · tocca a te — Claude ti rilegge domanda, scelta e l’opzione scartata più vicina/ })).toBeDefined()
    expect(await ui.find({ text: /Come funziona Sessioni/ })).toBeDefined()
    expect(await ui.find({ text: /Le fasi si ripetono per ogni argomento/ })).toBeDefined()
    await ui.press({ key: 'tab:piano' })
    await ui.unmount()
  }
})

test('G: lines that repeat are gone — the card line, «serve a…», «Segni:»; done stages stay rows', async ($, on) => {
  await open($, on)
  const ui = await $.ui.mount(PANE('terminal'))
  const has = async (re: RegExp) => (await ui.find({ text: re })) !== undefined
  expect([await has(/difficoltà|ritmo/), await has(/[Ss]erve a /), await has(/^Segni:/)]).toEqual([false, false, false])
  expect([await has(/Repository e struttura/), await has(/Database: scelte/)]).toEqual([true, true]) // the finished stages
  await ui.unmount()
})

test('«controllo e pubblicazione»: under the rail, what the phase waits for (3.6.0)', async ($, on) => {
  await open($, on, { files: { ...defaultFiles(), 'blueprint/plan.json': planJson({ phase: 'integrate' }) } })
  const ui = await $.ui.mount(PANE('terminal'))
  expect(await ui.find({ text: /^Lo provi tu; con «tutto ok, pubblica» si unisce e si pubblica\.$/ })).toBeDefined()
  await ui.unmount()
})
