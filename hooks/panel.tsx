/*
 * Blueprint panel — the mod module listed under `modules` in hooks/hooks.json, next to
 * Blueprint's classic hooks. It opens a pane beside the chat with two views: Piano (the
 * plan's stages and phases) and Sessioni (the mother and child sessions of a parallel
 * stage). The project's data come from the plugin's own engine (panel/project.ts).
 *
 * - Child sessions (a linked worktree) show nothing: they only write their status file.
 * - Elsewhere: the command /blueprint-panel [piano|sessioni] opens and closes the pane; with
 *   a plan, the pane opens by itself (option autoOpen, default on) and the status line says
 *   «Blueprint · tappa N/M» or «Blueprint · tocca a te: tappa N».
 * - Under the tabs, «Read the files» makes and opens the reader's page (reader/).
 * - When it becomes the user's turn, one push notification (option notifyWhenWaiting).
 * - Claude gets four tools on the project's data: read, save, move, tick (panel/tools.ts).
 */
import { atom, read, update } from 'claude-code'
import type { Register } from 'claude-code'
import type { PanelView } from '../types'
import type { Lang, PlanModel, SessionsSummary, ViewCtx } from './panel/types'
import { findRepo } from './panel/repo'
import { loadProject } from './panel/project'
import { planOf } from './panel/plan-data'
import { langFrom, tr } from './panel/text'
import { C } from './panel/marks'
import { Header } from './panel/header'
import { renderPlanView } from './panel/plan-view'
import { renderSessionsView } from './panel/sessions-view'
import { renderLegendView } from './panel/legend-view'
import { ReaderButton } from './panel/reader-button'
import { sessionsSummary } from './panel/sessions-data'
import { registerStatusWriter } from './panel/status-writer'
import { registerTestRecorder } from './panel/checks'
import { registerActivity } from './panel/activity'
import { readFolds } from './panel/folds'
import { offerTools, registerTools } from './panel/tools'

const PANE = 'blueprint'
const REFRESH_MS = 5000

const view = atom({ plugin: 'blueprint', key: 'view' } as const, 'piano' as PanelView, { shape: 'view-1' })
const tick = atom({ plugin: 'blueprint', key: 'tick' } as const, 0, { shape: 'tick-1' })
const waiting = atom({ plugin: 'blueprint', key: 'waiting' } as const, false, { shape: 'waiting-1' })

// Module memory, rebuilt by refresh() after a reload.
let main: string | null = null
let lang: Lang = 'en'
let lastPlan: PlanModel | null = null
/** What the panel cannot read now: the line under the header. */
let trouble = ''
let summary: SessionsSummary = { kids: 0, blocked: [] }
// What each surface shows now: its width, and the drawing as text (noted, below).
type Drawn = { columns: number; text: string }
const drawn = new Map<string, Drawn>()

const reasonOf = (e: unknown) => String((e as any)?.message ?? e).split('\n')[0]!.slice(0, 160)
const norm = (p: string) => p.replace(/\\/g, '/').replace(/\/+$/, '')

// The app starts spare sessions in ~/.claude/spares/… and moves them to the real folder later:
// where the session works is asked again on every refresh, never taken from session.start alone.
let cwdSeen = ''
let isChild = false
async function locate($: any): Promise<boolean> {
  const cwd = norm(await $.session.cwd())
  if (cwd === cwdSeen) return false
  cwdSeen = cwd
  const repo = await findRepo($, cwd)
  isChild = !!repo?.worktree // a child session: only the status writer works there
  main = isChild ? null : repo?.main ?? cwd
  lastPlan = null
  return true
}

async function refresh($: any, options: any): Promise<void> {
  const moved = await locate($).catch(() => false)
  await offerTools($, cwdSeen).catch(() => undefined) // a child session has them too: it ticks its part
  if (!main) return
  await readAgain($, main)
  if (moved && lastPlan && options?.autoOpen !== false) openTries = 24
  await updateStatus($)
  await notifyIfYourTurn($, options)
  await tryAutoOpen($)
  if (await drawingChanged($, options)) void update($, tick, n => (n + 1) % 1_000_000)
}

/** The plan as the files say it now; while they cannot be read, the last good one stays, and a line says why. */
async function readAgain($: any, dir: string): Promise<void> {
  try {
    const project = await loadProject($, dir)
    const broken = project?.broken ?? []
    trouble = broken.length > 0 ? tr(lang, 'filesUnreadable', { files: broken.join(', ') }) : ''
    // the plan first (the summary needs the current stage's parts), then the plan again with the summary
    summary = await sessionsSummary($, dir, planOf(project)).catch(() => summary)
    const plan = planOf(project, summary)
    if (plan || broken.length === 0) lastPlan = plan
  } catch (e) {
    trouble = tr(lang, 'dataUnreadable', { why: reasonOf(e) })
  }
}

/**
 * Whether the pane, drawn now, would differ from what is on screen. The desktop replaces the whole
 * drawing at every redraw, even with an equal one: without this the panel flickers and loses its
 * place every five seconds while the user reads it.
 */
async function drawingChanged($: any, options: any): Promise<boolean> {
  let changed = drawn.size === 0 // just loaded: what is on screen, if anything, is from before
  for (const [surface, d] of drawn) {
    const notes: string[] = []
    await drawPane($, surface, noted(notes), d.columns, options).catch(() => notes.push('failed'))
    if (notes.join('\n') !== d.text) changed = true
  }
  return changed
}

// The window may not be attached yet when the session starts: the first open can fail with
// «no surface». Retry on each refresh (every 5 s) for about two minutes, until it is placed once.
let openTries = 0
async function tryAutoOpen($: any): Promise<void> {
  if (openTries <= 0) return
  openTries--
  const opened = await $.ui.open({ id: PANE, title: 'Blueprint' }).catch(() => null)
  if (opened?.isPlaced !== false && opened !== null) openTries = 0
}

async function updateStatus($: any): Promise<void> {
  const plan = lastPlan
  if (!plan) return void (await $.ui.status(undefined))
  const current = plan.stages[plan.currentIndex]
  const n = plan.currentIndex + 1
  await $.ui.status(current?.yourTurn
    ? tr(lang, 'statusYourTurn', { n })
    : tr(lang, 'statusLine', { n, m: plan.stages.length }))
}

async function notifyIfYourTurn($: any, options: any): Promise<void> {
  const current = lastPlan?.stages[lastPlan.currentIndex]
  const now = !!current?.yourTurn
  const before = await read($, waiting)
  if (now === before) return
  await update($, waiting, () => now)
  if (now && options?.notifyWhenWaiting === true && current) {
    await $.tool.call({ tool: 'PushNotification', message: tr(lang, 'pushYourTurn', { stage: current.name }), status: 'proactive' })
      .catch(() => undefined)
  }
}

function wantedView(args: string): PanelView | null {
  const a = args.trim().toLowerCase()
  if (a === 'sessioni' || a === 'sessions') return 'sessioni'
  if (a === 'piano' || a === 'plan') return 'piano'
  if (a === 'legenda' || a === 'legend') return 'legenda'
  return null
}

/**
 * An Svg inside a Box that keeps its room. At every redraw the desktop moves the images from the old
 * drawing to the new one: for an instant the old one is without them, and if their room went too the
 * view would be pushed up, again and again while the user scrolls. A Box is measured in cells: a row
 * is 20 px, a column about 7.5. A wide bar keeps its height only, so it can shrink with the pane.
 */
function roomFor(el: any, props: any): any {
  const { width, height } = props
  const wide = width > 100
  return el.Box({ height: height / 20, ...(wide ? {} : { width: width / 7.5, flexShrink: 0 }), children: el.Svg(props) })
}

/**
 * The elements a drawing uses, each noting its own props and text (handlers left out, nested elements
 * note themselves). Without `el` nothing is built: a Button built outside a drawing would leave its
 * handler in memory at every refresh.
 */
function noted(notes: string[], el?: any): any {
  const own = (key: string, value: any) => key === 'children' ? [value].flat(9).filter(c => typeof c !== 'object') : value
  const tag = (name: string) => (props: any) => {
    notes.push(`${name} ${JSON.stringify(props, own)}`)
    // a stand-in, not null: the views leave out what is empty, and would note another drawing
    return !el ? {} : name === 'Svg' ? roomFor(el, props) : el[name](props)
  }
  return Object.fromEntries(['Box', 'Text', 'Svg', 'Button', 'Input', 'Link'].map(name => [name, tag(name)]))
}

/** The open view; one that cannot be drawn says why, and the tabs stay: another view may work. */
async function openView($: any, ctx: ViewCtx, plan: PlanModel, which: PanelView): Promise<any> {
  try {
    return which === 'sessioni' ? await renderSessionsView($, ctx, plan) : which === 'legenda' ? renderLegendView(ctx) : await renderPlanView($, ctx, plan)
  } catch (e) {
    return <ctx.el.Text wrap="wrap" color={C.amber}>{tr(lang, 'viewFailed', { why: reasonOf(e) })}</ctx.el.Text>
  }
}

/** The whole pane: header, tabs and the open view. */
async function drawPane($: any, surface: string, el: any, columns: number, options: any): Promise<any> {
  const { Box, Text, Button } = el
  const current = await read($, view)
  if (!main || !lastPlan) {
    return (
      <Box flexDirection="column" gap={1}>
        <Text dimColor>{tr(lang, 'noPlan')}</Text>
        {trouble ? <Text wrap="wrap" color={C.amber}>{trouble}</Text> : null}
      </Box>
    )
  }
  const ctx: ViewCtx = {
    el, lang, main, surface, columns, data: lastPlan.data, folds: await readFolds($),
    refresh: () => refresh($, options),
    options: { notifyWhenWaiting: options?.notifyWhenWaiting === true },
  }
  const choose = (v: PanelView) => () => void update($, view, () => v)
  return (
    <Box flexDirection="column" gap={1}>
      {Header(ctx, lastPlan)}
      {trouble ? <Text wrap="wrap" color={C.amber}>{trouble}</Text> : null}
      {/* a navigation bar: one frame holds both tabs, the open one is the filled button, the other is dim text */}
      <Box flexDirection="row" gap={1} borderStyle="round" borderColor={C.line} paddingX={1}>
        <Button key="tab:piano" hotkey="p" variant={current === 'piano' ? 'primary' : 'secondary'} dimColor={current !== 'piano'} onPress={choose('piano')}>{tr(lang, 'piano')}</Button>
        <Button key="tab:sessioni" hotkey="s" variant={current === 'sessioni' ? 'primary' : 'secondary'} dimColor={current !== 'sessioni'} onPress={choose('sessioni')}>{tr(lang, 'sessioni')}</Button>
        <Button key="tab:legenda" hotkey="l" variant={current === 'legenda' ? 'primary' : 'secondary'} dimColor={current !== 'legenda'} onPress={choose('legenda')}>{tr(lang, 'legenda')}</Button>
      </Box>
      {ReaderButton($, ctx)}
      {await openView($, ctx, lastPlan, current)}
    </Box>
  )
}

export const register: Register = (on, options) => {
  registerStatusWriter(on)
  registerTestRecorder(on)
  registerActivity(on)
  registerTools(on)

  on('session.start', async ($, e, next) => {
    const result = await next(e)
    lang = langFrom(await $.settings.read({ key: 'language' }).catch(() => undefined))
    await $.command.register({
      name: 'blueprint-panel', description: tr(lang, 'cmdDescription'), argumentHint: 'piano | sessioni | legenda', immediate: true,
    })
    await refresh($, options) // finds where the session works, reads the plan, opens the pane if wanted
    $.clock.every(REFRESH_MS, () => void refresh($, options))
    return result
  })

  on('command.run', { command: 'blueprint-panel' }, async ($, e) => {
    const want = wantedView(e.args ?? '')
    const isUp = (await $.ui.panes()).some(p => p.id === PANE)
    if (isUp && !want) {
      await $.ui.close({ id: PANE })
      return { text: tr(lang, 'closed') }
    }
    if (want) await update($, view, () => want)
    if (!isUp) await $.ui.open({ id: PANE, title: 'Blueprint' })
    return { text: tr(lang, 'opened') }
  })

  on('ui.render', { component: 'Pane', requestId: PANE }, async ($, e) => {
    await read($, tick) // redraw when a refresh found something new
    const surface = String(e.surface)
    const columns = Number((e as any).props?.bodyColumns ?? 48)
    const notes: string[] = []
    const tree = await drawPane($, surface, noted(notes, $.ui.resolve(e)), columns, options)
    drawn.set(surface, { columns, text: notes.join('\n') })
    return tree
  })
}
