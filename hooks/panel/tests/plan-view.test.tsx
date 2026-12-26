/*
 * Unit tests of the Piano view's small helpers (the view itself is in plan-view.accept.test.tsx): cutting
 * names, dates, the first sentence of a text, Markdown marks, notes never lost, text on the terminal.
 * Run: claude plugin test .   (from the repository root)
 */
import { expect, test } from 'claude-code/testing'
import { cut, plain, split } from '../pieces'
import { shortDate } from '../text'
import { addNote } from '../notes'
import { MAIN, openPane } from './harness'

test('cut keeps short text and ends long text with «…» within the room', async () => {
  expect(cut('abc', 10)).toBe('abc')
  const long = cut('a'.repeat(50), 20)
  expect(long.length).toBe(20)
  expect(long.endsWith('…')).toBe(true)
})

test('shortDate: ISO day → «20 nov» / «20 Nov»; other text as it is', async () => {
  expect(shortDate('it', '2026-11-20')).toBe('20 nov')
  expect(shortDate('en', '2026-01-05')).toBe('5 Jan')
  expect(shortDate('it', 'venerdì')).toBe('venerdì')
})

test('split: the first sentence and the rest; a dot inside a number or a name ends nothing', async () => {
  expect(split('Funziona. Servono dieci righe.')).toEqual(['Funziona.', 'Servono dieci righe.'])
  expect(split('La versione 3.9 è online')).toEqual(['La versione 3.9 è online', ''])
  expect(split('')).toEqual(['', ''])
})

test('plain: the marks the panel cannot draw are gone, the words stay', async () => {
  expect(plain('**Uno** con `due` e [tre](https://x.it)')).toBe('Uno con due e tre')
})

test('addNote: empty text writes nothing; a notes.json that does not parse is never overwritten', async () => {
  const path = `${MAIN}/blueprint/project/notes.json`
  const files: Record<string, string> = { [path]: '{ broken' }
  const $f: any = { fs: { read: async (p: string) => files[p], write: async (p: string, text: string) => { files[p] = text } } }
  expect(await addNote($f, MAIN, 'fb', '  ')).toBe(false)
  await expect(addNote($f, MAIN, 'fb', 'nota')).rejects.toThrow()
  expect(files[path]).toBe('{ broken')
})

test('terminal: the bars are text, with ✓ after a done one', async ($, on) => {
  const { ui } = await openPane($, on)
  expect((await ui.find({ key: 'bar:repo' }))?.text ?? JSON.stringify(await ui.find({ key: 'bar:repo' }))).toContain('✓')
  await ui.unmount()
})
