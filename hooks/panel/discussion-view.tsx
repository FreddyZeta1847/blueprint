/*
 * A discussion stage: what is being settled now and what the user must do, then the topic's
 * questions, each with its options side by side in plain words — what speaks for and against, which one
 * Claude recommends — and «Scelgo» on each while the choice is open. The button writes the
 * choice in the chat, as if the user had typed it: Claude sums it up and asks for the ok before it
 * writes the decision (decision `choose-in-discussion`). «Ne parliamo» opens the question again.
 * Under it every topic of the stage with its own small rail.
 */
import { atom, read, update } from 'claude-code'
import type { PhaseState, StageModel, TopicModel, ViewCtx } from './types'
import type { Option, Question } from './project'
import { C, GLYPH, sized, topicRailSvg } from './marks'
import { Dim, Facts, Notice, Section, asShown, hasSvg, plain } from './pieces'
import { isTopicDone } from './plan-data'
import { tr } from './text'
import { Outcome } from './build-view'

/** What the user pressed for a question: `<stage id>:<question id>` → the option, or '' for «Ne parliamo». */
const asked = atom({ plugin: 'blueprint', key: 'asked' } as const, {} as Record<string, string>, { shape: 'asked-1' })

type Ask = { key: string; pressed?: string; topic: string; question: string }

function send($: any, ctx: ViewCtx, ask: Ask, option: string) {
  const press = (value: string) => update($, asked, all => ({ ...all, [ask.key]: value }))
  return async () => {
    await press(option)
    try {
      await $.prompt.submit({ text: tr(ctx.lang, option ? 'pickPrompt' : 'talkPrompt', { topic: asShown(ask.topic), q: asShown(ask.question), o: asShown(option) }) })
      await $.ui.toast(tr(ctx.lang, 'sentToClaude'))
    } catch {
      await press(ask.pressed ?? '') // Claude never got it: the button comes back
      await $.ui.toast(tr(ctx.lang, 'notSent'))
    }
  }
}

function OptionRow($: any, ctx: ViewCtx, q: Question, o: Option, ask: Ask, canPick: boolean) {
  const { Box, Text, Button } = ctx.el
  const isChosen = q.chosen === o.name
  const isPressed = !q.chosen && ask.pressed === o.name
  const tag = isChosen ? 'chosen' : isPressed ? 'sent' : q.recommended === o.name ? 'recommended' : ''
  return (
    <Box flexDirection="column" borderStyle="round" borderColor={isChosen || isPressed ? C.accent : C.line} paddingX={1}>
      <Box flexDirection="row" justifyContent="space-between" gap={1} alignItems="flex-start">
        <Box flexDirection="column" flexShrink={1}>
          <Text wrap="wrap" bold color={C.ink}>{plain(o.name)}</Text>
          {tag ? <Text color={C.accent}>{tr(ctx.lang, tag)}</Text> : null}
        </Box>
        {canPick && !isPressed && <Button key={`pick:${ask.key}:${o.name}`} variant={q.recommended === o.name ? 'primary' : 'secondary'} onPress={send($, ctx, ask, o.name)}>{tr(ctx.lang, 'pick')}</Button>}
      </Box>
      {Dim(ctx, o.words)}
      {Facts(ctx, [[tr(ctx.lang, 'pros'), o.pros], [tr(ctx.lang, 'cons'), o.cons]])}
    </Box>
  )
}

function QuestionRows($: any, ctx: ViewCtx, stage: StageModel, topic: TopicModel, q: Question, pressed: Record<string, string>, canPick: boolean) {
  const { Box, Text, Button } = ctx.el
  const key = `${stage.id}:${q.id}`
  const ask: Ask = { key, pressed: pressed[key], topic: topic.name, question: q.question }
  const open = canPick && !q.chosen
  return (
    <Box flexDirection="column">
      <Text wrap="wrap" bold color={C.ink}>{plain(q.question)}</Text>
      <Box flexDirection="column" gap={hasSvg(ctx) ? 0.4 : 0} paddingY={hasSvg(ctx) ? 0.3 : 0}>
        {(q.options ?? []).map(o => OptionRow($, ctx, q, o, ask, open))}
      </Box>
      {Facts(ctx, [[tr(ctx.lang, 'whyBest'), q.why], [tr(ctx.lang, 'risks'), q.risks]])}
      {canPick && <Box><Button key={`talk:${key}`} plain onPress={send($, ctx, ask, '')}><Text color={C.accent}>{tr(ctx.lang, 'talk')}</Text></Button></Box>}
    </Box>
  )
}

/** The topics, each a title and its sentence, with where it is among the discussion's phases. */
function Topics(ctx: ViewCtx, stage: StageModel) {
  const { Box, Text, Svg } = ctx.el
  const rail = (t: TopicModel): PhaseState[] => {
    if (t.done || stage.status === 'done') return stage.phases.map(() => (isTopicDone(stage, t) ? 'done' : 'skipped'))
    const reached = stage.phases.findIndex(p => p.id === t.phase)
    return stage.phases.map((p, i) => (i < reached ? 'done' : i === reached ? (p.user ? 'stopped' : 'running') : 'todo'))
  }
  const done = stage.topics.filter(t => isTopicDone(stage, t)).length
  return Section(ctx, tr(ctx.lang, 'topics'), tr(ctx.lang, 'ofAll', { n: done, m: stage.topics.length }), stage.topics.map((t, i) => {
    const alt = rail(t).map(s => GLYPH[s]).join('')
    return (
      <Box flexDirection="row" gap={1}>
        <Box flexDirection="column" flexGrow={1} flexShrink={1}>
          <Text wrap="wrap" bold={t.current} color={C.ink}>{plain(t.name)}</Text>
          {Dim(ctx, t.postponed ? tr(ctx.lang, 'leftFor', { why: t.postponed }) : t.text)}
        </Box>
        {hasSvg(ctx) ? <Box key={`topic:${stage.id}:${i}`} alignSelf="center"><Svg {...sized(topicRailSvg(rail(t)))} alt={alt} /></Box> : <Text dimColor>{alt}</Text>}
      </Box>
    )
  }))
}

const NOW: Record<string, [string, string]> = {
  proposal: ['discProposal', 'discProposalSub'], convergence: ['discChoose', 'discChooseSub'], decision: ['discDecision', 'discDecisionSub'], recap: ['discRecap', 'discRecapSub'],
}

/** Without written questions the choice is still the user's: the box says to answer in the chat. */
export async function DiscussionPhase($: any, ctx: ViewCtx, stage: StageModel, id: string, isNow: boolean) {
  const pressed = await read($, asked)
  const topic = stage.topics.find(t => t.current)
  const [title, words] = NOW[id] ?? []
  const isChoice = id === 'convergence'
  const sub = isChoice && !topic?.questions.length ? 'discAnswer' : words
  return [
    stage.status === 'done' ? Outcome(ctx, stage) : null,
    isNow && topic && title ? Notice(ctx, isChoice ? 'you' : 'claude', tr(ctx.lang, title, { t: topic.name }), tr(ctx.lang, sub!)) : null,
    ...(isNow && topic ? topic.questions.map(q => QuestionRows($, ctx, stage, topic, q, pressed, isChoice)) : []),
    stage.topics.length > 0 ? Topics(ctx, stage) : Dim(ctx, tr(ctx.lang, 'noTopics')),
  ]
}
