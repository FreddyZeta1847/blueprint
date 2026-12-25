/*
 * The decisions of an open stage (stage «Il pannello più chiaro»; before, cards with filters): first
 * the files that hold them, numbered, each with the titles of its decisions (the important ones in
 * bold), then the list in the same order — title, one sentence, «importante», the number of its
 * file. All shut at first; a press on a title opens it: two or three sentences more, who decided and
 * when, whether it is hard to change, where it changed, and «Apri nel file». A file's name and «Apri
 * nel file» open the reader's page there. Which ones are open lives in $.state (`decOpen`).
 * The words: a decision's own title and sentence, or — written before they existed — its choice and
 * the first sentence of its why. A Button holds only text, so the title is what one presses.
 * Data: plan-extras.ts (stageDecisions).
 */
import { atom, read, update } from 'claude-code'
import type { StageModel, ViewCtx } from './types'
import type { Decision, DecisionGroup } from './plan-extras'
import { C } from './marks'
import { shortDate, tr } from './text'
import { openReader } from './reader-button'
import { lettersIn, twoLines } from './tree-view'

const decOpen = atom({ plugin: 'blueprint', key: 'decOpen' } as const, [] as string[], { shape: 'dec-open-2' })

/** Columns beside a decision's title: the file's number and the arrow, and «importante». */
const BESIDE = 8, LABEL = 12

/** Under a title's first letter; the terminal has whole columns only. */
const indent = (ctx: ViewCtx) => (ctx.surface === 'terminal' ? 1 : 0.75)

/** A text's first sentence and what follows it. */
function split(text: string): [string, string] {
  const m = /^([^]+?[.!?»])\s+(?=[A-ZÀ-Ý«])([^]+)$/.exec(text)
  return m ? [m[1]!, m[2]!] : [text, '']
}

type Words = { title: string; sentence: string; more: string }

/** Old texts hold Markdown marks: here they would be read as they are. */
const bare = (text = '') => text.replace(/`|\*\*/g, '')

function saidOf(d: Decision): Words {
  if (d.isTitled) return { title: bare(d.text), sentence: bare(d.choice), more: bare(d.more ?? d.why) }
  const [sentence, more] = split(bare(d.why))
  return { title: bare(d.choice ?? d.text), sentence, more }
}

/** The title is cut to one line: a long one (an old choice) is told whole when the decision is open. */
function lineOf(ctx: ViewCtx, d: Decision): Words {
  const said = saidOf(d)
  const free = ctx.columns - BESIDE - (d.important ? LABEL : 0)
  const room = Math.max(lettersIn(ctx, free), 16)
  if (said.title.length <= room) return said
  return { ...said, title: `${said.title.slice(0, room - 1).trimEnd()}…`, more: [`${said.title}.`, said.more].filter(Boolean).join(' ') }
}

/** A choice of the single file that a later stage changed: struck, since its title is the old choice. */
const isPast = (d: Decision) => Boolean(d.changedIn && !d.choice)

function Heading(ctx: ViewCtx, title: string, count: string) {
  const { Box, Text } = ctx.el
  return <Box flexDirection="row" justifyContent="space-between" gap={1}><Text bold color={C.ink}>{title}</Text><Text dimColor>{count}</Text></Box>
}

function FileNumber(ctx: ViewCtx, n: number) {
  const { Box, Text } = ctx.el
  return <Box backgroundColor={C.line} paddingX={1} flexShrink={0}><Text>{String(n)}</Text></Box>
}

type File = { path: string; name: string; items: Decision[] }

/** One entry per file, in the order the files are found; a file without a name for people shows its own. */
function byFile(groups: DecisionGroup[]): File[] {
  const files = new Map<string, File>()
  for (const g of groups) {
    const file = files.get(g.path) ?? { path: g.path, name: g.name ?? '', items: [] }
    file.items.push(...g.items)
    files.set(g.path, file)
  }
  return [...files.values()]
}

/** «1 Pannello PANEL.md», and under it the titles of its decisions. */
function FileEntry($: any, ctx: ViewCtx, stage: StageModel, file: File, n: number) {
  const { Box, Text, Button } = ctx.el
  const base = file.path.split('/').pop()!
  return (
    <Box flexDirection="row" gap={1} alignItems="flex-start">
      {FileNumber(ctx, n)}
      <Box flexDirection="column" flexShrink={1}>
        <Box flexDirection="row" gap={1} flexWrap="wrap">
          <Button key={`decfile:${stage.id}:${n - 1}`} plain onPress={() => openReader($, ctx, file.path)}><Text bold color={C.ink}>{file.name || base}</Text></Button>
          {file.name && <Text dimColor>{base}</Text>}
        </Box>
        <Box flexDirection="row" flexWrap="wrap" paddingLeft={indent(ctx)}>
          {file.items.map((d, i) => <Text bold={Boolean(d.important)} dimColor={!d.important} strikethrough={isPast(d)}>{(d.isTitled ? saidOf(d) : lineOf(ctx, d)).title + (i < file.items.length - 1 ? ' ·\u00a0' : '')}</Text>)}
        </Box>
      </Box>
    </Box>
  )
}

/** «Decisa da te il 16 nov · difficile da cambiare», and where it changed. */
function factsOf(ctx: ViewCtx, d: Decision): string[] {
  const say = (key: string, vars = {}) => tr(ctx.lang, key, vars)
  // «decisa da te» only when the file says so: a decision found in code is nobody's
  const when = d.date ? say(d.by === 'claude' ? 'decByClaudeOn' : d.by === 'user' ? 'decByYouOn' : 'decOn', { d: shortDate(ctx.lang, d.date) }) : ''
  const moved = d.changedIn ? say('decChangedIn', { s: d.changedIn }) : d.from ? say('decFrom', { s: d.from }) : ''
  return [[when, d.oneWay ? say('decHard') : ''].filter(Boolean).join(' · '), [moved, moved && d.before ? say('decBefore', { c: d.before }) : ''].filter(Boolean).join(' · ')].filter(Boolean)
}

function Item($: any, ctx: ViewCtx, d: Decision, file: File, n: number, key: string, open: boolean) {
  const { Box, Text, Button } = ctx.el
  const { title, sentence, more } = lineOf(ctx, d)
  const flip = () => void update($, decOpen, list => (list.includes(key) ? list.filter(k => k !== key) : [...list, key]))
  return (
    <Box flexDirection="column">
      <Box flexDirection="row" justifyContent="space-between" gap={1}>
        <Button key={`decopen:${key}`} plain onPress={flip}><Text bold color={isPast(d) ? C.muted : C.ink} strikethrough={isPast(d)}>{`${title}  ${open ? '▾' : '▸'}`}</Text></Button>
        <Box flexDirection="row" gap={1} flexShrink={0}>
          {d.important && <Box backgroundColor={C.accentSoft} paddingX={1}><Text color={C.accent}>{tr(ctx.lang, 'decImportant')}</Text></Box>}
          {FileNumber(ctx, n)}
        </Box>
      </Box>
      <Box flexDirection="column" paddingLeft={indent(ctx)}>
        {sentence && <Text dimColor wrap="wrap">{open || d.isTitled ? sentence : twoLines(sentence, ctx.columns)}</Text>}
        {open && more && <Text wrap="wrap" color={C.ink}>{more}</Text>}
        {(open ? factsOf(ctx, d) : isPast(d) ? factsOf(ctx, d).slice(-1) : []).map(line => <Text dimColor wrap="wrap">{line}</Text>)}
      </Box>
      {open && <Button key={`decgo:${key}`} plain onPress={() => openReader($, ctx, `${file.path}:${d.line}`)}><Text color={C.accent}>{tr(ctx.lang, 'decOpenFile')}</Text></Button>}
    </Box>
  )
}

export async function DecisionList($: any, ctx: ViewCtx, stage: StageModel, groups: DecisionGroup[]) {
  const { Box } = ctx.el
  const files = byFile(groups)
  const all = files.flatMap(f => f.items)
  const important = all.filter(d => d.important).length
  const opened = await read($, decOpen)
  return (
    <Box flexDirection="column" gap={1}>
      {Heading(ctx, tr(ctx.lang, 'decisionsWhere'), tr(ctx.lang, 'decFiles', { n: files.length }))}
      {files.map((f, i) => FileEntry($, ctx, stage, f, i + 1))}
      {ctx.surface !== 'terminal' && <Box height={0.1} width="100%" backgroundColor={C.line} />}
      {Heading(ctx, tr(ctx.lang, 'decisions'), important > 0 ? tr(ctx.lang, important === 1 ? 'decCountOne' : 'decCount', { n: all.length, k: important }) : String(all.length))}
      {files.flatMap((f, i) => f.items.map(d => {
        // keyed by the decision, not its place: a new decision above does not open another one; a
        // bullet has no id, and a file may repeat a short title («Dettagli»): its topic too; one
        // changed twice in this stage is listed twice, each with what it was before
        const key = `${stage.id}:${f.path}:${d.id ?? `${d.topic ?? ''}:${d.text}`}${d.from ? `:${d.before ?? ''}` : ''}`
        return Item($, ctx, d, f, i + 1, key, opened.includes(key))
      }))}
    </Box>
  )
}
