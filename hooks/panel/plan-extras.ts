/*
 * Extra data the Piano view shows for an open stage, read from the project's blueprint/ folder:
 * - stageDecisions: the decisions of a stage, from blueprint/decisions.md (bold text of the
 *   bullets under `## <stage name>`, its `###` subsections included) and from the decisions
 *   folder blueprint/decisions/**.md (the question of each `### id — question` block whose
 *   `- **Stage:** <id>` is the stage).
 *   A decision's words for people — title, sentence, two or three sentences more, «importante» — are
 *   the block's `Title`, `In short`, `More`, `Important`; each comes with its line in the file.
 *   3.8.0: by topic (decisionsByStage), with where a decision changed later («cambiata in «…»», the
 *   blocks' `Changed`) and, in the stage of the change, where it was born («dalla tappa «…»»). The
 *   reader's page finds the same ones (hooks/tests/decisions-by-stage.fixture.mjs).
 * - readNotes / addNote / changeNote: blueprint/notes.json `{ "notes": [{ stage, text, read }] }`.
 * `$` is the mod's engine interface, always passed as a parameter.
 */
import type { StageModel } from './types'

export type Note = { stage: string; text: string; read: boolean }

/**
 * One decision as the panel shows it: its title, whether it is hard to change, and — when the file
 * says them — who decided, why, the topic it belongs to and its date.
 */
export type Decision = {
  /** A block's id, before the question. */
  id?: string
  text: string; oneWay: boolean; line: number; by?: 'user' | 'claude'
  /** The block has its own title: `text` is that title and `choice` its sentence. */
  isTitled?: boolean; more?: string; important?: boolean
  why?: string; topic?: string; date?: string
  /** A block's choice, whose `text` is the question (a bullet is its own title). */
  choice?: string
  /** The choice before the change, the stage name it changed in, the stage name it was born in. */
  before?: string; changedIn?: string; from?: string
}

/** The decisions of one topic of a stage, in one file (its path inside blueprint/; `name`: the file's `title:`). */
export type DecisionGroup = { topic: string; path: string; name?: string; items: Decision[] }

// the marks of the single file, as the reader reads them (reader/plan-pages.js)
const CHANGED_IN = /(?:cambiat[ao]|changed) in «([^»]+)»/i
const FROM = /(?:dalla tappa|from stage) «([^»]+)»/i
const MARKS = /\s*(?:·\s*)?(?:cambiat[ao]|changed) in «[^»]+»(?:\s*\([^)]*\))?|\s*\((?:dalla tappa|from stage) «[^»]+»\)|\s*(?:dalla tappa|from stage) «[^»]+»/gi

/**
 * Who decided, from the name the file gives («Federico», «user», «decided by Claude»): Claude, the
 * user, or nobody known — a decision found in code («discovery», «inherited») or a rule was not the
 * user's, and a reversibility word in that place is no name at all.
 */
function who(name: string | undefined): Decision['by'] {
  const n = (name ?? '').trim().replace(/^(decided by|deciso da)\s*:?\s*/i, '')
  if (!n) return undefined
  // «Claude», «Claude, approvato da Federico»: Claude wrote it, even with the user's OK
  if (/^claude\b/i.test(n)) return 'claude'
  if (/^(discovery|inherited|rule|scoperta|ereditat[ao]|regola|one-way|two-way)$/i.test(n)) return undefined
  return 'user'
}

/** A sentence that only says how hard a decision is to change. */
const isReversibility = (s: string) => /^(one-way|two-way|(facil[ei]|difficil[ei]) da cambiare|(easy|hard) to change)/i.test(s.trim())

/** A bullet of the single decisions file says it is hard to change: «one-way», «difficile da cambiare». */
const hardToChange = (line: string) => /one-way|difficile da cambiare|irreversibil|hard to change/i.test(line) && !/two-way/i.test(line)

/** Only the keys that have a value: a decision without a date has no `date` key at all. */
const some = (o: Record<string, string | undefined>) => Object.fromEntries(Object.entries(o).filter(([, v]) => v)) as Record<string, string>

/**
 * A bullet's body split in its parts. The files write it in several ways — «why. Scartati: ….
 * Facile da cambiare; Federico; 2026-11-16», «why; one-way; 2026-11-16», «why. Claude; 2026-11-24»,
 * «why (a; b). Claude, approvato da Federico; 2026-11-24» — so: the date is the last thing; the
 * author is what comes after the last «;» before it, or else the last sentence, but only when that
 * reads as a name (short, no full stop); the rest is the why, without the rejected options and the
 * reversibility words (the card's mark shows those).
 */
function bulletParts(line: string): Pick<Decision, 'by' | 'why' | 'date'> {
  // what follows the bold title, with or without a dash («**Title** — why», «**Title** (why)»)
  const rest = (/^\s*[-*]\s+\*\*.+?\*\*\s*(?:[—–-]\s*)?(.*)$/.exec(line)?.[1] ?? '').replace(MARKS, '')
  // the date may carry a note in brackets after it («2026-11-16 (all'apertura della Costruzione)»)
  const dated = /^(.*?)(?:;\s*|\s+)(\d{4}-\d{2}-\d{2})(?:\s*\([^)]*\))?\s*$/.exec(rest)
  let body = (dated ? dated[1]! : rest).trim()
  let by: Decision['by']
  if (dated) {
    const segment = body.slice(body.lastIndexOf(';') + 1)
    const last = segment.split(/(?<=[.!?»)])\s+/).pop()?.trim() ?? ''
    // a name only after something else (a «;» or a full stop): «ogni notte alle 3; 2026-…» is a why
    const named = last !== body || /^(claude\b|decided by|deciso da)/i.test(last)
    if (last && named && last.length <= 60 && !/[.!?]$/.test(last)) {
      by = isReversibility(last) ? undefined : who(last)
      body = body.slice(0, body.length - last.length).replace(/[;\s]+$/, '')
    }
  }
  // «; one-way», «; facile da cambiare (un numero)» inside the why: shown by the mark, not repeated
  body = body.replace(/;\s*(one-way|two-way|(facil[ei]|difficil[ei]) da cambiare|(easy|hard) to change)[^;]*/gi, '')
  const sentences = body.split(/(?<=[.!?»])\s+(?=[A-ZÀ-Ý«])/)
  const isRejected = (s: string) => /^(Scartat[aeio]|Rejected|Alternative scartate)\b/i.test(s)
  const why = sentences.filter(s => !isRejected(s) && !isReversibility(s)).join(' ').replace(/[;\s]+$/, '').trim()
  return { ...(by ? { by } : {}), ...some({ why, date: dated?.[2] }) }
}

/** Bold bullet texts under `## <name>` until the next `## ` heading, with the `### ` topic they sit under. */
export function decisionsFromFile(text: string, name: string): Decision[] {
  const out: Decision[] = []
  let inside = false
  let topic: string | undefined
  for (const [i, line] of text.split(/\r?\n/).entries()) {
    const h2 = /^##\s+(.+?)\s*$/.exec(line)
    if (h2) { inside = h2[1] === name; topic = undefined; continue }
    const h3 = inside ? /^###\s+(.+?)\s*$/.exec(line) : null
    if (h3) { topic = h3[1]; continue }
    const bold = inside ? /^\s*[-*]\s+\*\*(.+?)\*\*/.exec(line) : null
    if (bold?.[1]) out.push({ text: bold[1], line: i + 1, oneWay: hardToChange(line), ...bulletParts(line), ...some({ topic, changedIn: CHANGED_IN.exec(line)?.[1], from: FROM.exec(line)?.[1] }) })
  }
  return out
}

/** The changes a block's `Changed` lists: `migrazione (2026-11-20) — before App Service; …`. */
function changesOf(value: string | undefined): { stage: string; before: string }[] {
  return (value ?? '').split(';').flatMap(part => {
    const m = /^`?([a-z0-9]+(?:-[a-z0-9]+)*)`?\s*(?:\(([^)]*)\))?\s*(?:[—–-]+\s*(?:prima|before)?\s*:?\s*(.*))?$/i.exec(part.trim())
    return m ? [{ stage: m[1]!, before: (m[3] ?? '').trim() }] : []
  })
}

/**
 * The `### id — question` blocks decided in the stage (with where they changed later) or changed in
 * it (with where they were born); one-way by `Reversibility`. `names` gives a stage's name by its id;
 * a block without a topic belongs to its file's title.
 */
export function decisionsFromBlocks(text: string, stageId: string, names: Map<string, string> = new Map(), path = ''): Decision[] {
  const fileTitle = /^#\s+(.+?)\s*$/m.exec(text)?.[1] ?? path.split('/').pop()?.replace(/\.md$/i, '') ?? ''
  const nameOf = (id: string) => names.get(id) ?? id
  return [...text.matchAll(/^###\s+([^]*?)(?=^###\s|(?![^]))/gm)].flatMap(found => {
    const block = found[1]!
    const title = block.split(/\r?\n/)[0] ?? ''
    // the value is on the line, in the indented lines under it, or both; an empty one never takes the next bullet
    const field = (keys: string) => new RegExp(`^\\s*-\\s+\\*\\*(?:${keys}):\\*\\*[ \\t]*(?:\\r?\\n[ \\t]{2,}(?![-*]\\s))?(\\S.*(?:\\r?\\n[ \\t]{2,}(?![-*]\\s)\\S.*)*)`, 'im').exec(block)?.[1]?.replace(/\s*\n\s*/g, ' ').trim()
    const born = (field('Stage|Tappa') ?? '').replace(/`/g, '').split(/\s/)[0] ?? ''
    const changes = changesOf(field('Changed|Cambiat[ao]'))
    const here = changes.filter(c => c.stage === stageId && born !== stageId)
    if (born !== stageId && !here.length) return []
    const oneWay = /^\s*-\s+\*\*(?:Reversibility|Reversibilità):\*\*\s*`?\**one-way/im.test(block)
    const decided = field('Decided by|Deciso da')
    const by = who(/^\w+/.exec(decided ?? '')?.[0])
    const short = field('Title|Titolo')
    const base: Decision = {
      id: title.split(/\s+[—–-]\s+/)[0]!.trim(),
      text: short ?? (title.split(/\s+[—–-]\s+/).slice(1).join(' — ').trim() || title.trim()), line: text.slice(0, found.index).split('\n').length, oneWay, ...(by ? { by } : {}),
      ...(short ? { isTitled: true } : {}), ...(/^`?(yes|s[iì])(?!\p{L})/iu.test(field('Important|Importante') ?? '') ? { important: true } : {}),
      ...some({ choice: (short && field('In short|In breve')) || field('Choice|Scelta'), more: field('More|In pi[uù]'), why: field('Why|Perché'), date: /\d{4}-\d{2}-\d{2}/.exec(decided ?? '')?.[0] }),
      ...some({ topic: field('Topic|Argomento') ?? fileTitle }),
    }
    if (born === stageId) return [{ ...base, ...(changes.length ? some({ before: changes[0]!.before, changedIn: nameOf(changes[changes.length - 1]!.stage) }) : {}) }]
    return here.map(c => ({ ...base, ...some({ before: c.before, from: nameOf(born) }) }))
  })
}

/** The name for people a file gives itself: `title:` in its frontmatter, or its `# ` title. */
const fileName = (text: string) => {
  const [head = '', yaml = ''] = /^---\r?\n([^]*?)\r?\n---/.exec(text) ?? []
  return /^title:[ \t]*["']?([^"'\s].*?)["']?\s*$/m.exec(yaml)?.[1] ?? /^#[ \t]+(.+?)\s*$/m.exec(text.slice(head.length))?.[1]
}

/** The stage's decisions by topic, from the files of blueprint/ (`path` inside it), in their order. */
export function decisionsByStage(stage: { id: string; name: string }, names: Map<string, string>, files: { path: string; text: string }[]): DecisionGroup[] {
  const groups = new Map<string, DecisionGroup>()
  for (const { path, text } of files) {
    const list = path === 'decisions.md' ? decisionsFromFile(text, stage.name) : path.startsWith('decisions/') ? decisionsFromBlocks(text, stage.id, names, path) : []
    for (const d of list) {
      const key = `${d.topic ?? ''}\u0000${path}`
      if (!groups.has(key)) groups.set(key, { topic: d.topic ?? '', path, ...some({ name: fileName(text) }), items: [] })
      groups.get(key)!.items.push(d)
    }
  }
  return [...groups.values()]
}

/** Every .md file under a folder; a missing folder gives nothing. */
async function markdownFiles($: any, dir: string, depth = 0): Promise<string[]> {
  if (depth > 6) return []
  const entries: { name: string; kind: string }[] = await $.fs.list(dir).catch(() => [])
  const found: string[] = []
  for (const entry of entries) {
    const path = `${dir}/${entry.name}`
    if (entry.kind === 'dir') found.push(...(await markdownFiles($, path, depth + 1)))
    else if (entry.name.endsWith('.md')) found.push(path)
  }
  return found
}

/**
 * The stage's decisions, and where the project keeps
 * decisions at all (relative: the decisions folder, the single file, or the context card).
 */
export async function stageDecisions($: any, main: string, stage: StageModel): Promise<{ groups: DecisionGroup[]; home: string }> {
  const root = `${main}/blueprint`
  const single: string | null = await $.fs.read(`${root}/decisions.md`).catch(() => null)
  const folder = await markdownFiles($, `${root}/decisions`)
  const read = async (abs: string) => ({ path: abs.slice(root.length + 1), text: await $.fs.read(abs).catch(() => '') as string })
  const texts = [...(single !== null ? [{ path: 'decisions.md', text: single }] : []), ...(await Promise.all(folder.map(read)))]
  let plan: any = null
  try { plan = JSON.parse(await $.fs.read(`${root}/plan.json`)) } catch { /* no names: the ids are shown */ }
  const names = new Map<string, string>((Array.isArray(plan?.stages) ? plan.stages : []).filter((s: any) => s && typeof s.id === 'string').map((s: any) => [s.id, typeof s.name === 'string' && s.name ? s.name : s.id]))
  const groups = decisionsByStage(stage, names, texts)
  const home = folder.length > 0 ? 'blueprint/decisions/' : single !== null ? 'blueprint/decisions.md' : 'blueprint/context.md'
  return { groups, home }
}

const notesPath = (main: string) => `${main}/blueprint/notes.json`

/** All notes; a missing or unreadable file gives none. */
export async function readNotes($: any, main: string): Promise<Note[]> {
  try {
    const raw = JSON.parse(await $.fs.read(notesPath(main)))
    return Array.isArray(raw?.notes) ? raw.notes : []
  } catch { return [] }
}

/** The notes to change; a file that exists but does not parse throws: never overwrite the user's notes. */
async function loadNotes($: any, main: string): Promise<Note[]> {
  const existing: string | null = await $.fs.read(notesPath(main)).catch(() => null)
  return existing === null ? [] : (JSON.parse(existing).notes ?? [])
}

async function saveNotes($: any, main: string, notes: Note[]): Promise<void> {
  await $.fs.write(notesPath(main), JSON.stringify({ notes }, null, 2) + '\n')
}

/** Appends one unread note for the stage; an empty text adds nothing. Returns whether it wrote. */
export async function addNote($: any, main: string, stage: string, text: string): Promise<boolean> {
  const clean = text.trim()
  if (!clean) return false
  const notes = await loadNotes($, main)
  notes.push({ stage, text: clean, read: false })
  await saveNotes($, main, notes)
  return true
}

/**
 * Rewrites (unread again, so Claude sees it) or, with `text` null, deletes the note at `index`
 * of notes.json. 'changed' and nothing written when that note is no longer the one the panel
 * showed, same stage and same text (Claude or another pane changed the file meanwhile); 'same' for
 * an empty or unchanged text.
 */
export async function changeNote($: any, main: string, index: number, shown: { stage: string; text: string }, text: string | null): Promise<'done' | 'same' | 'changed'> {
  const notes = await loadNotes($, main)
  if (notes[index]?.stage !== shown.stage || notes[index]?.text !== shown.text) return 'changed'
  const clean = text?.trim()
  if (text !== null && (!clean || clean === shown.text)) return 'same'
  if (clean) notes[index] = { ...notes[index]!, text: clean, read: false }
  else notes.splice(index, 1)
  await saveNotes($, main, notes)
  return 'done'
}
