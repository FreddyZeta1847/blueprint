/*
 * Blueprint's data as tools of the model: read, save, move, tick. They are there only in a project
 * with a blueprint/ folder, so nobody else pays for their descriptions, and no process waits behind
 * them: each call runs store/cli.js once, which holds every rule. The permission check stays the
 * session's own. Without the mod, the same is done from the command line (store/cli.js).
 */
import { findRepo } from './repo'

const KINDS = ['stage', 'stages', 'plan', 'decision', 'change', 'area', 'element', 'group', 'architecture', 'contract', 'path', 'context', 'document', 'note', 'review', 'tests']
const text = (description: string) => ({ type: 'string', description })
const STAGE = text('stage id; the one in progress when left out')

const TOOLS = [
  {
    name: 'read', isReadOnly: true, isConcurrencySafe: true,
    description: 'Reads Blueprint\'s data (blueprint/: plan, stages, build plans, decisions, architecture, contracts, documents), one piece at a time, as short text. Use it instead of opening the JSON files. With no input it says where the work is. '
      + 'what: now | stages | stage | plan (part: "A", "A1", "technical", "open") | decisions (with filters) | decision | areas | area | architecture | element | contracts | contract | path | context | documents | document | review | checks | history | missing (what is not written yet) | search (id: the words) | fields (id: a kind; what `save` accepts) | rules (id: a phase).',
    inputSchema: {
      type: 'object',
      properties: {
        what: text('what to read'), id: text('its id: a stage, a decision, a kind…'), part: text('for plan'),
        stage: text('filter'), topic: text('filter'), type: { type: 'string', enum: ['behaviour', 'architecture', 'contract'] }, about: text('filter: an area, element or contract'),
        by: text('filter: user, claude…'), hard: { type: 'boolean' }, important: { type: 'boolean' }, text: text('filter: words to find'),
      },
    },
  },
  {
    name: 'save', isReadOnly: undefined, isConcurrencySafe: undefined,
    description: 'Adds or changes one thing in Blueprint\'s data, or a list of the same kind (all or nothing). Only the fields given change; null takes one away. It checks everything and says what is wrong. Before writing a kind for the first time: read fields <kind>. '
      + 'A plan: data {stage, text}, the text in the format of blueprint:implementation-planning. A new decision: kind "decision". One that is there and gets another choice: kind "change", {id, choice, because, by (who decides it now; needed unless it was yours), and the words that change}; what it was before is kept by itself.',
    inputSchema: {
      type: 'object', required: ['kind', 'data'],
      properties: {
        kind: { type: 'string', enum: KINDS }, data: { type: ['object', 'array'], description: 'the fields, or a list of records' },
        ok: { type: 'boolean', description: 'true only when the user has just agreed to change something already finished' },
        seen: text('for a new decision: the code given with the list of the known ones, once you have read it'),
      },
    },
  },
  {
    name: 'move', isReadOnly: undefined, isConcurrencySafe: undefined,
    description: 'Opens a stage, moves it (or a topic of a discussion) to a phase, closes it or leaves it for later. It answers with what the new phase must leave and its rules: follow them.',
    inputSchema: {
      type: 'object', required: ['to'],
      properties: {
        to: text('open | a phase of the stage\'s loop | done | postponed'), stage: STAGE, topic: text('in a discussion: the topic\'s name or number'),
        outcome: text('with done: how it ended, in plain words: a stage in one or two sentences, a topic in one of at most 160 characters'), reason: text('with postponed: why'),
        skip: { type: 'object', description: 'an optional phase left out: {id, reason}', properties: { id: { type: 'string' }, reason: { type: 'string' } } },
        ok: { type: 'boolean', description: 'true only when the user has just agreed to it' },
      },
    },
  },
  {
    name: 'tick', isReadOnly: undefined, isConcurrencySafe: undefined,
    description: 'Marks sub-tasks of the build plan as done, as soon as each one is; in a quick task or a delivery, its topics by name. A session that builds one part ticks its own; the main session carries them over with `from`.',
    inputSchema: {
      type: 'object',
      properties: {
        steps: { type: 'array', items: { type: 'string' }, description: 'like ["A1.1"]; "A1" or "A" means all of its own' }, stage: STAGE,
        from: text('a part: carry over what its session ticked'), undo: { type: 'boolean' },
      },
    },
  },
]

let isThere = false

/** Registers the tools once the project has a blueprint/ folder; asked again at every refresh. */
export async function offerTools($: any, cwd: string): Promise<void> {
  if (isThere) return
  const main = (await findRepo($, cwd))?.main ?? cwd
  if (!(await $.fs.exists(`${main}/blueprint`).catch(() => false))) return
  isThere = true
  for (const { isReadOnly, isConcurrencySafe, ...tool } of TOOLS) {
    await $.tool.register({ ...tool, isDeferred: false, ...(isReadOnly && { isReadOnly }), ...(isConcurrencySafe && { isConcurrencySafe }) }).catch(() => { isThere = false })
  }
}

/** One call, run by the command line of the plugin; a refusal is told as the call's error. */
async function serve($: any, tool: string, e: any): Promise<any> {
  // the tool's arguments ride beside the engine's own fields
  const { tool: _tool, tool_use_id: _id, agentId: _agent, requestMeta: _meta, ...input } = e
  const [cwd, session, env] = [await $.session.cwd(), await $.session.id(), await $.process.hookEnv().catch(() => undefined)]
  // from the plugin's folder: on Windows a node.exe left in the project's one would run instead
  const run = await $.process.run(['node', `${$.plugin.root}/store/cli.js`, 'call'], {
    cwd: $.plugin.root, ...(env && { env }), timeoutMs: 30_000, stdin: JSON.stringify({ tool, input, cwd, session }),
  }).catch((why: unknown) => ({ stdout: '', stderr: String((why as any)?.message ?? why) }))
  try {
    const answer = JSON.parse(run.stdout)
    return answer.ok ? { result: answer.text } : { deny: answer.text }
  } catch {
    return { deny: `Blueprint's tool did not answer: ${String(run.stderr || 'no reason given').trim().slice(0, 400)}. The same command, from Bash: node "${$.plugin.root}/store/cli.js" help` }
  }
}

export function registerTools(on: any): void {
  on('tool.run', { tool: 'mcp__blueprint__read' }, ($: any, e: any) => serve($, 'read', e))
  on('tool.run', { tool: 'mcp__blueprint__save' }, ($: any, e: any) => serve($, 'save', e))
  on('tool.run', { tool: 'mcp__blueprint__move' }, ($: any, e: any) => serve($, 'move', e))
  on('tool.run', { tool: 'mcp__blueprint__tick' }, ($: any, e: any) => serve($, 'tick', e))
}
