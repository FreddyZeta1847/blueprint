/*
 * What went wrong, or waits, away from what the user is looking at: failed tests, review problems left
 * open, a session stopped for long. One row each at the top of the Piano view; a press opens the
 * stage on the phase that shows it. Nothing is said of the phase a stage is in: opened, it says it
 * itself. Built from the files the panel already reads.
 */
import type { PlanModel, StageModel, ViewCtx } from './types'
import { C, GLYPH } from './marks'
import { many, tr } from './text'
import { ALL, readChecks } from './checks'
import { groupKey, letterName, readSteps } from './plan-steps'
import { openOnes, readReviews } from './reviews'
import { readSessions } from './sessions-data'
import { duration } from './sessions-view'

export type Signal = { key: string; isWrong: boolean; text: string; stageId: string; phase: string }

/** A child waiting for this long is a problem worth a signal. */
const STUCK_MS = 10 * 60_000

async function signalsOf($: any, ctx: ViewCtx, plan: PlanModel, stage: StageModel): Promise<Signal[]> {
  const out: Signal[] = []
  const add = (key: string, isWrong: boolean, text: string, phase: string) => out.push({ key, isWrong, text, stageId: stage.id, phase })
  const names = new Map([...readSteps(stage).map(s => [groupKey(s), letterName(s)] as const), [ALL, tr(ctx.lang, 'allTests')] as const])
  for (const [group, r] of Object.entries(await readChecks($, ctx.main, stage.id)))
    if (r.passed < r.total && (names.size === 1 || names.has(group))) add(`test:${group}`, true, many(ctx.lang, 'failedIn', r.total - r.passed, { group: names.get(group) ?? group }), 'test') // a count of a letter the plan no longer has is old
  const reviews = await readReviews($, ctx.main, stage.id)
  const open = reviews ? openOnes(reviews).length : 0
  if (open > 0) add('review', false, many(ctx.lang, 'toFix', open), 'review')
  // the children belong to the stage built in parallel: they are read once, for that stage only
  if (stage.independentParts.length > 0 && plan.stages[plan.parallelIndex] === stage) {
    const now: number = await $.clock.now()
    for (const kid of (await readSessions($, ctx.main, plan)).kids) {
      if (kid.state !== 'blocked' || now - kid.updatedAt < STUCK_MS) continue
      add(`kid:${kid.worktree}`, true, tr(ctx.lang, 'kidStuck', { who: kid.name, t: duration(now - kid.updatedAt) }), 'build')
    }
  }
  return out.filter(s => s.phase !== stage.phase)
}

export async function Signals($: any, ctx: ViewCtx, plan: PlanModel, open: (stageId: string, phase: string) => void) {
  const { Box, Text, Button } = ctx.el
  const running = plan.stages.filter(s => s.type === 'implementation' && s.status === 'in_progress')
  const found = (await Promise.all(running.map(s => signalsOf($, ctx, plan, s).catch(() => [])))).flat()
  if (found.length === 0) return null
  return (
    <Box key="signals" flexDirection="column">
      {found.map(s => (
        <Button key={`signal:${s.stageId}:${s.key}`} plain onPress={() => open(s.stageId, s.phase)}>
          <Text wrap="wrap" color={s.isWrong ? C.coral : C.amber}>{`${s.isWrong ? GLYPH.fail : GLYPH.stopped} ${s.text}`}</Text>
        </Button>
      ))}
    </Box>
  )
}
