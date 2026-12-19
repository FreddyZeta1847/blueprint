# Phase `plan` (implementation)

**Use `blueprint:implementation-planning`** (Skill tool) for this phase, always, even when another
planning skill is installed: the panel reads its names. It writes two plans with the same names, in
this order:

1. **Skeleton first**: the plain plan `blueprint/plans/<stage id>.md` with its letters only (`### A.
   Title`, plain words, the `Test (…)` and `Finita quando` lines, the session that builds each). Show
   it and wait for the OK.
2. **Technical plan on the letters**: `blueprint/plans/<stage id>--technical.md`, the letters as
   chapters, Tasks named `A1`, `A2`, `B1`… A Task that touches files of two sessions means the letters
   are grouped wrong: fix it now.
3. **Tasks and sub-tasks** copied into the plain plan (`#### A1.`, 2–4 boxes `- [ ] A1.1` each).
4. **Approval of both plans**: show them complete and wait for the OK before moving to `build`. The
   skeleton's OK alone never starts the build. This OK also covers the sessions in parallel: say how
   many and what each builds.

**The plans hold only what is built**, up to the merge of the parts. `test`, `review`, `first_use` and
`integrate` are phases of the loop: never letters or Tasks.
