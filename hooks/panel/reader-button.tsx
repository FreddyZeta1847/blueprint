/*
 * The panel's «Read the files» button: runs reader/cli.js of this plugin on the project (no chat, no
 * tokens), which makes the project's page and opens it in the browser of the computer the
 * session runs on. A short toast says how it went, with the command's own line when it fails.
 */
import type { ViewCtx } from './types'
import { tr } from './text'

/** `at`: where the page opens, `<path in blueprint/>` or `<path>:<line>`. */
export async function openReader($: any, ctx: ViewCtx, at?: string): Promise<void> {
  // from the plugin's folder: on Windows a node.exe left in the project's one would run instead
  const why = await $.process.run(['node', `${$.plugin.root}/reader/cli.js`, ctx.main, ...(at ? [`--at=${at}`] : [])], { cwd: $.plugin.root, timeoutMs: 20_000 })
    .then((r: any) => (r.exitCode === 0 ? '' : String(r.stderr ?? '').trim() || `${r.exitCode}`), (e: unknown) => String((e as any)?.message ?? e))
  const line = String(why).split('\n')[0]!.slice(0, 160)
  await $.ui.toast(line ? tr(ctx.lang, 'readerFailed', { why: line }) : tr(ctx.lang, 'readerOpened'))
}

export function ReaderButton($: any, ctx: ViewCtx) {
  const { Box, Button } = ctx.el
  return (
    <Box flexDirection="row" justifyContent="flex-end">
      <Button key="reader" variant="secondary" onPress={() => openReader($, ctx)}>{tr(ctx.lang, 'readFiles')}</Button>
    </Box>
  )
}
