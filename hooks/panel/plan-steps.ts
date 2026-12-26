/*
 * The build plan of an implementation stage as the panel draws it: its letters («A. Title») with
 * their tasks (A1) and steps (A1.1), each with a state, and the session that builds each letter.
 * With parts built at the same time every session ticks its own copy of the plan: what a child
 * ticked comes with the stage (`launched`), and counts at once.
 */
import type { Letter, Step, Test } from './project'
import type { PhaseState, StageModel } from './types'
import { slug } from './repo'

export type StepRole = 'mother' | 'child' | 'single'
export type TreeStep = { id?: string; text: string; expl?: string; state: PhaseState }
export type TaskNode = { id?: string; title?: string; expl?: string; steps: TreeStep[] }
/** One letter of one session: `name` is the child's part, empty for the main session. */
export type StepSection = {
  name: string; role: StepRole; id?: string; title: string; expl?: string
  tasks: TaskNode[]
  /** the steps of every task, in order */
  steps: TreeStep[]
  tests: Test[]; noTests?: string; doneWhen: string[]
}

/** A node's state from its children's: in progress or stopped if one is, done if all are, else to do. */
export function nodeState(states: PhaseState[]): PhaseState {
  if (states.includes('running')) return 'running'
  if (states.includes('stopped')) return 'stopped'
  return states.length > 0 && states.every(s => s === 'done') ? 'done' : 'todo'
}

export const isLive = (state: PhaseState) => state === 'running' || state === 'stopped'
export const labelOf = (s: { id?: string; text?: string; title?: string }) => [s.id, s.text ?? s.title].filter(Boolean).join(' ')

/** What a letter's test counts are kept under: «A», or its title in an old plan with no names. */
export const groupKey = (s: { id?: string; title: string }) => s.id || s.title
/** A letter as it is shown: «A. Title». */
export const letterName = (s: { id?: string; title: string }) => (s.id ? `${s.id}. ${s.title}` : s.title)

/** Nothing is being built before the build phase: the plan is still being written or approved. */
const BEFORE_BUILD = new Set(['plan'])

type Session = { name: string; role: StepRole; letters: Letter[]; ticked: Set<string>; isThere: boolean }

/** The letters by session, in the order the plan names them. */
function sessionsIn(stage: StageModel): Session[] {
  const parts = new Map(stage.independentParts.map(p => [slug(p), p]))
  const out = new Map<string, Session>()
  for (const letter of stage.plan?.letters ?? []) {
    const part = parts.get(slug(letter.session ?? ''))
    const name = part ?? ''
    if (!out.has(name)) {
      const ticked = part === undefined ? undefined : stage.launched[part]
      out.set(name, { name, role: part !== undefined ? 'child' : parts.size > 0 ? 'mother' : 'single', letters: [], ticked: new Set(ticked), isThere: !!ticked })
    }
    out.get(name)!.letters.push(letter)
  }
  return [...out.values()]
}

const stepsIn = (letters: Letter[]) => letters.flatMap(l => (l.tasks ?? []).flatMap(t => t.steps ?? []))

/** One session's letters: while it works (`live`), its first open step is the one in progress. */
function toSections(s: Session, live: PhaseState | null): StepSection[] {
  const isDone = (step: Step) => !!step.done || s.ticked.has(step.id ?? '')
  const now = live ? stepsIn(s.letters).find(step => !isDone(step)) : undefined
  const node = (step: Step): TreeStep => ({
    ...(step.id ? { id: step.id } : {}), text: step.title, ...(step.words ? { expl: step.words } : {}),
    state: isDone(step) ? 'done' : step === now ? live! : 'todo',
  })
  return s.letters.map(l => {
    const tasks = (l.tasks ?? []).map(t => ({ id: t.id, title: t.title, expl: t.words, steps: (t.steps ?? []).map(node) }))
    return { name: s.name, role: s.role, id: l.id, title: l.title, expl: l.words, tasks, steps: tasks.flatMap(t => t.steps), tests: l.tests ?? [], ...(l.no_tests ? { noTests: l.no_tests } : {}), doneWhen: l.done_when ?? [] }
  })
}

export function readSteps(stage: StageModel): StepSection[] {
  const sessions = sessionsIn(stage)
  const running = stage.status === 'in_progress' && !BEFORE_BUILD.has(stage.phase ?? '')
  // the mother waits while a child is at work; before the launch and after the last child it works.
  // shortcut: with its preparation ticked and no child launched yet, its next step (the merge) shows
  // as in progress until the launch: the plan has no step for it.
  const childAtWork = sessions.some(s => s.isThere && stepsIn(s.letters).some(step => !step.done && !s.ticked.has(step.id ?? '')))
  const waiting = new Set(stage.waitingOn)
  const live = (s: Session): PhaseState | null => {
    if (!running || (s.role === 'child' ? !s.isThere : childAtWork)) return null
    if (s.role === 'child') return waiting.has(slug(s.name)) ? 'stopped' : 'running'
    return stage.phases.some(p => p.state === 'stopped') ? 'stopped' : 'running'
  }
  return sessions.flatMap(s => toSections(s, live(s)))
}

/** The sessions of the plan, each with its letters. */
export function sessionsOf(sections: StepSection[]): { name: string; role: StepRole; letters: StepSection[]; steps: TreeStep[] }[] {
  const names = [...new Set(sections.map(s => s.name))]
  return names.map(name => {
    const letters = sections.filter(s => s.name === name)
    return { name, role: letters[0]!.role, letters, steps: letters.flatMap(l => l.steps) }
  })
}

export const doneIn = (steps: TreeStep[]) => steps.filter(s => s.state === 'done').length
