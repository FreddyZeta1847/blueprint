/*
 * A decision corrected in the panel: under its title the fields people read, each with its words, what
 * rests on it, and «Save» for all of them. What is given takes the place of what was there (`edit` of store/hand.js, by
 * `node store/cli.js edit`): no chat, no tokens. The rest of a decision — what was left out, how hard
 * it is to change — is corrected on the page, one press away. One decision at a time.
 *
 * The fields are always drawn with the words they had when they were opened, never with what is being
 * typed: a redraw of the pane then leaves the typing where it is. The typing is kept here beside.
 */
import { atom, read, update } from 'claude-code'
import type { ViewCtx } from './types'
import type { StoredDecision } from './project'
import { C } from './marks'
import { plain } from './pieces'
import { tr } from './text'

const FIELDS = ['title', 'short', 'choice', 'more', 'why'] as const
type Field = (typeof FIELDS)[number]
type Words = Record<Field, string>
/** `key`: the row it was opened from (a decision may be under two stages). */
export type Editing = { key: string; id: string; was: Words }

const editing = atom({ plugin: 'blueprint', key: 'decisionEdit' } as const, null as Editing | null, { shape: 'decision-edit-1' })

export async function readEditing($: any): Promise<Editing | null> {
  return await read($, editing)
}

/** What is being typed in the row `key`; `now`: what somebody else wrote meanwhile, in the fields the person was told of. */
type Typed = { key: string; words: Partial<Words>; now: Partial<Words> }
let typed: Typed = { key: '', words: {}, now: {} }
/** The typing of this row: another one, or a reload of the module, starts from nothing. */
function typedIn(key: string): Typed {
  if (typed.key !== key) typed = { key, words: {}, now: {} }
  return typed
}

export function openEdit($: any, key: string, d: StoredDecision) {
  return () => {
    typed = { key, words: {}, now: {} }
    void update($, editing, () => ({ key, id: d.id, was: Object.fromEntries(FIELDS.map(f => [f, d[f] ?? ''])) as Words }))
  }
}

type Answer = { ok: boolean; text: string; now?: Partial<Record<Field, string | null>> }

async function send($: any, ctx: ViewCtx, input: unknown): Promise<Answer> {
  // from the plugin's folder: on Windows a node.exe left in the project's one would run instead
  const run = await $.process.run(['node', `${$.plugin.root}/store/cli.js`, 'edit', '--project', ctx.main], { cwd: $.plugin.root, timeoutMs: 30_000, stdin: JSON.stringify(input) })
    .catch((e: unknown) => ({ stdout: '', stderr: String((e as any)?.message ?? e) }))
  try { return JSON.parse(run.stdout) } catch { return { ok: false, text: String(run.stderr || 'node').trim() } }
}

/** Saves what says something else; what cannot be saved stays in its fields, with a line that says why. */
async function save($: any, ctx: ViewCtx, open: Editing, last: Partial<Words> = {}): Promise<void> {
  const mine = typedIn(open.key)
  const words = { ...mine.words, ...last }
  const was = { ...open.was, ...mine.now }
  const names = FIELDS.filter(f => words[f] !== undefined && words[f]!.trim() !== was[f].trim())
  const shut = () => update($, editing, () => null)
  if (names.length === 0) return void shut()
  const only = (from: Partial<Words>) => Object.fromEntries(names.map(f => [f, from[f]!]))
  const empty = names.find(f => !words[f]!.trim())
  if (empty) return void (await $.ui.toast(tr(ctx.lang, 'decEmpty', { f: tr(ctx.lang, `f_${empty}`) })))
  const answer = await send($, ctx, { id: open.id, fields: only(words), was: only(was) })
  if (answer.ok) {
    await ctx.refresh()
    await shut()
    return void (await $.ui.toast(tr(ctx.lang, 'decEdited')))
  }
  if (!answer.now) return void (await $.ui.toast(tr(ctx.lang, 'decNotEdited', { why: answer.text.replace(/\s*\n\s*/g, ' ').slice(0, 220) })))
  // somebody rewrote it meanwhile: the next «Save» is compared with that, and keeps the person's words
  for (const f of FIELDS) if (f in answer.now) mine.now[f] = answer.now[f] ?? ''
  const [field, value] = Object.entries(answer.now)[0]!
  await $.ui.toast(tr(ctx.lang, 'decMeanwhile', { f: tr(ctx.lang, `f_${field}`), v: String(value ?? '').slice(0, 160) }))
}

/** How tall a field is for its words, at most eight lines: a longer one scrolls inside. */
const rowsFor = (ctx: ViewCtx, words: string, least: number) => {
  const wide = Math.max(ctx.columns - 8, 16)
  return Math.min(Math.max(words.split('\n').reduce((n, line) => n + Math.max(Math.ceil(line.length / wide), 1), 0), least), 8)
}

export function DecisionForm($: any, ctx: ViewCtx, open: Editing) {
  const { Box, Text, Input, Button } = ctx.el
  const say = (key: string) => tr(ctx.lang, key)
  const rests = ctx.data.impact?.[open.id] ?? []
  const field = (f: Field, i: number) => {
    const isLine = f === 'title' || f === 'short'
    const rows = rowsFor(ctx, open.was[f], isLine ? 1 : 2)
    return (
      <Box flexDirection="column">
        <Text dimColor>{say(`f_${f}`)}</Text>
        <Input key={`decfield:${open.key}:${f}`} value={open.was[f]} submitLabel={say('decSave')} {...(rows > 1 ? { rows } : {})} {...(i === 0 ? { autoFocus: true } : {})}
          onInput={(v: string) => { typedIn(open.key).words[f] = v }}
          onSubmit={(v: string) => save($, ctx, open, { [f]: v })} />
      </Box>
    )
  }
  return (
    <Box flexDirection="column" gap={1} borderStyle="round" borderColor={C.accent} paddingX={1}>
      {FIELDS.map(field)}
      {rests.length > 0 && <Text dimColor wrap="wrap">{tr(ctx.lang, 'decRests', { l: rests.slice(0, 4).map(plain).join(', ') + (rests.length > 4 ? ` (+${rests.length - 4})` : '') })}</Text>}
      <Box flexDirection="row" gap={1}>
        <Button key={`decsave:${open.key}`} variant="primary" onPress={() => save($, ctx, open)}>{say('decSave')}</Button>
        <Button key={`deccancel:${open.key}`} variant="secondary" onPress={() => void update($, editing, () => null)}>{say('decCancel')}</Button>
      </Box>
    </Box>
  )
}
