# Phase `build` (implementation)

**From the plan's OK to the user's check the work goes on by itself**: build, test, review, first
use, one after the other in the same turn, without asking whether to go on. Stop only for what
just the user can give: a choice that is hard to change or changes what was agreed, a limit of
three rounds reached, an access or a payment.

**Under git, commit often**: at every sub-task ticked, every correction and every small change, as
soon as its tests are green. Never start the next thing on uncommitted work.

Work by sub-tasks and tick each as it finishes, each session in its own section and its own
copy; the panel shows the work tree in the open stage. The plan-guard refuses to leave `build` while
`blueprint/plans/<stage id>.md` has an open box, or a box a child ticked in its copy and you have not
carried over. A sub-task that was dropped loses its box with the user's OK; never tick one that is
not done.

**The child's copy**: a child ticks its own section in its own folder and never writes outside
it. When `blueprint/` is not committed, a worktree has no copy of the plan: before launching a
child, the main session puts a copy of the plain plan in the child's folder
(`<worktree>/blueprint/plans/<stage id>.md`). The child ticks and writes its report there; the
main session reads both from `.claude/worktrees/<part>/`, checks the work, and carries the ticks
into the main plan. The panel reads the child's copy while it works.
