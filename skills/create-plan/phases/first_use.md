# Phase `first_use` (implementation)

- **`first_use` (implementation) is Claude's simulated first use, never a formality.** Green tests
  prove the code does what the tests ask, not that the product works for the person who uses it.
  Start the work exactly with the instructions the user will get (every way of starting it you
  offer) and use it as a person would, ticking the concrete checks of the plain plan's
  `Finita quando` lines, chosen for the kind of project: an app — every button works, every page
  opens, no console error, on an empty store (it says what is missing) and then sample data, the real clock; a firmware — the device reacts to
  the real input; an LLM system — the answers to real questions. What can be checked automatically
  and repeatably (an API answers, a limit holds) is a `Test` line, not a check here. Graphics, UX
  and taste are the user's, at the check. Never give the user start-up instructions you have not
  run yourself.
- **Skip it only when there is nothing to use** (documents, code tidied up that behaves as before),
  with the reason in `skipped`. Little time or green tests are no reason.
