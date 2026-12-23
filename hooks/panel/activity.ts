/*
 * What the main session is doing (letter A of stage «Il pannello come cruscotto»): the tool it is
 * using and since when, or since when it has been still. A tool.call hook keeps it in module
 * memory, so the «Adesso» card and the Sessioni view can say «Bash da 2 min». `last` is the latest tool
 * started, kept between one call and the next.
 * Calls made by a subagent (they carry an agentId) are not the session's own. Calls may overlap:
 * every call running is kept, the latest one started is the one shown, and the session is still
 * only when none is left.
 * Children write their own status files (status-writer.ts); this is only for the session the
 * panel runs in. A reload starts it over: until the next tool call, nothing is known.
 */
export type Activity = { tool: string | null; since: number | null; idleSince: number | null; last: string | null }

const running = new Map<number, { tool: string | null; since: number | null }>()
let tokens = 0
let idleSince: number | null = null
let last: string | null = null

export function activity(): Activity {
  const latest = [...running.values()].pop()
  return latest ? { tool: latest.tool, since: latest.since, idleSince: null, last } : { tool: null, since: null, idleSince, last }
}

const clock = async ($: any): Promise<number | null> => { try { return await $.clock.now() } catch { return null } }

/** The hook itself, apart so a test can call it with its own clock and calls. */
export async function track($: any, e: any, next: any): Promise<any> {
  if (e?.agentId) return next(e) // a subagent's call is not what the session itself is doing
  const token = ++tokens
  const tool = typeof e?.tool === 'string' ? e.tool : null
  running.set(token, { tool, since: await clock($) })
  last = tool ?? last
  try {
    return await next(e)
  } finally {
    running.delete(token)
    if (running.size === 0) idleSince = await clock($)
  }
}

export function registerActivity(on: any): void {
  // every tool: a matcher, because the engine takes one tool.call hook without one (status-writer.ts)
  on('tool.call', { tool: /./ }, track)
}
