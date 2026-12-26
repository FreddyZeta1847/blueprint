# Corrections (implementation: from `build` to the user's check)

**Corrections.** What is wrong, or what the user asks to change, before they say «publish»:
- **Small: just do it, in the phase you are in.** Clear, low risk, no decision, no stored data, no
  contract touched (another button, a text, a small bug). Say so, do it, run that part's tests, commit
  (in `integrate` push it too). First finish the sub-task in hand.
- **Bigger, but still what was agreed**: no asking. From `first_use` and `integrate` back to `build`; in
  `test` and `review`, built there. It is the plan's next letter (`Correction: <what>` as title), with its words, `Test
  (…)`, `Done when`, tasks and sub-tasks; then the usual round
  (after a new `build`, the tests and the review of before count no more).
- **It changes what was agreed** (a new feature, a decision, the data): before → after, and wait (§6).
- A question, or an idea for later, moves nothing.

A red test or a review finding is fixed inside its own phase: no going back, no new steps in the plan.
Every fixed error leaves a test that catches it, written first. Three rounds in a row with the problem
still there → stop and call the user (in `review` only for a high finding).
