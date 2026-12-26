/*
 * Tests of the build plan's steps (plan-steps.ts): the letters by session, which step is in progress in
 * each, what a child ticked in its own copy, and how a node's state follows from its children's.
 * Run: claude plugin test .   (from the repository root)
 */
import { expect, test } from 'claude-code/testing'
import { letterName, nodeState, readSteps, sessionsOf } from '../plan-steps'
import { planOf } from '../plan-data'
import { project, twoParts } from './harness'
import type { BuildPlan } from '../project'
import type { SessionsSummary } from '../types'

/** The stage in progress of the sample project, with this plan and these launched children. */
function stage(opts: { phase?: string; plan?: BuildPlan; launched?: Record<string, string[]>; parts?: string[]; sessions?: SessionsSummary } = {}) {
  const p = project(opts.phase)
  p.plans.fb = opts.plan ?? twoParts()
  if (opts.parts) p.stages.fb!.parts = opts.parts
  p.children = { fb: opts.launched ?? {} }
  return planOf(p, opts.sessions)!.stages[2]!
}
const live = (s: ReturnType<typeof stage>) => readSteps(s).flatMap(l => l.steps).filter(st => st.state === 'running' || st.state === 'stopped').map(st => st.id)

test('nodeState: in progress or stopped if one child is, done if all are, else to do', async () => {
  expect(nodeState(['done', 'running', 'todo'])).toBe('running')
  expect(nodeState(['done', 'stopped'])).toBe('stopped')
  expect(nodeState(['done', 'done'])).toBe('done')
  expect(nodeState(['done', 'todo'])).toBe('todo')
  expect(nodeState([])).toBe('todo')
})

test('each letter belongs to the session the plan names: a part, or the main one', async () => {
  const sections = readSteps(stage())
  expect(sections.map(s => [s.id, s.role, s.name])).toEqual([['A', 'child', 'Area admin'], ['C', 'child', 'Area clienti'], ['M', 'mother', '']])
  expect(sections.map(letterName)).toEqual(['A. Corsi', 'C. Calendario', 'M. Unione'])
  expect(sessionsOf(sections).map(s => [s.name, s.steps.length])).toEqual([['Area admin', 2], ['Area clienti', 1], ['', 1]])
  // one session: no part, whatever the letters say
  expect(readSteps(stage({ parts: [] })).map(s => s.role)).toEqual(['single', 'single', 'single'])
})

test('a part is matched to its session however its name is written', async () => {
  const plan = twoParts()
  plan.letters[0]!.session = 'area-admin'
  expect(readSteps(stage({ plan }))[0]!.name).toBe('Area admin')
})

test('one session: its first open step is the one in progress, one only', async () => {
  expect(live(stage({ parts: [] }))).toEqual(['A1.2'])
})

test('before the children are launched, only the main session is at work (3.6.4)', async () => {
  expect(live(stage())).toEqual(['M1.1'])
})

test('one child launched: it is at work, the other is not yet, the main session waits (3.6.4)', async () => {
  expect(live(stage({ launched: { 'Area admin': [] } }))).toEqual(['A1.2'])
})

test('what a child ticked in its own copy counts at once; when it is done the main session goes on', async () => {
  const s = stage({ launched: { 'Area admin': ['A1.2'] } })
  expect(readSteps(s)[0]!.steps.map(st => st.state)).toEqual(['done', 'done'])
  expect(live(s)).toEqual(['M1.1'])
})

test('both launched, both at work; the one waiting for the user is stopped', async () => {
  const launched = { 'Area admin': [], 'Area clienti': [] }
  expect(live(stage({ launched }))).toEqual(['A1.2', 'C1.1'])
  const waiting = readSteps(stage({ launched, sessions: { kids: 2, blocked: [{ worktree: 'area-clienti', reason: 'permission' }] } }))
  expect(waiting.map(l => nodeState(l.steps.map(s => s.state)))).toEqual(['running', 'stopped', 'todo'])
})

test('nothing is in progress before the build, nor in a finished stage', async () => {
  expect(live(stage({ phase: 'plan', parts: [] }))).toEqual([])
  const p = project()
  p.plan!.stages[2]!.status = 'done'
  p.plans.fb = twoParts()
  expect(live(planOf(p)!.stages[2]!)).toEqual([])
})

test('a stage with no build plan has no letters', async () => {
  expect(readSteps(planOf(project())!.stages[2]!)).toEqual([])
})
