/*
 * The stages with no build plan (approved mockups of 26 December). A quick task: while it runs, what
 * Claude is doing and the list ticked one by one; at the end how it went, what changed and what was
 * checked. A delivery: who it is for and what it must say, the pieces with their state; at the end
 * what is ready, what people asked and where each comment went. What a stage never wrote is left out.
 */
import type { StageModel, TopicModel, ViewCtx } from './types'
import type { Check, Comment, Piece } from './project'
import { C, type Mark } from './marks'
import { Dim, Facts, Fold, Notice, Result, Row, Section, plain } from './pieces'
import { many, shortDate, tr } from './text'
import { Changed, Outcome, isWeb } from './build-view'
import { isTopicDone } from './plan-data'
import { openReader } from './reader-button'

type Say = (key: string, vars?: Record<string, string | number>) => string
const sayer = (ctx: ViewCtx): Say => (key, vars = {}) => tr(ctx.lang, key, vars)

const CHECKED: Record<Check['outcome'], Mark> = { ok: 'ok', failed: 'fail', not_tried: 'untried' }
const checkRows = (ctx: ViewCtx, checks: Check[] = []) => checks.map(c => Row(ctx, CHECKED[c.outcome] ?? 'untried', c.what, c.how ?? (c.outcome === 'ok' ? '' : tr(ctx.lang, c.outcome === 'failed' ? 'notHeld' : 'untried'))))

/** The files a stage leaves: a web address opens by itself, a file of the project from the reader's page. */
function Files($: any, ctx: ViewCtx, stage: StageModel, title: string) {
  const { Box, Text, Button, Link } = ctx.el
  const files = stage.more.files ?? []
  return Section(ctx, title, many(ctx.lang, 'file', files.length), files.map((f, i) => (
    <Box flexDirection="row" justifyContent="space-between" gap={1} alignItems="flex-start">
      <Box flexDirection="column" flexShrink={1}>
        <Text wrap="wrap" color={C.ink}>{plain(f.name)}</Text>
        {Dim(ctx, f.words)}
      </Box>
      {isWeb(f.at) ? <Link href={f.at} label={tr(ctx.lang, 'open')} />
        : <Button key={`file:${stage.id}:${i}`} variant="secondary" onPress={() => openReader($, ctx, `stages/${stage.id}/files`)}>{tr(ctx.lang, 'open')}</Button>}
    </Box>
  )))
}

/** What the stage is about, each with its sentence: ticked once done, the current one in blue. */
function TopicRows(ctx: ViewCtx, stage: StageModel, withWords: boolean) {
  const mark = (t: TopicModel): Mark => (isTopicDone(stage, t) ? 'done' : t.postponed ? 'skipped' : t.current ? 'running' : 'todo')
  return stage.topics.map(t => Row(ctx, mark(t), t.name, t.postponed ? tr(ctx.lang, 'leftFor', { why: t.postponed }) : withWords ? t.text : '', { bold: t.current, color: t.current || withWords ? C.ink : C.muted }))
}

/** A stage nobody opened yet, of any type: what it must leave and what it is about. */
export function Ahead(ctx: ViewCtx, stage: StageModel) {
  const { Box, Text } = ctx.el
  const say = sayer(ctx)
  const rows = stage.topics.map(t => (
    <Box flexDirection="column">
      <Text wrap="wrap" bold color={C.ink}>{plain(t.name)}</Text>
      {Dim(ctx, t.text)}
    </Box>
  ))
  return [stage.more.goal ? Dim(ctx, stage.more.goal) : null, rows.length > 0 ? Section(ctx, say('about'), '', rows) : stage.more.goal ? null : Dim(ctx, say('noTopics'))]
}

const ofTopics = (ctx: ViewCtx, stage: StageModel) => (stage.topics.length > 0 ? tr(ctx.lang, 'ofAll', { n: stage.topics.filter(t => isTopicDone(stage, t)).length, m: stage.topics.length }) : '')

export function QuickTaskPhase($: any, ctx: ViewCtx, stage: StageModel, id: string, isNow: boolean) {
  const say = sayer(ctx)
  const checked = Section(ctx, say('whatChecked'), '', checkRows(ctx, stage.more.checks))
  if (id === 'do') {
    const topic = stage.topics.find(t => t.current)
    return [
      isNow ? Notice(ctx, 'claude', topic ? say('nowIs', { what: topic.name }) : say('doing'), topic?.text) : null,
      stage.topics.length > 0 ? Section(ctx, say('toDo'), ofTopics(ctx, stage), TopicRows(ctx, stage, false)) : isNow ? null : Dim(ctx, say('noTopics')),
    ]
  }
  if (id === 'check') return [isNow ? Notice(ctx, 'claude', say('checking'), say('checkingSub')) : null, checked ?? (isNow ? null : Dim(ctx, say(stage.status === 'done' ? 'checksNone' : 'checksLater')))]
  const isOver = isNow || stage.status === 'done'
  return isOver
    ? [Outcome(ctx, stage) ?? (isNow ? Notice(ctx, 'claude', say('reporting')) : null), Changed($, ctx, stage), checked, Files($, ctx, stage, say('whatReady'))]
    : Dim(ctx, say('reportLater'))
}

const brief = (say: Say, { more }: StageModel): [string, string | undefined][] => [
  [say('forWhom'), more.audience], [say('inForm'), [more.format, more.length].filter(Boolean).join(', ')], [say('where'), more.place], [say('message'), more.message], [say('limits'), more.limits],
]

const PIECE: Record<Piece['state'], Mark> = { done: 'done', doing: 'running', todo: 'todo' }
function Pieces(ctx: ViewCtx, stage: StageModel) {
  const pieces = stage.more.pieces ?? []
  if (pieces.length === 0) return Section(ctx, tr(ctx.lang, 'about'), ofTopics(ctx, stage), TopicRows(ctx, stage, true))
  const row = (p: Piece) => Row(ctx, PIECE[p.state] ?? 'todo', p.name, p.words, { bold: p.state === 'doing', color: p.state === 'todo' ? C.muted : C.ink })
  return Section(ctx, tr(ctx.lang, stage.status === 'done' ? 'about' : 'howFar'), tr(ctx.lang, 'ofAll', { n: pieces.filter(p => p.state === 'done').length, m: pieces.length }), pieces.map(row))
}

/** What people said, word for word, and where each comment went. */
function Comments(ctx: ViewCtx, stage: StageModel) {
  const comments = stage.more.comments ?? []
  const went = (c: Comment) => [c.then ? tr(ctx.lang, `then_${c.then}`) : '', c.answer].filter(Boolean).join(': ')
  const row = (c: Comment) => Row(ctx, c.then === 'dropped' ? 'skipped' : c.then ? 'ok' : 'todo', `«${plain(c.text)}»`, [c.by, went(c)].filter(Boolean).join(' · '))
  return Section(ctx, tr(ctx.lang, 'whatAsked'), many(ctx.lang, 'comment', comments.length), comments.map(row))
}

export function DeliveryPhase($: any, ctx: ViewCtx, stage: StageModel, id: string, isNow: boolean) {
  const say = sayer(ctx)
  const facts = Facts(ctx, brief(say, stage))
  const tone = stage.phases.find(p => p.id === id)?.user ? 'you' : 'claude'
  if (id === 'prepare') return [isNow && !(stage.more.pieces ?? []).some(p => p.state === 'doing') ? Notice(ctx, 'claude', say('preparing')) : null, facts, Pieces(ctx, stage)]
  if (id === 'rehearse') return [
    isNow ? Notice(ctx, tone, say('rehearsing'), say('rehearsingSub')) : null,
    Section(ctx, say('whatChecked'), '', checkRows(ctx, stage.more.checks)) ?? (isNow ? null : Dim(ctx, say(stage.status === 'done' ? 'checksNone' : 'checksLater'))),
    Facts(ctx, [[say('planB'), stage.more.plan_b]]),
  ]
  if (id === 'deliver') return [isNow ? Notice(ctx, tone, say('deliverYou'), say('deliverYouSub')) : null, Files($, ctx, stage, say('whatReady')), facts]
  const closed = stage.status === 'done'
  return [
    isNow ? Notice(ctx, tone, say('feedbackNow'), say('feedbackNowSub')) : closed ? Outcome(ctx, stage) ?? Result(ctx, stage.more.closed ? say('deliveredOn', { d: shortDate(ctx.lang, stage.more.closed) }) : say('delivered')) : Dim(ctx, say('feedbackLater')),
    Files($, ctx, stage, say('whatReady')), Comments(ctx, stage),
    (stage.more.pieces ?? []).length > 0 || stage.topics.length > 0 ? Pieces(ctx, stage) : null,
    facts ? Fold($, ctx, `brief:${stage.id}`, say('wasFor'), '', () => [facts]) : null,
  ]
}
