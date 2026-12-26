---
name: create-plan
description: "Build, change and run Blueprint's plan: proposes the stages from the context card and saves them after the user's OK; re-planning (before → after); opening, phases, corrections and closing of a stage."
---

# Create Plan

<!--
Header comment: Blueprint's planning skill. It turns a confirmed context card into a plan (stages,
one-line topics, deadlines, parts), using the best practices of planning.md and the stage loops in
the plugin's data/loops.json, and it owns the life of a stage (open → phases → close). It never says
HOW a stage is executed: that is outside Blueprint. The data is written with the tools of store/.
-->

Blueprint gives the **pipeline**: the plan says *what* (stages and their topics), the loop of each stage
type says *which phases* it goes through. *How* each phase is done is not Blueprint's business.
First read `blueprint:using-blueprint`.

## Where the rest is

Read a file **only when you get to it**; its path is next to this one.

| When | Read |
|---|---|
| You make a plan, or change one (§1–6: best practices, stage types, how to propose it, how to save it, re-planning) | `planning.md` |
| An **implementation** stage enters a phase | `phases/<phase>.md` (`plan`, `build`, `test`, `review`, `first_use`, `integrate`) |
| The build of a stage with `parts` starts | `../implementation-planning/parallel.md` |
| Something to fix or change in an implementation stage, before the user's «publish» (§7, Corrections) | `phases/corrections.md` |

When `move` takes an implementation stage to a new phase, it answers with that phase's rules; a hook gives
them again after a compaction. They are part of this skill: follow them. If they did not come, or the answer
names a file, read it before working (`read rules <phase>`).

## 7. The life of a stage

### Opening (Blueprint)

`move open`, then `read stage <id>`: goal, topics, the user's notes.

**The context check comes first, always.** Every loop starts with the phase `clarify`: ask yourself *"Do I
have enough context to carry out this stage on my own?"* Look at the card, the decisions, the
stage's notes, the code. How often the answer is "no" depends on the type:
- **discussion** — rarely: the discussion itself is where the context comes from;
- **implementation** — sometimes (a decision missing, code you don't know);
- **quick task** — sometimes: how the user wants it done, parameters someone gave them;
- **delivery** — almost always: who it is for, the format, the message, the limits.

"No" → a short, not hurried, talk with the user (one or two questions per message, recommendation
first). "Yes" → the phase is done and you say nothing about it. Either way save what you now know: the stage's
`goal`, and what `move` asks for.

**A stage opens by itself.** When the stage before closes, or the user goes on with the plan, open it
and start in the same turn. Stop first only for what just the user can give:
- the questions of a context check that came out "no";
- the **real choices** — a tool to turn on or pay for, an access, several sessions in parallel (in an
  implementation this comes with the skeleton), an optional phase you would skip that they might
  expect (a rehearsal before a live demo, say). The rehearsal of something only the user sees is
  never skipped: it is done as soon as the thing is ready.

Ask them together, once; the answers are the go. Never ask whether to start. Never end a turn on «now I open…»: open it, and
end on its question or its result. If the user says «that's enough for today», or writes about something
else, stop: the stage waits until they come back to the plan.

**The opening message is short.** The stage's name, its **topics** (if it has any) one line each, the
questions if there are any. Never how Blueprint works.

> Stage 1 "Content and data model": we decide what goes into the first version · what habits and
> tasks are and how they meet · what stays out for now. First, the first version: …

> Stage 3 "Admin mockup". Two questions first: which style do you want, and what did the client
> give you?

The "how" is yours to choose, with any plugin, skill or agent the user has; keep it in one line in the stage's
`how`, for the record: the chat does not need to say it.

### Phases (not Blueprint)

The phases run in order, with the tools at hand. A discussion runs its topics through
`blueprint:topic-discussion`. Blueprint only records each move:
- `move` to the next phase **one at a time**, as soon as the phase has given what the loop says it
  `produces`. A discussion topic takes two moves: to `convergence` when the user has to choose, to `recap`
  once the decision is saved (the steps between are recorded by themselves);
- a phase marked `user: true` needs the user (a choice, a delivery, an outcome to see): stop there
  and ask;
- a result that is not good enough goes back to the phase in its `back_to`, nowhere else;
- an optional phase is skipped only with a reason (`skip`);
- **what a phase leaves is saved on the stage**, as it happens: what you tried and how it went (`checks`), how to
  start it (`start`), what changes for people (`changes`), the files (`files`), the comments. `move` lists it;
- **every stage writes the choices it settles** (a quick task's parameters, the direction a
  delivery's feedback converges on) as decisions: a choice that lives only in the chat is lost;
- if the work shows that a decision is wrong, stop and tell the user (a two-way one of yours: correct
  it and say so in one line). The same decision is saved again with `because`: it keeps the stage that
  first took it, and this one as where it changed. If later stages change too, propose the re-planning (§6);
- anything the user must judge by looking (a mockup, a page, a design) is shown as **real images**
  or a running page, never only described in words; the user's OK counts only on what they saw;
- a topic of a discussion left for later: `move postponed` with the reason. Tell the user why, and
  move it to a later stage when you re-plan;
- **a delivery closes when the user moves on.** Once the thing is shown, wait at `deliver`: comments
  are recorded and acted on; a «go on», or a new request (not a question or a small change), means there are none, so
  record that and close. A design that later stages are built on still needs their explicit choice; of
  something shown to other people, ask once what they said;
- **a quick task closes with its report**: only something to judge by looking (a mockup) or a change to the plan waits
  for a yes.

### Closing (Blueprint)

When the type's `done_when` holds: rewrite each topic's `text` so it says how it ended (`planning.md`,
Topics), look at `read missing`, then `move done` with the `outcome`: one or two sentences for someone who did not
follow the work. Tell the user in one line what the stage produced. An
implementation closes only after the user's «publish». In a project under git where `main` takes only
approved PRs, the closing travels in the stage's own PR (saved once the user said «publish», before the
merge) — for the **last** stage too, so no extra PR is needed for the plan alone.

Then say whether the rest of the plan still holds (a result can change later stages → re-planning,
§6, which waits for a yes) and, in the same turn, open the next stage (above).

> Stage 1 is done: the design direction is approved and written. The rest of the plan holds.
> Stage 2 "Build the new site": the mockup becomes the real site, section by section. One question
> first: the card says light and dark theme, the mockups are dark only. Dark only?

## What NOT to do

- Don't plan while the card has an open point, and don't plan tiny work
- Don't save the plan before the user's OK
- Don't put files, tasks or tool names in topics, and never use a phase as a topic
- Don't pad a plan with stages to reach a number, and don't squeeze a project into a few big stages
- Don't change a done stage unless the user explicitly asks
- Don't jump phases, and don't skip a mandatory one
- Don't open a new stage, nor ask for a new plan, for a correction before the user said «publish»
- Don't ask for an OK to open a stage that needs nothing from the user
