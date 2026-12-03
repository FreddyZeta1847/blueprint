# Phase `plan` (implementation)

- **`plan` (implementation) gives the user a plain plan too, in three moves.** The plain plan
  `blueprint/plans/<stage id>.md` (format in `blueprint:docs-management` §1) is the index of the
  technical plan, with the same names:
  1. **Skeleton first.** Group the work into letters (`### A. Title`): work whose tests are alike
     and that touches the same files. Each letter gets its plain words, its `Test (…)` line, its
     `Finita quando` line and the session that builds it. Show the skeleton to the user and wait
     for the OK.
  2. **Technical plan on the letters.** The technical plan (whatever tool the user uses) takes the
     letters as its chapters and names its Tasks after them: `A1`, `A2`, `B1`… Then check the
     files: a Task that touches files of letters given to two different sessions means the letters
     are grouped wrong; fix the grouping before any child starts.
  3. **Tasks and sub-tasks.** Copy each Task into the plain plan (`#### A1. Title` with its plain
     words) and split it into 2–4 sub-tasks (`- [ ] A1.1 Title`): results you can stop after and
     resume from.
  4. **Approval of both plans.** Show the user the complete plain plan and the complete
     implementation plan (every letter, Task and sub-task) and wait for the OK before moving to
     `build`. The skeleton's OK alone never starts the build: this is why `plan` is a phase that
     waits for the user (the panel shows it waiting once the plain plan has its sub-tasks, so the
     user is called when both plans are ready, not while Claude writes them).

  **What the plain plan holds**: only what is built, up to the merge of the children's work into
  the integration branch. The main session may have a letter that checks each child and merges
  their work (no `Test` line: the counts that hold come in the `test` phase). `test`, `review`,
  `first_use` and `integrate` are phases of the loop: never letters or Tasks. The rule is about the
  phases, not about words: a letter that is real work and happens to be called «Revisione dei
  testi» is fine.

  **Letters to sessions** (when the stage has independent parts): letters that touch the same files
  go to the same session; a child only for an independent part whose contract is written **and
  tried the way the parts will use it** (a contract made of code is tried across at least two
  files, not only in the file that defines it: a limit found after the launch costs every child's
  work); at most 3–4 children; the letter that checks and merges the children's work stays with
  the main session («Madre»).
