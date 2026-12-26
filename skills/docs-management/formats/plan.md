# The plan of a building stage (docs-management §1)

One plan, in the stage's folder (`plan.json` the plain side, `technical-plan.json` the other), with four levels: **letter** (a group of tasks with alike
tests) → **task** → **sub-task**, and the **session** that builds each letter. It is written as text with
`save plan` (`stage`, `text`), in two steps, and read back in pieces with `read plan`.

## The plan in plain words

For the user, who follows the work on it. First the letters alone (the skeleton to approve), then the
same text again with tasks and sub-tasks.

```markdown
# The members' app and the admin area

Members book from the phone; the staff sees who comes.
- All tests (npm test)

## Members' app
### A. Calendar and booking
A member sees the week and books a place from the phone.
- Test (npm test -- members): full class, cancelling within 2 hours, waiting list.
- Done when: a member books from the phone; the staff finds the name in the list.

#### A1. The week of classes
Seven columns, one a day, with the free places of each class.
- [ ] A1.1 The week's classes from the server
  The page asks for the week's classes and puts them under the right day.
- [ ] A1.2 Free places on each class

## Main
### C. Putting the parts together
- No tests: it only merges the two parts, and the tests of A and B say whether it went well.
```

- **Names**: a letter is unique in the whole plan, across sessions; a task is named after its letter
  (`A1`), a sub-task after its task (`A1.1`). They never change.
- **Titles are titles**: short, never a status. A plain sentence under each says what the user gets.
- **Sub-tasks are where the work moves**: 2–4 per task, each a result you could stop after; not the
  mechanical steps («write the failing test», «commit»).
- **`## ` is a session**, only when the parts are built in parallel: one per part, named **exactly as in
  the stage's `parts`**, plus `## Main` for the letters of the main session. One session → no `## `.
- **`Test (…)`** holds the command that runs **only** that letter's tests, or the name of their file when
  one command runs all of them and prints them file by file: the panel counts by it (`formats/checks.md`).
  Two letters never share one, and a command that runs everything goes on top, in `- All tests (…)`. A letter that
  cannot be tested says why: `- No tests: …`. Without one of the two the stage does not enter `build`.
- **`Done when`** lines are concrete checks Claude can do by using the work («the light goes on when the
  bell rings»), chosen for the kind of project: its checklist in the first use. What can be tested
  automatically goes in `Test`; taste is the user's, at the end.
- **Only the build**, up to the merge of the parts: test, review, first use and the pull request are phases, never
  letters.

In the user's language `Finita quando`, `## Madre`, `Tutti i test (…)` and `Senza test: …` are read too; `Test (…)` stays as it is.

## How each task is done

The technical text goes into the same plan, task by task (`save plan` again, with its text): its form is in
`blueprint:implementation-planning`. Read one with `read plan`, `part: "A1"`; the rules for all of them
with `part: "technical"`.

## Afterwards

- `tick` each sub-task as it is finished: no stage leaves `build` with one open.
- To change a piece, save only that piece (`{"stage": …, "letters": [{"id": "A", "tasks": […]}]}`) or its
  text; to take one out, `remove: ["A1.2"]`. Work found on the way is a new sub-task, before it is done.
- A correction that is not small is the next letter; its title begins with `Correction:` (or `Correzione:`).
