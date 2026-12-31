/*
 * Vista Piano. At the top the stage being worked on (with none, the next one), open in its frame: blue
 * while Claude works, amber when it is the user's turn. Under it every stage of the plan in order, one
 * row each — a press opens it. An open stage has its type, the line of its phases with ◀ ▶ to look at
 * each, what that phase says (PhaseContent), its decisions and its notes. The phases themselves are in
 * build-view, test-view, review-view, work-view (quick task, delivery) and discussion-view.
 * Surfaces without Svg (the terminal) get text bars and text pills. Which stages are open is in
 * folds.tsx; which phase each shows is in the `phaseLens` atom.
 */
import { atom, read, update } from 'claude-code'
import type { PlanModel, StageModel, ViewCtx } from './types'
import { C, GLYPH, barSvg, barText, pillSvg, railSvg, sized } from './marks'
import { many, shortDate, tr } from './text'
import { addNote, changeNote, readNotes, type Note } from './notes'
import { stageDecisions } from './stage-decisions'
import { flip, isOpen, redraw } from './folds'
import { Dim, Heading, Section, cut, hasSvg, lettersIn } from './pieces'
import { BuildPhase, FirstUsePhase, PlanPhase, PublishPhase } from './build-view'
import { TestResults } from './test-view'
import { ReviewResults } from './review-view'
import { Ahead, DeliveryPhase, QuickTaskPhase } from './work-view'
import { DiscussionPhase } from './discussion-view'
import { readEditing } from './decision-edit'
import { DecisionList, DecisionsAside } from './decisions-view'
import { Signals } from './signals'

/** The index of the phase in progress, -1 when none is. */
const liveIndex = (stage: StageModel) => stage.phases.findIndex(p => p.state === 'running' || p.state === 'stopped')

async function OwnPhase($: any, ctx: ViewCtx, stage: StageModel, id: string, isNow: boolean) {
  if (stage.type === 'discussion') return await DiscussionPhase($, ctx, stage, id, isNow)
  if (stage.type === 'quick_task') return QuickTaskPhase($, ctx, stage, id, isNow)
  if (stage.type === 'delivery') return DeliveryPhase($, ctx, stage, id, isNow)
  if (id === 'plan') return PlanPhase($, ctx, stage, isNow)
  if (id === 'build') return await BuildPhase($, ctx, stage, isNow)
  if (id === 'test') return await TestResults($, ctx, stage, isNow)
  if (id === 'review') return await ReviewResults($, ctx, stage, isNow)
  if (id === 'first_use') return FirstUsePhase(ctx, stage, isNow)
  return await PublishPhase($, ctx, stage, isNow)
}

/** What the phase looked at says; a stage nobody opened yet says what it is about. */
async function PhaseContent($: any, ctx: ViewCtx, stage: StageModel, at: number, isChosen: boolean) {
  const phase = stage.phases[at]
  const id = phase?.id
  const why = phase?.state === 'skipped' ? (stage.more.skipped ?? []).find(s => s.id === id)?.reason : ''
  const isWaiting = stage.status === 'todo' || stage.status === 'postponed'
  // a type with no known loop has no phases
  const own = !id || (isWaiting && !isChosen) ? Ahead(ctx, stage) : why ? Dim(ctx, tr(ctx.lang, 'skippedWhy', { why })) : await OwnPhase($, ctx, stage, id, stage.status === 'in_progress' && at === liveIndex(stage))
  const groups = stageDecisions(ctx.data, stage)
  const editing = await readEditing($)
  if (stage.type !== 'discussion') return [own, DecisionsAside($, ctx, stage, groups, editing)]
  if (id !== 'decision' && id !== 'recap') return own
  return [own, groups.length > 0 ? DecisionList($, ctx, stage, groups, editing) : stage.status === 'done' ? null : Section(ctx, tr(ctx.lang, 'decisions'), '', [Dim(ctx, tr(ctx.lang, 'decisionsNone'))])]
}

/** Svg and Text take no `key`: the key goes on a Box around them, which tests and presses find. */
const Keyed = (ctx: ViewCtx, key: string, child: unknown) => <ctx.el.Box key={key}>{child}</ctx.el.Box>

type Pill = { key: string; label: string; tone: 'amber' | 'teal' | 'muted' }

/** «tocca a te» only on a closed stage: an open one says it with its phase and its box. */
function pillList(ctx: ViewCtx, stage: StageModel, open: boolean): Pill[] {
  const pills: Pill[] = []
  if (stage.yourTurn && !open) pills.push({ key: `pill:turn:${stage.id}`, label: tr(ctx.lang, 'yourTurn'), tone: 'amber' })
  if (stage.kids > 0) pills.push({ key: `pill:kids:${stage.id}`, label: many(ctx.lang, 'kids', stage.kids), tone: 'teal' })
  if (stage.deadline) pills.push({ key: `pill:due:${stage.id}`, label: tr(ctx.lang, 'due', { d: shortDate(ctx.lang, stage.deadline) }), tone: 'muted' })
  return pills
}

/** Columns the pills take on a row: each label plus its brackets and the gap. */
const pillColumns = (pills: Pill[]) => pills.reduce((n, p) => n + p.label.length + 3, 0)

function Pills(ctx: ViewCtx, pills: Pill[]) {
  const { Box, Text, Svg } = ctx.el
  if (pills.length === 0) return null
  const color = { amber: C.amber, teal: C.teal, muted: C.muted }
  return (
    <Box flexDirection="row" gap={1}>
      {pills.map(p => Keyed(ctx, p.key, hasSvg(ctx)
        ? <Svg {...sized(pillSvg(p.label, p.tone))} alt={p.label} />
        : <Text color={color[p.tone]}>{`[${p.label}]`}</Text>))}
    </Box>
  )
}

/**
 * What the bar of a closed stage means, in words beside it: «implementazione · fase 3 di 6:
 * costruzione», «consegna · da fare»; a finished stage only its type (its tick says the rest).
 */
function caption(ctx: ViewCtx, stage: StageModel): string {
  const type = tr(ctx.lang, `type_${stage.type}`)
  const live = liveIndex(stage)
  const topic = stage.topics.find(t => t.current)
  if (stage.type === 'discussion' && topic) {
    // a discussion goes topic by topic: say which one, and its phase
    return `${type} · ${tr(ctx.lang, 'topicOf', { n: stage.topics.indexOf(topic) + 1, m: stage.topics.length, phase: tr(ctx.lang, `ph_${topic.phase}`) })}`
  }
  if (live >= 0) return `${type} · ${tr(ctx.lang, 'phaseOf', { n: live + 1, m: stage.phases.length, phase: tr(ctx.lang, `ph_${stage.phases[live]!.id}`) })}`
  if (stage.status === 'done') return type
  return `${type} · ${tr(ctx.lang, stage.status === 'postponed' ? 'stageParked' : stage.status === 'in_progress' ? 'stageRunning' : 'stageTodo')}`
}

/** The closed stage's second line: its phase bar (a text bar on the terminal) and the caption. */
function Bar(ctx: ViewCtx, stage: StageModel) {
  const { Box, Text, Svg } = ctx.el
  const done = stage.status === 'done'
  const segments = stage.phases.map(p => p.state)
  const alt = `${barText(segments)}${done ? ` ${GLYPH.done}` : ''}`
  return (
    <Box flexDirection="row" gap={1} alignItems="center">
      {Keyed(ctx, `bar:${stage.id}`, hasSvg(ctx) ? <Svg {...sized(barSvg(segments, 96, done))} alt={alt} /> : <Text dimColor>{alt}</Text>)}
      <Text dimColor wrap="truncate">{caption(ctx, stage)}</Text>
    </Box>
  )
}

/** The stage's number and name, pressed to open or close it; a finished stage's is dimmed. Its bar says the state. */
function Title($: any, ctx: ViewCtx, stage: StageModel, open: boolean) {
  const { Box, Button, Text } = ctx.el
  const pills = open ? [] : pillList(ctx, stage, open)
  const label = `${stage.number}. ${stage.name}`
  const shown = open ? label : cut(label, lettersIn(ctx, ctx.columns - 8 - pillColumns(pills))) // 4 for the frame and its padding
  return (
    <Box flexDirection="row" justifyContent="space-between" gap={1}>
      <Button key={`stage:${stage.id}`} plain onPress={flip($, `stage:${stage.id}`, open)}><Text bold wrap="wrap" color={stage.status === 'done' && !open ? C.muted : C.ink}>{shown}</Text></Button>
      {Pills(ctx, pills)}
    </Box>
  )
}

/**
 * Which phase the user looks at, per stage: only the panel's view, never the plan. `live` is the
 * stage's running phase when the choice was made: once the stage moves on, the choice lapses.
 */
type Lens = Record<string, { at: number; live: number }>
const lens = atom({ plugin: 'blueprint', key: 'phaseLens' } as const, {} as Lens, { shape: 'phase-lens-1' })

/**
 * The phase looked at: the user's choice while it holds, else the running one; a finished stage opens
 * on the last phase it did, a stage to do on its first.
 */
function lookedAt(stage: StageModel, chosen: Lens): { at: number; isChosen: boolean } {
  const live = liveIndex(stage)
  const pick = chosen[stage.id]
  if (pick && pick.live === live) return { at: Math.min(Math.max(pick.at, 0), stage.phases.length - 1), isChosen: true }
  const last = stage.phases.map(p => p.state).lastIndexOf('done')
  return { at: Math.max(live >= 0 ? live : last, 0), isChosen: false }
}

/** The stage's phases as a rail of marks (text on the terminal), then ◀ phase · state ▶: the arrows only move the view. */
function Phases($: any, ctx: ViewCtx, stage: StageModel, at: number) {
  const { Box, Text, Svg, Button } = ctx.el
  const seen = stage.phases[at]
  if (!seen) return null
  const label = `${tr(ctx.lang, `ph_${seen.id}`)} · ${tr(ctx.lang, `ps_${seen.state}`)}`
  const color = seen.state === 'stopped' ? C.amber : seen.state === 'running' ? C.accent : C.ink
  const move = (by: number) => () => void update($, lens, m => ({ ...m, [stage.id]: { at: Math.min(Math.max(at + by, 0), stage.phases.length - 1), live: liveIndex(stage) } }))
  return (
    <Box flexDirection="column">
      {hasSvg(ctx)
        ? Keyed(ctx, `rail:${stage.id}`, <Svg {...sized(railSvg(stage.phases, 300, at))} alt={label} />)
        : <Text dimColor>{stage.phases.map((p, i) => (i === at ? `[${GLYPH[p.state]}]` : GLYPH[p.state])).join(' ')}</Text>}
      <Box flexDirection="row" gap={2}>
        <Button key={`phase-prev:${stage.id}`} plain dimColor={at === 0} onPress={move(-1)}>◀</Button>
        <Text bold color={color}>{label}</Text>
        <Button key={`phase-next:${stage.id}`} plain dimColor={at === stage.phases.length - 1} onPress={move(1)}>▶</Button>
      </Box>
    </Box>
  )
}

/** The note being edited, `<stage id>:<index in notes.json>`, or none: only one field at a time. */
const editing = atom({ plugin: 'blueprint', key: 'noteEdit' } as const, null as string | null, { shape: 'note-edit-1' })

/**
 * The stage's notes, each with ✎ (it becomes a field holding its text; Enter saves) and ✕ (deleted
 * at once). `i` is the note's place in notes.json; the shown text guards against a file changed meanwhile.
 */
async function NoteLines($: any, ctx: ViewCtx, stage: StageModel, notes: Note[]) {
  const { Box, Text, Button, Input } = ctx.el
  const open = await read($, editing)
  const change = async (i: number, shown: string, text: string | null) => {
    const result = await changeNote($, ctx.main, i, { stage: stage.id, text: shown }, text).catch(() => null)
    void update($, editing, () => null)
    redraw($)
    if (result === 'same') return
    await $.ui.toast(tr(ctx.lang, result === null ? 'noteNotSaved' : result === 'changed' ? 'noteChanged' : text === null ? 'noteDeleted' : 'noteEdited'))
  }
  return notes.flatMap((n, i) => {
    if (n?.stage !== stage.id || typeof n.text !== 'string') return [] // the place in the file counts them all
    const id = `${stage.id}:${i}`
    if (open === id) return [<Input key={`note-text:${id}`} value={n.text} autoFocus onSubmit={(value: string) => change(i, n.text, value)} />]
    return [
      <Box flexDirection="row" justifyContent="space-between" gap={1}>
        <Text wrap="wrap">{`• ${n.text}`}</Text>
        <Box flexDirection="row" gap={1}>
          <Button key={`note-edit:${id}`} plain dimColor onPress={() => void update($, editing, () => id)}>✎</Button>
          <Button key={`note-del:${id}`} plain dimColor onPress={() => change(i, n.text, null)}>✕</Button>
        </Box>
      </Box>,
    ]
  })
}

async function Notes($: any, ctx: ViewCtx, stage: StageModel, notes: Note[]) {
  const { Box, Text, Input } = ctx.el
  const submit = async (value: string) => {
    const saved = await addNote($, ctx.main, stage.id, value).catch(() => null)
    if (saved === null) return void (await $.ui.toast(tr(ctx.lang, 'noteNotSaved')))
    if (!saved) return
    await $.ui.toast(tr(ctx.lang, 'noteSaved'))
    redraw($)
  }
  return (
    <Box flexDirection="column">
      <Text bold color={C.ink}>{tr(ctx.lang, 'notes')}</Text>
      {await NoteLines($, ctx, stage, notes)}
      <Input key={`note:${stage.id}`} placeholder={tr(ctx.lang, 'addNote')} onSubmit={submit} />
    </Box>
  )
}

/** One stage: its title, then its bar or — open — everything it says, inside a frame. A running one is always framed. */
async function Stage($: any, ctx: ViewCtx, stage: StageModel, notes: Note[], isTop: boolean, isCurrent: boolean) {
  const { Box, Text } = ctx.el
  const open = isOpen(ctx, `stage:${stage.id}`, isCurrent)
  const title = Title($, ctx, stage, open)
  if (!open && !isTop) return <Box flexDirection="column" paddingX={1}>{title}{Bar(ctx, stage)}</Box>
  const { at, isChosen } = lookedAt(stage, await read($, lens))
  const frame = !isTop || stage.status !== 'in_progress' ? C.line : stage.yourTurn ? C.amber : C.accent
  return (
    <Box flexDirection="column" borderStyle="round" borderColor={frame} paddingX={1}>
      {title}
      {!open ? Bar(ctx, stage) : (
        <Box flexDirection="column" gap={1}>
          <Text dimColor>{tr(ctx.lang, `type_${stage.type}`)}</Text>
          {Pills(ctx, pillList(ctx, stage, open))}
          {Phases($, ctx, stage, at)}
          {await PhaseContent($, ctx, stage, at, isChosen)}
          {await Notes($, ctx, stage, notes)}
        </Box>
      )}
    </Box>
  )
}

export async function renderPlanView($: any, ctx: ViewCtx, plan: PlanModel) {
  const { Box } = ctx.el
  const notes = await readNotes($, ctx.main)
  // a signal opens its stage on the phase that shows it
  const openAt = (stageId: string, phase: string) => {
    const stage = plan.stages.find(s => s.id === stageId)
    const at = stage ? stage.phases.findIndex(p => p.id === phase) : -1
    if (!stage) return
    flip($, `stage:${stageId}`, false)()
    if (at >= 0) void update($, lens, m => ({ ...m, [stageId]: { at, live: liveIndex(stage) } }))
  }
  const running = plan.stages.filter(s => s.status === 'in_progress')
  const current = plan.stages[plan.currentIndex]
  // a plan done to the end has no stage of its own at the top: the list says it all
  const top = running.length > 0 ? running : current && current.status !== 'done' ? [current] : []
  const rest = plan.stages.filter(s => !top.includes(s))
  return (
    <Box flexDirection="column" gap={1}>
      {await Signals($, ctx, plan, openAt)}
      {await Promise.all(top.map(s => Stage($, ctx, s, notes, true, s === current)))}
      {rest.length > 0 && Heading(ctx, tr(ctx.lang, top.length > 0 ? 'otherStages' : 'allStages'), tr(ctx.lang, 'stagesDone', { n: plan.stages.filter(s => s.status === 'done').length, m: plan.stages.length }))}
      {await Promise.all(rest.map(s => Stage($, ctx, s, notes, false, false)))}
    </Box>
  )
}
