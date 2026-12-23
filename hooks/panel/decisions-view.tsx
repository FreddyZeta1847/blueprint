/*
 * A discussion stage's decisions as cards that open (stage «Il pannello come cruscotto», mockup
 * «decisioni», direction 2): filters on top — Tutte · Difficili · Tue · Di Claude, the hard ones by
 * default — then one card per decision with a violet padlock (hard to change) or two arrows (easy),
 * its title and who decided («tu» / «C»), and under it how it works and why, cut to about three lines.
 * An open card shows the whole why and the date (3.8.0: the rejected options stay in the file). Under the cards, how many the filter hides, with «mostrale». The chosen filter and the cards
 * opened or shut by hand live in $.state (`decFilter`, `decOpen`); the first card starts open.
 * 3.8.0 (mockup A): the cards sit under their topic (file mark and name); a closed card is a plain
 * row, its question dimmed before the choice; a decision changed later shows the old choice struck
 * and «cambiata in «…»» in amber, and in the stage of the change «dalla tappa «…»» in blue; the
 * filter «Cambiate» shows only those.
 * Data: plan-extras.ts (decisionsByStage).
 */
import { atom, read, update } from 'claude-code'
import type { StageModel, ViewCtx } from './types'
import type { Decision, DecisionGroup } from './plan-extras'
import { C, lockSvg, swapSvg, sized } from './marks'
import { shortDate, tr } from './text'
import { twoLines } from './tree-view'

type Filter = 'all' | 'hard' | 'changed' | 'mine' | 'claude'
const decFilter = atom({ plugin: 'blueprint', key: 'decFilter' } as const, {} as Record<string, Filter>, { shape: 'dec-filter-1' })
const decOpen = atom({ plugin: 'blueprint', key: 'decOpen' } as const, [] as string[], { shape: 'dec-open-1' })

const PASS: Record<Filter, (d: Decision) => boolean> = {
  all: () => true, hard: d => d.oneWay, changed: d => Boolean(d.changedIn || d.from), mine: d => d.by === 'user', claude: d => d.by === 'claude',
}

/** The old choice struck and the new one; a bullet changed later is struck whole. */
function Words(ctx: ViewCtx, d: Decision) {
  const { Box, Text } = ctx.el
  const struck = d.choice ? (d.changedIn && d.before) || '' : d.changedIn ? d.text : ''
  const now = d.choice ?? (d.changedIn ? '' : d.text)
  return (
    <Box flexDirection="row" gap={1} flexWrap="wrap" flexGrow={1} flexShrink={1}>
      {d.choice && <Text dimColor wrap="wrap">{d.text}</Text>}
      {struck && <Text dimColor strikethrough wrap="wrap">{struck}</Text>}
      {now && <Text wrap="wrap" bold={d.oneWay} color={C.ink}>{now}</Text>}
    </Box>
  )
}

/** «cambiata in «…»» in amber, «dalla tappa «…» · prima …» in blue. */
function Moves(ctx: ViewCtx, d: Decision) {
  const { Text } = ctx.el
  if (d.changedIn) return <Text color={C.amber} wrap="wrap">{tr(ctx.lang, 'decChangedIn', { s: d.changedIn })}</Text>
  if (d.from) return <Text color={C.accent} wrap="wrap">{tr(ctx.lang, 'decFrom', { s: d.from }) + (d.before ? ` · ${tr(ctx.lang, 'decBefore', { c: d.before })}` : '')}</Text>
  return null
}

/** «tu» or «C» on its own colour; nothing when the file does not say who decided. */
function Who(ctx: ViewCtx, d: Decision) {
  const { Text } = ctx.el
  if (!d.by) return null
  const mine = d.by === 'user'
  return <Text bold backgroundColor={mine ? C.youSoft : C.claySoft} color={mine ? C.you : C.clay}>{` ${tr(ctx.lang, mine ? 'byYou' : 'byClaudeShort')} `}</Text>
}

function Card($: any, ctx: ViewCtx, d: Decision, key: string, open: boolean) {
  const { Box, Text, Svg, Button } = ctx.el
  const svg = ctx.surface !== 'terminal'
  const kind = tr(ctx.lang, d.oneWay ? 'decHard' : 'decEasy')
  const flip = () => void update($, decOpen, list => [...list.filter(k => k !== `open:${key}` && k !== `shut:${key}`), `${open ? 'shut' : 'open'}:${key}`])
  // «decisa da te» only when the file says so: a decision found in code is nobody's
  const when = d.date ? tr(ctx.lang, d.by === 'claude' ? 'decByClaudeOn' : d.by === 'user' ? 'decByYouOn' : 'decOn', { d: shortDate(ctx.lang, d.date) }) : ''
  return (
    <Box flexDirection="column" paddingX={1} {...(open ? { borderStyle: 'round', borderColor: d.oneWay ? C.violet : C.muted } : {})} {...(open && d.oneWay ? { backgroundColor: C.violetSoft } : {})}>
      <Box flexDirection="row" gap={1} alignItems="center">
        {svg ? <Box key={`decmark:${key}`}><Svg {...sized(d.oneWay ? lockSvg(C.violet) : swapSvg())} alt={kind} /></Box> : <Text dimColor>{`[${kind}]`}</Text>}
        {Words(ctx, d)}
        {Who(ctx, d)}
        <Button key={`decopen:${key}`} plain dimColor onPress={flip}>{open ? '▾' : '▸'}</Button>
      </Box>
      {Moves(ctx, d)}
      {d.why && <Text wrap="wrap" color={open ? C.ink : C.muted}>{open ? d.why : twoLines(d.why, ctx.columns, 3)}</Text>}
      {open && when && <Text wrap="wrap" dimColor>{when}</Text>}
    </Box>
  )
}

export async function DecisionCards($: any, ctx: ViewCtx, stage: StageModel, groups: DecisionGroup[]) {
  const { Box, Text, Button } = ctx.el
  const list = groups.flatMap(g => g.items)
  const chosen = (await read($, decFilter))[stage.id] ?? (list.some(d => d.oneWay) ? 'hard' : 'all')
  const opened = await read($, decOpen)
  const shown = groups.map(g => ({ ...g, items: g.items.filter(d => PASS[chosen](d)) })).filter(g => g.items.length > 0)
  const hidden = list.length - shown.reduce((n, g) => n + g.items.length, 0)
  const pick = (f: Filter) => () => void update($, decFilter, m => ({ ...m, [stage.id]: f }))
  const count = (f: Filter) => list.filter(PASS[f]).length
  const filters: [Filter, string][] = [
    ['all', tr(ctx.lang, 'decAll', { n: list.length })],
    ['hard', tr(ctx.lang, 'decHardN', { n: count('hard') })],
    ...(count('changed') > 0 ? [['changed', tr(ctx.lang, 'decChangedN', { n: count('changed') })] as [Filter, string]] : []),
    ['mine', tr(ctx.lang, 'decMine', { n: count('mine') })],
    ['claude', tr(ctx.lang, 'decClaude', { n: count('claude') })],
  ]
  let at = 0 // the first card shown starts open
  return (
    <Box flexDirection="column" gap={1}>
      <Box flexDirection="row" gap={1} flexWrap="wrap">
        {filters.map(([f, label]) => (
          <Button key={`decfilter:${stage.id}:${f}`} variant={f === chosen ? 'primary' : 'secondary'} onPress={pick(f)}>{label}</Button>
        ))}
      </Box>
      {shown.map(g => (
        <Box flexDirection="column">
          <Box flexDirection="row" gap={1} flexWrap="wrap">
            <Text bold color={C.ink}>{g.topic || tr(ctx.lang, 'decGeneral')}</Text>
            <Text dimColor>{g.path}</Text>
          </Box>
          {g.items.map(d => {
            // keyed by the decision, not its place: a new decision above does not open another card; the
            // topic too, since a section may repeat a short title («Dettagli», «Formato»)
            const key = `${stage.id}:${d.topic ?? ''}:${d.text}`
            const open = opened.includes(`open:${key}`) || (!opened.includes(`shut:${key}`) && at++ === 0)
            return Card($, ctx, d, key, open)
          })}
        </Box>
      ))}
      {hidden > 0 && (
        <Box flexDirection="row" gap={1} flexWrap="wrap">
          <Text dimColor>{tr(ctx.lang, 'decHidden', { n: hidden })}</Text>
          <Button key={`decshowall:${stage.id}`} plain onPress={pick('all')}>{tr(ctx.lang, 'decShowAll')}</Button>
        </Box>
      )}
    </Box>
  )
}
