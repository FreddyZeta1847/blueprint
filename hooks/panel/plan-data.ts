/*
 * Reads Blueprint's plan for the panel: blueprint/plan.json, the summary lines of
 * blueprint/context.md and the plugin's data/loops.json, and turns them into a PlanModel.
 * Bars: one segment per loop phase, for every stage type (a discussion shows the phases of the topic being discussed); a running
 * phase becomes "stopped" when it needs the user (user: true) or a child of the stage is
 * blocked. The context phase (`clarify`) is Claude's own: the panel never shows it, and a stage or topic
 * still in it counts as being in the phase after. An unreadable plan gives null; the caller keeps its last good model.
 */
import { SAFE_ID } from './repo'
import type { PhaseState, PlanModel, SessionsSummary, StageModel } from './types'

type LoopPhase = { id: string; optional?: boolean; user?: boolean }
export type Loops ={ types: Record<string, { cycle: string; phases: LoopPhase[] }> }
type RawTopic = { name: string; title?: string; text?: string; done?: boolean; phase?: string }
type RawStage = {
  id: string; name: string; type: string; status: string; phase?: string
  deadline?: string; independent_parts?: string[]; topics?: RawTopic[]; skipped?: { id: string }[]
}

async function readJson($: any, path: string): Promise<any | null> {
  try { return JSON.parse(await $.fs.read(path)) } catch { return null }
}

const CONTEXT = 'clarify'

/** The plugin's stage loops (data/loops.json) without the context phase, or null when they cannot be read. */
export async function readLoops($: any): Promise<Loops | null> {
  const loops: Loops | null = await readJson($, `${$.plugin.root}/data/loops.json`)
  if (!loops?.types) return null
  const types = Object.entries(loops.types).map(([type, loop]) => [type, { ...loop, phases: loop.phases.filter(p => p.id !== CONTEXT) }])
  return { ...loops, types: Object.fromEntries(types) }
}

/** The stage as the panel shows it: from the context phase, itself or its topics, on to the first one shown. */
function pastContext(stage: RawStage, first: string | undefined): RawStage {
  const shown = (phase: string | undefined) => (phase === CONTEXT ? first : phase)
  return { ...stage, phase: shown(stage.phase), topics: (stage.topics ?? []).map(t => ({ ...t, phase: shown(t.phase) })) }
}

/** The skeleton: the plain plan has its letters (`### `) and nothing under them yet, no Task and no checkbox. */
export function isSkeleton(text: string): boolean {
  return /^### /m.test(text) && !/^(?:#### |[ \t]*- \[[ xX]\] )/m.test(text)
}

/**
 * The plan phase waits for the user on the skeleton (3.10.0): before it Claude is writing the letters,
 * after the OK the technical plan, and then the build starts by itself.
 */
async function skeletonWaits($: any, main: string, stage: RawStage): Promise<boolean> {
  if (stage.status !== 'in_progress' || stage.phase !== 'plan' || !SAFE_ID.test(stage.id)) return false
  const read = (name: string): Promise<string> => $.fs.read(`${main}/blueprint/plans/${name}.md`).catch(() => '')
  const [plain, technical] = await Promise.all([read(stage.id), read(`${stage.id}--technical`)])
  return isSkeleton(plain) && !technical
}

function perStage(stage: RawStage, phases: LoopPhase[], stopRunning: boolean, planWaits: boolean) {
  const skipped = new Set((stage.skipped ?? []).map(s => s.id))
  const at = phases.findIndex(p => p.id === stage.phase)
  const rail = phases.map((p, i): { id: string; state: PhaseState; user?: boolean } => {
    let state: PhaseState = 'todo'
    // a stage closed at an earlier phase (an implementation done at first use before 3.6.0) never did the rest
    if (stage.status === 'done') state = skipped.has(p.id) || (at >= 0 && i > at) ? 'skipped' : 'done'
    else if (stage.status === 'in_progress' && at >= 0) {
      if (i < at) state = skipped.has(p.id) ? 'skipped' : 'done'
      else if (i === at) state = (p.user && (p.id !== 'plan' || planWaits)) || stopRunning ? 'stopped' : 'running'
    }
    return { id: p.id, state, ...(p.user ? { user: true } : {}) }
  })
  return { rail }
}

/** A discussion's phases are those of the topic being discussed; done when the stage is. */
function perStep(stage: RawStage, phases: LoopPhase[]) {
  const topics = stage.topics ?? []
  const lead = topics.find(t => !t.done && t.phase)
  const at = phases.findIndex(p => p.id === lead?.phase)
  const rail = phases.map((p, i): { id: string; state: PhaseState; user?: boolean } => ({
    id: p.id, ...(p.user ? { user: true } : {}),
    state: stage.status === 'done' ? 'done' : at < 0 ? 'todo' : i < at ? 'done' : i === at ? (p.user ? 'stopped' : 'running') : 'todo',
  }))
  return { rail }
}

function toStage(raw: RawStage, loops: Loops, isCurrent: boolean, sessions?: SessionsSummary, planWaits = false): StageModel {
  const loop = loops.types[raw.type] ?? { cycle: 'per_stage', phases: [] }
  const stage = pastContext(raw, loop.phases[0]?.id)
  const blocked = isCurrent && (sessions?.blocked.length ?? 0) > 0
  const { rail } = loop.cycle === 'per_step' ? perStep(stage, loop.phases) : perStage(stage, loop.phases, blocked, planWaits)
  const segments = rail.map(r => r.state) // the closed bar and the open rail say the same thing: the phases
  const firstOpen = (stage.topics ?? []).findIndex(t => !t.done)
  return {
    id: stage.id, name: stage.name, type: stage.type, status: stage.status, phase: stage.phase,
    segments, phases: rail,
    yourTurn: stage.status === 'in_progress' && segments.includes('stopped'),
    kids: isCurrent ? sessions?.kids ?? 0 : 0,
    waitingOn: isCurrent ? (sessions?.blocked ?? []).map(b => b.worktree) : [],
    deadline: stage.deadline, independentParts: stage.independent_parts ?? [],
    topics: (stage.topics ?? []).map((t, i) => ({
      name: t.title || t.name, done: !!t.done, phase: t.phase, ...(t.text ? { text: t.text } : {}),
      current: stage.status === 'in_progress' && !t.done && (loop.cycle === 'per_step' ? !!t.phase : i === firstOpen),
    })),
  }
}

export async function readPlan($: any, main: string, sessions?: SessionsSummary): Promise<PlanModel | null> {
  const raw = await readJson($, `${main}/blueprint/plan.json`)
  const loops = await readLoops($)
  if (!raw || !Array.isArray(raw.stages) || !loops) return null
  const stages = raw.stages as RawStage[]
  let current = stages.findIndex(s => s.status === 'in_progress')
  if (current < 0) current = stages.findIndex(s => s.status === 'todo')
  if (current < 0) current = Math.max(stages.length - 1, 0)
  // the children belong to the running stage built in parallel, even when another stage runs too; of
  // two, to the first being worked on: the other may only wait for the user's check (issue 13)
  const inParallel = (s: RawStage) => s.status === 'in_progress' && (s.independent_parts?.length ?? 0) > 0
  const worked = stages.findIndex(s => inParallel(s) && ['build', 'test', 'review'].includes(s.phase ?? ''))
  const found = worked >= 0 ? worked : stages.findIndex(inParallel)
  const parallel = found >= 0 ? found : current
  const ready = await Promise.all(stages.map(s => skeletonWaits($, main, s)))
  return {
    project: String(raw.project ?? ''),
    stages: stages.map((s, i) => toStage(s, loops, i === parallel, sessions, ready[i])),
    currentIndex: current,
    parallelIndex: parallel,
  }
}
