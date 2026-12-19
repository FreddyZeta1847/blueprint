/*
 * Blueprint hooks — the names that tie a child session to its part of the plan. The panel matches
 * them by slug: with a wrong title it draws the child's section as the mother's work, with a wrong
 * worktree it never reads the child's ticks. Two checks, both only notes for the main session
 * (called by hooks/file-watcher.js):
 *
 *   titleNotes(projectDir, filePath)   the `## ` titles of a parallel stage's plain plan just written
 *   launchNotes(projectDir, command)   the worktree named by a `claude --bg -w <name>` just run
 *
 * and, for the child's own start (hooks/orientation.js):
 *
 *   lettersOf(text, name)              the letters of the `## ` section of the worktree `name`
 *
 * A wrong note would make Claude stop a good session, so a doubtful command gets no note.
 * shortcut: not seen are a plan written by the shell, titles written inside a worktree (a child
 * cannot fix them), and a launch that does not start its command (`$out = claude …`, `(claude …)`),
 * names its worktree in a variable, or shares the command with a heredoc, a comment or an escape.
 */
const path = require('path');
const { readPlan, readText, relInside, slug, worktreeOf } = require('./common');

const MAX_NAMES = 10; // a note stays a line
const isMother = (title) => /^(madre|mother)$/i.test(title);
const quoted = (names) => names.slice(0, MAX_NAMES).map((n) => `«${n}»`).join(', ');

/** The stages of the plan built in parallel and not finished. */
function parallelStages(projectDir) {
  const plan = readPlan(projectDir);
  const stages = plan && Array.isArray(plan.stages) ? plan.stages : [];
  return stages.filter((s) => s && s.status !== 'done' && Array.isArray(s.independent_parts) && s.independent_parts.length > 0);
}

/** A title without its Markdown marks: the same as `plain` in panel/plan-steps.ts. */
const plain = (text) => text
  .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
  .replace(/\*\*|__|`/g, '')
  .replace(/(^|[\s(])([*_])([^*_\s][^*_]*?)\2/g, '$1$3')
  .trim();

// what the panel draws in a section: a letter, a step, or a Test / «Finita quando» line
const BODY = /^(?:###\s|\s*[-*]\s+(?:\[[ xX]\]\s|(?:test|finita quando|done when)\s*(?:\([^)]+\)\s*)?:))/i;

/** The titles of the `## ` sections that are sessions: a section of prose alone is drawn by no one. */
function titlesOf(text) {
  const titles = [];
  let open = null;
  for (const line of text.split(/\r?\n/)) {
    if (/^##\s/.test(line)) open = plain(line.slice(2).trim());
    else if (open && BODY.test(line)) { titles.push(open); open = null; }
  }
  return titles;
}

/** The letters (A, B…) a child builds: those of its own section of the plain plan. */
function lettersOf(text, name) {
  const letters = [];
  let mine = false;
  for (const line of text.split(/\r?\n/)) {
    if (/^##\s/.test(line)) mine = slug(plain(line.slice(2).trim())) === name;
    const letter = mine && /^###\s+([A-Z]+)\.\s/.exec(line);
    if (letter) letters.push(letter[1]);
  }
  return letters;
}

function titleNotes(projectDir, filePath) {
  const m = /^blueprint\/plans\/([^/]+)\.md$/.exec(relInside(projectDir, filePath) || '');
  if (!m || worktreeOf(projectDir)) return [];
  const stage = parallelStages(projectDir).find((s) => s.id === m[1]);
  if (!stage) return [];
  const parts = new Set(stage.independent_parts.map(slug));
  const wrong = titlesOf(readText(filePath) || '').filter((t) => !isMother(t) && !parts.has(slug(t)));
  if (!wrong.length) return [];
  return [`In ${m[0]} these \`## \` titles are not parts of the stage: ${quoted(wrong)}. The panel draws them as the main session's work and never reads the children's ticks. A child's title is exactly its part in plan.json (${quoted(stage.independent_parts)}), with no word added; the main session's is «Madre»/«Mother». Fix the titles now.`];
}

/** A command line as a list of commands, each a list of words; quotes glued to a word stay in it. */
function commandsOf(line) {
  const out = [[]];
  for (const word of line.replace(/[`\\]\r?\n/g, ' ').match(/[;&|\r\n]+|(?:"[^"]*"|'[^']*'|[^\s;&|"'])+/g) || []) {
    if (/^[;&|\r\n]+$/.test(word)) out.push([]);
    else out[out.length - 1].push(word);
  }
  return out;
}

/** A word without the quotes around the whole of it. */
const bare = (word) => (/^(["'])[^"']*\1$/.test(word || '') ? word.slice(1, -1) : word || '');

/** The worktree a `claude --bg -w <name>` command asks for, or null when it is not surely one. */
function launchedWorktree(words) {
  const [first, ...args] = words[0] === 'rtk' ? words.slice(1) : words;
  if (!/(^|[\\/])claude(\.cmd|\.exe)?$/i.test(bare(first)) || !args.some((a) => a === '--bg' || a === '--background')) return null;
  const i = args.findIndex((a) => /^(-w|--worktree)(=|$)/.test(a));
  if (i < 0) return null;
  const name = bare(args[i].split('=')[1] || args[i + 1]);
  return /^\w[\w.-]*$/.test(name) ? name : null;
}

/** Text the simple word splitter would misread: a heredoc, a comment, an escaped quote or sign. */
const isDoubtful = (command) => /<<|@["']\r?\n|(^|\s)#|[\\`]["';&|]|'\\''/m.test(command);

/** Whether a `cd` in the command leads elsewhere: that launch belongs to another project. */
function leaves(projectDir, commands) {
  const target = (words) => bare(words.slice(1).find((w) => !w.startsWith('-')) || '').replace(/^\/([a-zA-Z])\//, '$1:/');
  return commands.some((w) => /^(cd|chdir|pushd|sl|set-location|push-location)$/i.test(w[0] || '') && relInside(projectDir, path.resolve(projectDir, target(w))) !== '');
}

function launchNotes(projectDir, command) {
  if (!/claude/i.test(command) || isDoubtful(command)) return []; // cheap: runs on every shell command
  const commands = commandsOf(command);
  const names = commands.map(launchedWorktree).filter(Boolean);
  if (!names.length || leaves(projectDir, commands)) return [];
  const parts = parallelStages(projectDir).filter((s) => s.status === 'in_progress').flatMap((s) => s.independent_parts.map(slug));
  const wrong = names.filter((n) => !parts.includes(n));
  if (!parts.length || !wrong.length) return [];
  return [`Worktree ${wrong.slice(0, MAX_NAMES).map((n) => `\`${n}\``).join(', ')} is no part of the stage built in parallel: if it is one of its children, the panel cannot tie it to its part. Stop it and launch it again with its part's name (${parts.join(', ')}).`];
}

module.exports = { titleNotes, launchNotes, lettersOf };
