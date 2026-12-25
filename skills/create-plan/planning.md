# Create Plan — making and changing the plan (§1–6)

<!-- Part of blueprint:create-plan: read when a plan is made or changed (§6). The life of a stage (§7)
is in SKILL.md. -->

## 1. Before planning

- **The card comes first.** `blueprint/context.md` has no open point; for a project it also has its
  `Confirmed:` line. If not, go back to `blueprint:get-context`. No exceptions. For small or medium
  new work the card is shown in the same message, above the plan, with one question for both.
- **Tiny work gets no plan.** If you got here with a tiny request, stop: one line saying you do it
  directly, then do it.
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
| Tiny | "change the button colour", a one-session skill with nothing hard to change | no plan |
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
- **Each topic has a `text`**, one sentence of at most 110 characters shown under it in the panel: what
  it is about while the work is ahead, how it ended once it is done. Both are for someone who did not
  follow the work: no file names, commands, versions, nor words born in this project that nobody explained. A name that has to be
  long or technical (a part's, for example) gets a short `title` too, shown in its place.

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
> Anything to change?

- Only the blocks: no introduction, no recap of a card already confirmed. Say in one line why a stage sits where
  it is only when it is not obvious.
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
        { "name": "Stack and hosting", "text": "What the site is made with, and who keeps it online.", "done": false },
        { "name": "API contract between frontend and backend", "title": "How the parts talk", "text": "What the pages ask the server, and what it answers.", "done": false }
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
- A stage not open yet has no `phase`, no `how`, no `skipped`: those are set when it opens (§7).
- `topics` (see "Topics" in §3): required, at least one, in discussion stages;
  optional in implementation, delivery and quick task stages (the parts to do, when there are
  several). Each topic is `{ "name", "text", "done" }`, with `title` when needed; `phase` and `postponed` are added while the stage
  runs (§7).
- Only the main session writes this file, with `Write` or `Edit` — never with the shell
  (`cat >`, `printf >`, heredocs): the hooks check only Write and Edit. The same holds for every
  file in `blueprint/`.

**The plan-guard hook checks every write.** If it refuses, read its reason, fix the file and
write again. Never work around it. If it asks for confirmation (a `done` stage being changed),
that change needs the user's explicit request.

Unless the card keeps the decisions in the card alone, create `blueprint/decisions/` now, if it does
not exist yet, with the scaffold in `blueprint:docs-management` §3.

**The yes opens the first stage too**: when the card was waiting for the same yes, its `Confirmed:`
line first; then the plan, with the first stage already open (§7), and start it in the same turn.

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
