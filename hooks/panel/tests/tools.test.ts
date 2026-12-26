/*
 * Tests of the tools the mod gives the model (hooks/panel/tools.ts): there only in a project with a
 * blueprint/ folder, each call runs store/cli.js once from the plugin's folder with what was asked,
 * and a refusal comes back as the call's error.
 * Run: claude plugin test .   (from the repository root)
 */
import { expect, test } from 'claude-code/testing'
import { engine, MAIN } from './harness'
import type { World } from './harness'

async function start($: any, on: any, world: World = {}) {
  const seen = engine(on, world)
  await $.session.start({ cwd: MAIN, surface: 'desktop', isInteractive: true })
  return seen
}
const call = ($: any, tool: string, input: any) => $.tool.run({ tool: `mcp__blueprint__${tool}`, tool_use_id: 't1', ...input })

test('a project with a blueprint folder gets the four tools, once', async ($, on) => {
  const seen = await start($, on, { files: { blueprint: 'a folder' } })
  expect(seen.tools).toEqual(['read', 'save', 'move', 'tick'])
  await seen.clock.advance(11_000)
  expect(seen.tools.length).toBe(4)
})

test('another project gets none; when the folder appears they come', async ($, on) => {
  const seen = await start($, on)
  expect(seen.tools).toEqual([])
  seen.files.blueprint = 'a folder'
  await seen.clock.advance(5_100)
  expect(seen.tools.length).toBe(4)
})

test('a call carries what was asked, where, and by which session', async ($, on) => {
  const seen = await start($, on)
  const answer = await call($, 'save', { kind: 'area', data: { id: 'x' } })
  expect(answer.result).toBe('fatto')
  expect(seen.calls).toEqual([{ tool: 'save', input: { kind: 'area', data: { id: 'x' } }, cwd: MAIN, session: 'mother-session-id' }])
})

test('a refusal is the call\'s error, in the words of the store', async ($, on) => {
  await start($, on, { store: '{"ok":false,"text":"Not saved: x"}' })
  expect((await call($, 'move', { to: 'open' })).deny).toBe('Not saved: x')
})

test('without node it says what happened and the other way in', async ($, on) => {
  await start($, on, { store: 'missing' })
  expect((await call($, 'read', {})).deny).toMatch(/did not answer: .*store\/cli\.js/)
})
