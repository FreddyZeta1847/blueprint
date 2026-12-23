# Phase `plan` (implementation)

**Use `blueprint:implementation-planning`** (Skill tool) for this phase, always, even when another
planning skill is installed: the panel reads its names. It writes two plans with the same names, in
this order:

1. **Skeleton first**: the plain plan `blueprint/plans/<stage id>.md` with its letters only (`### A.
   Title`, plain words, the `Test (…)` and `Finita quando` lines, the session that builds each). Show
   it, say how many sessions in parallel there will be if any, and wait for the OK: it is the one
   approval of this phase. When the look matters and no design was approved, show real mockups with it.
2. **Technical plan on the letters**: `blueprint/plans/<stage id>--technical.md`, saved with its heading right after
   the OK (the panel stops saying «your turn»), the letters as
   chapters, Tasks named `A1`, `A2`, `B1`… A Task that touches files of two sessions means the letters
   are grouped wrong: fix it now.
3. **Tasks and sub-tasks** copied into the plain plan (`#### A1.`, 2–4 boxes `- [ ] A1.1` each).
4. **On to `build` in the same turn**, with one line that says so. Stop only when the technical plan
   changes what they approved: a letter added, dropped or with another result, more sessions, a choice
   that is hard to change, something to pay. Then say it as before → after and wait.

**The plans hold only what is built**, up to the merge of the parts. `test`, `review`, `first_use` and
`integrate` are phases of the loop: never letters or Tasks.
