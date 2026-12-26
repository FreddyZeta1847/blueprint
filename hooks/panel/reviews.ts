/*
 * The review's findings (groups E and F of stage «Test e revisione»). The main session runs the
 * review tools chosen at the stage's opening, writes what they found to
 * review.json in the stage's folder (format below; places.ts says where) and fixes it at once: the findings are written
 * `sent` (being fixed), then `fixed`. Since 3.9.0 nothing waits for a press or a countdown. Only a
 * finding left `open` is the user's: a serious one of the third and last round. For those the panel
 * has «Correggi» / «Correggi tutto», which send them to Claude with $.prompt.submit (a turn of its
 * own once the session is idle) and mark them `sent` in the file before the prompt goes.
 */
import type { Lang } from './types'
import { tr } from './text'
import { SAFE_ID } from './repo'
import { asShown } from './pieces'
import { keepOut, placeOf, writeHere } from './places'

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
  return [...(r.history ?? []), r].flatMap(h => h.findings.map(f => ({ ...f, round: h.round })))
}

export const MAX_ROUNDS = 3

// The file may be written by hand: what is not of its kind is left out, or would stop the drawing.
const list = (v: unknown): any[] => (Array.isArray(v) ? v : [])
const isText = (v: unknown): v is string => typeof v === 'string'
const sound = (f: Finding): Finding => ({
  ...f, id: String(f.id ?? ''), tool: String(f.tool ?? ''), fix: isText(f.fix) ? f.fix : undefined,
  severity: ['high', 'medium', 'low'].includes(f.severity) ? f.severity : 'medium',
})
const soundRound = (r: any): PastRound => ({
  ...r, round: Number(r.round) || 1, tools: list(r.tools).filter(isText), findings: list(r.findings).filter(f => isText(f?.text)).map(sound),
})

async function readFile($: any, main: string, stageId: string): Promise<any> {
  try {
    const at = await placeOf($, main, stageId)
    return at && JSON.parse(await $.fs.read(`${at.reviewDir}/${at.reviewFile}`))
  } catch { return null }
}

export async function readReviews($: any, main: string, stageId: string): Promise<Reviews | null> {
  if (!SAFE_ID.test(stageId)) return null
  const r = await readFile($, main, stageId)
  return Array.isArray(r?.findings) ? { ...soundRound(r), history: list(r.history).filter(h => Array.isArray(h?.findings)).map(soundRound) } as Reviews : null
}

export const openOnes = (r: Reviews) => r.findings.filter(f => f.status === 'open')
/**
 * The user's turn: findings still open after MAX_ROUNDS rounds in a row with findings. A clean round
 * starts the count again (3.6.0): rounds that all found something keep counting, even across a
 * correction.
 */
export function stuck(r: Reviews): boolean {
  if (openOnes(r).length === 0) return false
  const before = [...(r.history ?? [])].sort((a, b) => b.round - a.round).slice(0, MAX_ROUNDS - 1)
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
  const chosenIds = new Set(chosen.map(f => f.id))
  const at = (await placeOf($, main, stageId))! // it was just read there
  await keepOut($, main, at, at.reviewDir)
  await mark($, main, stageId, chosenIds, 'sent')
  // only what the panel shows of each finding, and an id that is one
  const lines = chosen.map(f => `- [${tr(lang, `sev_${f.severity}`)}] ${asShown(f.text, 600)}${/^[\w.-]{1,40}$/.test(f.id) ? ` (${f.id})` : ''}`).join('\n')
  try {
    await $.prompt.submit({ text: tr(lang, 'fixPrompt', { where: at.reviewIn, r: r.round, list: lines }) })
  } catch {
    await mark($, main, stageId, chosenIds, 'open') // Claude never got it: the button comes back
    await $.ui.toast(tr(lang, 'notSent'))
  }
}

/** Writes the status of some findings of the last round; everything else in the file stays as it is. */
async function mark($: any, main: string, stageId: string, ids: Set<string>, status: 'open' | 'sent'): Promise<void> {
  const r = await readFile($, main, stageId)
  if (!Array.isArray(r?.findings)) return // gone or half written meanwhile: never put an empty one in its place
  const findings = r.findings.map((f: any) => (ids.has(String(f?.id ?? '')) ? { ...f, status } : f))
  const at = (await placeOf($, main, stageId))!
  await writeHere($, main, `${at.reviewDir}/${at.reviewFile}`, JSON.stringify({ ...r, findings }, null, 2))
}
