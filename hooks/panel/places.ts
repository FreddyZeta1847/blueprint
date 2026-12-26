/*
 * Where blueprint/ keeps the few files the panel reads and writes by itself: the counts of the tests,
 * the problems of the review, the user's notes. Each stage has its folder (store/layout.js names it);
 * a project still in Markdown has none, and keeps them where they were before 4.0.0.
 * `$` is the mod's engine interface, always passed as a parameter.
 */
import { foldersOf } from './project'

export type StagePlace = {
  /** the folder of the counts, the name of one session's file, and whether a file is one of them */
  testsDir: string; testsFile: (session: string) => string; isTests: (name: string) => boolean
  reviewDir: string; reviewFile: string
  /** how Claude writes the review: the tool, or the file itself in a project the tools cannot write */
  reviewIn: string
  /** the folders keep themselves out of git: in the others blueprint/.gitignore does */
  isOld: boolean
}

/** Null for a stage that has no folder: there is nothing of it to read, nor a place to write. */
export async function placeOf($: any, main: string, stageId: string): Promise<StagePlace | null> {
  const folders = await foldersOf($, main)
  const root = `${main}/blueprint`
  if (!folders) return {
    testsDir: `${root}/checks`, testsFile: s => `${stageId}--${s}.json`, isTests: n => n.startsWith(`${stageId}--`) && n.endsWith('.json'),
    reviewDir: `${root}/reviews`, reviewFile: `${stageId}.json`, reviewIn: `blueprint/reviews/${stageId}.json`, isOld: true,
  }
  if (!folders[stageId]) return null
  const dir = `${root}/stages/${folders[stageId]}`
  return {
    testsDir: dir, testsFile: s => (s === 'main' ? 'tests.json' : `tests--${s}.json`), isTests: n => /^tests(?:--[^/]+)?\.json$/.test(n),
    reviewDir: dir, reviewFile: 'review.json', reviewIn: `save review, stage ${stageId}`, isOld: false,
  }
}

export async function notesFile($: any, main: string): Promise<string> {
  return `${main}/blueprint/${(await foldersOf($, main)) ? 'project/' : ''}notes.json`
}

/** Writes one of these files, unless a link on the way leads elsewhere: a downloaded project may hold some. */
export async function writeHere($: any, main: string, path: string, text: string): Promise<void> {
  const parts = path.slice(main.length + 1).split('/')
  for (let i = 1; i <= parts.length; i++) {
    const stat = await $.fs.stat(`${main}/${parts.slice(0, i).join('/')}`).catch(() => null)
    if (stat?.isLink) return
  }
  await $.fs.write(path, text)
}

/** Before a file is written in a folder of an old project: it stays out of git. */
export async function keepOut($: any, main: string, place: StagePlace, dir: string): Promise<void> {
  if (place.isOld && !(await $.fs.exists(`${dir}/.gitignore`).catch(() => false))) await writeHere($, main, `${dir}/.gitignore`, '*\n')
}
