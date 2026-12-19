# Corrections (implementation: from `build` to the user's check)

- **Corrections.** What is wrong, or what the user asks to change, before they say «publish»:
  - **Small: just do it, in the phase you are in.** Clear, low risk, and it touches no written
    decision, no stored data and no contract between parts (another button, a text, a small bug).
    Say so in a few words, do it, run the tests of that part, commit. No letter, no new round, no
    confirmation. While building, finish the sub-task in hand first.
  - **Bigger, but still what was agreed** (the work does not do what the plan says): back to
    `build` without asking. Add the next letter to the plain plan (`### E. Correzione: …`, in the
    section of the session that fixes it, with its plain words, `Test (…)`, `Finita quando`, one
    Task `#### E1.` and its sub-tasks) and the same chapter to the technical plan, then the usual round.
  - **It changes what was agreed** (a new feature, a decision, the data): say what changes in the
    plan, before → after, and wait for the OK (§6).
  - A question gets an answer and nothing moves. An idea for later is noted, and the work goes on.
- A red test or a review finding is fixed inside its own phase: no going back, no new steps in the
  plan. Every fixed error leaves a test that catches it, written first. Three rounds in a row with
  the problem still there → stop and call the user (the review's own limit is in its phase).
