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

## 1. Before planning

- **The card must be confirmed.** `blueprint/context.md` has a `Confirmed:` line. If not, go back to
  `blueprint:get-context`. No exceptions.
- **Tiny work gets no plan.** If you got here with a tiny request, stop: one line of confirmation
  and do it.
- Read:
  - the card (`blueprint/context.md`);
  - `data/loops.json` at the root of the Blueprint plugin (two folders up from this skill file):
    the stage types, their `purpose`, their phases and `done_when`;
  - the user's `CLAUDE.md` rules (global and project): their rules on reviews, git, pull requests
    and tools stay theirs, and the plan respects them;
  - an existing `blueprint/plan.json` (then this is re-planning, §6) and, if there is a decisions
    folder, `blueprint/decisions/_architecture.md`.

## 2. Best practices

They are universal. Follow them unless the card gives a reason not to, and say when you don't.

1. **Aim to parallelize.** When the work has 2 or more independent parts (`parts` on the card),
   plan first a **discussion of the shared contracts** between those parts (and of the shared
   choices they all rely on), then
   an **implementation stage that builds them in parallel**, and record the parts in that stage's
   `independent_parts`. It says *what* can run in parallel, never *how*.
2. **First what other things rest on.** Shared choices and contracts before the parts that use
   them.
3. **Unknowns first.** If a decision depends on something nobody knows (cost, feasibility,
   access), put a **quick task** that finds out before the discussion that needs it.
4. **Early feedback.** If the approver is someone else (a client, a manager), put a delivery stage
   (a mockup, a small demo) early, before everything is built. Same when a choice is easier to
   make by looking at something: a delivery stage (a mockup) before the discussion that needs it.
5. **Work backwards from deadlines.** With a rushed pace: less discussion (only the
   hard-to-change choices), more parallel work, a delivery with a plan B.
6. **Discuss what is hard to change.** Easy-to-change choices are decided by whoever owns the area
   (`roles` on the card), without discussing them.
7. **Every stage has a verifiable result**, said in one line when you propose it ("Result: the
   demo runs on the test data").
8. **One-line topics.** A topic is something you tell a colleague in one line — no file names, no
   task lists. "Booking and cancellation", not "create `BookingService.ts` with 4 methods".
9. **Small stages.** A stage that does not close in a few working sessions gets split. "Database +
   API + login" in one stage is three stages, or at least two.
10. **Small work, small plan.** Don't add stages for completeness. One stage is a fine plan.
11. **Try to break it (project-size plans).** Before showing a project plan, you may ask one fresh
    agent to attack it: missing contracts, "parallel" parts that would touch the same files,
    stages with no verifiable result. Fix what holds up, then show the plan.

**How many stages** (guidance, not a rule):

| Size | Example | Stages |
|---|---|---|
| Tiny | "change the button colour" | no plan |
| Small | "check whether our hosting supports WebSockets" | 1–3 (often one quick task) |
| Medium | "add Google login" | 2–5, or topics added to an existing stage |
| Full project | "a booking site for a gym" | usually around **8–12** |

If a full project comes out with fewer stages, check practice 9 first: one stage is probably too
big. Never pad stages to reach the range (practice 10 still holds). The format is the same at
every scale.

## 3. Choose the stage types

Each stage has one type from `loops.json`; pick the one whose `purpose` fits. In short:
- **discussion** — decide (no production code); each topic is one decision to take;
- **implementation** — build one or more parts; its loop ends with tests and a review, so the
  check of what is built is inside it, not a stage of its own;
- **delivery** — make something to show, quickly and at low risk: a mockup, a small demo on code
  or infrastructure that already exists, a presentation, a video, a document. Never new production
  features (those are implementation);
- **quick_task** — a short, low-risk job that is neither a discussion nor something to show: find
  out an unknown, check something that already exists (load, security), a small fix.

The phases come from the type, not from you. You choose the stages and their topics.

### Topics

Topics say what a stage is about, one line each (practice 8). When you talk to the user, use their
language (in Italian: *argomenti*).
- **discussion** (one phase per topic): at least one topic. Each topic is one decision to take,
  and moves through the phases on its own.
- **implementation, delivery, quick task** (one phase for the whole stage): topics are optional.
  Use them when the stage has several parts ("Calendar", "Booking and cancellation"). A stage with
  a single part ("Publish the site") has none: its name says it all.
- **A topic is never a phase.** The phases come from the loop. "Rehearsal, Demo, Feedback" are the
  delivery phases (prepare → rehearse → deliver → feedback), not topics. A demo's topics are what is
  shown ("Booking flow", "Admin area"), or there are none.
- When a stage has `independent_parts`, each part is also a topic with the same name.

## 4. Propose and discuss

Show the plan in chat in plain words, one block per stage. Example:

> **Plan — Gym bookings** (pace: calm, no deadline)
> 1. **Foundations** (discussion) — stack and hosting · the API contract between frontend and
>    backend · data model for bookings.
> 2. **Frontend demo** (implementation) — calendar · booking and cancellation. *Independent parts,
>    can be built in parallel on the contract from stage 1.* Result: the demo runs on the test
>    data.
> 3. **Publish the demo** (implementation) — on the free hosting chosen in stage 1. Result: the
>    owner can open it from his phone.
> 4. **Demo to the owner** (delivery) — the booking flow, end to end. Deadline 13 Nov.
>
> **Decisions folder:** yes — several areas of hard-to-change choices and a client who approves.
> Anything to change?

- Only the blocks: no introduction, no recap of the card. Say in one line why a stage sits where
  it is only when it is not obvious.
- Propose where the decisions live according to the card's `documentation` answer (decisions
  folder, single decisions file `blueprint/decisions.md`, or the card); the user confirms.
- Real alternatives (for example "demo first or backend first?") → a multiple-choice question,
  recommendation first.
- Discuss until the user says OK. Push back once if they drop something you think is needed (say
  what is traded away), then follow their call. **Always push back once** when the user drops a
  mockup / design-direction stage from work where the look matters (a website, an app, a
  presentation): say concretely what is lost (the look is chosen without seeing it, and a bad one
  is found only at the end), then follow their call — the implementation still shows real mockups
  before building.

## 5. Write `blueprint/plan.json` — only after the OK

```json
{
  "version": 3,
  "project": "Gym bookings",
  "context": "blueprint/context.md",
  "stages": [
    {
      "id": "foundations",
      "name": "Foundations",
      "type": "discussion",
      "status": "todo",
      "topics": [
        { "name": "Stack and hosting", "done": false },
        { "name": "API contract between frontend and backend", "done": false }
      ]
    },
    {
      "id": "frontend-demo",
      "name": "Frontend demo",
      "type": "implementation",
      "status": "todo",
      "deadline": "2026-11-13",
      "independent_parts": ["Calendar", "Booking and cancellation"],
      "topics": [
        { "name": "Calendar", "done": false },
        { "name": "Booking and cancellation", "done": false }
      ]
    },
    {
      "id": "publish-demo",
      "name": "Publish the demo",
      "type": "implementation",
      "status": "todo"
    }
  ]
}
```

- `id`: lowercase kebab-case (`frontend-demo`), unique, never changed later. `name` and topic
  names in the user's language; topic names are unique inside a stage (they identify the topic).
- `type`: a key of `loops.json`. `status`: `todo` · `in_progress` · `done` · `postponed`.
- `deadline` optional (`YYYY-MM-DD`). `independent_parts` only where practice 1 applies.
- A new stage has no `phase`, no `how`, no `skipped`: those are set when it opens (§7).
- `topics` (see "Topics" in §3): required, at least one, in discussion stages;
  optional in implementation, delivery and quick task stages (the parts to do, when there are
  several). Each topic is `{ "name", "done" }`; `phase` and `postponed` are added while the stage
  runs (§7).
- Only the main session writes this file, with `Write` or `Edit` — never with the shell
  (`cat >`, `printf >`, heredocs): the hooks check only Write and Edit. The same holds for every
  file in `blueprint/`.

**The plan-guard hook checks every write.** If it refuses, read its reason, fix the file and
write again. Never work around it. If it asks for confirmation (a `done` stage being changed),
that change needs the user's explicit request.

If the card asks for a decisions folder and `blueprint/decisions/` does not exist yet, create it
now with the scaffold in `blueprint:docs-management` §3.

Then tell the user the plan is saved and ask whether to open the first stage.

## 6. Re-planning

**What triggers it:** the user asks; a deadline moves; the card changes (role, approver, budget);
tests or a review show the plan itself was wrong (not a correction: before the user's «publish», a
problem is fixed in the same stage, §7 Corrections); delivery feedback asks for something else; a new task arrives on a running
project and fits this plan.

**How:**
1. Propose the change as **before → after**, in plain words. Example: *"The demo moves from Friday
   to Wednesday → stage 2 in a rush: I drop the design discussion, the three parts are built in
   parallel."* A new task that fits the plan becomes new topics in a stage that is not done yet, or
   a new stage in the right place.
2. Wait for the user's yes.
3. Rewrite `blueprint/plan.json`. The plan-guard hook checks it.
4. A stage in `test` or `review` does not go back: the new work (new letters in both plans) is
   built where the stage is, and then the stage goes on from there.

**Stages already done are not touched** unless the user explicitly asks. Git keeps the history of
the plan; don't keep old versions in the file.

## 7. The life of a stage

### Opening (Blueprint)

Before any work on a stage, read it and its loop in `loops.json`.

**The context check comes first, always.** Every loop starts with the mandatory phase `clarify`:
ask yourself *"Do I have enough context to carry out this stage on my own?"* Look at the card, the
written decisions, the stage's notes, the code. How often the answer is "no" depends on the type:
- **discussion** — rarely: the discussion itself is where the context comes from;
- **implementation** — sometimes (a decision missing, code you don't know); the stage always has
  its own implementation plan anyway (the `plan` phase);
- **quick task** — sometimes: how the user wants it done, parameters someone gave them;
- **delivery** — almost always: who it is for, the format, the message, the limits.

If the answer is "no", the phase is a short — not hurried — discussion with the user that fills
the gap (one or two questions per message, recommendation first). If it is "yes", the phase is
done and you say nothing about it.

**The opening message is short.** It says only:
- the stage's name and its **topics** (if it has any), one line each;
- what you **need from the user**: the questions of a context check that came out "no", and the
  **real choices** — one session or several in parallel, a tool the user must turn on or pay for,
  an optional phase you would skip that they might expect (a rehearsal, say).

Then "Shall I start?" (after the answers, when you asked questions). It never explains how Blueprint works: no list of phases, no steps of a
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

The phases run in order, with the tools chosen at the opening. A discussion stage runs its phases
through `blueprint:topic-discussion`. Blueprint only records each move:
- move the `phase` forward **one phase at a time**, as soon as the phase has produced what the loop
  says it `produces`;
- a phase marked `user: true` needs the user (a choice, a delivery, an outcome to see): stop there
  and ask;
- **`plan` (implementation) gives the user a plain plan too, in three moves.** The plain plan
  `blueprint/plans/<stage id>.md` (format in `blueprint:docs-management` §1) is the index of the
  technical plan, with the same names:
  1. **Skeleton first.** Group the work into letters (`### A. Title`): work whose tests are alike
     and that touches the same files. Each letter gets its plain words, its `Test (…)` line, its
     `Finita quando` line and the session that builds it. Show the skeleton to the user and wait
     for the OK.
  2. **Technical plan on the letters.** The technical plan (whatever tool the user uses) takes the
     letters as its chapters and names its Tasks after them: `A1`, `A2`, `B1`… Then check the
     files: a Task that touches files of letters given to two different sessions means the letters
     are grouped wrong; fix the grouping before any child starts.
  3. **Tasks and sub-tasks.** Copy each Task into the plain plan (`#### A1. Title` with its plain
     words) and split it into 2–4 sub-tasks (`- [ ] A1.1 Title`): results you can stop after and
     resume from.
  4. **Approval of both plans.** Show the user the complete plain plan and the complete
     implementation plan (every letter, Task and sub-task) and wait for the OK before moving to
     `build`. The skeleton's OK alone never starts the build: this is why `plan` is a phase that
     waits for the user (the panel shows it waiting once the plain plan has its sub-tasks, so the
     user is called when both plans are ready, not while Claude writes them).

  **What the plain plan holds**: only what is built, up to the merge of the children's work into
  the integration branch. The main session may have a letter that checks each child and merges
  their work (no `Test` line: the counts that hold come in the `test` phase). `test`, `review`,
  `first_use` and `integrate` are phases of the loop: never letters or Tasks. The rule is about the
  phases, not about words: a letter that is real work and happens to be called «Revisione dei
  testi» is fine.

  **Letters to sessions** (when the stage has independent parts): letters that touch the same files
  go to the same session; a child only for an independent part whose contract is written **and
  tried the way the parts will use it** (a contract made of code is tried across at least two
  files, not only in the file that defines it: a limit found after the launch costs every child's
  work); at most 3–4 children; the letter that checks and merges the children's work stays with
  the main session («Madre»).

  **The child's copy**: a child ticks its own section in its own folder and never writes outside
  it. When `blueprint/` is not committed, a worktree has no copy of the plan: before launching a
  child, the main session puts a copy of the plain plan in the child's folder
  (`<worktree>/blueprint/plans/<stage id>.md`). The child ticks and writes its report there; the
  main session reads both from `.claude/worktrees/<part>/`, checks the work, and carries the ticks
  into the main plan. The panel reads the child's copy while it works.
  Then work by sub-tasks and tick each as it finishes, each session in its own section and its own
  copy; the panel shows the work tree in the open stage;
- **`test` and `review` (implementation) belong to the main session.** While building, every
  session (the children too) runs its tests, and the panel already counts them per group. When the
  stage reaches `test`, the children are merged and closed: the main session runs every group's
  tests again on the merged work, and those counts are the ones that hold. In `review` the main
  session runs the review tools chosen at the opening, by an agent that did not write the code,
  writes what they found to `blueprint/reviews/<stage id>.json` (format in
  `blueprint:docs-management`) and stops: the user fixes them from the panel, or the panel sends
  them by itself 30 seconds later. After fixing, run the tools again and write the next round. The
  review is done when a round finds nothing (the limit of 3 rounds is under Corrections);
- **`first_use` (implementation) is Claude's simulated first use, never a formality.** Green tests
  prove the code does what the tests ask, not that the product works for the person who uses it.
  Start the work exactly with the instructions the user will get (every way of starting it you
  offer) and use it as a person would, ticking the concrete checks of the plain plan's
  `Finita quando` lines, chosen for the kind of project: an app — every button works, every page
  opens, no console error, on an empty store (it says what is missing) and then sample data, the real clock; a firmware — the device reacts to
  the real input; an LLM system — the answers to real questions. What can be checked automatically
  and repeatably (an API answers, a limit holds) is a `Test` line, not a check here. Graphics, UX
  and taste are the user's, at the check. Never give the user start-up instructions you have not
  run yourself;
- **`integrate` — check and publish (controllo e pubblicazione) — is the user's, and the last.**
  Hand the work over: how to start it, what to try, the pull request's link; then wait. The user
  uses it and looks inside, which no mechanical check replaces (an LLM's text, a real device).
  Their «tutto ok, pubblica» is the approval of that pull request: merge it and, when the project
  has versions, release it; the release (or the merge, with no versions) closes the stage. A push
  during the stage closes nothing: it only keeps the code safe;
- **Corrections.** A red test or a review finding is fixed inside its own phase, as above: no
  going back and no new steps in the plan (the tests run again; the review writes its next round). Until the user
  says «publish», anything that is not right in the simulated first use or at the user's check (a
  screenshot, a local test of theirs) goes back to `build` at once, without asking. Add the next letter to the plain plan, in the section of
  the session that fixes it (`## Madre` once the children are merged): `### E. Correzione: …` with
  its plain words, its `Test (…)` and `Finita quando` lines, one Task `#### E1.` and its sub-tasks
  (understand what happened; fix it, with the test that catches the error written first); and the
  same chapter to the technical plan, then the usual round: build → test → review → first use →
  the user's check, where every round ends, like the stage. No discussion, no new plan to approve,
  no confirmations in between: the plan changes only by that letter. Every fixed error leaves a test
  that catches it. Three rounds in a row with the problem still there (a test still red, or the
  review still finding problems) → stop and call the user; a clean round starts the count again. The round
  is always the same, whatever the correction touches: only its length changes;
- a result that is not good enough goes back to the phase in its `back_to`, nowhere else;
- an optional phase is skipped only with a reason in `skipped`;
- a phase, once set, is never removed;
- if the work shows that a written decision is wrong (an implementation hits a limit, a delivery's
  feedback rejects it), stop and tell the user. The correction is written where the card's
  `documentation` answer keeps decisions, like any decision, with this stage as its `Stage` (a
  one-way correction is the user's to make); if it changes later stages, propose the re-planning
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
the plan alone. Then ask whether the rest of the plan still holds (a
result can change later stages → re-planning, §6), and whether to open the next stage.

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
