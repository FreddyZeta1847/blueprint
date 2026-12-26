/*
 * Test results per letter of the build plan (a «group»). When a session
 * runs a Bash or PowerShell command while its implementation stage is in the build, test or review phase,
 * and the command belongs to a group (it is one of the letter's test commands), the output is
 * read and the group's counts are written, under the letter's name («A»); those of the command that
 * runs everything (the plan's `test_all`) under «all». Each session writes its own file in the stage's
 * folder, tests.json or tests--<worktree>.json (places.ts), so two children never overwrite each other; the reader keeps, per group, the most recent result. In the test phase the main session
 * re-runs everything after the merge, so its results are the newest and take the children's place.
 * A count Claude gives itself (`save tests`, source «told») stands for output the reader could not read.
 * A command that ends with an error is read too (outputOf): red tests make most runners exit so.
 */
import { SAFE_ID, findRepo, slug } from './repo'
import { loadProject } from './project'
import { keepOut, placeOf, writeHere } from './places'
import { planOf } from './plan-data'
import { groupKey, readSteps } from './plan-steps'
import { parseTestOutput } from './test-output'
import type { Count, TestOutput } from './test-output'
import type { StageModel } from './types'

/** `runs`: a letter with more than one command keeps the counts of each. */
export type GroupResult = Count & { source: 'seen' | 'told'; at: string; runs?: Record<string, Count & { at: string }> }
type ChecksFile = { v: 1; stage?: string; groups: Record<string, GroupResult> }

// review too: its findings are fixed in place (3.6.0), and so are the tests they break
const RECORDED_PHASES = new Set(['build', 'test', 'review'])
const TEST_FILE = /\.(?:test|spec)\.[cm]?[jt]sx?$/

/** The command that runs every test together: its counts are of no letter. */
export const ALL = 'all'
/** The letter a count is of; before 4.0.0 it was kept under «A. Title». */
const groupOf = (name: string) => /^([A-Z]{1,2})\.\s/.exec(name)?.[1] ?? name

/** Every session's results for a stage, newest per group. */
export async function readChecks($: any, main: string, stageId: string): Promise<Record<string, GroupResult>> {
  const at = await placeOf($, main, stageId).catch(() => null)
  const entries: { name: string; kind: string }[] = at ? await $.fs.list(at.testsDir).catch(() => []) : []
  const out: Record<string, GroupResult> = {}
  for (const entry of entries) {
    if (entry.kind !== 'file' || !at!.isTests(entry.name)) continue
    const file: ChecksFile | null = await $.fs.read(`${at!.testsDir}/${entry.name}`).then(JSON.parse).catch(() => null)
    if (file?.stage && file.stage !== stageId) continue // left there by another stage, when the branch changed
    for (const [name, raw] of Object.entries(file?.groups ?? {})) {
      const group = groupOf(name)
      // a file Claude wrote by hand may miss a field: never let it break the view
      if (typeof raw?.passed !== 'number' || typeof raw?.total !== 'number') continue
      const r: GroupResult = { ...raw, failed: Array.isArray(raw.failed) ? raw.failed : [], at: String(raw.at ?? '') }
      if (!out[group] || out[group]!.at < r.at) out[group] = r
    }
  }
  return out
}

/**
 * The stage's tests as one count: the command that runs them all, when it was run and no letter is
 * red; else the letters added up (one test may be in both: they are never added together).
 */
export function wholeOf(results: Record<string, GroupResult>): Count & { at: string } {
  const { [ALL]: all, ...letters } = results
  const each = Object.values(letters)
  const sum = {
    passed: each.reduce((n, r) => n + r.passed, 0), total: each.reduce((n, r) => n + r.total, 0),
    failed: each.flatMap(r => r.failed), at: each.map(r => r.at).sort().pop() ?? '',
  }
  return all && all.total > 0 && sum.passed === sum.total ? all : sum
}

/** A command as typed, without rtk's prefix and with single spaces. */
const bare = (command: string) => command.trim().replace(/^rtk\s+(?:proxy\s+)?/, '').replace(/\s+/g, ' ')

/** A redirection (`2>&1`, `>out.txt`, `2> err.log`'s first word): ignored after a group's command. */
const REDIRECT = /^\d*>>?(?:&\d+)?\S*$|^\d*<\S*$/

/**
 * A flag's value («-k smoke», «--timeout 20000»): a word that is not itself a flag, a path or a
 * file name, so «pytest tests --lf tests/x.py» still runs another file and is not the key's.
 */
const flagValue = (w: string | undefined) => w !== undefined && !w.startsWith('-') && !/[\\/]|\.\w+$/.test(w)

/** A flag that leaves some of the tests out: such a run is not the letter's, nor everybody's. Capitals count in the short ones: Maven's «-T» is its threads. */
const NARROWS = [/^(?:-[ktgm]|-run|-Dtest)(?:=|$)|^-k\w/, /^--(?:filter|f?grep|tests?|test-?name-?pattern|test-?path-?pattern|lf|last-failed|only[\w-]*|changed|related)(?:=|$)/i]
const PYTHON = /py(?:thon)?[\d.]*(?:\.exe)?$/i
const isNarrow = (words: string[]) => words.some((w, i) => NARROWS.some(n => n.test(w))
  && !/^\d+$/.test(words[i + 1] ?? '') // «-t 5000» is a time
  && !(w === '-m' && PYTHON.test(words[i - 1] ?? ''))) // «python -m pytest»

/** Flags (with their value), and redirections only (a bare `>` takes the next word as its file). */
function onlyFlags(rest: string[]): boolean {
  if (isNarrow(rest)) return false
  for (let i = 0; i < rest.length; i++) {
    const w = rest[i]!
    if (/^\d*(?:>>?|<)$/.test(w)) { i++; continue }
    if (REDIRECT.test(w)) continue
    if (!w.startsWith('-')) return false
    // «--» ends the flags: what follows are arguments, never a value
    if (w !== '--' && !w.includes('=') && flagValue(rest[i + 1])) i++
  }
  return true
}

/**
 * Whether the command runs exactly the key's tests: in one of its parts (split on &&, ||, ; and |)
 * the key's words appear in a row with only flags or redirections after them; a launcher before
 * them is fine («python -m pytest tests/ml -q 2>&1 | tail -5»). «pytest tests/ml» is not run by
 * «pytest tests/ml/test_x.py».
 */
function runsKey(command: string, key: string): boolean {
  const k = bare(key).split(' ')
  return command.split(/&&|\|\||;|\|/).map(part => bare(part).split(' ')).some(words => {
    for (let i = 0; i + k.length <= words.length; i++) {
      const same = k.every((w, j) => words[i + j] === w)
      if (same && onlyFlags(words.slice(i + k.length))) return true
    }
    return false
  })
}

/** The counts of one of a letter's test commands: its test file's own block, or the whole run when it is what ran. */
function countOf(run: string, command: string, out: TestOutput): Count | null {
  const base = run.split(/[\\/]/).pop()!
  if (TEST_FILE.test(base) && out.files[base] && !isNarrow(bare(command).split(' '))) return out.files[base]!
  return runsKey(command, run) ? out : null
}

/**
 * A letter's counts after this run: each of its commands keeps its own, so that one never run, or still
 * red, is not hidden by the last. A run that is of two of them is added once.
 */
function withRun(runs: string[], command: string, out: TestOutput, at: string, before?: GroupResult): GroupResult {
  const kept: Record<string, Count & { at: string }> = {}
  const added = new Set<Count>()
  for (const run of runs) {
    const count = countOf(run, command, out)
    if (!count) { if (before?.runs?.[run]) kept[run] = before.runs[run]!; continue }
    kept[run] = added.has(count) ? { passed: 0, total: 0, failed: [], at } : { passed: count.passed, total: count.total, failed: count.failed, at }
    added.add(count)
  }
  const each = Object.values(kept)
  return {
    passed: each.reduce((n, c) => n + c.passed, 0), total: each.reduce((n, c) => n + c.total, 0), failed: each.flatMap(c => c.failed),
    source: 'seen', at, ...(runs.length > 1 && { runs: kept }),
  }
}

/** The stage this session works on: the parallel one in a child, the current one in the main session. */
async function stageOf($: any, main: string, child: boolean): Promise<StageModel | null> {
  const plan = planOf(await loadProject($, main))
  if (!plan) return null
  const ok = (s?: StageModel): s is StageModel => !!s && SAFE_ID.test(s.id) && s.type === 'implementation' && s.status === 'in_progress' && RECORDED_PHASES.has(s.phase ?? '')
  if (child) { const s = plan.stages[plan.parallelIndex]; return ok(s) ? s : null }
  // the main session: the first stage being built, tested or reviewed, not merely the first one open (an
  // earlier stage may still wait at «integrate» for its pull request)
  // a stage built in parallel is the children's while they build it (their worktrees exist); the
  // main session counts it in its test and review phases, or when it builds the stage alone
  for (const s of plan.stages) {
    if (!ok(s)) continue
    if (s.independentParts.length === 0 || s.phase === 'test' || s.phase === 'review') return s
    const kids = await Promise.all(s.independentParts.map(p => $.fs.exists(`${main}/.claude/worktrees/${slug(p)}`).catch(() => false)))
    if (!kids.some(Boolean)) return s
  }
  return null
}

/** What Claude reads when a test run counted for no group. */
export const missNote = (stageId: string, out: Count) =>
  `[Blueprint] This command printed a test summary (${out.passed} of ${out.total} passed) but it is not the test command of any letter of the plan of «${stageId}», so the panel did not count it. Run a letter's command as the plan writes it (a launcher before it, flags, pipes and redirections after it are fine), or correct the command in the plan (the one that runs everything is the plan's own: «- All tests (command)»).`

/**
 * Records a command's test counts. Says what happened, so the hook can tell Claude when a test run
 * counted for no group (a key that does not match, or a command not written as in the plan):
 * otherwise the panel would show old numbers as if they were new.
 */
export async function recordRun($: any, command: string, output: string): Promise<{ note?: string }> {
  const out = parseTestOutput(output)
  const repo = out && await findRepo($, String(await $.session.cwd()).replace(/\\/g, '/'))
  const stage = repo && await stageOf($, repo.main, !!repo.worktree)
  if (!out || !repo || !stage) return {}
  const at = new Date(await $.clock.now()).toISOString()
  const hit = readSteps(stage).map(l => ({ key: groupKey(l), runs: l.tests.flatMap(t => t.run ?? []) })).filter(l => l.runs.some(run => countOf(run, command, out)))
  const everything = stage.plan?.test_all ? countOf(stage.plan.test_all, command, out) : null
  if (!hit.length && !everything) {
    // only a known runner's summary is surely a test run: «2 failed attempts» in a git log is not
    return out.sure && !isNarrow(bare(command).split(' ')) ? { note: missNote(stage.id, out) } : {}
  }
  const place = await placeOf($, repo.main, stage.id)
  if (!place) return {}
  const path = `${place.testsDir}/${place.testsFile(repo.worktree ?? 'main')}`
  await inTurn(async () => {
    const before: ChecksFile | null = await $.fs.read(path).then(JSON.parse).catch(() => null)
    // left there by another stage, when the branch changed: not this one's
    const old = !before?.stage || before.stage === stage.id ? before?.groups ?? {} : {}
    const found = Object.fromEntries(hit.map(l => [l.key, withRun(l.runs, command, out, at, old[l.key])]))
    if (everything) found[ALL] = { passed: everything.passed, total: everything.total, failed: everything.failed, source: 'seen', at }
    await keepOut($, repo.main, place, place.testsDir)
    await writeHere($, repo.main, path, JSON.stringify({ ...(place.isOld ? {} : { stage: stage.id }), v: 1, groups: { ...old, ...found } }))
  })
  return {}
}

// Writes of the counts one after the other: two test commands that end together must not read the
// same old file and drop each other's group.
let queue: Promise<void> = Promise.resolve()
function inTurn(write: () => Promise<void>): Promise<void> {
  queue = queue.then(write, write)
  return queue
}

/**
 * What a Bash or PowerShell call printed: stdout and stderr when it answered, or the text the model
 * read when it ended with an error (red tests make most runners exit with an error, and those are
 * exactly the runs the panel must count). Null when there is nothing to read.
 */
export function outputOf(result: any): string | null {
  if (result?.isError === true) {
    if (typeof result.text === 'string') return result.text
    return typeof result.result === 'string' ? result.result : null
  }
  const stdout = result?.result?.stdout
  return typeof stdout === 'string' ? `${stdout}\n${result.result.stderr ?? ''}` : null
}

export function registerTestRecorder(on: any): void {
  on('tool.call', { tool: /^(?:Bash|PowerShell)$/ }, async ($: any, e: any, next: any) => {
    const result = await next(e)
    const output = outputOf(result)
    if (typeof e.command !== 'string' || output === null) return result
    // never fails the tool call: an error becomes a note for Claude instead of a silent stop
    const { note } = await recordRun($, e.command, output)
      .catch((err: unknown) => ({ note: `[Blueprint] The panel could not record these test counts: ${String((err as any)?.message ?? err).slice(0, 200)}` }))
    return note ? { ...result, context: [...(result.context ?? []), note] } : result
  })
}
