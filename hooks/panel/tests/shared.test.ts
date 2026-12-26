/*
 * Tests for the panel's shared helpers: slug, language, repo detection from .git, the project's data
 * (project.ts: asked again only when a file changed) and the plan model made from them (plan-data.ts).
 * The helpers get a stand-in for the mod's $ (fs, session.cwd, plugin.root): in a test the
 * `$` parameter is the engine's, not the mod's.
 * Run: claude plugin test .   (from the repository root)
 */
import { expect, test } from 'claude-code/testing'
import { slug, findRepo } from '../repo'
import { langFrom, tr } from '../text'
import { planOf } from '../plan-data'
import { loadProject } from '../project'
import { project } from './harness'
import type { StageLine, StageMore } from '../project'
import type { SessionsSummary } from '../types'

const MAIN = 'C:/proj'

// A stand-in for the mod's $. `kinds` says which paths exist for fs.stat, and as what.
function fake(files: Record<string, string>, opts: { cwd?: string; kinds?: Record<string, 'file' | 'dir'> } = {}): any {
  const find = (p: string, map: Record<string, unknown>) => Object.entries(map).find(([k]) => p.replace(/\\/g, '/').endsWith(k))
  return {
    plugin: { root: 'C:/plugin' },
    session: { cwd: async () => opts.cwd ?? MAIN },
    fs: {
      read: async (p: string) => { const hit = find(p, files); if (!hit) throw new Error(`ENOENT ${p}`); return hit[1] },
      stat: async (p: string) => {
        const hit = find(p, opts.kinds ?? {})
        if (!hit) throw new Error(`ENOENT ${p}`)
        return { kind: hit[1], size: 1, mtimeMs: 0, isLink: false }
      },
    },
  }
}

test('slug turns part names into worktree names', async () => {
  expect(slug('Area admin')).toBe('area-admin')
  expect(slug('Vista Piàno!')).toBe('vista-piano')
  expect(slug('  Frontend & Backend  ')).toBe('frontend-backend')
})

test('language follows the setting: Italian when it starts with it', async () => {
  expect(langFrom('italian')).toBe('it')
  expect(langFrom('Italiano')).toBe('it')
  expect(langFrom('it')).toBe('it')
  expect(langFrom('en')).toBe('en')
  expect(langFrom(undefined)).toBe('en')
  expect(tr('it', 'stageOf', { n: 5, m: 7 })).toBe('tappa 5 di 7')
  expect(tr('en', 'stageOf', { n: 5, m: 7 })).toBe('stage 5 of 7')
})

test('findRepo: a .git folder is the main checkout, a .git file is a worktree', async () => {
  const child = fake({ 'area-admin/.git': `gitdir: ${MAIN}/.git/worktrees/area-admin\n` },
    { cwd: `${MAIN}/.claude/worktrees/area-admin`, kinds: { 'area-admin/.git': 'file' } })
  expect(await findRepo(child)).toEqual({ main: MAIN, worktree: 'area-admin' })
  // git names its entry "area-admin1" when an earlier worktree of that name was removed: the folder wins
  const reused = fake({ 'area-admin/.git': `gitdir: ${MAIN}/.git/worktrees/area-admin1\n` },
    { cwd: `${MAIN}/.claude/worktrees/area-admin`, kinds: { 'area-admin/.git': 'file' } })
  expect(await findRepo(reused)).toEqual({ main: MAIN, worktree: 'area-admin' })
  const mother = fake({}, { cwd: `${MAIN}/src`, kinds: { 'proj/.git': 'dir' } })
  expect(await findRepo(mother)).toEqual({ main: MAIN, worktree: null })
  expect(await findRepo(fake({}, { cwd: 'C:/nowhere' }))).toBeNull()
  // git's worktree.useRelativePaths: the gitdir is relative to the worktree folder (review round 2 of 3.5.1)
  const relative = fake({ 'area-admin/.git': 'gitdir: ../../../.git/worktrees/area-admin\n' },
    { cwd: `${MAIN}/.claude/worktrees/area-admin`, kinds: { 'area-admin/.git': 'file' } })
  expect(await findRepo(relative)).toEqual({ main: MAIN, worktree: 'area-admin' })
})

/** A stand-in for the mod's $ with a blueprint/ folder and the engine's command, counted. */
function folder(files: Record<string, number>, answer: () => { exitCode?: number; stdout?: string; stderr?: string; isStdoutTruncated?: boolean }) {
  const runs: string[][] = []
  const clock = { now: 0 }
  const $: any = {
    plugin: { root: 'C:/plugin' },
    clock: { now: async () => clock.now },
    fs: { list: async (dir: string) => {
      const below = Object.keys(files).filter(f => f.startsWith(`${dir}/`)).map(f => f.slice(dir.length + 1))
      if (below.length === 0) throw new Error('ENOENT')
      return [...new Set(below.map(f => f.split('/')[0]!))].map(name => below.includes(name)
        ? { name, kind: 'file', size: 1, mtimeMs: files[`${dir}/${name}`] } : { name, kind: 'dir', size: 0, mtimeMs: 0 })
    } },
    process: { run: async (argv: string[]) => { runs.push(argv); return { exitCode: 0, stdout: JSON.stringify(project()), stderr: '', ...answer() } } },
  }
  return { $, runs, clock }
}

test('the data are read again only when a file they come from changed', async () => {
  const files: Record<string, number> = { 'C:/p1/blueprint/plan.json': 1, 'C:/p1/blueprint/stages/fb.json': 1, 'C:/p1/blueprint/sessions/x.json': 1, 'C:/p1/.claude/worktrees/area-admin/blueprint/plans/fb.json': 1 }
  const { $, runs } = folder(files, () => ({}))
  const read = async () => { await loadProject($, 'C:/p1'); return runs.length }
  expect([await read(), await read()]).toEqual([1, 1])
  files['C:/p1/blueprint/sessions/x.json'] = 2 // changes all the time, and the panel reads it by itself
  expect(await read()).toBe(1)
  files['C:/p1/blueprint/stages/fb.json'] = 2
  expect(await read()).toBe(2)
  files['C:/p1/.claude/worktrees/area-admin/blueprint/plans/fb.json'] = 2 // a child ticked a step
  expect(await read()).toBe(3)
  expect(runs[0]).toEqual(['node', 'C:/plugin/store/cli.js', 'panel', '--project', 'C:/p1'])
})

test('no blueprint/ folder: nothing is run; an engine that fails throws, and is asked again after a minute or when a file changes', async () => {
  const none = folder({}, () => ({}))
  expect(await loadProject(none.$, 'C:/p2')).toBeNull()
  expect(none.runs).toEqual([])
  let answer: object = { exitCode: 1, stderr: 'broken\n' }
  const files = { 'C:/p3/blueprint/plan.json': 1 }
  const { $, runs, clock } = folder(files, () => answer)
  await expect(loadProject($, 'C:/p3')).rejects.toThrow('broken')
  clock.now = 5_000
  await expect(loadProject($, 'C:/p3')).rejects.toThrow('broken')
  expect(runs.length).toBe(1) // a project that cannot be read does not start a program every five seconds
  answer = { isStdoutTruncated: true }
  files['C:/p3/blueprint/plan.json'] = 2
  await expect(loadProject($, 'C:/p3')).rejects.toThrow('too much data')
  answer = {}
  clock.now = 65_000
  expect((await loadProject($, 'C:/p3'))?.plan?.project).toBe('sito-parrucchiere')
  expect(runs.length).toBe(3)
})

/** The plan model of the sample project with its third stage replaced. */
function model(line: Partial<StageLine> = {}, more?: StageMore, sessions?: SessionsSummary) {
  const p = project()
  p.plan!.stages[2] = { ...p.plan!.stages[2]!, ...line }
  if (more) p.stages.fb = more
  return planOf(p, sessions)!
}
const states = (m: ReturnType<typeof model>, i = 2) => m.stages[i]!.phases.map(p => p.state)

test('planOf: the phases of a finished, a running and a waiting stage; the current one', async () => {
  const plan = model()
  expect(plan.project).toBe('sito-parrucchiere')
  expect([plan.currentIndex, plan.stages.map(s => s.number)]).toEqual([2, [1, 2, 3, 4, 5]])
  expect(states(plan, 0)).toEqual(['done', 'done', 'done'])
  expect(states(plan, 1)).toEqual(['done', 'done', 'done', 'done'])
  expect(states(plan)).toEqual(['done', 'running', 'todo', 'todo', 'todo', 'todo'])
  expect(states(plan, 3)).toEqual(['todo', 'todo', 'todo'])
  expect(planOf(null)).toBeNull()
  expect(planOf({ ...project(), plan: null })).toBeNull()
})

test('a blocked child stops the running phase and makes it your turn', async () => {
  const plan = model({}, undefined, { kids: 2, blocked: [{ worktree: 'area-admin', reason: 'permission' }] })
  expect([states(plan)[1], plan.stages[2]!.yourTurn, plan.stages[2]!.waitingOn]).toEqual(['stopped', true, ['area-admin']])
})

test('a phase that needs the user is stopped; the simulated first use is Claude\'s (3.6.0)', async () => {
  const check = model({ phase: 'integrate' })
  expect([states(check)[5], check.stages[2]!.yourTurn]).toEqual(['stopped', true])
  const use = model({ phase: 'first_use' })
  expect([states(use)[4], use.stages[2]!.yourTurn]).toEqual(['running', false])
})

test('a skipped phase, and a stage closed before phases that did not exist yet (review round 2)', async () => {
  expect(states(model({ phase: 'integrate' }, { skipped: [{ id: 'first_use' }] }))[4]).toBe('skipped')
  expect(states(model({ status: 'done', phase: 'first_use' })).slice(4)).toEqual(['done', 'skipped'])
})

test('the context phase is never shown: a stage or a topic still in it is in the first phase after', async () => {
  const build = model({ phase: 'clarify' })
  expect([build.stages[2]!.phases.map(p => p.id).includes('clarify'), states(build)[0], build.stages[2]!.yourTurn]).toEqual([false, 'running', false])
  const talk = model({ type: 'discussion', phase: undefined }, { topics: [{ name: 'Uno', phase: 'clarify' }] })
  expect([states(talk)[0], talk.stages[2]!.topics[0]!.phase]).toEqual(['running', 'proposal'])
})

test('a topic says its own title and sentence; with neither, its name', async () => {
  const topics = [{ name: 'Prenotare e disdire', title: 'Prenotare', text: 'Si prenota dal telefono.' }, { name: 'Orari' }]
  expect(model({}, { topics }).stages[2]!.topics.map(t => [t.name, t.text, t.current])).toEqual([['Prenotare', 'Si prenota dal telefono.', true], ['Orari', undefined, false]])
})

test('the children belong to the running stage built in parallel; of two, to the one being worked on (issue 13)', async () => {
  const p = project()
  p.plan!.stages[0] = { ...p.plan!.stages[0]!, status: 'in_progress', phase: 'do' }
  const mixed = planOf(p, { kids: 2, blocked: [] })!
  expect([mixed.currentIndex, mixed.parallelIndex, mixed.stages[2]!.kids, mixed.stages[0]!.kids]).toEqual([0, 2, 2, 0])
  const indexOf = (...phases: string[]) => {
    const two = project()
    two.plan!.stages = phases.map((phase, i) => ({ id: `s${i}`, name: `s${i}`, type: 'implementation', status: 'in_progress', phase }))
    two.stages = { s0: { parts: ['Backend'] }, s1: { parts: ['Backend'] } }
    return planOf(two)!.parallelIndex
  }
  for (const phase of ['build', 'test', 'review']) expect(indexOf('integrate', phase)).toBe(1)
  expect([indexOf('first_use', 'build'), indexOf('build', 'build'), indexOf('integrate', 'integrate'), indexOf('integrate', 'plan')]).toEqual([1, 0, 0, 0])
})

test('a file that cannot be read is looked at too, and so are the decisions kept beside blueprint/', async () => {
  let broken = ['blueprint/reviews/fb.json']
  const files: Record<string, number> = { 'C:/p4/blueprint/plan.json': 1, 'C:/p4/blueprint/reviews/fb.json': 1, 'C:/p4/vault-x/a.md': 1 }
  const { $, runs } = folder(files, () => ({ stdout: JSON.stringify({ ...project(), broken }) }))
  const read = async () => (await loadProject($, 'C:/p4'))!.broken.length
  expect([await read(), await read()]).toEqual([1, 1])
  broken = []
  files['C:/p4/blueprint/reviews/fb.json'] = 2 // mended: the line that says so must go
  expect(await read()).toBe(0)
  await read()
  const before = runs.length
  files['C:/p4/blueprint/reviews/fb.json'] = 3
  await read()
  expect(runs.length).toBe(before) // nothing broken: the reviews are read by the panel itself
  files['C:/p4/vault-x/a.md'] = 2
  await read()
  expect(runs.length).toBe(before + 1)
})
