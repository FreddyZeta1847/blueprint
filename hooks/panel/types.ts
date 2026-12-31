/*
 * Shared types of Blueprint's panel: the plan model the Piano view draws, the summary of the
 * child sessions the plan model and the status line use, and the context every view receives.
 * The model holds neutral codes only (done, running, stopped, todo, skipped); words come from text.ts.
 */
import type { BuildPlan, Project, Question, StageMore } from './project'

export type Lang = 'it' | 'en'

export type PhaseState = 'done' | 'running' | 'stopped' | 'todo' | 'skipped'

/** `name`: the topic's title for people; `id`: its name in the data; `phase`: the phase a discussion topic has reached. */
export type TopicModel = { id: string; name: string; text?: string; done: boolean; current: boolean; phase?: string; postponed?: string; questions: Question[] }

export type StageModel = {
  id: string
  /** Its place in the plan, from 1. */
  number: number
  name: string
  type: string
  status: string
  phase?: string
  /** The loop's phases with their state, for the bar of a closed stage and the rail of an open one. */
  phases: { id: string; state: PhaseState; user?: boolean }[]
  yourTurn: boolean
  /** Child sessions of this stage (matched to its parts), from the sessions summary; 0 elsewhere. */
  kids: number
  /** Worktrees of this stage's children that wait for the user (current stage only). */
  waitingOn: string[]
  deadline?: string
  independentParts: string[]
  topics: TopicModel[]
  /** What the stage says besides its line in the plan. */
  more: StageMore
  /** The build plan, once it is written. */
  plan?: BuildPlan
  /** The parts whose session was launched, each with the steps it ticked. */
  launched: Record<string, string[]>
}

export type PlanModel = {
  project: string
  stages: StageModel[]
  currentIndex: number
  /** The running stage built in parallel (its children, the Sessioni view); the current one when none. */
  parallelIndex: number
  /** The data it was made from: decisions and loops. */
  data: Project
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
  /** The data the plan was made from: decisions and loops. */
  data: Project
  /** What the user opened or shut by hand (folds.tsx). */
  folds: string[]
  /** Reads the project again now, without waiting for the next look: after the panel wrote in it. */
  refresh: () => Promise<void>
  /** The plugin options the views show (the notification switch). */
  options: { notifyWhenWaiting: boolean }
}
