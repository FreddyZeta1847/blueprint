---
name: discovery
description: "Read existing code Claude doesn't know and turn it into Blueprint material: git baseline, the context answers the code gives, unconfirmed draft decisions. On /blueprint:discovery or when get-context proposes it."
---

# Discovery

<!--
Header comment: Blueprint's code-to-context bootstrap. Runs on existing code Claude doesn't know, only
with the user's OK. It prefills the answers of the context questions that the code already gives (for
blueprint:get-context) and draws what the code is made of: elements, contracts, areas, and the decisions it
already took, marked `discovery` or `inherited`. Where each goes is in blueprint:docs-management.
-->

Use this skill on a repo with code that Claude doesn't know yet: when the user asks for it, or when
`blueprint:get-context` proposes it and the user agrees. It turns what the code already decided
into context answers and drafts. Nothing it writes counts as decided: every decision waits for
**Ratification at contact** (see `blueprint:using-blueprint`).

Load `blueprint:docs-management` first, and its `formats/architecture.md`. You are the only writer; you
write with `save` only.

## 1. Record the git baseline

So Blueprint can tell inherited code from the user's own work:

1. Find the default branch (`main`, else `master`, else the remote's HEAD) and its commit
   (`git rev-parse <branch>`).
2. Keep it: `save architecture` with `baseline` (`branch`, `commit`, `date`), and in the `existing` answer of
   the card.
3. The user's own work is `git log <branch>..HEAD` plus uncommitted changes. Describe it apart
   ("work in progress on your branch: …"), never as an inherited decision.

If the folder is not a git repo, skip this step and say so in one line.

## 2. Ask once about external systems

Ask the user one question, in plain words: *"Which external systems does this project rely on
(payment providers, company services, third-party APIs)?"* Combine the answer with what you find in
the code, the README and any docs folder.

## 3. Read the code and the docs

- **Map the code first.** If the user has a code-mapping tool (a knowledge graph of the codebase,
  a code index — their `CLAUDE.md` or tool list says which), use it before reading files one by
  one: build the map if the project has none, update it if it is old, then ask it the questions
  below (the parts, how they talk, the entry points, the external systems). Read individual files
  only where the map is not enough. Without such a tool, read as described next.
- Read the README, any `docs/` folder and the key configuration files (package manifests, CI
  workflows, infrastructure files, Docker files). Facts written there are part of the result.
- For a large codebase, fan out read-only exploration agents (one per module or major boundary)
  to locate the pieces. They are search helpers, not specialists: specialists only join
  discussions.

## 4. Prefill the context answers

Hand `blueprint:get-context` every answer the code already gives, marked as deduced, with where you
found it. Typically:
- **`existing`** — the stack, what is built, the baseline, inherited constraints;
- **`constraints`** — mandatory technologies, rules written in the repo (a CONTRIBUTING file, CI
  checks, licence);
- **`parts`** — the parts the code is made of (frontend, backend, mobile app…) and how they talk;
- **`kind`**, **`approver`** — only when the repo makes them evident (a client's name, a review
  rule).

Never invent the answers about intent (`goal`, `risk`, `timing`, `roles`): those are the user's.
get-context shows the deductions to the user and asks the rest.

## 5. Propose the picture

From what you found, propose in plain words, in one short message:
- **what it is made of** — the parts, the places where data stays, the services of others, in 2–6 groups;
- **who talks to whom** — the contracts between them: APIs, shared types, events, files;
- **the areas** — what the product does and the rules it follows, with the names the user would use (signup,
  checkout, how it is released).

Who decides each of them from now on is not asked here: it is the `roles` question of get-context, which
uses this list.

## 6. Save the drafts

In this order, each kind in one `save` (a list):

1. `group`, then `element`: with `where` (its files) and `state: "built"`. Every service of others has its own
   element (`kind: "outside"`): what it is, `links` to its docs, and its **`unknowns`, written explicitly**
   ("refund error codes: we don't have them"), with `ask`: who can answer.
2. `contract`: the messages found, with their fields and real examples from the code or its tests.
3. `area`, with the `elements` that make it real.
4. `decision`: every choice the code already made.

| What you found | `by` |
|---|---|
| A choice with a visible reason (constants, defaults, a comment explaining it) | `discovery` |
| A choice stated or used with no discoverable reason ("uses Redis", no why) | `inherited` |
| A binding rule written in the repo, confirmed by the user as a rule | `rule` |

- Leave `stage` out: these decisions come from the code, not from a stage of the plan.
- Inherited choices are **constraints**, not discussion topics: record them, don't reopen them.
  They are confirmed only when later work touches them and conflicts with something.
- A hard one needs `rejected`. When the code shows no alternative, write what the choice excludes ("any
  non-relational store — excluded by the existing schema").
- A long analysis worth keeping (the costs, a security survey) is a `document`.

`read missing` at the end: what you could not find is said to the user, never invented.

## 7. Hand off

Discovery stops at drafting and goes back to `blueprint:get-context`, which shows the prefilled
answers and asks the rest. Save the points the code answered into the draft card (`save context`) and **end the Discovery report with one line** that says where you go
next, for example: *"Back to the context: still open — timing, who decides hosting."* Then
continue with get-context in the same turn. Confirmation of the drafted decisions happens later, inside real work,
through Ratification at contact.

## What NOT to do

- Don't run without the user's OK
- Don't mark as the user's anything you found in the code: they haven't confirmed it
- Don't answer the questions about intent (goal, risk, timing, who decides)
- Don't write a plan: planning starts only when the card has no open point
- Don't run semantic review; the deterministic checks fire on their own
- Don't dispatch specialists here
- Don't describe the user's branch work as inherited decisions
- Don't skip external systems because the code doesn't show their details: the unknowns are the
  point

## Verification

- The baseline is recorded (or the note that there is no git repo).
- get-context received the prefilled answers, each with its source.
- Every decision is `discovery`, `inherited` or `rule`; every element of ours says where its files are; every
  external system has its own element with explicit unknowns.
