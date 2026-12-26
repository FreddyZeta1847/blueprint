/*
 * What the user opened or shut by hand in the panel, in one list: `open:<key>` / `shut:<key>`, the
 * last choice for each row; a row nobody touched follows its default. The pane reads the list once
 * for the whole drawing (ctx.folds). A Button holds only text, so a row that folds is its text.
 */
import { atom, read, update } from 'claude-code'
import type { ViewCtx } from './types'

const folds = atom({ plugin: 'blueprint', key: 'folds' } as const, [] as string[], { shape: 'folds-1' })

export async function readFolds($: any): Promise<string[]> {
  return await read($, folds)
}

/** Same list, new array: the pane is drawn again, with what changed in the files. */
export function redraw($: any): void {
  void update($, folds, list => [...list])
}

export const isOpen = (ctx: ViewCtx, key: string, byDefault = false) =>
  ctx.folds.includes(`open:${key}`) || (byDefault && !ctx.folds.includes(`shut:${key}`))

/** The press that opens or shuts a row. */
export function flip($: any, key: string, open: boolean) {
  return () => void update($, folds, list => [...list.filter(k => k !== `open:${key}` && k !== `shut:${key}`), `${open ? 'shut' : 'open'}:${key}`])
}

export const arrow = (open: boolean) => (open ? '▾' : '▸')
