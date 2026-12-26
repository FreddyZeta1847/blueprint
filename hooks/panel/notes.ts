/*
 * The user's notes for the stages: blueprint/project/notes.json `{ "notes": [{ stage, text, read }] }`.
 * Claude reads a stage's notes when it opens it, and marks them read.
 * `$` is the mod's engine interface, always passed as a parameter.
 */
import { notesFile, writeHere } from './places'

export type Note = { stage: string; text: string; read: boolean }

/** All notes; a missing or unreadable file gives none. */
export async function readNotes($: any, main: string): Promise<Note[]> {
  try {
    const raw = JSON.parse(await $.fs.read(await notesFile($, main)))
    return Array.isArray(raw?.notes) ? raw.notes : []
  } catch { return [] }
}

/** The notes to change; a file that exists but does not parse throws: never overwrite the user's notes. */
async function loadNotes($: any, main: string): Promise<Note[]> {
  const existing: string | null = await $.fs.read(await notesFile($, main)).catch(() => null)
  return existing === null ? [] : (JSON.parse(existing).notes ?? [])
}

async function saveNotes($: any, main: string, notes: Note[]): Promise<void> {
  await writeHere($, main, await notesFile($, main), JSON.stringify({ notes }, null, 2) + '\n')
}

/** Appends one unread note for the stage; an empty text adds nothing. Returns whether it wrote. */
export async function addNote($: any, main: string, stage: string, text: string): Promise<boolean> {
  const clean = text.trim()
  if (!clean) return false
  const notes = await loadNotes($, main)
  notes.push({ stage, text: clean, read: false })
  await saveNotes($, main, notes)
  return true
}

/**
 * Rewrites (unread again, so Claude sees it) or, with `text` null, deletes the note at `index`
 * of notes.json. 'changed' and nothing written when that note is no longer the one the panel
 * showed, same stage and same text (Claude or another pane changed the file meanwhile); 'same' for
 * an empty or unchanged text.
 */
export async function changeNote($: any, main: string, index: number, shown: { stage: string; text: string }, text: string | null): Promise<'done' | 'same' | 'changed'> {
  const notes = await loadNotes($, main)
  if (notes[index]?.stage !== shown.stage || notes[index]?.text !== shown.text) return 'changed'
  const clean = text?.trim()
  if (text !== null && (!clean || clean === shown.text)) return 'same'
  if (clean) notes[index] = { ...notes[index]!, text: clean, read: false }
  else notes.splice(index, 1)
  await saveNotes($, main, notes)
  return 'done'
}
