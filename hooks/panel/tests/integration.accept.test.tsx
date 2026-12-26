/*
 * Integration acceptance tests of the panel: what needs both views and the sessions data.
 * Expected to fail in each child's worktree; the mother makes them pass after the merge.
 */
import { expect, test } from 'claude-code/testing'
import { engine, MAIN, PANE, sessionsWorld } from './harness'

test('the parallel stage carries «2 sessioni in parallelo» and turns amber when a child is blocked', async ($, on) => {
  engine(on, sessionsWorld())
  await $.session.start({ cwd: MAIN, surface: 'desktop', isInteractive: true })
  for (const surface of ['terminal', 'desktop'] as const) {
    const ui = await $.ui.mount(PANE(surface))
    if (surface === 'terminal') expect(await ui.find({ text: /2 sessioni in parallelo/ })).toBeDefined()
    else {
      expect(JSON.stringify(await ui.findAll({ type: 'Svg' }))).toContain('2 sessioni in parallelo')
      expect(JSON.stringify(await ui.find({ key: 'pill:kids:fb' }))).toContain('#4FB8A8') // the children's colour, not «in progress» blue
    }
    expect(await ui.find({ text: /costruzione · tocca a te/ })).toBeDefined()
    expect(await ui.find({ text: /^area-clienti aspetta una tua risposta in chat$/ })).toBeDefined() // the box names the child
    await ui.unmount()
  }
})
