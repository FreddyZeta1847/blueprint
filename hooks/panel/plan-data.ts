/*
 * Turns the project's data (project.ts) into the PlanModel the views draw. Every stage gets its
 * loop's phases with their state (a discussion shows the phases of the topic being discussed); a
 * running phase becomes "stopped" when it needs the user (user: true) or a child of the stage is
 * blocked. The context phase (`clarify`) is Claude's own: the panel never shows it, and a stage or
 * topic still in it counts as being in the phase after.
 */
import type { LoopPhase, Loops, Project, StageLine, StageMore, Topic } from './project'
import type { PhaseState, PlanModel, SessionsSummary, StageModel, TopicModel } from './types'

const CONTEXT = 'clarify'

/** The phases of a stage type as people see them: without the context check. */
export const phasesOf = (loops: Loops, type: string): LoopPhase[] => (loops[type]?.phases ?? []).filter(p => p.id !== CONTEXT)

/** A stage that is over closed its topics, but for the ones it postponed. */
export const isTopicDone = (stage: { status: string }, t: TopicModel) => t.done || (stage.status === 'done' && !t.postponed)

type Rail = StageModel['phases']

/**
 * The plan phase waits for the user on the skeleton (3.10.0): before it Claude is writing the letters,
 * after the OK the tasks under them, and then the build starts by itself.
 */
function skeletonWaits(project: Project, stage: StageLine): boolean {
  const letters = project.plans[stage.id]?.letters ?? []
  return stage.phase === 'plan' && letters.length > 0 && !letters.some(l => (l.tasks ?? []).length > 0)
}

function perStage(stage: StageLine, more: StageMore, phases: LoopPhase[], stopRunning: boolean, planWaits: boolean): Rail {
  const skipped = new Set((more.skipped ?? []).map(s => s.id))
  const at = phases.findIndex(p => p.id === stage.phase)
  return phases.map((p, i) => {
    let state: PhaseState = 'todo'
    // a stage closed at an earlier phase (an implementation done at first use before 3.6.0) never did the rest
    if (stage.status === 'done') state = skipped.has(p.id) || (at >= 0 && i > at) ? 'skipped' : 'done'
    else if (stage.status === 'in_progress' && at >= 0) {
      if (i < at) state = skipped.has(p.id) ? 'skipped' : 'done'
      else if (i === at) state = (p.user && (p.id !== 'plan' || planWaits)) || stopRunning ? 'stopped' : 'running'
    }
    return { id: p.id, state, ...(p.user ? { user: true } : {}) }
  })
}

/** A discussion's phases are those of the topic being discussed; done when the stage is. */
function perTopic(stage: StageLine, topics: TopicModel[], phases: LoopPhase[]): Rail {
  const at = phases.findIndex(p => p.id === topics.find(t => t.current)?.phase)
  return phases.map((p, i) => ({
    id: p.id, ...(p.user ? { user: true } : {}),
    state: stage.status === 'done' ? 'done' : at < 0 ? 'todo' : i < at ? 'done' : i === at ? (p.user ? 'stopped' : 'running') : 'todo',
  }))
}

function topicsOf(stage: StageLine, raw: Topic[], isPerTopic: boolean, first: string | undefined): TopicModel[] {
  const isLeft = (t: Topic) => !t.done && !t.postponed
  const lead = stage.status !== 'in_progress' ? undefined : isPerTopic ? raw.find(t => isLeft(t) && t.phase) : raw.find(isLeft)
  return raw.map(t => ({
    id: t.name, name: t.title || t.name, done: !!t.done, current: t === lead, questions: t.questions ?? [],
    ...(t.phase ? { phase: t.phase === CONTEXT ? first : t.phase } : {}), ...(t.text ? { text: t.text } : {}), ...(t.postponed ? { postponed: t.postponed } : {}),
  }))
}

function toStage(project: Project, line: StageLine, index: number, sessions: SessionsSummary | undefined): StageModel {
  const more = project.stages[line.id] ?? {}
  const phases = phasesOf(project.loops, line.type)
  const stage = line.phase === CONTEXT ? { ...line, phase: phases[0]?.id } : line
  const isPerTopic = project.loops[line.type]?.cycle === 'per_step'
  const topics = topicsOf(stage, more.topics ?? [], isPerTopic, phases[0]?.id)
  const rail = isPerTopic ? perTopic(stage, topics, phases) : perStage(stage, more, phases, (sessions?.blocked.length ?? 0) > 0, skeletonWaits(project, stage))
  return {
    id: line.id, number: index + 1, name: line.name, type: line.type, status: line.status, phase: stage.phase,
    phases: rail, yourTurn: line.status === 'in_progress' && rail.some(p => p.state === 'stopped'),
    kids: sessions?.kids ?? 0, waitingOn: (sessions?.blocked ?? []).map(b => b.worktree),
    deadline: line.deadline, independentParts: more.parts ?? [], topics, more,
    plan: project.plans[line.id], launched: project.children[line.id] ?? {},
  }
}

export function planOf(project: Project | null, sessions?: SessionsSummary): PlanModel | null {
  if (!project?.plan) return null
  const lines = project.plan.stages
  let current = lines.findIndex(s => s.status === 'in_progress')
  if (current < 0) current = lines.findIndex(s => s.status === 'todo')
  if (current < 0) current = Math.max(lines.length - 1, 0)
  // the children belong to the running stage built in parallel, even when another stage runs too; of
  // two, to the first being worked on: the other may only wait for the user's check (issue 13)
  const inParallel = (s: StageLine) => s.status === 'in_progress' && (project.stages[s.id]?.parts?.length ?? 0) > 0
  const worked = lines.findIndex(s => inParallel(s) && ['build', 'test', 'review'].includes(s.phase ?? ''))
  const found = worked >= 0 ? worked : lines.findIndex(inParallel)
  const parallel = found >= 0 ? found : current
  return {
    project: String(project.plan.project ?? ''), data: project, currentIndex: current, parallelIndex: parallel,
    stages: lines.map((s, i) => toStage(project, s, i, i === parallel ? sessions : undefined)),
  }
}
