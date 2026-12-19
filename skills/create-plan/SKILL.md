---
name: create-plan
description: "Build, change and run Blueprint's plan: proposes the stages from the confirmed context card and writes blueprint/plan.json after the user's OK; re-planning (before → after); opening, phases and closing of a stage."
---

# Create Plan

<!--
Header comment: Blueprint v3's planning skill. It turns a confirmed blueprint/context.md into
blueprint/plan.json (stages, one-line topics, current phase, deadlines, independent parts), using
the best practices written below and the stage loops in the plugin's data/loops.json. It also
owns re-planning and the stage lifecycle (open → phases → close). It never says HOW a stage is
executed: that is decided with the user when the stage opens and is outside Blueprint. The
plan-guard hook validates every write of plan.json; the format is an interface with hooks/.
-->

Blueprint gives the **pipeline**: the plan says *what* (stages and their topics), the loop of each stage
type says *which phases* it goes through. *How* each phase is done is not Blueprint's business.
First read `blueprint:using-blueprint`.

## Where the rest is

Read a file **only when you get to it**; its path is next to this one.

| When | Read |
|---|---|
| You make a plan, or change one (§1–6: best practices, stage types, how to propose it, the format of `plan.json`, re-planning) | `planning.md` |
| An **implementation** stage enters a phase | `phases/<phase>.md` (`plan`, `build`, `test`, `review`, `first_use`, `integrate`) |
| The build of a stage with `independent_parts` starts | `../implementation-planning/parallel.md` |
| Something to fix or change in an implementation stage, before the user's «publish» (§7, Corrections) | `phases/corrections.md` |

Change `plan.json` only with Write or Edit, never from the shell: the hooks check and answer only those.
When it moves an implementation stage to a new phase, a hook gives you that phase's rules in
a message signed `[Blueprint]`, and again after a compaction: they are part of this skill, follow
them. If the message did not come, or names a file, read the file yourself before working.

## 7. The life of a stage

### Opening (Blueprint)

Before any work on a stage, read it and its loop in `loops.json`.

**The context check comes first, always.** Every loop starts with the mandatory phase `clarify`:
ask yourself *"Do I have enough context to carry out this stage on my own?"* Look at the card, the
written decisions, the stage's notes, the code. How often the answer is "no" depends on the type:
- **discussion** — rarely: the discussion itself is where the context comes from;
- **implementation** — sometimes (a decision missing, code you don't know); the stage always has
  its own technical plan anyway (the `plan` phase);
- **quick task** — sometimes: how the user wants it done, parameters someone gave them;
- **delivery** — almost always: who it is for, the format, the message, the limits.

If the answer is "no", the phase is a short — not hurried — discussion with the user that fills
the gap (one or two questions per message, recommendation first). If it is "yes", the phase is
done and you say nothing about it.

**The opening message is short.** It says only:
- the stage's name and its **topics** (if it has any), one line each;
- what you **need from the user**: the questions of a context check that came out "no", and the
  **real choices** — one session or several in parallel, a tool the user must turn on or pay for,
  an optional phase you would skip that they might expect (a rehearsal before a live demo, say). The
  rehearsal of something only the user sees is never skipped: it is done as soon as the thing is ready.

Then "Shall I start?" (after the answers, when you asked questions). **One OK per opening, never
two:** usually the opening is already inside the closing message of the stage before (Closing,
below), and the user's yes there opens this stage. If the user already said to open it ("yes, open
it", "go"), don't ask "Shall I start?" again: start, or ask only the questions you really need — their
answers are the go. It never explains how Blueprint works: no list of phases, no steps of a
discussion, no specialists, no "how I would do it" phase by phase, no "do I have enough context?
yes". The user cares that the work is done well, not about the machinery.

> Stage 1 "Content and data model": we decide four things.
> 1. What goes into the first version.
> 2. Habits and tasks: what they are and how they meet.
> 3. What stays out, and how it is added later.
> 4. Which outside data is really needed.
>
> Shall I start?

> Stage 3 "Admin mockup". Two questions first: which style do you want, and what did the client
> give you?

> Stage 2 "Frontend demo": calendar and booking. They only share the API contract: two sessions
> in parallel, or one? Shall I start?

The "how" is yours to choose with whatever the user has (their own skills, plugins, agents,
habits); you ask only its real choices, and the user can change any of it. Blueprint never
prescribes it and never limits it: any plugin, skill or agent can serve any phase of any stage
(see `blueprint:using-blueprint`, "The boundary"). After the yes, write in `plan.json`:
- `status: "in_progress"`;
- `phase: "clarify"` (the context check is the first phase recorded, even when it was silent),
  then forward one phase at a time — on the stage only for per-stage types, on each topic only for
  discussion (never both);
- `skipped`: every optional phase skipped, each written as `{ "id": "<phase id>", "reason": "..." }`;
- `how`: one line with how you will do it, for the record (the chat does not need to say it).

### Phases (not Blueprint)

The phases run in order, with the tools at hand. A discussion stage runs its phases
through `blueprint:topic-discussion`. Blueprint only records each move:
- move the `phase` forward **one phase at a time**, as soon as the phase has produced what the loop
  says it `produces`;
- a phase marked `user: true` needs the user (a choice, a delivery, an outcome to see): stop there
  and ask;
- **an implementation stage's phases** each have their rules in `phases/<phase>.md` (above);
- a result that is not good enough goes back to the phase in its `back_to`, nowhere else;
- an optional phase is skipped only with a reason in `skipped`;
- a phase, once set, is never removed;
- if the work shows that a written decision is wrong (an implementation hits a limit, a delivery's
  feedback rejects it), stop and tell the user. The correction is written where the card's
  `documentation` answer keeps decisions: the decision keeps the stage that first took it and records
  this stage as where it changed (`blueprint:docs-management` §1 and §6; a one-way correction is the
  user's to make); if it changes later stages, propose the re-planning
  (§6);
- every stage type records the choices it settles (a quick task's parameters, the direction a
  delivery's feedback rounds converge on) in the same place: decisions folder, single decisions file
  or the card (`blueprint:docs-management` §1). A choice that lives only in the chat is lost;
- anything the user must judge by looking (a mockup, a page, a design) is shown as **real images**
  or a running page, never only described in words; the user's OK counts only on what they saw;
- in a discussion stage, a topic that is postponed stays `done: false` and gets
  `"postponed": "<reason>"`: tell the user why, and move it to a later stage when you re-plan.

### Closing (Blueprint)

When the type's `done_when` holds: tick the finished topics `done: true` (all of them in a
per-stage type; in a discussion stage every topic must be done or carry
`"postponed": "<reason>"`, which the plan-guard checks), set `status: "done"`, and tell the
user in one line what the stage produced. An implementation stage closes only after the user's
«publish» (check and publish, above). Do it in **one coherent write** (topics, final phase and
status together; the next stage's opening may go in the same write): two separate edits leave the
plan inconsistent in between. In a project under git where `main` takes only approved PRs, the
closing travels in the stage's own PR (written once the user said «publish», before the merge) — for the **last** stage too, so no extra PR is needed for
the plan alone. Then say whether the rest of the plan still holds (a
result can change later stages → re-planning, §6) and, in the same message, give the **next
stage's opening** (above: its name, topics, what you need from the user, its real choices) with
one question at the end. The user's yes opens that stage; don't ask "open the next stage?" first and
then the opening's own question after.

> Stage 1 is done: the design direction is approved and written. The rest of the plan holds.
> Next, stage 2 "Build the new site": the mockup becomes the real site, section by section. One
> thing first: the card still says light and dark theme, the mockups are dark only — I set it to
> dark only? Then I start with the plan.

## What NOT to do

- Don't plan before the card is confirmed, and don't plan tiny work
- Don't write `plan.json` before the user's OK
- Don't put files, tasks or tool names in topics, and never use a phase as a topic
- Don't pad a plan with stages to reach a number, and don't squeeze a project into a few big stages
- Don't say how a stage will be executed in the plan: `how` is set at the opening, with the user
- Don't add stages for completeness
- Don't change a done stage unless the user explicitly asks
- Don't jump phases, and don't skip a mandatory one
- Don't open a new stage, nor ask for a new plan, for a correction before the user said «publish»
- Don't start a stage without the opening and the user's OK
- Don't explain Blueprint's machinery at the opening (phases, discussion steps, specialists, the
  "how" phase by phase, a context check that came out fine): name the stage and its topics, ask
  what you need, and stop
