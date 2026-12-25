/*
 * The panel stays still while the user reads it. The desktop replaces the whole drawing on every
 * redraw, and for an instant takes the images away, so four things must hold: no redraw when nothing
 * changed, every Svg says its size, every Svg sits in a Box that keeps its room without it (or the
 * view is pushed up), and the «Adesso» card has the same number of rows whatever tool is running.
 * Run: claude plugin test .   (from the repository root)
 */
import { expect, test } from 'claude-code/testing'
import { engine, MAIN, NOW, PANE, defaultFiles, planJson } from './harness'
import { NowCard } from '../now-view'
import { track } from '../activity'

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
  expect(await ui.find({ text: /fase 4 di 7/ }) ?? await ui.find({ text: /^test · / })).toBeDefined()
  await seen.clock.advance(20_000)
  expect(redraws.n).toBe(before + 1)
  await ui.unmount()
})

test('a file shown by an open stage changes: the refresh redraws', async ($, on) => {
  const seen = await start($, on)
  const ui = await $.ui.mount(PANE('desktop'))
  seen.files['blueprint/notes.json'] = JSON.stringify({ notes: [{ stage: 'fb', text: 'Una nota nuova', read: false }] })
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

test('the Svgs of the test and review phases and of the decisions say their size too', async ($, on) => {
  const at = '2026-11-16T09:00:00.000Z'
  const seen = await start($, on, {
    'blueprint/plan.json': planJson({ phase: 'test' }),
    'blueprint/plans/fb.md': '# Piano\n### A. Corsi\n- Test (npm test -- corsi): corsi.\n#### A1. Elenco\n- [x] A1.1 Elenco\n',
    'blueprint/checks/fb--main.json': JSON.stringify({ v: 1, groups: { 'A. Corsi': { passed: 2, total: 3, failed: ['x'], source: 'seen', at } } }),
    'blueprint/reviews/fb.json': JSON.stringify({ v: 1, round: 1, foundAt: at, findings: [{ id: 'f1', tool: 't', severity: 'low', text: 'Un problema', status: 'open' }] }),
  })
  const ui = await $.ui.mount(PANE('desktop'))
  expect(await ui.find({ text: /2.*3/ })).toBeDefined()
  expect(await unsized(ui)).toEqual([])
  expect(await roomless(ui)).toEqual([])
  seen.files['blueprint/plan.json'] = planJson({ phase: 'review' })
  await seen.clock.advance(5000)
  expect(await ui.find({ text: /^Un problema$/ })).toBeDefined()
  expect(await unsized(ui)).toEqual([])
  expect(await roomless(ui)).toEqual([])
  await ui.unmount()
})

test('the «Adesso» card has the same rows with a tool running and without', async () => {
  const $: any = { clock: { now: async () => NOW }, fs: { read: async () => { throw new Error('ENOENT') } } }
  const el = { Box: 'Box', Text: 'Text', Button: 'Button' }
  const ctx: any = { el, lang: 'it', main: MAIN, surface: 'desktop', columns: 48, options: {} }
  const stage = { id: 'x', name: 'X', type: 'quick_task', status: 'in_progress', phase: 'do', phases: [], topics: [], waitingOn: [], independentParts: [] }
  const plan: any = { stages: [stage], currentIndex: 0, parallelIndex: 0 }
  const rows = async () => ((await NowCard($, ctx, plan, () => {})) as any).children.flat().filter(Boolean)
  const still = await rows()
  let busy: any[] = []
  await track($, { tool: 'mcp__un_server__uno_strumento_dal_nome_molto_lungo' }, async () => { busy = await rows(); return {} })
  expect(busy.length).toBe(still.length)
  // the row that names the tool is cut to one line, never wrapped
  const named = busy.filter((r: any) => JSON.stringify(r).includes('mcp__un_server'))
  expect(named.map((r: any) => r.props.wrap)).toEqual(['truncate'])
  // between two calls Claude is thinking, not waiting: the last tool stays, so nothing is redrawn
  expect(JSON.stringify(await rows())).toBe(JSON.stringify(busy))
})
