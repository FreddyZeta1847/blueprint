# Corrections (implementation: from `build` to the user's check)

- **Corrections.** What is wrong, or what the user asks to change, before they say «publish»:
  - **Small: just do it, in the phase you are in.** Clear, low risk, and it touches no written
    decision, no stored data and no contract between parts (another button, a text, a small bug).
    Say so, do it, run the tests of that part, commit (in `integrate` push it to the pull request
    too). No letter, no new round, no confirmation. First finish the sub-task in hand.
  - **Bigger, but still what was agreed** (it does not do what the plan says): no asking. From
    `first_use` and `integrate` back to `build`; in `test` and `review`, built there. Add the next
    letter to the plain plan (`### E. Correzione: …`, in the section of the session that fixes it,
    with words, `Test (…)`, `Finita quando`, one Task `#### E1.`, sub-tasks) and to the technical plan,
    then the usual round.
  - **It changes what was agreed** (a new feature, a decision, the data): say it as before → after
    and wait for the OK (§6).
  - A question, or an idea for later, moves nothing.
- A red test or a review finding is fixed inside its own phase: no going back, no new steps in the
  plan. Every fixed error leaves a test that catches it, written first. Three rounds in a row with
  the problem still there → stop and call the user (in `review` only for a high finding).
