# Old format: the plain plan (before Blueprint 4)

Only for a project still in Markdown whose user does not want to convert it (docs-management §7).

**The plain plan** (`blueprint/plans/<stage id>.md`). The technical plan says how the code is
written; this one lets the user follow the stage at a glance, and it is the index of the technical
plan: the same names in both. Four levels, each with a **name**, a **short title** (what the panel
shows) and, on the line below, **a few plain words** (prose, not technical, not long) that explain
it. Format (the panel reads the headings, the checkbox lines and the lines under them; keep them
exactly so):

```markdown
# Piano — App dei soci e area admin

## App dei soci
### A. Calendario e prenotazione
Il socio vede la settimana e prenota un posto dal telefono.
- Test (npm test -- soci): corso pieno, disdetta entro 2 ore, lista d'attesa.
- Finita quando: un socio prenota dal telefono e i test passano.

#### A1. La settimana dei corsi
Sette colonne, una per giorno, con i posti liberi di ogni corso.
- [x] A1.1 Corsi della settimana dal server
  La pagina chiede i corsi della settimana e li mette nei giorni giusti.
- [ ] A1.2 Posti liberi su ogni corso
  Accanto a ogni corso il numero dei posti rimasti.

#### A2. Prenotare e disdire
- [ ] A2.1 Il pulsante «Prenota»
  …

## Madre
### E. Unione delle figlie
#### E1. Controllo e unione
- [ ] E1.1 Controllo di ogni figlia
- [ ] E1.2 Unione sul ramo di integrazione
```

- **The four levels**: `## ` a **session**; `### A. Title` a **letter** (a group of Tasks with
  similar tests); `#### A1. Title` a **Task** of the technical plan; `- [ ] A1.1 Title` a
  **sub-task**, a concrete result inside the Task. The plain words go on the line(s) right under a
  title, and under a sub-task indented by two spaces.
- **Names**: a letter is unique in the whole file, across sessions too (`A`, `B` for one child, `C`,
  `D` for the other, `E` for the mother): in the test phase the panel lists the letters alone. A
  Task is named after its letter (`A1`, `A2`) **exactly as in the technical plan**; a sub-task after
  its Task (`A1.1`). Names never change once written.
- **One home each**: a Task belongs to one letter only (if it would need two, split the Task); a
  sub-task always belongs to a Task. Work found on the way goes into the technical plan first, then
  here.
- **Titles stay short and stay titles**: what is done or missing goes in the plain words below,
  never appended to the title («… — scritte; manca la prova» is a note, not a title).
- **Sub-tasks are where the work moves**: 2–4 per Task, each a result you could stop after and
  resume from, not the technical plan's mechanical steps («write the failing test», «commit»).
- **Only the build**: the plan holds what is built, up to the merge of the children's work (the
  main session's merge letter has no `Test` line). Test, review, first use and the pull request
  are phases of the loop, never letters or Tasks (`blueprint:create-plan` §7).
- **A `## ` section is a session**: one per independent part, named **exactly as the part in
  `plan.json`** (no «Figlia …» or other word added), plus `## Madre` (in English `## Mother`) for the
  main session's own letters. The child's worktree is the part's name in lowercase with dashes
  («Corsi e orari» → `corsi-e-orari`, no word dropped). With another title the panel draws the section as the main session's work; with
  another worktree it never reads the child's ticks. A `[Blueprint]` note says so when the file is
  written with Write or Edit, or when a plain `claude --bg -w <name>` command launches the child. A stage built in one session has no `## ` section: it starts with its letters.
- **The older format still reads**: letters with checkbox steps and no `#### ` Tasks are drawn as a
  plain column. New plans use the four levels.
- **A `Test` line says which tests are its group's**, in parentheses: the command that runs only
  them (`- Test (npm test -- soci): …`), or the name of their test file (`- Test (admin.test.ts): …`)
  when one command runs every group and its output is split per file. A file name works only
  with runners that print one block per file with each test's result (bun and `claude plugin
  test`); with jest, vitest or pytest give each group a command that runs only its tests
  (`npm test -- soci`, `pytest tests/soci`). The panel uses it to count each group's tests; a
  `Test:` line without it still shows its words, with no count.
- The panel shows the work tree in the build phase (sessions, letters and Tasks open, a Task's
  sub-tasks behind its button; the sub-task in progress colours its Task, letter and session, and
  only that path shows its plain words), the same tree unticked in the plan phase, the
  `Test` lines with each group's count in the test phase, the review's findings in the review
  phase, and the `Finita quando:` lines in the first-use phase, as Claude's checklist.
- **`Finita quando` lines are concrete checks**, chosen for the kind of project, that Claude can do
  by using the work («every button of the booking page works and the console stays clean», «the
  device lights up when the real doorbell rings»), not general goals. What can be checked
  automatically goes in the `Test` line instead; graphics and taste are the user's, at the check.
- Tick a sub-task (`- [x]`) as soon as it is finished: the plan-guard refuses to leave `build` while a box is open. **Each session ticks only its own section, in its
  own copy of the file**: the main session in the project; a child in its own folder
  (`<worktree>/blueprint/plans/<stage id>.md`, the panel reads it there), never outside it. When
  `blueprint/` is not committed the worktree has no copy: the main session puts one there before
  the launch, and carries the ticks into the main file when it merges the part
  (`parallel.md` of `blueprint:implementation-planning`).
- The file is written in the `plan` phase with `blueprint:implementation-planning`: the skeleton
  (letters with title, plain words, `Test` line and session) for the user's OK; then the technical
  plan with the letters as its chapters; then the Tasks and sub-tasks. The build then
  starts with no second OK, unless the technical plan changes what the user approved. After that it changes only by ticks, by the new letter
  of a correction that is not small (no approval, `blueprint:create-plan` §7), or when the plan changes (say so to the user).
