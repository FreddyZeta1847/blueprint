# Corrections (implementation: from `test` to the user's check)

- **Corrections.** A red test or a review finding is fixed inside its own phase, as above: no
  going back and no new steps in the plan (the tests run again; the review writes its next round). Until the user
  says «publish», anything that is not right in the simulated first use or at the user's check (a
  screenshot, a local test of theirs) goes back to `build` at once, without asking. Add the next letter to the plain plan, in the section of
  the session that fixes it (`## Madre` once the children are merged): `### E. Correzione: …` with
  its plain words, its `Test (…)` and `Finita quando` lines, one Task `#### E1.` and its sub-tasks
  (understand what happened; fix it, with the test that catches the error written first); and the
  same chapter to the technical plan, then the usual round: build → test → review → first use →
  the user's check, where every round ends, like the stage. No discussion, no new plan to approve,
  no confirmations in between: the plan changes only by that letter. Every fixed error leaves a test
  that catches it. Three rounds in a row with the problem still there (a test still red, or the
  review still finding problems) → stop and call the user; a clean round starts the count again. The round
  is always the same, whatever the correction touches: only its length changes.
