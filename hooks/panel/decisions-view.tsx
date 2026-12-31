/*
 * The decisions of an open stage. In a discussion, first what they are about — an area, an element, a
 * contract — numbered, each with the titles of its decisions (the important ones in bold), then the
 * list in the same order: title, one sentence, «importante», the number of its place. In the
 * other stages, where they are a side effect of the work, the important ones first and the others in
 * a closed row. All shut at first; a press on a title opens it: two or three sentences more, who
 * decided and when, whether it is hard to change, where it changed, «Modifica» (decision-edit.tsx) and
 * «Apri nella pagina». The
 * words are the decision's own title and sentence or — written before they existed — its choice and
 * the first sentence of its why. Data: stage-decisions.ts.
 */
import type { StageModel, ViewCtx } from './types'
import type { Decision, DecisionGroup } from './stage-decisions'
import { C } from './marks'
import { arrow, flip, isOpen } from './folds'
import { Fold, Line, Section, lettersIn, plain, split } from './pieces'
import { shortDate, tr } from './text'
import { DecisionForm, openEdit, type Editing } from './decision-edit'
import { openReader } from './reader-button'
import { twoLines } from './tree-view'

/** Columns beside a decision's title: the place's number and the arrow, and «importante». */
const BESIDE = 8, LABEL = 12

/** Under a title's first letter; the terminal has whole columns only. */
const indent = (ctx: ViewCtx) => (ctx.surface === 'terminal' ? 1 : 0.75)

type Words = { title: string; sentence: string; more: string }

function saidOf(d: Decision): Words {
  if (d.title) return { title: plain(d.title), sentence: plain(d.short ?? d.choice), more: plain(d.more ?? d.why) }
  const [sentence, more] = split(plain(d.short ?? d.why))
  return { title: plain(d.choice ?? d.question ?? d.id), sentence, more }
}

/** The title is cut to one line: a long one (an old choice) is told whole when the decision is open. */
function lineOf(ctx: ViewCtx, d: Decision): Words {
  const said = saidOf(d)
  const room = Math.max(lettersIn(ctx, ctx.columns - BESIDE - (d.important ? LABEL : 0)), 16)
  if (said.title.length <= room) return said
  return { ...said, title: `${said.title.slice(0, room - 1).trimEnd()}…`, more: [`${said.title}.`, said.more].filter(Boolean).join(' ') }
}

function PlaceNumber(ctx: ViewCtx, n: number) {
  const { Box, Text } = ctx.el
  return <Box backgroundColor={C.line} paddingX={1} flexShrink={0}><Text>{String(n)}</Text></Box>
}

const PAGE = { behaviour: 'decisions/behaviour', architecture: 'architecture', contract: 'contracts' }
const placeAt = (g: DecisionGroup) => (g.kind && g.about ? `${PAGE[g.kind]}/${g.about}` : 'decisions')

/** «1 Pannello  funzionamento», and under it the titles of its decisions. */
function Place($: any, ctx: ViewCtx, stage: StageModel, g: DecisionGroup, n: number) {
  const { Box, Text, Button } = ctx.el
  const name = g.name || tr(ctx.lang, 'decisions')
  return (
    <Box flexDirection="row" gap={1} alignItems="flex-start">
      {PlaceNumber(ctx, n)}
      <Box flexDirection="column" flexShrink={1}>
        <Box flexDirection="row" gap={1} flexWrap="wrap">
          <Button key={`decplace:${stage.id}:${n - 1}`} plain onPress={() => openReader($, ctx, placeAt(g))}><Text bold color={C.ink}>{plain(name)}</Text></Button>
          {g.kind && <Text dimColor>{tr(ctx.lang, `kind_${g.kind}`)}</Text>}
        </Box>
        <Box flexDirection="row" flexWrap="wrap" paddingLeft={indent(ctx)}>
          {g.items.map((d, i) => <Text bold={Boolean(d.important)} dimColor={!d.important} strikethrough={Boolean(d.retired)}>{lineOf(ctx, d).title + (i < g.items.length - 1 ? ' ·\u00a0' : '')}</Text>)}
        </Box>
      </Box>
    </Box>
  )
}

/** «Decisa da te il 16 nov · difficile da cambiare», and where it changed. */
function factsOf(ctx: ViewCtx, d: Decision): string[] {
  const say = (key: string, vars = {}) => tr(ctx.lang, key, vars)
  // «decisa da te» only when the data say so: a decision found in code is nobody's
  const when = d.date ? say(d.by === 'claude' ? 'decByClaudeOn' : d.by === 'user' ? 'decByYouOn' : 'decOn', { d: shortDate(ctx.lang, d.date) }) : ''
  const moved = d.changedIn ? say('decChangedIn', { s: d.changedIn }) : d.from ? say('decFrom', { s: d.from }) : ''
  return [[when, d.hard ? say('decHard') : ''], [moved, moved && d.before ? say('decBefore', { c: plain(d.before) }) : '']].map(l => l.filter(Boolean).join(' · ')).filter(Boolean)
}

function Item($: any, ctx: ViewCtx, stage: StageModel, d: Decision, now: Editing | null, n?: number) {
  const { Box, Text, Button } = ctx.el
  const { title, sentence, more } = lineOf(ctx, d)
  const key = `dec:${stage.id}:${d.id}`
  const open = isOpen(ctx, key)
  const isWriting = open && now?.key === key
  return (
    <Box flexDirection="column">
      <Box flexDirection="row" justifyContent="space-between" gap={1}>
        <Button key={key} plain onPress={flip($, key, open)}><Text bold color={d.retired ? C.muted : C.ink} strikethrough={Boolean(d.retired)}>{`${title}  ${arrow(open)}`}</Text></Button>
        <Box flexDirection="row" gap={1} flexShrink={0}>
          {d.important && <Box backgroundColor={C.accentSoft} paddingX={1}><Text color={C.accent}>{tr(ctx.lang, 'decImportant')}</Text></Box>}
          {n === undefined ? null : PlaceNumber(ctx, n)}
        </Box>
      </Box>
      {isWriting ? DecisionForm($, ctx, now!) : <Box flexDirection="column" paddingLeft={indent(ctx)}>
        {sentence && <Text dimColor wrap="wrap">{open || d.title ? sentence : twoLines(sentence, ctx.columns)}</Text>}
        {open && more && <Text wrap="wrap" color={C.ink}>{more}</Text>}
        {(open ? factsOf(ctx, d) : []).map(line => <Text dimColor wrap="wrap">{line}</Text>)}
      </Box>}
      {open && (
        <Box flexDirection="row" gap={2} flexWrap="wrap">
          {/* a project still in Markdown is not written by the panel */}
          {!isWriting && ctx.data.folders && <Button key={`decedit:${stage.id}:${d.id}`} plain onPress={openEdit($, key, d)}><Text color={C.accent}>{`✎ ${tr(ctx.lang, 'decEdit')}`}</Text></Button>}
          <Button key={`decgo:${stage.id}:${d.id}`} plain onPress={() => openReader($, ctx, `decision/${d.id}`)}><Text color={C.accent}>{tr(ctx.lang, 'decOpenFile')}</Text></Button>
        </Box>
      )}
    </Box>
  )
}

const countOf = (ctx: ViewCtx, items: Decision[]) => {
  const important = items.filter(d => d.important).length
  return important > 0 ? tr(ctx.lang, important === 1 ? 'decCountOne' : 'decCount', { n: items.length, k: important }) : String(items.length)
}

/** A discussion's decisions: they are what the stage is for. */
export function DecisionList($: any, ctx: ViewCtx, stage: StageModel, groups: DecisionGroup[], now: Editing | null) {
  const all = groups.flatMap(g => g.items)
  return [
    Section(ctx, tr(ctx.lang, 'decisionsAbout'), '', groups.map((g, i) => Place($, ctx, stage, g, i + 1))),
    Line(ctx),
    Section(ctx, tr(ctx.lang, 'decisions'), countOf(ctx, all), groups.flatMap((g, i) => g.items.map(d => Item($, ctx, stage, d, now, i + 1)))),
  ]
}

/** The decisions another stage took on its way: the important ones, then the others in one row. */
export function DecisionsAside($: any, ctx: ViewCtx, stage: StageModel, groups: DecisionGroup[], now: Editing | null) {
  const all = groups.flatMap(g => g.items)
  const first = all.filter(d => d.important)
  const others = all.filter(d => !d.important)
  const rows = others.map(d => Item($, ctx, stage, d, now))
  return Section(ctx, tr(ctx.lang, 'decisions'), countOf(ctx, all), [
    ...first.map(d => Item($, ctx, stage, d, now)),
    first.length > 0 && others.length > 0 ? Fold($, ctx, `decs:${stage.id}`, tr(ctx.lang, 'theOthers'), String(others.length), () => rows) : rows,
  ])
}
