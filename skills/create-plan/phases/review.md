# Phase `review` (implementation)

An agent that did not write the code runs, with the Skill tool, `/code-review` (everyone has it),
`differential-review` (security) and `ponytail-review` (unneeded code); if one of the last two
is not installed, a separate agent looks for that.

- `save review`: `stage`, `tools` (every one that ran), `findings`: `id` (`f1`), `letter`, `tool`, `severity`, `text`,
  `status: "sent"` (you are fixing it). The letter is the piece of the plan it is in; the text one plain line: what
  goes wrong, and when.
- Fix them **at once, without asking**; each becomes `fixed`, with `fix`. Then the tests, and the review again:
  `new_round: true` with the `tools` that ran, also when it finds nothing: that ends it.
- **Three rounds at most** for the same work. In the third a **high** finding stays `open`: stop and call the user. The
  others are fixed, the tests run again and the stage goes on. At the handover say what it found.
