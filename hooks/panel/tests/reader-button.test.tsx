/*
 * Tests of the panel's «Read the files» button: there only with a plan, in every view; one press
 * runs the reader of this plugin on the main folder and says how it went; nothing goes to the chat.
 * Run: claude plugin test .   (from the repository root)
 */
import { expect, test } from 'claude-code/testing'
import { engine, MAIN, PANE } from './harness'
import type { World } from './harness'

async function open($: any, on: any, world: World = {}, args = { cwd: MAIN }) {
  const seen = engine(on, world)
  await $.session.start({ ...args, surface: 'desktop', isInteractive: true })
  return seen
}

test('with a plan the button is there, in every view', async ($, on) => {
  await open($, on)
  const ui = await $.ui.mount(PANE('desktop'))
  for (const view of ['tab:piano', 'tab:sessioni', 'tab:legenda']) {
    await ui.press({ key: view })
    expect(await ui.find({ key: 'reader' })).toBeDefined()
  }
  expect(await ui.find({ text: /^Leggi i file$/ })).toBeDefined()
  await ui.unmount()
})

test('without a plan there is no button', async ($, on) => {
  await open($, on, { files: { 'blueprint/plan.json': undefined } })
  const ui = await $.ui.mount(PANE('desktop'))
  expect(await ui.find({ key: 'reader' })).toBeUndefined()
  await ui.unmount()
})

test('one press runs the reader once, on the main folder, and says it opened', async ($, on) => {
  const seen = await open($, on)
  const ui = await $.ui.mount(PANE('desktop'))
  await ui.press({ key: 'reader' })
  expect(seen.runs.length).toBe(1)
  const [node, cli, dir, ...rest] = seen.runs[0]!
  expect(node).toBe('node')
  expect(cli!.replace(/\\/g, '/')).toMatch(/\/reader\/cli\.js$/)
  expect(dir).toBe(MAIN)
  expect(rest).toEqual([])
  // never in the project's folder: a node.exe left there must not run
  expect(seen.runCwds[0]).toBeDefined()
  expect(seen.runCwds[0]).not.toBe(MAIN)
  expect(seen.toasts).toEqual(['Pagina aperta nel browser.'])
  expect(seen.prompts).toEqual([]) // nothing goes to the chat
  await ui.unmount()
})

test('a reader that fails says why, in one line', async ($, on) => {
  const seen = await open($, on, { reader: { exitCode: 1, stderr: 'La pagina non è stata creata: EPERM\nuna seconda riga\n' } })
  const ui = await $.ui.mount(PANE('desktop'))
  await ui.press({ key: 'reader' })
  expect(seen.toasts).toEqual(['La pagina non si è aperta: La pagina non è stata creata: EPERM'])
  await ui.unmount()
})

test('a reader that fails without a word still says something', async ($, on) => {
  const seen = await open($, on, { reader: { exitCode: 3, stderr: '' } })
  const ui = await $.ui.mount(PANE('desktop'))
  await ui.press({ key: 'reader' })
  expect(seen.toasts).toEqual(['La pagina non si è aperta: 3'])
  await ui.unmount()
})

test('without node the toast says it, and the panel goes on', async ($, on) => {
  const seen = await open($, on, { reader: 'missing', language: 'english' })
  const ui = await $.ui.mount(PANE('desktop'))
  await ui.press({ key: 'reader' })
  expect(seen.toasts.length).toBe(1)
  expect(seen.toasts[0]).toMatch(/^The page did not open: /)
  expect(await ui.find({ key: 'reader' })).toBeDefined()
  await ui.unmount()
})
