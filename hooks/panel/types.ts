/*
 * Shared types of Blueprint's panel: the plan model the Piano view draws, the summary of the
 * child sessions the plan model and the status line use, and the context every view receives.
 * Files store neutral codes only (done, running, stopped, todo, skipped); words come from text.ts.
 */
export type Lang = 'it' | 'en'

export type PhaseState = 'done' | 'running' | 'stopped' | 'todo' | 'skipped'

/** `name`: the topic's title for people; `text`: its sentence, when the plan has one; `phase`: the phase a discussion topic has reached, when it has started. */
export type TopicModel = { name: string; text?: string; done: boolean; current: boolean; phase?: string }

export type StageModel = {
  id: string
  name: string
  type: string
  status: string
  phase?: string
  /** One per phase of the loop (per-stage types) or one per topic (discussion). */
  segments: PhaseState[]
  /** The loop's phases with their state, for the phase rail of an open stage. */
  phases: { id: string; state: PhaseState; user?: boolean }[]
  yourTurn: boolean
  /** Child sessions of this stage (matched to its parts), from the sessions summary; 0 elsewhere. */
  kids: number
  /** Worktrees of this stage's children that wait for the user (current stage only). */
  waitingOn: string[]
  deadline?: string
  independentParts: string[]
  topics: TopicModel[]
}

export type PlanModel = {
  project: string
  stages: StageModel[]
  currentIndex: number
  /** The running stage built in parallel (its children, the Sessioni view); the current one when none. */
  parallelIndex: number
}

/** kids: child sessions matched to the current stage's parts (any state, files older than 7 days excluded). */
export type SessionsSummary = { kids: number; blocked: { worktree: string; reason: string }[] }

/**
 * What every view receives besides `$`. The engine forbids putting `$` in an object:
 * views take it as their first parameter, e.g. renderPlanView($, ctx, plan).
 */
export type ViewCtx = {
  /** The surface's element table: $.ui.resolve(e). */
  el: any
  lang: Lang
  /** The main checkout's absolute path, with forward slashes. */
  main: string
  surface: string
  /** The pane's width in columns (props.bodyColumns), to cut long names. */
  columns: number
  /** The plugin options the views show (the notification switch). */
  options: { notifyWhenWaiting: boolean }
}
