/*
 * The review phase of an implementation stage: first how it stands — how many problems are left and
 * who fixes them — with the round and, when some wait, «Correggi tutto ora»; then the problems still
 * open, the most serious first, each with «Correggi»; the fixed ones and how they were found are
 * closed rows. After the third round what is left is the user's to decide: the box is amber.
 * Data and sending: reviews.ts.
 */
import type { StageModel, ViewCtx } from './types'
import { C } from './marks'
import { Dim, Fold, Line, Notice, Result, Row, plain } from './pieces'
import { many, tr } from './text'
import { MAX_ROUNDS, allFindings, openOnes, readReviews, sendFixes, stuck, type Finding, type Reviews } from './reviews'

const ORDER = { high: 0, medium: 1, low: 2 }
const TONE = { high: C.coral, medium: C.amber, low: C.muted }
type Found = Finding & { round: number }

const bySeverity = (a: Finding, b: Finding) => (ORDER[a.severity] ?? 3) - (ORDER[b.severity] ?? 3)

function FindingRow($: any, ctx: ViewCtx, stage: StageModel, f: Found, round: number) {
  const { Box, Text, Button } = ctx.el
  const fix = () => void sendFixes($, ctx.main, stage.id, [f.id], ctx.lang)
  const isMine = f.status === 'open' && f.round === round // a past round's is told, but only this one's can be sent
  return [
    Line(ctx),
    <Box flexDirection="column">
      <Box flexDirection="row" justifyContent="space-between" gap={1} alignItems="center">
        <Text bold color={TONE[f.severity] ?? C.muted}>{tr(ctx.lang, `sev_${f.severity}`)}</Text>
        {isMine ? <Button key={`fix:${stage.id}:${f.id}`} variant="secondary" onPress={fix}>{tr(ctx.lang, 'reviewFix')}</Button>
          : <Text color={C.muted}>{f.status === 'sent' ? tr(ctx.lang, 'reviewSent') : tr(ctx.lang, 'roundN', { n: f.round })}</Text>}
      </Box>
      <Text wrap="wrap" color={C.ink}>{plain(f.text)}</Text>
      {Dim(ctx, f.fix ?? tr(ctx.lang, 'foundBy', { tool: f.tool }))}
    </Box>,
  ]
}

function Head(ctx: ViewCtx, r: Reviews, all: Found[], isNow: boolean) {
  const say = (key: string, vars = {}) => tr(ctx.lang, key, vars)
  const open = openOnes(r).length
  const sent = r.findings.filter(f => f.status === 'sent').length
  const before = all.filter(f => f.status !== 'fixed').length - open - sent // of the rounds before this one
  if (open > 0 && stuck(r)) return Notice(ctx, 'you', many(ctx.lang, 'stuckLeft', open), say('stuckSub'))
  if (open > 0) return Result(ctx, many(ctx.lang, 'toFix', open), isNow ? say(open === 1 ? 'toFixSubOne' : 'toFixSub') : '')
  if (sent > 0) return Result(ctx, many(ctx.lang, 'inFix', sent), isNow ? say('inFixSub') : '')
  if (before > 0) return Result(ctx, many(ctx.lang, 'leftBefore', before), say('leftBeforeSub'))
  return Result(ctx, say('noneOpen'), all.length > 0 ? many(ctx.lang, 'foundFixed', all.length) : say('noneFound'))
}

/** Every tool that ran, with what it found in all the rounds: one that found nothing says so. */
function toolRows(ctx: ViewCtx, r: Reviews, all: Found[]) {
  const tools = [...new Set([...(r.history ?? []).flatMap(h => h.tools ?? []), ...(r.tools ?? []), ...all.map(f => f.tool)])]
  return tools.map(tool => {
    const n = all.filter(f => f.tool === tool).length
    return { tool, says: n > 0 ? many(ctx.lang, 'problem', n) : tr(ctx.lang, 'nothing') }
  })
}

export async function ReviewResults($: any, ctx: ViewCtx, stage: StageModel, isNow: boolean) {
  const { Box, Text, Button } = ctx.el
  const r = await readReviews($, ctx.main, stage.id)
  if (!r) return isNow ? Notice(ctx, 'claude', tr(ctx.lang, 'reviewRunning'), tr(ctx.lang, 'reviewRunningSub')) : Dim(ctx, tr(ctx.lang, stage.phases.find(p => p.id === 'review')?.state === 'done' ? 'reviewNoList' : 'reviewNotYet'))
  const all = allFindings(r)
  const open = openOnes(r).length
  const left = all.filter(f => f.status !== 'fixed')
  const fixed = all.filter(f => f.status === 'fixed')
  const tools = toolRows(ctx, r, all)
  return [
    Head(ctx, r, all, isNow),
    <Box flexDirection="row" justifyContent="space-between" gap={1} alignItems="center">
      <Text color={C.muted}>{tr(ctx.lang, r.round > MAX_ROUNDS ? 'roundN' : 'roundOf', { n: r.round, m: MAX_ROUNDS })}</Text>
      {open > 0 && <Button key={`fix-all:${stage.id}`} variant="primary" onPress={() => void sendFixes($, ctx.main, stage.id, 'all', ctx.lang)}>{tr(ctx.lang, 'reviewFixAll')}</Button>}
    </Box>,
    ...left.sort(bySeverity).flatMap(f => FindingRow($, ctx, stage, f, r.round)),
    fixed.length > 0 || tools.length > 0 ? (
      <Box flexDirection="column">
        {fixed.length > 0 && Fold($, ctx, `fixed:${stage.id}`, tr(ctx.lang, 'alreadyFixed'), String(fixed.length), () => [...fixed].sort(bySeverity).map(f => Row(ctx, 'done', f.text, [tr(ctx.lang, `sev_${f.severity}`), f.tool].join(' · '))))}
        {tools.length > 0 && Fold($, ctx, `tools:${stage.id}`, tr(ctx.lang, 'howFound'), many(ctx.lang, 'tool', tools.length), () => tools.map(t => Row(ctx, 'done', t.tool, t.says)))}
      </Box>
    ) : null,
  ]
}
