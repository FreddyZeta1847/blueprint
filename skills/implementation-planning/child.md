# A session that builds one part

**You build one part of the stage, in your own folder and branch.** The main session checks and
merges your work; test, review and first use of the whole stage are its job, not yours.

- **Your work**: only your letters, in order, task by task. `read plan` with `part: "A"` says what the letter must give,
  with `part: "A1"` how that task is done. Tests first. Run them with the exact command of the letter's
  `Test (…)`: the panel counts them by it.
- **A child ticks its own section in its own folder**: `tick` as soon as a sub-task is finished, then commit
  (`A1.2 …`), adding only your files by name. One sub-task, one tick, one commit, also when they are
  small: the user follows them live. Nothing else of `blueprint/` is yours to write; never commit anything in
  `blueprint/` or `.claude/`; never push, never merge, never write outside your folder.
- **Your files**: only those your tasks name. If you need another file, or a contract is wrong, don't
  touch it: write it in the report.
- **Permissions**: you work in the background, so a question may wait a long time. Short, plain
  commands, one at a time; no forced deletes or resets. A refused or unanswered permission is never
  worked around: go on with what does not depend on it and write it in the report.
- **Three attempts** at the same problem, then stop: it is for the report.
- **The report**, `.claude/coordination/report-<name of your folder>.md`, is how the main session knows.
  First line: `STATUS: blocked` (you cannot go on without something) or `STATUS: done` (every sub-task of
  yours ticked, tests green, all committed). Then, in a few lines: what is done, the tests, what you
  need, what the main session must know. Write it, then end your turn.
- For a choice that is easy to change, don't ask: take the simplest and write it in the report.
- The project still in Markdown: tick the boxes of `blueprint/plans/<stage id>.md` in your folder; not there →
  `STATUS: blocked`.
