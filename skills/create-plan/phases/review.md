# Phase `review` (implementation)

Reviewed by an agent that did not write the code, which runs with the Skill tool `/code-review`
(everyone has it), `differential-review` (security) and `ponytail-review` (unneeded code); if one
of the last two is not installed, a separate agent looks for that. Write the findings to
`blueprint/reviews/<stage id>.json` (format: docs-management `formats/reviews.md`), fix them **at once,
without asking**, run the tests and the review again, write the next round. **Three rounds at most**,
fewer when one finds nothing. In the third a **high** finding stays `open`: stop and call the user; the
others are fixed, the tests run again and the stage goes on. At the handover say what it found.
