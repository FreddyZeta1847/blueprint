# Phase `build` (implementation)

**From the skeleton's OK to the user's check the work goes on by itself**: technical plan, build, test, review, first
use, one after the other in the same turn, without asking whether to go on. Stop only for what
just the user can give: a choice that is hard to change or changes what was agreed, something to judge by looking that they have not seen, the same
test red three times in a row or a high finding in the third review, an access or a payment.

**Under git, commit often**, on a branch of the stage, never on the main one: at every sub-task ticked, every correction and every small change, as
soon as its tests are green. Never start the next thing on uncommitted work.

Work by sub-tasks and tick each as it finishes, each session in its own section and its own
copy; the panel shows the work tree in the open stage. The plan-guard refuses to leave `build` while
`blueprint/plans/<stage id>.md` has an open box, or a box a child ticked in its copy and you have not
carried over. A sub-task that was dropped loses its box with the user's OK; never tick one that is
not done.
