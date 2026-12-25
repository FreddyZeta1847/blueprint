/*
 * Tests of the decisions of a stage: the panel finds the same ones as the reader's page (both read
 * hooks/tests/decisions-by-stage.fixture.mjs); the files that hold them, numbered; then the list,
 * all shut: title, sentence, «importante», and open what follows, where it changed, «Apri nel file».
 * Run: claude plugin test .   (from the repository root)
 */
import { expect, test } from 'claude-code/testing'
import { engine, MAIN, PANE, defaultFiles, planJson } from './harness'
import { decisionsByStage } from '../plan-extras'

import FIXTURE from '../../tests/decisions-by-stage.fixture.mjs'
const names = new Map<string, string>(FIXTURE.stages.map((s: { id: string; name: string }) => [s.id, s.name]))

/** Only what the reader finds too: the panel knows more (who, why, the date). */
function shared(groups: ReturnType<typeof decisionsByStage>) {
  return groups.map(g => ({ topic: g.topic, path: g.path, items: g.items.map(d => ({
    title: d.text, ...(d.choice ? { choice: d.choice } : {}), ...(d.isTitled ? { titled: true } : {}), hard: d.oneWay,
    ...(d.before ? { before: d.before } : {}), ...(d.changedIn ? { changedIn: d.changedIn } : {}), ...(d.from ? { from: d.from } : {}),
  })) }))
}

test('the panel finds the same decisions by stage as the reader', async () => {
  for (const s of FIXTURE.stages) expect(shared(decisionsByStage(s, names, FIXTURE.files))).toEqual(FIXTURE.expected[s.id])
  // the mark of a change is no part of the why
  const [single] = decisionsByStage(FIXTURE.stages[1], names, FIXTURE.files)
  expect(single!.items[0]!.why).toBe('App Service non si spegne di notte.')
})

test('each decision knows its line in the file, whatever the line ends', async () => {
  for (const eol of ['\n', '\r\n']) {
    const files = FIXTURE.files.map((f: { path: string; text: string }) => ({ ...f, text: f.text.replace(/\n/g, eol) }))
    for (const g of decisionsByStage(FIXTURE.stages[0], names, files)) {
      const lines = files.find((f: { path: string }) => f.path === g.path)!.text.split(eol)
      for (const d of g.items) expect(lines[d.line - 1]).toMatch(/^(### |- \*\*)/)
    }
  }
})

test('a file without a `title:` shows its `# ` title, never a mark of the frontmatter (review round 2)', async () => {
  const name = (head: string) => decisionsByStage(FIXTURE.stages[0], names, [{ path: 'decisions/A.md', text: `---\n${head}\n---\n# Dati\n\n### a — Q?\n- **Stage:** basi\n` }])[0]!.name
  expect(['title: "I dati"', 'title: ""', 'title:', '# a note\ntags: [x]'].map(name)).toEqual(['I dati', 'Dati', 'Dati', 'Dati'])
})

/** Fondamenta (done) and Migrazione (a quick task), with the fixture's files in the project. */
function files() {
  const p = JSON.parse(planJson())
  p.stages = [
    { ...FIXTURE.stages[0], type: 'discussion', status: 'done', topics: [{ name: 'Dati', done: true, phase: 'recap' }, { name: 'Hosting', done: true, phase: 'recap' }] },
    { ...FIXTURE.stages[1], type: 'quick_task', status: 'in_progress', phase: 'do', topics: [{ name: 'Spostare l\'app', done: false }] },
  ]
  const out: Record<string, string> = { ...defaultFiles(), 'blueprint/plan.json': JSON.stringify(p) }
  for (const f of FIXTURE.files) out[`blueprint/${f.path}`] = f.text
  return out
}

async function openStage($: any, on: any, id: string) {
  const seen = engine(on, { files: files() })
  await $.session.start({ cwd: MAIN, surface: 'desktop', isInteractive: true })
  const ui = await $.ui.mount(PANE('desktop'))
  if (id === 'basi') await ui.press({ key: 'stage:basi' }) // the current stage is open already
  return { ui, seen, has: async (re: RegExp) => (await ui.find({ text: re })) !== undefined }
}

test('the files with their numbers, then the list all shut, «importante» only where it is written', async ($, on) => {
  const { ui, has } = await openStage($, on, 'basi')
  expect([await has(/^2 file$/), await has(/^5, di cui 1 importante$/)]).toEqual([true, true])
  expect((await ui.find({ key: 'decfile:basi:0' }))?.text).toBe('Decisioni') // no `title:`, its `# ` title
  expect((await ui.findAll({ type: 'Text', text: /^importante$/ })).length).toBe(1)
  // a choice changed later (single file) never looks like today's, shut too (review round 1)
  expect((await ui.findAll({ type: 'Text', text: /^App Service( {2}▸|(?: ·\u00a0)?)$/ })).map((t: any) => t.props.strikethrough)).toEqual([true, true])
  expect(await has(/^cambiata in «Migrazione a container»$/)).toBe(true)
  // a decision with its own words, one without: the choice as title, the why as sentence
  expect([await has(/^Pubblicazione automatica {2}▸$/), await has(/^Ogni modifica approvata va online da sola\.$/)]).toEqual([true, true])
  expect([await has(/^PostgreSQL gestito {2}▸$/), await has(/^i dati sono relazionali\.$/)]).toEqual([true, true])
  // never the question, never the filters
  expect([await has(/Come si rilascia\?|Dove gira l'app\?/), await has(/^Tutte|^Difficili/), await has(/difficile da cambiare/)]).toEqual([false, false, false])
  await ui.unmount()
})

test('open, a decision tells the rest and goes to its place in the file; pressed again it shuts', async ($, on) => {
  const { ui, seen, has } = await openStage($, on, 'basi')
  const key = 'basi:decisions/foundations/CLOUD/CLOUD.md:hosting'
  await ui.press({ key: `decopen:${key}` })
  expect([await has(/^decisa da te il 4 nov · difficile da cambiare$/), await has(/^cambiata in «Migrazione a container» · prima App Service$/)]).toEqual([true, true])
  await ui.press({ key: `decgo:${key}` })
  expect(seen.runs[0]!.slice(2)).toEqual([MAIN, '--at=decisions/foundations/CLOUD/CLOUD.md:6'])
  await ui.press({ key: `decopen:${key}` })
  expect(await has(/difficile da cambiare/)).toBe(false)
  await ui.unmount()
})

test('a stage that is no discussion shows the decisions it changed, «dalla tappa»', async ($, on) => {
  const { ui, has } = await openStage($, on, 'migrazione')
  await ui.press({ key: 'decopen:migrazione:decisions/foundations/CLOUD/CLOUD.md:hosting:App Service' })
  expect(await has(/^dalla tappa «Fondamenta e contratti» · prima App Service$/)).toBe(true)
  await ui.unmount()
})
