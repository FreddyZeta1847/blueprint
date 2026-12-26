/*
 * The test phase of an implementation stage: first how it went in one line («Una prova su 49 non
 * passa»), then every letter of the plan with what its tests cover — the red ones first, with the name
 * of the test that fails; a letter with no automatic test says who checks it. A number Claude wrote
 * itself carries «*» and a note. Counts come from checks.ts (the newest result per letter).
 */
import type { StageModel, ViewCtx } from './types'
import { C, type Mark } from './marks'
import { Dim, Meter, Notice, Result, Row, Section } from './pieces'
import { many, momentOf, tr } from './text'
import { groupKey, letterName, readSteps } from './plan-steps'
import { ALL, readChecks, wholeOf, type GroupResult } from './checks'

type Group = { name: string; covers: string; hasTest: boolean; why?: string; r?: GroupResult }

/** The plan's letters with their counts, then the counts of letters the plan no longer names. */
function groupsOf(stage: StageModel, results: Record<string, GroupResult>): Group[] {
  const letters = readSteps(stage).map(s => ({
    name: letterName(s), why: s.noTests, covers: s.tests.map(t => t.covers).filter(Boolean).join(' · '), hasTest: s.tests.some(t => t.run), r: results[groupKey(s)],
  }))
  const named = new Set([ALL, ...readSteps(stage).map(groupKey)])
  return [...letters, ...Object.entries(results).filter(([name]) => !named.has(name)).map(([name, r]) => ({ name, covers: '', hasTest: true, r }))]
}

const isGreen = (r: GroupResult) => r.passed === r.total
const markOf = (g: Group): Mark => (!g.r ? 'untried' : isGreen(g.r) ? 'ok' : 'fail')
const ORDER: Partial<Record<Mark, number>> = { fail: 0, ok: 1, untried: 2 }

function GroupRow(ctx: ViewCtx, g: Group) {
  const { Text } = ctx.el
  const say = (key: string, vars = {}) => tr(ctx.lang, key, vars)
  const count = g.r ? `${say('ofAll', { n: g.r.passed, m: g.r.total })}${g.r.source === 'told' ? ' *' : ''}` : say('untried')
  const color = !g.r ? C.muted : isGreen(g.r) ? C.ink : C.coral
  const words = g.r && !isGreen(g.r) ? say(g.r.failed.length > 1 ? 'failingMany' : 'failing', { names: g.r.failed.join(' · ') || '?' })
    : g.r || g.covers ? g.covers : g.why ?? say(g.hasTest ? 'notRunYet' : 'untriedSub')
  return Row(ctx, markOf(g), g.name, words, { right: <Text color={color}>{count}</Text> })
}

function Head(ctx: ViewCtx, passed: number, total: number, at: string, isNow: boolean) {
  const red = total - passed
  const last = tr(ctx.lang, 'testsLast', { t: momentOf(ctx.lang, at) })
  if (red === 0) return Result(ctx, total === 1 ? tr(ctx.lang, 'testsGreenOne') : tr(ctx.lang, 'testsGreen', { m: total }), last)
  const fixing = isNow ? `${tr(ctx.lang, red === 1 ? 'testsFixingOne' : 'testsFixing')} ` : ''
  return Result(ctx, tr(ctx.lang, red === 1 ? 'testsRedOne' : 'testsRed', { n: red, m: total }), fixing + last)
}

export async function TestResults($: any, ctx: ViewCtx, stage: StageModel, isNow: boolean) {
  // no test run is no result
  const results = Object.fromEntries(Object.entries(await readChecks($, ctx.main, stage.id)).filter(([, r]) => r.total > 0))
  const groups = groupsOf(stage, results)
  const { passed, total, at } = wholeOf(results)
  const all = results[ALL] && { name: tr(ctx.lang, 'allTests'), covers: '', hasTest: true, r: results[ALL] }
  const head = total > 0 ? Head(ctx, passed, total, at, isNow)
    : isNow ? Notice(ctx, 'claude', tr(ctx.lang, 'testsRunning'), tr(ctx.lang, 'testsNotYet')) : Dim(ctx, tr(ctx.lang, stage.status === 'done' ? 'testsNoCount' : 'testsNotYet'))
  return [
    head,
    Meter(ctx, passed, total, passed === total ? C.green : C.coral),
    total > 0 || isNow ? Section(ctx, tr(ctx.lang, 'testsByPart'), many(ctx.lang, 'part', groups.length), [...groups].sort((a, b) => ORDER[markOf(a)]! - ORDER[markOf(b)]!).concat(all ? [all] : []).map(g => GroupRow(ctx, g))) : null,
    Object.values(results).some(r => r.source === 'told') ? Dim(ctx, tr(ctx.lang, 'testToldNote')) : null,
  ]
}
