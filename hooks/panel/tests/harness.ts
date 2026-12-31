/*
 * Test harness of the panel's tests: engine(on, world) answers the engine events the mod raises from
 * a fake project — files (paths matched exactly under MAIN), .git, settings, the sessions list, a mock
 * clock — and records what the mod did: commands, panes, status lines, pushes, file writes, copies,
 * toasts, option changes.
 * The project's data are one object (project(), the shape `node store/cli.js panel` prints), kept whole
 * in the fake blueprint/plan.json: the fake engine prints that file, so a test that rewrites it changes
 * the project. Mods have no file delete: old status files are ignored by the reader and deleted by the
 * main session at stage close. Staleness uses updatedAt, never mtime.
 */
import { mock } from 'claude-code/testing'
import type { BuildPlan, Project, StageLine, StageMore } from '../project'

export const MAIN = 'C:/proj'

export const LOOP_TYPES: Project['loops'] = {
  discussion: { cycle: 'per_step', phases: [{ id: 'clarify' }, { id: 'proposal' }, { id: 'convergence', user: true }, { id: 'decision' }, { id: 'recap' }] },
  implementation: { cycle: 'per_stage', phases: [{ id: 'clarify' }, { id: 'plan', user: true }, { id: 'build' }, { id: 'test' }, { id: 'review' }, { id: 'first_use', optional: true }, { id: 'integrate', user: true }] },
  delivery: { cycle: 'per_stage', phases: [{ id: 'clarify' }, { id: 'prepare' }, { id: 'rehearse', user: true, optional: true }, { id: 'deliver', user: true }, { id: 'feedback' }] },
  quick_task: { cycle: 'per_stage', phases: [{ id: 'clarify' }, { id: 'do' }, { id: 'check' }, { id: 'report' }] },
}

export const LONG_NAME = 'Una tappa con un nome lunghissimo che non entra nel pannello stretto e deve essere tagliata con i puntini finali'

/** The sample project: a hairdresser's site, its third stage in progress with two parts. */
export function project(phase = 'build'): Project {
  return {
    plan: { project: 'sito-parrucchiere', stages: [
      { id: 'repo', name: 'Repository e struttura', type: 'quick_task', status: 'done', phase: 'report' },
      { id: 'db', name: 'Database: scelte', type: 'discussion', status: 'done' },
      { id: 'fb', name: 'Frontend e backend in parallelo', type: 'implementation', status: 'in_progress', phase },
      { id: 'sec', name: 'Controllo di sicurezza', type: 'quick_task', status: 'todo' },
      { id: 'end', name: 'Chiusura', type: 'quick_task', status: 'todo', deadline: '2026-11-20' },
    ] },
    stages: {
      db: { topics: [{ name: 'Tabelle e campi', done: true, phase: 'recap' }, { name: 'Login cifrato', done: true, phase: 'recap' }] },
      fb: { parts: ['Area admin', 'Area clienti'], topics: [{ name: 'Area admin', done: true }, { name: 'Area clienti' }] },
    },
    plans: {}, architecture: { elements: [] }, contracts: { contracts: [] },
    decisions: { areas: [{ id: 'grafica', name: 'Grafica' }, { id: 'rilascio', name: 'Rilascio' }], decisions: [
      { id: 'porte', type: 'behaviour', about: 'rilascio', title: 'Le porte delle figlie', short: 'Una per figlia.', by: 'claude', date: '2026-11-07', stage: 'fb' },
      { id: 'salone', type: 'behaviour', about: 'grafica', title: 'Salone chiaro', short: 'Sfondo bianco e legno.', more: 'Scelta guardando tre disegni.', important: true, hard: true, by: 'user', date: '2026-11-07', stage: 'fb' },
    ] },
    loops: LOOP_TYPES, children: {}, broken: [],
    folders: { repo: '01-repo', db: '02-db', fb: '03-fb', sec: '04-sec', end: '05-end' },
  }
}

/** The project as the fake blueprint/plan.json holds it. */
export const planJson = (opts: { phase?: string; longName?: boolean } = {}): string => {
  const p = project(opts.phase)
  if (opts.longName) p.plan!.stages[3]!.name = LONG_NAME
  return JSON.stringify(p)
}

/** The project with the stage in progress replaced: its line, what it says, its build plan. */
export function withStage(line: Partial<StageLine>, more: StageMore = {}, plan?: BuildPlan): string {
  const p = project()
  p.plan!.stages[2] = { ...p.plan!.stages[2]!, ...line }
  p.stages.fb = more
  if (plan) p.plans.fb = plan
  return JSON.stringify(p)
}

/** A build plan with two parts and the main session's last letter: A done, C and M to do. */
export const twoParts = (): BuildPlan => ({ letters: [
  { id: 'A', title: 'Corsi', words: 'La reception vede i corsi.', session: 'Area admin', tests: [{ run: 'npm test -- corsi', covers: 'un corso chiuso non si prenota' }], done_when: ['La reception crea un corso.'],
    tasks: [{ id: 'A1', title: 'Elenco', words: 'Tutti i corsi.', steps: [{ id: 'A1.1', title: 'Elenco dei corsi', done: true }, { id: 'A1.2', title: 'Posti liberi' }] }] },
  { id: 'C', title: 'Calendario', session: 'Area clienti', tests: [{ run: 'calendario.test.ts', covers: 'settimana che cambia' }],
    tasks: [{ id: 'C1', title: 'Settimana', words: 'La settimana del socio.', steps: [{ id: 'C1.1', title: 'Sette colonne', words: 'Una per giorno.' }] }] },
  { id: 'M', title: 'Unione', session: 'Madre', tasks: [{ id: 'M1', title: 'Unione', steps: [{ id: 'M1.1', title: 'Unire e provare' }] }] },
] })

/** A build plan for one session: four levels, A1.2 in progress. */
export const oneSession = (): BuildPlan => ({ letters: [
  { id: 'A', title: 'Lettore', words: 'Legge il piano.', tests: [{ run: 'a.test.tsx', covers: 'legge' }], done_when: ['Il piano si legge.'], tasks: [
    { id: 'A1', title: 'Livelli', words: 'Ogni livello ha un nome.', steps: [{ id: 'A1.1', title: 'Titoli', words: 'I titoli con il nome.', done: true }, { id: 'A1.2', title: 'Spiegazioni', words: 'Le righe sotto i titoli.' }] },
    { id: 'A2', title: 'Stato', words: 'Lo stato risale.', steps: [{ id: 'A2.1', title: 'Risale' }] }] },
  { id: 'B', title: 'Albero', tasks: [{ id: 'B1', title: 'Righe' }, { id: 'B2', title: 'Vuoto', steps: [{ id: 'B2.1', title: 'Qualcosa' }] }] },
] })

export const NOTES = JSON.stringify({ notes: [{ stage: 'fb', text: 'Provarlo anche sul telefono', read: false }] })

export const NOW = Date.parse('2026-11-16T10:00:00Z')

export type Agent = { id: string; sessionId: string; name: string; cwd: string; kind: string; state: string; status: string; pid: number; startedAt: number }

export type World = {
  cwd?: string
  /** contents of .git when it is a file (a child worktree) */
  gitFile?: string
  /** files under MAIN by relative path (undefined = missing) */
  files?: Record<string, string | undefined>
  agents?: Agent[]
  language?: string
  /** what $.session.id() answers (default: the mother's id) */
  sessionId?: string
  /** how reader/cli.js ends ('missing': node cannot start); it succeeds when not said */
  reader?: { exitCode: number; stderr: string } | 'missing'
  /** what store/cli.js answers to a decision corrected in the panel, one for each press; the last one stays */
  edits?: { ok: boolean; text: string; now?: Record<string, string | null> }[]
  /** what store/cli.js prints for a call of the tools ('missing': node cannot start) */
  store?: string
  /** stdout of a Bash / PowerShell command, by the command as typed */
  toolOut?: Record<string, string>
  /** a Bash / PowerShell command that ends with an error: the text the model reads, by the command */
  toolErr?: Record<string, string>
  /** what is a link among the files under MAIN */
  links?: string[]
  /** a prompt the mod submits is refused */
  isDeaf?: boolean
}

export type Seen = {
  commands: string[]; opened: string[]; closed: string[]; status: (string | undefined)[]; pushes: string[]
  writes: { path: string; text: string }[]; copies: string[]; toasts: string[]; config: { key: string; value: unknown }[]
  agentRuns: number
  /** every reader/cli.js run, as its argv */
  runs: string[][]
  /** the folder each of them ran in */
  runCwds: (string | undefined)[]
  /** the tools the mod gave the model, and what each call sent to store/cli.js */
  tools: string[]; calls: any[]
  /** the prompts the mod submitted ($.prompt.submit) */
  prompts: string[]
  /** where the session works now (what $.session.cwd() answers); a test may move it */
  cwd: string
  /** the mock clock: `await seen.clock.advance(ms)` moves time and fires due timers */
  clock: { advance: (ms: number) => Promise<void> }
  /** the fake files under MAIN, live: a test may change one and let the refresh read it */
  files: Record<string, string | undefined>
}

export function defaultFiles(): Record<string, string | undefined> {
  return {
    'blueprint/plan.json': planJson(), 'blueprint/project/notes.json': NOTES,
  }
}

/** A time that follows the content: another text of the same length is another file. */
const timeOf = (text: string) => [...text].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 1_000_003, 7)

const norm = (p: string) => p.replace(/\\/g, '/')

/** What `store/cli.js panel` prints for the fake project; a text that is no JSON is a project it cannot read. */
function printed(text: string | undefined) {
  const shape = { isStdoutTruncated: false, isStderrTruncated: false }
  try { JSON.parse(text ?? ''); return { exitCode: 0, stdout: text!, stderr: '', ...shape } }
  catch { return { exitCode: 1, stdout: '', stderr: 'plan.json cannot be read', ...shape } }
}

export function engine(on: any, world: World = {}): Seen {
  const clock = mock.clock(on, { now: NOW })
  const files: Record<string, string | undefined> = { ...defaultFiles(), ...(world.files ?? {}) }
  const seen: Seen = { commands: [], opened: [], closed: [], status: [], pushes: [], writes: [], copies: [], toasts: [], config: [], agentRuns: 0, runs: [], runCwds: [], tools: [], calls: [], prompts: [], clock, cwd: world.cwd ?? MAIN, files }
  // exact paths under MAIN; a worktree's .git by its ending
  const rel = (p: string): string | undefined => {
    const n = norm(p)
    if (n.endsWith('/.git')) return world.gitFile !== undefined ? '.git' : undefined
    return n.startsWith(`${MAIN}/`) ? n.slice(MAIN.length + 1) : undefined
  }
  const content = (p: string) => {
    const k = rel(p)
    if (k === '.git') return world.gitFile
    return k === undefined ? undefined : files[k]
  }
  on('fs.read', (_: any, e: any) => { const c = content(e.path); if (c === undefined) throw new Error(`ENOENT ${e.path}`); return { value: c } })
  on('fs.exists', (_: any, e: any) => ({ value: content(e.path) !== undefined }))
  on('fs.write', (_: any, e: any) => {
    seen.writes.push({ path: norm(e.path), text: e.text })
    const k = rel(e.path)
    if (k) files[k] = e.text
    return { value: undefined }
  })
  on('fs.list', (_: any, e: any) => {
    const dir = (rel(e.path) ?? '').replace(/\/$/, '') + '/'
    const below = Object.keys(files).filter(k => files[k] !== undefined && k.startsWith(dir))
    if (below.length === 0) throw new Error(`ENOENT ${e.path}`)
    const entries = below.filter(k => !k.slice(dir.length).includes('/'))
      .map(k => ({ name: k.slice(dir.length), kind: 'file', size: files[k]!.length, mtimeMs: timeOf(files[k]!), isLink: false }))
    const dirs = [...new Set(below.map(k => k.slice(dir.length)).filter(r => r.includes('/')).map(r => r.split('/')[0]!))]
      .map(name => ({ name, kind: 'dir', size: 0, mtimeMs: NOW, isLink: false }))
    return { value: [...entries, ...dirs] }
  })
  on('fs.stat', (_: any, e: any) => {
    const n = norm(e.path)
    if (n.endsWith('/.git')) {
      const isWorktreeGit = world.gitFile !== undefined && n !== `${MAIN}/.git`
      if (isWorktreeGit) return { value: { kind: 'file', size: world.gitFile!.length, mtimeMs: NOW, isLink: false } }
      if (n === `${MAIN}/.git`) return { value: { kind: 'dir', size: 0, mtimeMs: NOW, isLink: false } }
      throw new Error(`ENOENT ${n}`)
    }
    if (world.links?.includes(rel(n) ?? '')) return { value: { kind: 'dir', size: 0, mtimeMs: NOW, isLink: true } }
    const c = content(n)
    if (c === undefined) throw new Error(`ENOENT ${n}`)
    return { value: { kind: 'file', size: c.length, mtimeMs: NOW, isLink: false } }
  })
  on('settings.read', () => ({ value: { language: world.language ?? 'italian' } }))
  on('command.register', (_: any, e: any) => { seen.commands.push(e.name); return { value: { command: e.name } } })
  on('tool.register', (_: any, e: any) => { seen.tools.push(e.name); return { value: { tool: `mcp__blueprint__${e.name}` } } })
  on('process.hookEnv', () => ({ value: {} }))
  on('ui.open', (_: any, e: any) => { seen.opened.push(e.id); return { value: { isPlaced: true } } })
  on('ui.close', (_: any, e: any) => { seen.closed.push(e.id); return { value: undefined } })
  on('ui.panes', () => ({ value: seen.opened.map(id => ({ id, title: 'Blueprint', isShown: true, isFocused: false })) }))
  on('ui.status', (_: any, e: any) => { seen.status.push(e.text); return { value: undefined } })
  on('ui.toast', (_: any, e: any) => { seen.toasts.push(e.text); return { value: undefined } })
  on('ui.copy', (_: any, e: any) => { seen.copies.push(e.text); return { value: { isCopied: true } } })
  on('config.set', (_: any, e: any) => { seen.config.push({ key: e.key, value: e.value }); return { value: e.value } })
  on('session.id', () => ({ value: world.sessionId ?? 'mother-session-id' }))
  on('session.usage', () => ({ value: { startedAt: NOW - 80 * 60_000, context: { tokens: 310_000, window: 1_000_000, percent: 31 }, rateLimits: [], cost: { usd: 2.4 } } }))
  on('session.turns', () => ({ value: 14 }))
  on('process.run', (_: any, e: any) => {
    const argv: string[] = e.argv ?? []
    if (argv.includes('agents') && argv.includes('--json') && argv.includes('--all')) {
      seen.agentRuns++
      return { value: { exitCode: 0, stdout: JSON.stringify(world.agents ?? []), stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
    }
    if (String(argv[1] ?? '').endsWith('store/cli.js')) {
      if (argv[2] === 'panel') return { value: printed(files['blueprint/plan.json']) }
      if (world.store === 'missing') throw new Error('spawn node ENOENT')
      seen.calls.push(JSON.parse(e.init?.stdin ?? e.stdin))
      if (argv[2] === 'edit') {
        const answers = world.edits ?? [{ ok: true, text: 'fatto' }]
        const answer = answers[Math.min(seen.calls.length, answers.length) - 1]
        return { value: { exitCode: 0, stdout: JSON.stringify(answer), stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
      }
      return { value: { exitCode: 0, stdout: world.store ?? '{"ok":true,"text":"fatto"}', stderr: '', isStdoutTruncated: false, isStderrTruncated: false } }
    }
    if (String(argv[1] ?? '').endsWith('cli.js')) {
      seen.runs.push(argv)
      seen.runCwds.push(e.init?.cwd ?? e.cwd)
      if (world.reader === 'missing') throw new Error('spawn node ENOENT')
      return { value: { stdout: '', ...(world.reader ?? { exitCode: 0, stderr: '' }), isStdoutTruncated: false, isStderrTruncated: false } }
    }
    return { value: { exitCode: 1, stdout: '', stderr: 'not stubbed', isStdoutTruncated: false, isStderrTruncated: false } }
  })
  on('tool.call', (_: any, e: any) => {
    if (e.tool === 'PushNotification') seen.pushes.push(e.message)
    const err = world.toolErr?.[e.command]
    if ((e.tool === 'Bash' || e.tool === 'PowerShell') && err !== undefined) return { isError: true, result: err, text: err }
    if (e.tool === 'Bash' || e.tool === 'PowerShell') return { result: { stdout: world.toolOut?.[e.command] ?? '', stderr: '', interrupted: false } }
    return { result: {} }
  })
  on('prompt.submit', (_: any, e: any) => { if (world.isDeaf) throw new Error('no session'); seen.prompts.push(e.text); return { text: e.text } })
  // where the session works: the folder it started in, or the one the test moves it to
  on('session.cwd', () => ({ value: seen.cwd }))
  on('session.start', (_: any, e: any) => { seen.cwd = e.cwd ?? seen.cwd; return { cwd: e.cwd } })
  return seen
}

export const PANE = (surface: 'terminal' | 'desktop') => ({
  plugin: 'blueprint', component: 'Pane', requestId: 'blueprint', surface,
  props: { title: 'Blueprint', isFocused: true, bodyColumns: 48, placement: 'dock', scroll: { offset: 0, bodyRows: 60 }, view: {} },
} as const)

/** Starts a session on the fake project and draws the pane; `has` says whether a text is on screen. */
export async function openPane($: any, on: any, world: World = {}, surface: 'terminal' | 'desktop' = 'terminal') {
  const seen = engine(on, { ...world, files: { ...defaultFiles(), ...(world.files ?? {}) } })
  await $.session.start({ cwd: MAIN, surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount(PANE(surface))
  const has = async (...texts: RegExp[]): Promise<boolean[]> => { const out: boolean[] = []; for (const t of texts) out.push((await ui.find({ text: t })) !== undefined); return out }
  return { seen, ui, has }
}
/** The fake project with this data. */
export const holding = (data: string, files: Record<string, string | undefined> = {}): World => ({ files: { 'blueprint/plan.json': data, ...files } })

/** Two children of stage «fb»: area-admin finished, area-clienti blocked; one stray worktree. */
export function sessionsWorld(): World {
  const child = (wt: string, sid: string, state: string): Agent => ({
    id: sid.slice(0, 8), sessionId: sid, name: `figlia-${wt}`, cwd: `${MAIN}/.claude/worktrees/${wt}`, kind: 'background',
    state, status: state, pid: 4000, startedAt: NOW - 60 * 60_000,
  })
  const status = (wt: string, sid: string, tool: string | null, pct: number, cost: number) => JSON.stringify({
    v: 1, sessionId: sid, worktree: wt, startedAt: new Date(NOW - 60 * 60_000).toISOString(), updatedAt: new Date(NOW - 5_000).toISOString(),
    turns: 20, tool, since: tool ? new Date(NOW - 20 * 60_000).toISOString() : null, lastTool: 'Edit', context: { percent: pct }, costUsd: cost,
  })
  return {
    agents: [child('area-admin', 'aaaaaaaa-1111', 'done'), child('area-clienti', 'cccccccc-2222', 'blocked'), child('prova-libera', 'pppppppp-3333', 'running')],
    files: {
      ...defaultFiles(),
      'blueprint/sessions/area-admin.json': status('area-admin', 'aaaaaaaa-1111', null, 44, 4.1),
      'blueprint/sessions/area-clienti.json': status('area-clienti', 'cccccccc-2222', 'Bash', 58, 6.8),
      'blueprint/sessions/prova-libera.json': status('prova-libera', 'pppppppp-3333', null, 12, 0.5),
    },
  }
}
