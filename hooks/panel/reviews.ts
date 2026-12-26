/*
 * The review's findings (groups E and F of stage «Test e revisione»). The main session runs the
 * review tools chosen at the stage's opening, writes what they found to
 * blueprint/reviews/<stage id>.json (format below) and fixes it at once: the findings are written
 * `sent` (being fixed), then `fixed`. Since 3.9.0 nothing waits for a press or a countdown. Only a
 * finding left `open` is the user's: a serious one of the third and last round. For those the panel
 * has «Correggi» / «Correggi tutto», which send them to Claude with $.prompt.submit (a turn of its
 * own once the session is idle) and mark them `sent` in the file before the prompt goes.
 */
import type { Lang } from './types'
import { tr } from './text'
import { SAFE_ID } from './repo'
import { asShown } from './pieces'

export type Finding = { id: string; tool: string; severity: 'high' | 'medium' | 'low'; text: string; /** what the fix does, in plain words */ fix?: string; status: 'open' | 'sent' | 'fixed' }
/** A past round, as it ended (its findings fixed or still open). */
export type PastRound = { round: number; foundAt?: string; tools?: string[]; findings: Finding[] }
/**
 * `tools`: every tool that ran this round, so one that found nothing can say so. `history`: the
 * rounds before this one, so the panel can add them up («12 problemi in 2 giri»).
 */
export type Reviews = { v: 1; round: number; foundAt: string; tools?: string[]; findings: Finding[]; history?: PastRound[] }

/** Every finding of every round, each with the round that found it, the past rounds first. */
export function allFindings(r: Reviews): (Finding & { round: number })[] {
  const past = (Array.isArray(r.history) ? r.history : [])
    .filter(h => h && Array.isArray(h.findings))
    .flatMap(h => h.findings.map(f => ({ ...f, round: Number(h.round) || 0 })))
  return [...past, ...r.findings.map(f => ({ ...f, round: r.round }))]
}

export const MAX_ROUNDS = 3

const dir = (main: string) => `${main}/blueprint/reviews`
const file = (main: string, stageId: string) => `${dir(main)}/${stageId}.json`

/** A severity of another kind would reach Claude's message as it is written. */
const sound = (f: Finding): Finding => (['high', 'medium', 'low'].includes(f.severity) ? f : { ...f, severity: 'medium' })

export async function readReviews($: any, main: string, stageId: string): Promise<Reviews | null> {
  if (!SAFE_ID.test(stageId)) return null
  const r = await $.fs.read(file(main, stageId)).then(JSON.parse).catch(() => null)
  return r && Array.isArray(r.findings) ? { ...r, round: Number(r.round) || 1, findings: r.findings.filter(Boolean).map(sound) } : null
}

export const openOnes = (r: Reviews) => r.findings.filter(f => f.status === 'open')
/**
 * The user's turn: findings still open after MAX_ROUNDS rounds in a row with findings. A clean round
 * starts the count again (3.6.0): rounds that all found something keep counting, even across a
 * correction.
 */
export function stuck(r: Reviews): boolean {
  if (openOnes(r).length === 0) return false
  const before = (Array.isArray(r.history) ? r.history : [])
    .filter(h => h && Array.isArray(h.findings))
    .sort((a, b) => (Number(b.round) || 0) - (Number(a.round) || 0))
    .slice(0, MAX_ROUNDS - 1)
  // a file without its past rounds still stops at MAX_ROUNDS
  if (before.length < MAX_ROUNDS - 1) return r.round >= MAX_ROUNDS
  return before.every(h => h.findings.length > 0)
}

let sending = false

/** Marks the chosen open findings `sent`, then asks Claude to fix them, in one message. */
export async function sendFixes($: any, main: string, stageId: string, ids: string[] | 'all', lang: Lang): Promise<void> {
  if (sending) return
  sending = true
  try { await sendNow($, main, stageId, ids, lang) } finally { sending = false }
}

async function sendNow($: any, main: string, stageId: string, ids: string[] | 'all', lang: Lang): Promise<void> {
  const r = await readReviews($, main, stageId)
  if (!r) return
  const chosen = openOnes(r).filter(f => ids === 'all' || ids.includes(f.id))
  if (chosen.length === 0) return
  const sent = new Set(chosen.map(f => f.id))
  const next = { ...r, findings: r.findings.map(f => (sent.has(f.id) ? { ...f, status: 'sent' as const } : f)) }
  if (!(await $.fs.exists(`${dir(main)}/.gitignore`).catch(() => false))) await $.fs.write(`${dir(main)}/.gitignore`, '*\n')
  await $.fs.write(file(main, stageId), JSON.stringify(next, null, 2))
  // only what the panel shows of each finding, and an id that is one
  const list = chosen.map(f => `- [${tr(lang, `sev_${f.severity}`)}] ${asShown(f.text, 600)}${/^[\w.-]{1,40}$/.test(f.id) ? ` (${f.id})` : ''}`).join('\n')
  await $.prompt.submit({ text: tr(lang, 'fixPrompt', { stage: stageId, r: r.round, list }) })
}
