# Phase `review` (implementation)

In `review` the main session runs the review tools chosen at the opening,
by an agent that did not write the code, and writes what they found to `blueprint/reviews/<stage id>.json` (format in
`blueprint:docs-management`). Then it fixes the findings **at once, without asking or waiting**,
runs the tests and the tools again, and writes the next round. **Three rounds at most**, fewer when
one finds nothing. The third is the last look: a **high** finding there stays `open`, stop and call
the user; the others are fixed, the tests run again and the stage goes on. Tell the user at the
handover what the third round found.
