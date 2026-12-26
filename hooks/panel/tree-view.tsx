/*
 * The work tree of a build plan (decisions «Albero del lavoro»): session → letter → task → step, each
 * with its name (A, A1, A1.1), its short title and, only on the path being worked on, its plain
 * words; in the plan phase every letter shows its words, so the plan can be read here. One letter is
 * open at first — the one in progress, or the first of a plan still to approve — with the task in
 * progress; the finished ones are one line. The state of the step in progress climbs back up: its
 * task, letter and session are blue while the session works, amber when it waits for the user.
 * The terminal gets the same tree with text marks and no guides. Data: plan-steps.ts.
 */
import type { PhaseState, StageModel, ViewCtx } from './types'
import { C, GLYPH, beadsSvg, stepLineSvg } from './marks'
import { arrow, flip, isOpen } from './folds'
import { Row, cut, hasSvg, lettersIn, plain } from './pieces'
import { many, tr } from './text'
import { doneIn, isLive, labelOf, nodeState, sessionsOf, type StepSection, type TaskNode, type TreeStep } from './plan-steps'

const inkOf = (state: PhaseState, asPlan: boolean) => (asPlan || isLive(state) ? C.ink : C.muted)

/** About two lines of plain words: cut at a word, ending with «…» (14 columns are the deepest indent). */
export function twoLines(text: string, columns: number, lines = 2): string {
  const room = Math.max(columns - 14, 20) * lines
  if (text.length <= room) return text
  const head = text.slice(0, room - 1)
  const space = head.lastIndexOf(' ')
  return `${(space > room / 2 ? head.slice(0, space) : head).replace(/[\s,;:.]+$/, '')}…`
}

/** The children of a row, one level in, with a thin guide under the parent's mark (none on the terminal). */
function Level(ctx: ViewCtx, children: unknown) {
  const { Box, Svg } = ctx.el
  return (
    <Box flexDirection="column" width="100%" paddingLeft={3}>
      {hasSvg(ctx) && (
        <Box position="absolute" top={0} bottom={0} left={0} overflow="hidden">
          <Svg source={stepLineSvg(C.line)} alt="│" width={18} height={4000} />
        </Box>
      )}
      {children}
    </Box>
  )
}

function Toggle($: any, ctx: ViewCtx, key: string, open: boolean, text = '') {
  return <ctx.el.Button key={`tree:${key}`} plain dimColor onPress={flip($, key, open)}>{[arrow(open), text].filter(Boolean).join(' ')}</ctx.el.Button>
}

const wordsOf = (ctx: ViewCtx, node: { expl?: string }, state: PhaseState) => (isLive(state) ? twoLines(plain(node.expl), lettersIn(ctx, ctx.columns)) : '')

const StepRow = (ctx: ViewCtx, s: TreeStep, asPlan: boolean) =>
  Row(ctx, s.state, labelOf(s), wordsOf(ctx, s, s.state), { bold: isLive(s.state), color: inkOf(s.state, asPlan) })

function TaskRows($: any, ctx: ViewCtx, stage: StageModel, task: TaskNode, asPlan: boolean, byDefault: boolean) {
  const state = nodeState(task.steps.map(s => s.state))
  const key = `${stage.id}:${task.id ?? task.title}`
  const open = isOpen(ctx, key, byDefault || isLive(state))
  const button = task.steps.length > 0 ? Toggle($, ctx, key, open, String(task.steps.length)) : null
  return (
    <ctx.el.Box flexDirection="column" width="100%">
      {Row(ctx, state, labelOf(task), wordsOf(ctx, task, state), { bold: isLive(state), color: inkOf(state, asPlan), right: button })}
      {open && task.steps.length > 0 && Level(ctx, task.steps.map(s => StepRow(ctx, s, asPlan)))}
    </ctx.el.Box>
  )
}

/** One bead per task, then the button that opens the letter; a plan with letters only has neither. */
function Beads($: any, ctx: ViewCtx, key: string, letter: StepSection, open: boolean) {
  const { Box, Text, Svg } = ctx.el
  if (letter.tasks.length === 0) return null
  const states = letter.tasks.map(t => nodeState(t.steps.map(s => s.state)))
  const glyphs = states.map(s => GLYPH[s]).join('')
  return (
    <Box flexDirection="row" gap={1} alignItems="center">
      {hasSvg(ctx) ? <Box key={`beads:${key}`}><Svg source={beadsSvg(states)} alt={glyphs} width={states.length * 12} height={12} /></Box> : <Text dimColor>{glyphs}</Text>}
      {Toggle($, ctx, key, open)}
    </Box>
  )
}

function LetterRows($: any, ctx: ViewCtx, stage: StageModel, letter: StepSection, asPlan: boolean, isFirst: boolean) {
  const state = nodeState(letter.steps.map(s => s.state))
  const key = `${stage.id}:${letter.id ?? letter.title}`
  const open = isOpen(ctx, key, asPlan ? isFirst : isLive(state))
  const words = asPlan ? letter.expl : wordsOf(ctx, letter, state)
  return (
    <ctx.el.Box flexDirection="column" width="100%">
      {Row(ctx, state, labelOf(letter), words, { bold: asPlan || isLive(state), color: inkOf(state, asPlan), right: Beads($, ctx, key, letter, open) })}
      {open && letter.tasks.length > 0 && Level(ctx, letter.tasks.map((t, i) => TaskRows($, ctx, stage, t, asPlan, asPlan && i === 0)))}
    </ctx.el.Box>
  )
}

/** Every session with how far it is, its letters inside; `doing` is what each says on its right. */
export function WorkTree($: any, ctx: ViewCtx, stage: StageModel, sections: StepSection[], asPlan: boolean, doing: (name: string) => string = () => '') {
  const { Box, Text } = ctx.el
  return (
    <Box key={`tree:${stage.id}`} flexDirection="column" width="100%">
      {sessionsOf(sections).map(s => {
        const state = nodeState(s.steps.map(st => st.state))
        const name = s.name || tr(ctx.lang, s.role === 'single' ? 'mainSession' : 'motherSession')
        const far = s.steps.length === 0 ? '' : asPlan ? many(ctx.lang, 'step', s.steps.length) : tr(ctx.lang, 'ofAll', { n: doneIn(s.steps), m: s.steps.length })
        const says = doing(s.name)
        return (
          <Box flexDirection="column" width="100%">
            {Row(ctx, state, [cut(name, 60), far].filter(Boolean).join(' · '), '', { bold: true, color: s.role === 'child' ? C.teal : C.muted, right: says ? <Text color={C.muted}>{says}</Text> : null })}
            {Level(ctx, s.letters.map((l, i) => LetterRows($, ctx, stage, l, asPlan, i === 0)))}
          </Box>
        )
      })}
    </Box>
  )
}
