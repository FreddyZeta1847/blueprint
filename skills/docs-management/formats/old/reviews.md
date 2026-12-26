# Old format: the review findings (before Blueprint 4)

Only for a project still in Markdown whose user does not want to convert it (docs-management §7).

**Review findings** (`blueprint/reviews/<stage id>.json`). The main session writes one round:
`{ "v": 1, "round": 1, "foundAt": "<ISO time>", "tools": ["<every tool that ran>"], "findings": [{ "id": "f1", "tool": "<the tool>", "severity": "high|medium|low", "text": "<one line, plain words>", "status": "sent" }] }`.
`foundAt` is the real time. `sent` = you are fixing it (write findings so), `fixed` = done, `open` = it
waits for the user, with a button in the panel (only a high finding of the third round).
After fixing, run the tools again and write the next round (never a fourth: after the third, the
tests and `fixed`) (`round` + 1, new `foundAt`), and move
the round you are replacing into `history`, with its findings as they ended (`fixed`, or still
open): `"history": [{ "round": 1, "foundAt": "…", "tools": […], "findings": […] }]`. Never drop a
past round: the panel adds them up. A round with no finding ends
the review. Add `blueprint/reviews/.gitignore` with `*` if it is missing.
