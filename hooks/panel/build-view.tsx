/*
 * The phases where an implementation stage is planned, built, used and published (approved mockups
 * of 26 December): plan — what the user must do, then the tree of what is built; build — the step in
 * progress and the next one, or one row per session, then how far the work is and the tree; first
 * use — each check with how it went; publish — how to try it, what changes, the checks in one line.
 * Tests and review are in test-view.tsx and review-view.tsx.
 */
import type { StageModel, ViewCtx } from './types'
import type { Check } from './project'
import { C, type Mark } from './marks'
import { Dim, Fold, Heading, Meter, Notice, Numbered, Result, Row, Section, plain, split } from './pieces'
import { many, shortDate, tr } from './text'
import { doneIn, isLive, labelOf, readSteps, sessionsOf, type StepSection } from './plan-steps'
import { WorkTree } from './tree-view'
import { openReader } from './reader-button'
import { readSessions, type SessionRow } from './sessions-data'
import { duration } from './sessions-view'
import { readChecks } from './checks'
import { allFindings, readReviews } from './reviews'
import { activity } from './activity'
import { slug } from './repo'

const tree = (sections: StepSection[]) => sections.flatMap(s => s.steps)

/** «Apri il piano completo»: the reader's page, at the stage's plan. */
function PlanLink($: any, ctx: ViewCtx, stage: StageModel) {
  const { Box, Button, Text } = ctx.el
  return <Box><Button key={`plan-open:${stage.id}`} plain onPress={() => openReader($, ctx, `stages/${stage.id}/plan`)}><Text color={C.accent}>{tr(ctx.lang, 'openPlan')}</Text></Button></Box>
}

export function PlanPhase($: any, ctx: ViewCtx, stage: StageModel, isNow: boolean) {
  const sections = readSteps(stage)
  const say = (key: string, vars = {}) => tr(ctx.lang, key, vars)
  const steps = tree(sections).length
  const count = [many(ctx.lang, 'part', sections.length), steps > 0 ? many(ctx.lang, 'step', steps) : ''].filter(Boolean).join(' · ')
  const box = !isNow ? null
    : stage.yourTurn ? Notice(ctx, 'you', say(sections.length === 1 ? 'planLookOne' : 'planLook', { n: sections.length }), say('planLookSub'))
    : Notice(ctx, 'claude', say(sections.length === 0 ? 'planWriting' : 'planDetails'), say(sections.length === 0 ? 'planWritingSub' : 'planDetailsSub'))
  if (sections.length === 0) return box ?? Dim(ctx, say('noPlanYet'))
  const asWritten = sections.map(s => ({ ...s, tasks: s.tasks.map(t => ({ ...t, steps: t.steps.map(st => ({ ...st, state: 'todo' as const })) })), steps: s.steps.map(st => ({ ...st, state: 'todo' as const })) }))
  const isPast = stage.phases.find(p => p.id === 'plan')?.state === 'done'
  return [
    box,
    Section(ctx, say('whatBuilt'), count, [WorkTree($, ctx, stage, isPast ? sections : asWritten, true)]),
    PlanLink($, ctx, stage),
  ]
}

/** What each session is doing now: the step in progress, or why it stands still. */
function sessionRows(ctx: ViewCtx, sessions: ReturnType<typeof sessionsOf>) {
  const { Box, Text } = ctx.el
  return sessions.filter(s => s.steps.some(st => st.state !== 'done')).map(s => {
    const live = s.steps.find(st => isLive(st.state))
    const what = !live ? tr(ctx.lang, s.role === 'mother' ? 'motherWaits' : 'childNotYet') : live.state === 'stopped' && s.role === 'child' ? tr(ctx.lang, 'st_blocked') : labelOf(live)
    return (
      <Box flexDirection="row" gap={1} alignItems="flex-start">
        <Box flexShrink={0}><Text bold color={live?.state === 'stopped' ? C.amber : s.role === 'child' ? C.teal : C.muted}>{s.name || tr(ctx.lang, 'motherSession')}</Text></Box>
        <Box flexShrink={1}><Text wrap="wrap" color={live ? C.ink : C.muted}>{plain(what)}</Text></Box>
      </Box>
    )
  })
}

function BuildNow(ctx: ViewCtx, stage: StageModel, sections: StepSection[]) {
  const say = (key: string, vars = {}) => tr(ctx.lang, key, vars)
  const sessions = sessionsOf(sections)
  if (stage.waitingOn.length > 0) return Notice(ctx, 'you', say('waitChild', { who: stage.waitingOn.join(', ') }), ...sessionRows(ctx, sessions))
  const steps = tree(sections)
  if (steps.length === 0) return Notice(ctx, 'claude', say('building'))
  const at = steps.findIndex(s => isLive(s.state))
  if (at < 0) return Notice(ctx, 'claude', say(doneIn(steps) === steps.length ? 'buildDone' : 'building'), doneIn(steps) === steps.length ? say('buildDoneSub') : '')
  if (sessions.length > 1) {
    const working = sessions.filter(s => s.steps.some(st => isLive(st.state))).length
    const waiting = sessions.filter(s => s.steps.some(st => st.state !== 'done')).length - working
    return Notice(ctx, 'claude', say('nowIs', { what: [many(ctx.lang, 'working', working), waiting > 0 ? say('sessWaiting', { n: waiting }) : ''].filter(Boolean).join(', ') }), ...sessionRows(ctx, sessions))
  }
  const next = steps.slice(at + 1).find(s => s.state !== 'done')
  return Notice(ctx, 'claude', say('nowIs', { what: labelOf(steps[at]!) }), steps[at]!.expl, next ? say('nextIs', { what: labelOf(next) }) : '')
}

/** What a session's row says on its right: at work, waiting, or stopped and for how long. */
function doingOf(ctx: ViewCtx, sections: StepSection[], kids: SessionRow[], now: number): (name: string) => string {
  return name => {
    const steps = sections.filter(s => s.name === name).flatMap(s => s.steps)
    const live = steps.find(s => isLive(s.state))
    if (!name) return live || steps.every(s => s.state === 'done') ? '' : tr(ctx.lang, 'idleMother')
    const kid = kids.find(k => k.worktree === slug(name))
    if (kid?.state === 'blocked') return tr(ctx.lang, 'stoppedFor', { t: duration(now - kid.updatedAt) })
    return kid?.state === 'running' ? tr(ctx.lang, 'st_running') : ''
  }
}

export async function BuildPhase($: any, ctx: ViewCtx, stage: StageModel, isNow: boolean) {
  const sections = readSteps(stage)
  const steps = tree(sections)
  const box = isNow ? BuildNow(ctx, stage, sections) : null
  if (steps.length === 0) return box ?? Dim(ctx, tr(ctx.lang, 'noPlanYet'))
  const isParallel = isNow && stage.independentParts.length > 0
  const now: number = await $.clock.now()
  const kids = isParallel ? (await readSessions($, ctx.main, { stages: [stage], parallelIndex: 0 }).catch(() => ({ kids: [] as SessionRow[] }))).kids : []
  const idle = activity().idleSince
  const stopped = isNow && !isParallel && stage.yourTurn && idle !== null ? tr(ctx.lang, 'stoppedFor', { t: duration(now - idle) }) : ''
  const done = doneIn(steps)
  return [
    box,
    <ctx.el.Box flexDirection="column">
      {Heading(ctx, tr(ctx.lang, 'progress'), tr(ctx.lang, 'stepsDone', { n: done, m: steps.length }))}
      {Meter(ctx, done, steps.length, done === steps.length ? C.muted : C.accent)}
    </ctx.el.Box>,
    WorkTree($, ctx, stage, sections, false, isParallel ? doingOf(ctx, sections, kids, now) : () => stopped),
  ]
}

const same = (text: string) => plain(text).toLowerCase().replace(/[\s.]+$/, '')
const MARKS: Record<Check['outcome'], Mark> = { ok: 'ok', failed: 'fail', not_tried: 'untried' }

/** Every «done when» line of the plan with its check, then the checks the plan did not name. */
export function checksOf(stage: StageModel): { what: string; check?: Check }[] {
  const checks = stage.more.checks ?? []
  const wanted = readSteps(stage).flatMap(s => s.doneWhen)
  const named = new Set(wanted.map(same))
  return [...wanted.map(what => ({ what, check: checks.find(c => same(c.what) === same(what)) })), ...checks.filter(c => !named.has(same(c.what))).map(check => ({ what: check.what, check }))]
}

export function FirstUsePhase(ctx: ViewCtx, stage: StageModel, isNow: boolean) {
  const say = (key: string, vars = {}) => tr(ctx.lang, key, vars)
  const rows = checksOf(stage)
  const state = stage.phases.find(p => p.id === 'first_use')?.state
  if (rows.length === 0) return isNow ? Notice(ctx, 'claude', say('useNow')) : Dim(ctx, say(state === 'done' ? 'useNone' : 'useTodoSub'))
  const ok = rows.filter(r => r.check?.outcome === 'ok').length
  const first = isNow ? rows.findIndex(r => !r.check) : -1
  // a stage finished before the checks were written one by one: its phase says they held
  const missing: Mark = state === 'done' ? 'done' : 'todo'
  const head = isNow ? Result(ctx, say('useNow'), say('useSub', { n: ok, m: rows.length }))
    : state === 'done' ? (ok > 0 ? Result(ctx, say('useDone', { n: ok, m: rows.length })) : null) : Result(ctx, say('useTodo'), say('useTodoSub'))
  return [
    head,
    isNow ? Meter(ctx, ok, rows.length, C.accent) : null,
    <ctx.el.Box flexDirection="column">
      {rows.map((r, i) => Row(ctx, r.check ? MARKS[r.check.outcome] : i === first ? 'running' : missing, r.what, r.check?.how, { bold: i === first, color: r.check || i === first ? C.ink : C.muted }))}
    </ctx.el.Box>,
  ]
}

/** «49 prove passate · 3 problemi corretti · 4 controlli d'uso riusciti» */
async function checksLine($: any, ctx: ViewCtx, stage: StageModel): Promise<string> {
  const passed = Object.values(await readChecks($, ctx.main, stage.id)).reduce((n, r) => n + r.passed, 0)
  const reviews = await readReviews($, ctx.main, stage.id)
  const fixed = reviews ? allFindings(reviews).filter(f => f.status === 'fixed').length : 0
  const used = (stage.more.checks ?? []).filter(c => c.outcome === 'ok').length
  return [passed && many(ctx.lang, 'testPassed', passed), fixed && many(ctx.lang, 'fixedOne', fixed), used && many(ctx.lang, 'usedOk', used)].filter(Boolean).join(' · ')
}

/** Only addresses of the web leave the panel; anything else is opened from the reader's page. */
export const isWeb = (at: string | undefined): at is string => /^https:\/\/\S+$/.test(at ?? '')

/** What is different for the person who uses it: every line is there, so each has its tick. */
export function Changes(ctx: ViewCtx, stage: StageModel) {
  return Section(ctx, tr(ctx.lang, 'whatChanges'), '', (stage.more.changes ?? []).map(c => Row(ctx, 'ok', c.title, c.text)))
}

/** What is different now, or — nobody wrote it — what the job was about; closed rows where there are words. */
export function Changed($: any, ctx: ViewCtx, stage: StageModel) {
  const written = stage.more.changes ?? []
  const items = written.length > 0 ? written : stage.topics.map(t => ({ title: t.name, text: t.text }))
  const rows = items.map((c, i) => (c.text ? Fold($, ctx, `change:${stage.id}:${i}`, c.title, '', () => [Dim(ctx, c.text)]) : <ctx.el.Text wrap="wrap" color={C.ink}>{plain(c.title)}</ctx.el.Text>))
  return Section(ctx, tr(ctx.lang, written.length > 0 ? 'whatChanged' : 'about'), many(ctx.lang, 'thing', items.length), rows)
}

/** How it ended, in the stage's own words: the first sentence, then the rest. */
export function Outcome(ctx: ViewCtx, stage: StageModel) {
  return stage.more.outcome ? Result(ctx, ...split(plain(stage.more.outcome))) : null
}

export async function PublishPhase($: any, ctx: ViewCtx, stage: StageModel, isNow: boolean) {
  const { Box, Link } = ctx.el
  const say = (key: string, vars = {}) => tr(ctx.lang, key, vars)
  const { start = [], tries = [], release, pull_request } = stage.more
  const isDone = stage.status === 'done'
  const line = await checksLine($, ctx, stage)
  const published = isDone && release?.version ? [say('published', { v: release.version }), release.date ? shortDate(ctx.lang, release.date) : ''].filter(Boolean).join(' · ') : ''
  return [
    isNow ? Notice(ctx, 'you', say('publishYou'), say('publishYouSub')) : isDone ? Outcome(ctx, stage) : Result(ctx, say('publishTodo'), say('publishTodoSub')),
    published ? Dim(ctx, published) : null,
    // once published, how it was tried is in the reader's page: here it would only take room
    isDone ? null : Section(ctx, say('howToTry'), '', Numbered(ctx, [...start, ...tries])),
    isDone ? Changed($, ctx, stage) : Changes(ctx, stage),
    line ? Section(ctx, say('checksTitle'), '', [Dim(ctx, line)]) : null,
    isWeb(pull_request) || isWeb(release?.at) ? (
      <Box flexDirection="column">
        {isWeb(pull_request) && <Link href={pull_request} label={say('openPr')} />}
        {isWeb(release?.at) && <Link href={release!.at} label={say('openRelease')} />}
      </Box>
    ) : null,
  ]
}
