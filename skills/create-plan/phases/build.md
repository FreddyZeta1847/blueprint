# Phase `build` (implementation)

**From the skeleton's OK to the user's check the work goes on by itself**: build, test, review, first
use, one after the other in the same turn, without asking whether to go on. Stop only for what just
the user can give: a choice that is hard to change or changes what was agreed, something to judge by
looking that they have not seen, the same test red three times in a row, a high finding in the third
review, an access or a payment.

**`tick` each sub-task as it is finished**, never later, never one that is not done: the user follows them
live, and `build` is not left with one open. Dropped work loses its sub-task with the user's OK.

**Under git, commit often**, on a branch of the stage, never on the main one: at every sub-task,
correction and small change, as soon as its tests are green. Never start the next thing on
uncommitted work.
