# Phase `first_use` (implementation)

**The trial run: Claude's simulated first use, never a formality.** Green tests prove the code does what the tests ask,
not that the product works for the person who uses it. Start the work exactly with the instructions
the user will get (every way of starting it you offer) and use it as a person would, on each `Done when`
line of the plan: an app — every button works, every page opens, no console error, on an empty store
(it says what is missing) and then sample data, the real clock; a firmware — the device reacts to the
real input; an LLM system — the answers to real questions. Graphics and taste are the user's, at the check.

Save on the stage `start` (only steps you have run) and `checks`: one for each line, with `how` you tried it
and its `outcome`; what you could not try is `not_tried`, said to the user too.

**Skip it only when there is nothing to use** (documents, code tidied up that behaves as before), with
the reason. Little time or green tests are no reason.
