---
description: "Opt-in, costly review of the decisions' meaning: contradictions the free checks cannot see"
---

# /deep-review

<!--
Header comment: Blueprint's opt-in semantic review. It dispatches fresh-context agents that read the
decisions, the architecture and the contracts together. What the tools check at every save is only
structural; this covers meaning.
-->

Run an expensive semantic review of the project's decisions when certainty matters more than token cost.
A project with no decisions has nothing to review: say so in one line.

## How to use

```
/deep-review [an area, an element or a contract]
```

- **With a name:** reviews that one, what it affects and what it rests on.
- **Without a name:** reviews all the decisions (expensive — before a big milestone).

## What it checks

Fresh-context agents, each with one kind of decisions or one area, read them with the tools (`read decisions`,
`read decision`, `read contract`…; from the shell when the tools are not there: `node
"${CLAUDE_PLUGIN_ROOT}/store/cli.js" help`) and look for:
- **contradictions in other words:** one decision says X, another implies Y;
- **words that don't match the choice:** the sentence the user reads says something else;
- **a contract that no longer tells the truth:** its fields or its messages against the decisions, and against
  the code when it exists;
- **the wrong kind:** a rule of the product filed as a technology, or the other way round;
- **missing reasons:** a thin `why`, especially where changing is hard;
- **easy ones that are not:** marked easy to change, but other decisions rest on them.

They only read. Findings are explained to the user in plain words; the user decides what changes.

## Contrast with the automatic checks

- **Automatic** (the tools, free, at every save; `read missing`): missing fields, ids that point at nothing, a hard
  decision nobody confirmed.
- **`/deep-review`** (explicit, on demand): meaning. Run it before releases or before a change that touches
  many areas.
