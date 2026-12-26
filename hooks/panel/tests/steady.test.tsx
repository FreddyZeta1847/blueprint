/*
 * The panel stays still while the user reads it. The desktop replaces the whole drawing on every
 * redraw, and for an instant takes the images away, so three things must hold: no redraw when nothing
 * changed, every Svg says its size, and every Svg sits in a Box that keeps its room without it (or
 * the view is pushed up).
 * Run: claude plugin test .   (from the repository root)
 */
import { expect, test } from 'claude-code/testing'
import { engine, MAIN, PANE, defaultFiles, planJson, twoParts, withStage } from './harness'

/** Counts the redraws the refresh asks for: each one writes the «tick» value the drawing reads. */
function countRedraws(on: any): { n: number } {
  const redraws = { n: 0 }
  on('state.set', { plugin: 'blueprint', key: 'tick' }, (_: any, e: any, next: any) => { redraws.n++; return next(e) })
  return redraws
}

async function start($: any, on: any, files: Record<string, string> = {}) {
  const seen = engine(on, { files: { ...defaultFiles(), ...files } })
  await $.session.start({ cwd: MAIN, surface: 'desktop', isInteractive: true })
  return seen
}

test('nothing changed: the refresh does not redraw; a changed plan does', async ($, on) => {
  const redraws = countRedraws(on)
  const seen = await start($, on)
  const ui = await $.ui.mount(PANE('desktop'))
  const before = redraws.n
  await seen.clock.advance(20_000)
  expect(redraws.n).toBe(before)
  seen.files['blueprint/plan.json'] = planJson({ phase: 'test' })
  await seen.clock.advance(5000)
  expect(redraws.n).toBe(before + 1)
  expect(await ui.find({ text: /^test · / })).toBeDefined()
  await seen.clock.advance(20_000)
  expect(redraws.n).toBe(before + 1)
  await ui.unmount()
})

test('a file shown by an open stage changes: the refresh redraws', async ($, on) => {
  const seen = await start($, on)
  const ui = await $.ui.mount(PANE('desktop'))
  seen.files['blueprint/project/notes.json'] = JSON.stringify({ notes: [{ stage: 'fb', text: 'Una nota nuova', read: false }] })
  await seen.clock.advance(5000)
  expect(await ui.find({ text: /Una nota nuova/ })).toBeDefined()
  await ui.unmount()
})

/** The Svgs on screen that do not say their size. */
async function unsized(ui: any): Promise<string[]> {
  const svgs = await ui.findAll({ type: 'Svg' })
  expect(svgs.length).toBeGreaterThan(0)
  return svgs.filter((s: any) => !(s.props.width > 0 && s.props.height > 0)).map((s: any) => s.props.alt)
}

test('every Svg of the three views says its width and height', async ($, on) => {
  await start($, on)
  const ui = await $.ui.mount(PANE('desktop'))
  for (const tab of ['piano', 'sessioni', 'legenda']) {
    await ui.press({ key: `tab:${tab}` })
    expect(await unsized(ui)).toEqual([])
  }
  await ui.unmount()
})

/** The Svgs whose room on the page depends on the image: not in a Box as high (and, when narrow, as wide) as them. */
async function roomless(ui: any): Promise<string[]> {
  const boxes = await ui.findAll({ type: 'Box' })
  const kept = boxes.flatMap((b: any) => (b.children ?? []).filter((c: any) => c?.type === 'Svg' && b.props.height === c.props.height / 20 && (c.props.width > 100 || (b.props.width === c.props.width / 7.5 && b.props.flexShrink === 0))))
  const svgs = await ui.findAll({ type: 'Svg' })
  expect(svgs.length).toBeGreaterThan(0)
  return kept.length === svgs.length ? [] : [`${svgs.length - kept.length} of ${svgs.length}`]
}

test('every Svg sits in a Box that keeps its room when the image is taken away', async ($, on) => {
  await start($, on)
  const ui = await $.ui.mount(PANE('desktop'))
  for (const tab of ['piano', 'sessioni', 'legenda']) {
    await ui.press({ key: `tab:${tab}` })
    expect(await roomless(ui)).toEqual([])
  }
  await ui.unmount()
})

test('the same holds in every phase of a stage, with its plan, its counts and its findings, and none redraws by itself', async ($, on) => {
  const redraws = countRedraws(on)
  const at = '2026-11-16T09:00:00.000Z'
  const seen = await start($, on, {
    'blueprint/plan.json': withStage({ phase: 'test' }, { parts: ['Area admin', 'Area clienti'] }, twoParts()),
    'blueprint/stages/03-fb/tests.json': JSON.stringify({ v: 1, groups: { 'A. Corsi': { passed: 2, total: 3, failed: ['x'], source: 'seen', at } } }),
    'blueprint/stages/03-fb/review.json': JSON.stringify({ v: 1, round: 1, foundAt: at, findings: [{ id: 'f1', tool: 't', severity: 'low', text: 'Un problema', status: 'open' }] }),
  })
  const ui = await $.ui.mount(PANE('desktop'))
  for (let i = 0; i < 2; i++) await ui.press({ key: 'phase-prev:fb' })
  for (const phase of ['piano', 'costruzione', 'test', 'revisione', 'prova d’uso', 'pubblicazione']) {
    expect(await ui.find({ text: new RegExp(`^${phase} · `) })).toBeDefined()
    expect([await unsized(ui), await roomless(ui)]).toEqual([[], []])
    const before = redraws.n
    await seen.clock.advance(10_000)
    expect(redraws.n).toBe(before)
    await ui.press({ key: 'phase-next:fb' })
  }
  await ui.unmount()
})
