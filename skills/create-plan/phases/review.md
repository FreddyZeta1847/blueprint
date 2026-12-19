# Phase `review` (implementation)

The work is read by an agent that did not write the code, with `/code-review` (everyone has it),
`differential-review` (security) and `ponytail-review` (unneeded code); when one of the last two
is not installed, a separate agent looks for that. Write what they find to
`blueprint/reviews/<stage id>.json` (format below). Then fix the findings **at once, without asking or
waiting**, run the tests and the review again, and write the next round. **Three rounds at most**,
fewer when one finds nothing. The third is the last look: a **high** finding there stays `open`, stop
and call the user; the others are fixed, the tests run again and the stage goes on. At the handover
tell the user what the third round found.
