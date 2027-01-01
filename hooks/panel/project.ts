/*
 * The project's data as the panel draws it, whatever format the project keeps it in: `node
 * store/cli.js panel` (store/panel.js) reads the JSON files, or an old project's Markdown, and
 * answers one object. It runs only when a file it comes from changed (name, size or time), so a
 * refresh every five seconds costs a few folder listings. A project without a blueprint/ folder is
 * never asked about. `$` is the mod's engine interface, always passed as a parameter.
 */
export type Test = { run?: string; covers?: string }
export type Step = { id?: string; title: string; words?: string; done?: boolean }
export type Task = { id?: string; title?: string; words?: string; steps?: Step[] }
export type Letter = { id?: string; title: string; words?: string; session?: string; tests?: Test[]; no_tests?: string; done_when?: string[]; tasks?: Task[] }
/** `test_all`: the command that runs every test together; its counts are of no letter. */
export type BuildPlan = { letters: Letter[]; test_all?: string }

export type Option = { name: string; words?: string; pros?: string; cons?: string }
export type Question = { id: string; question: string; options?: Option[]; recommended?: string; why?: string; risks?: string; chosen?: string }
export type Topic = { name: string; title?: string; text?: string; done?: boolean; phase?: string; postponed?: string; questions?: Question[] }
export type Check = { what: string; how?: string; outcome: 'ok' | 'failed' | 'not_tried' }
export type Piece = { name: string; words?: string; state: 'todo' | 'doing' | 'done'; file?: string }
export type Comment = { text: string; by?: string; date?: string; then?: string; where?: string; answer?: string }
/** Everything a stage says besides its line in the plan; the fields are in store/schema.js. */
export type StageMore = {
  goal?: string; outcome?: string; closed?: string
  skipped?: { id: string; reason?: string }[]; topics?: Topic[]; parts?: string[]
  start?: string[]; tries?: string[]; changes?: { title: string; text?: string }[]; checks?: Check[]
  files?: { name: string; at: string; words?: string }[]; pull_request?: string; release?: { version?: string; at?: string; date?: string }
  audience?: string; format?: string; length?: string; message?: string; limits?: string; place?: string
  pieces?: Piece[]; plan_b?: string; comments?: Comment[]
}
export type StageLine = { id: string; name: string; type: string; status: string; phase?: string; deadline?: string }

export type Change = { stage?: string; date?: string; before?: string; why?: string }
export type StoredDecision = {
  id: string; type?: string; about?: string; question?: string; title?: string; short?: string; more?: string; important?: boolean
  choice?: string; why?: string; hard?: boolean; by?: string; date?: string; stage?: string; changes?: Change[]; retired?: unknown
}
type Named = { id: string; name?: string; title?: string }

export type LoopPhase = { id: string; optional?: boolean; user?: boolean }
export type Loops = Record<string, { cycle: string; phases: LoopPhase[] }>

export type Project = {
  plan: { project?: string; stages: StageLine[] } | null
  stages: Record<string, StageMore>
  plans: Record<string, BuildPlan>
  decisions: { areas?: Named[]; decisions?: StoredDecision[] }
  architecture: { elements?: Named[] }
  contracts: { contracts?: Named[] }
  loops: Loops
  /** per stage, the parts whose session has its worktree, each with the steps it ticked in its own copy */
  children: Record<string, Record<string, string[]>>
  /** the folder of each stage in blueprint/stages/; null for a project still in Markdown */
  folders: Record<string, string> | null
  /** per decision, the names of the decisions and stages that rest on it */
  impact?: Record<string, string[]>
  broken: string[]
}

/** Folders of blueprint/ that are not data, and those the panel reads by itself or never shows. */
const NOT_DATA = ['archive', 'reader', 'md', 'sessions']
const ASIDE = new Set([...NOT_DATA, 'checks', 'reviews', 'documents'])
const ASIDE_FILE = /^(?:review|tests(?:--.+)?|analysis|full-plan)\.json$/
/** With a file that cannot be read every folder is looked at: the line that says so goes when the file is mended. */
const NOT_DATA_ONLY = new Set(NOT_DATA)
/** After a failure the engine is asked again when a file changes, or after this long. */
const RETRY_MS = 60_000
type Entry = { name: string; kind: string; size: number; mtimeMs: number; isLink?: boolean }

function list($: any, dir: string): Promise<Entry[]> {
  return $.fs.list(dir).catch(() => [])
}

/** Every data file under a folder with its size and time: another text means something changed. */
async function print($: any, dir: string, aside = ASIDE, depth = 0): Promise<string> {
  const lines = await Promise.all((await list($, dir)).map(async e => {
    if (e.isLink) return ''
    if (e.kind === 'dir') return depth > 5 || aside.has(e.name) ? '' : print($, `${dir}/${e.name}`, aside, depth + 1)
    if (aside === ASIDE && ASIDE_FILE.test(e.name)) return ''
    return /\.(?:json|md)$/.test(e.name) ? `${dir}/${e.name} ${e.size} ${e.mtimeMs}` : ''
  }))
  return lines.filter(Boolean).join('\n')
}

/** The child sessions' worktrees: which are there (an emptied one is not), and the plans they tick. */
async function printChildren($: any, main: string): Promise<string> {
  const root = `${main}/.claude/worktrees`
  const each = (await list($, root)).filter(e => e.kind === 'dir').map(async e => {
    const isThere = (await list($, `${root}/${e.name}`)).length > 0
    if (!isThere) return ''
    const plans = await Promise.all(['stages', 'plans'].map(f => print($, `${root}/${e.name}/blueprint/${f}`))) // «plans» before 4.0.0
    return [e.name, ...plans].join('\n')
  })
  return (await Promise.all(each)).filter(Boolean).join('\n')
}

async function ask($: any, main: string): Promise<Project> {
  const root: string = $.plugin.root
  const out = await $.process.run(['node', `${root}/store/cli.js`, 'panel', '--project', main], { cwd: root, timeoutMs: 30_000 })
  if (out.exitCode || out.isStdoutTruncated) throw new Error(String(out.stderr || 'the project has too much data').trim())
  return JSON.parse(out.stdout)
}

/** Decisions of the first versions, in a folder of their own beside blueprint/. */
async function printVault($: any, main: string): Promise<string> {
  const vaults = (await list($, main)).filter(e => e.kind === 'dir' && !e.isLink && e.name.startsWith('vault-'))
  return (await Promise.all(vaults.map(e => print($, `${main}/${e.name}`)))).join('\n')
}

let seen: { main: string; print: string; data: Promise<Project>; isBroken?: boolean; failedAt?: number } | null = null

/** The project's data, or null when it keeps none; throws when it cannot be read (the caller keeps the last good one). */
export async function loadProject($: any, main: string): Promise<Project | null> {
  const own = await print($, `${main}/blueprint`, seen?.isBroken ? NOT_DATA_ONLY : ASIDE)
  if (!own) return null
  const now = [own, await printChildren($, main), await printVault($, main)].join('\n')
  const at: number = await $.clock.now()
  const isOver = seen?.failedAt !== undefined && at - seen.failedAt >= RETRY_MS
  if (seen?.main !== main || seen.print !== now || isOver) seen = { main, print: now, data: ask($, main) }
  const mine = seen
  try {
    const data = await mine.data
    mine.isBroken = data.broken.length > 0
    return data
  } catch (e) {
    mine.failedAt ??= at
    throw e
  }
}

/** The folder of each stage, or null in a project still in Markdown. The data just read are used: nothing is asked again. */
export async function foldersOf($: any, main: string): Promise<Record<string, string> | null> {
  const data = seen?.main === main ? await seen.data : await loadProject($, main)
  return data?.folders ?? null
}
