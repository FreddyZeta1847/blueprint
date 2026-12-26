/*
 * The pieces every phase of a stage is made of, so they all read the same way: first where we are —
 * a box that is amber when the user has something to do and blue while Claude works, or a result in
 * plain words — then titled lists, each row with its mark, and closed rows for the rest.
 */
import type { ViewCtx } from './types'
import { C, GLYPH, signSvg, type Mark } from './marks'
import { arrow, flip, isOpen } from './folds'

/** The terminal hands out Svg too, but as an empty fragment: it gets text instead. */
export const hasSvg = (ctx: ViewCtx) => ctx.surface !== 'terminal'

/** One line: longer text is cut and ends with «…». */
export function cut(text: string, max: number): string {
  const room = Math.max(max, 4)
  return text.length <= room ? text : `${text.slice(0, room - 1).trimEnd()}…`
}

/** Texts hold Markdown marks the panel cannot draw: **bold**, `code`, [links](url). */
export const plain = (text = '') => text.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\*\*|__|`/g, '')

/** A text of the project as it goes in a message to Claude: what the panel shows, on one line, without the signs nobody sees. */
export const asShown = (text = '', max = 400) => cut(plain(text).replace(/\s+/g, ' ').replace(/[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Cs}\p{Default_Ignorable_Code_Point}]/gu, '').trim(), max)

/** How many letters fit in these columns: outside the terminal they are narrower than a column. */
export const lettersIn = (ctx: ViewCtx, columns: number) => (hasSvg(ctx) ? Math.floor(columns * 1.25) : columns)

/** A text's first sentence and what follows it. */
export function split(text: string): [string, string] {
  const m = /^([^]+?[.!?»])\s+(?=[A-ZÀ-Ý«])([^]+)$/.exec(text)
  return m ? [m[1]!, m[2]!] : [text, '']
}

export function Dim(ctx: ViewCtx, text: string | undefined) {
  return text ? <ctx.el.Text wrap="wrap" color={C.muted}>{plain(text)}</ctx.el.Text> : null
}

/** What the user must do (amber) or what Claude is doing (blue): the first thing in a running phase. */
export function Notice(ctx: ViewCtx, tone: 'you' | 'claude', title: string, ...lines: unknown[]) {
  const { Box, Text } = ctx.el
  const rows = lines.filter(Boolean).map(l => (typeof l === 'string' ? Dim(ctx, l) : l))
  return (
    <Box key="notice" flexDirection="column" borderStyle="round" borderColor={tone === 'you' ? C.amber : C.accent} paddingX={1}>
      <Text bold wrap="wrap" color={tone === 'you' ? C.amber : C.ink}>{plain(title)}</Text>
      {rows}
    </Box>
  )
}

/** How it stands or how it ended, when nobody has anything to do now. */
export function Result(ctx: ViewCtx, title: string, words = '') {
  const { Box, Text } = ctx.el
  return (
    <Box flexDirection="column">
      <Text bold wrap="wrap" color={C.ink}>{plain(title)}</Text>
      {Dim(ctx, words)}
    </Box>
  )
}

/** A list's title, with how many on its right. */
export function Heading(ctx: ViewCtx, title: string, count = '') {
  const { Box, Text } = ctx.el
  return (
    <Box flexDirection="row" justifyContent="space-between" gap={1}>
      <Text bold color={C.ink}>{title}</Text>
      {count ? <Text color={C.muted}>{count}</Text> : null}
    </Box>
  )
}

/** A titled list; nothing without rows. */
export function Section(ctx: ViewCtx, title: string, count: string, rows: unknown[]) {
  const shown = rows.flat(3).filter(Boolean)
  return shown.length === 0 ? null : <ctx.el.Box flexDirection="column">{Heading(ctx, title, count)}{shown}</ctx.el.Box>
}

export function Sign(ctx: ViewCtx, mark: Mark) {
  const { Box, Svg } = ctx.el
  return <Box width={3} flexShrink={0}><Svg source={signSvg(mark)} alt={GLYPH[mark]} width={18} height={20} /></Box>
}

type RowOptions = { bold?: boolean; color?: string; right?: unknown }

/** A row of a list: its mark, its name, what is on the right, and its words under the name. */
export function Row(ctx: ViewCtx, mark: Mark, name: string, words = '', { bold = false, color = C.ink, right = null }: RowOptions = {}) {
  const { Box, Text } = ctx.el
  const svg = hasSvg(ctx)
  return (
    <Box flexDirection="row" gap={1} width="100%" alignItems="flex-start">
      {svg && Sign(ctx, mark)}
      <Box flexGrow={1} flexShrink={1} flexDirection="column">
        <Text wrap="wrap" bold={bold} color={color}>{`${svg ? '' : `${GLYPH[mark]} `}${plain(name)}`}</Text>
        {Dim(ctx, words)}
      </Box>
      {right ? <Box flexShrink={0}>{right}</Box> : null}
    </Box>
  )
}

/** Steps to follow, numbered. */
export function Numbered(ctx: ViewCtx, items: string[]) {
  const { Box, Text } = ctx.el
  return items.map((text, i) => (
    <Box flexDirection="row" gap={1} alignItems="flex-start" paddingTop={i > 0 && hasSvg(ctx) ? 0.2 : 0}>
      <Box backgroundColor={C.line} paddingX={1} flexShrink={0}><Text>{String(i + 1)}</Text></Box>
      <Box flexShrink={1}><Text wrap="wrap" color={C.ink}>{plain(text)}</Text></Box>
    </Box>
  ))
}

/** «Per chi    chi non conosce il progetto», the labels one under the other. */
export function Facts(ctx: ViewCtx, rows: [string, string | undefined][]) {
  const { Box, Text } = ctx.el
  const shown = rows.filter((r): r is [string, string] => Boolean(r[1]))
  if (shown.length === 0) return null
  return (
    <Box flexDirection="column">
      {shown.map(([label, value]) => (
        <Box flexDirection="row" gap={1} alignItems="flex-start">
          <Box width={12} flexShrink={0}><Text color={C.muted}>{label}</Text></Box>
          <Box flexShrink={1}><Text wrap="wrap" color={C.ink}>{plain(value)}</Text></Box>
        </Box>
      ))}
    </Box>
  )
}

/** A row that opens and shuts, closed at first: its name, what it holds on the right, its rows under it. */
export function Fold($: any, ctx: ViewCtx, key: string, name: string, count: string, rows: () => unknown[], byDefault = false) {
  const { Box, Text, Button } = ctx.el
  const open = isOpen(ctx, key, byDefault)
  return (
    <Box flexDirection="column">
      <Box flexDirection="row" justifyContent="space-between" gap={1}>
        <Button key={`fold:${key}`} plain onPress={flip($, key, open)}>{`${arrow(open)} ${plain(name)}`}</Button>
        {count ? <Text color={C.muted}>{count}</Text> : null}
      </Box>
      {open && <Box flexDirection="column" paddingLeft={2}>{rows()}</Box>}
    </Box>
  )
}

/** How much of something is done, as wide as the pane; the terminal has the numbers beside it. */
export function Meter(ctx: ViewCtx, done: number, all: number, color: string) {
  const { Box } = ctx.el
  if (!hasSvg(ctx) || all === 0) return null
  const part = Math.round((Math.min(done, all) / all) * 100)
  return (
    <Box key="meter" width="100%" height={0.3} backgroundColor={C.line}>
      {part > 0 && <Box width={`${part}%`} height={0.3} backgroundColor={color} />}
    </Box>
  )
}

export const Line = (ctx: ViewCtx) => (hasSvg(ctx) ? <ctx.el.Box height={0.1} width="100%" backgroundColor={C.line} /> : null)
