# Create Plan — making and changing the plan (§1–6)

<!-- Part of blueprint:create-plan: read when a plan is made or changed (§6). The life of a stage (§7)
is in SKILL.md. -->

## 1. Before planning

- **The card comes first.** It has no open point (`read context`); for a project it is also confirmed.
  If not, go back to `blueprint:get-context`. No exceptions. For small or medium
  new work the card is shown in the same message, above the plan, with one question for both.
- **Tiny work gets no plan.** If you got here with a tiny request, stop: one line saying you do it
  directly, then do it.
- Read:
  - the card (`read context`);
  - `data/loops.json` at the root of the Blueprint plugin (two folders up from this skill file):
    the stage types, their `purpose`, their phases and `done_when`;
  - the user's `CLAUDE.md` rules (global and project): their rules on reviews, git, pull requests
    and tools stay theirs, and the plan respects them;
  - `read stages`: with a plan already there, this is re-planning (§6); `read areas` and
    `read architecture`, when the project has decisions.

## 2. Best practices

They are universal. Follow them unless the card gives a reason not to, and say when you don't.

1. **Aim to parallelize.** When the work has 2 or more independent parts (`parts` on the card),
   plan first a **discussion of the shared contracts** between those parts (and of the shared
   choices they all rely on), then
   an **implementation stage that builds them in parallel**, with the parts in that stage's
   `parts`. It says *what* can run in parallel, never *how*.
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
- When a stage has `parts`, each part is also a topic with the same name.
- **Each topic has a `text`**, one sentence of at most 160 characters shown under it in the panel: what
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

## 5. Save it — only after the OK

`save stages`, the whole plan in one go:

```json
{
  "project": "Gym bookings",
  "stages": [
    {
      "id": "foundations",
      "name": "Foundations",
      "type": "discussion",
      "goal": "Whoever builds the site knows what it is made with and how its parts talk.",
      "topics": [
        { "name": "Stack and hosting", "text": "What the site is made with, and who keeps it online." },
        { "name": "API contract between frontend and backend", "title": "How the parts talk", "text": "What the pages ask the server, and what it answers." }
      ]
    },
    {
      "id": "frontend-demo",
      "name": "Frontend demo",
      "type": "implementation",
      "deadline": "2026-11-13",
      "goal": "The owner books a class from the phone, on the test data.",
      "parts": ["Calendar", "Booking and cancellation"],
      "topics": [
        { "name": "Calendar", "text": "The week of classes, with the places still free." },
        { "name": "Booking and cancellation", "text": "A member takes a place, or gives it back." }
      ]
    },
    {
      "id": "publish-demo",
      "name": "Publish the demo",
      "type": "implementation",
      "goal": "The owner opens the demo from their phone."
    }
  ]
}
```

- `id`: a few English words with dashes, unique, never changed. `name`, topics and words in the
  user's language; topic names are unique inside a stage (they identify the topic).
- **`goal`**: what the stage must leave behind, said so that anyone can check it. Always: it is the
  "Result" you proposed, and the panel and the page show it.
- `topics` (§3): at least one in a discussion; elsewhere only when there are several parts.
- `parts` only where practice 1 applies. `deadline` when there is one.
- **For a project, save also what it is made of**, as far as the card already says it: the groups and the
  elements, `planned`, with `to_choose` where the product is still open (`blueprint:docs-management`,
  `formats/architecture.md`). The discussions fill it.

A refusal says which rule the plan breaks (a discussion with no topics, a stage changed after it was
done): fix the plan. A change to a `done` stage needs the user's explicit request, then `ok: true`.

**The yes opens the first stage too**: when the card was waiting for the same yes, confirm it first;
then the plan, then `move open` on the first stage (§7), and start it in the same turn.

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
3. `save stage` for each one that changes: a new stage takes its place with `before` or `after`, one
   that is no longer needed goes with `remove: true` and `because` (what it held is kept).
4. A stage in `test` or `review` does not go back: the new work (new letters in the plan) is
   built where the stage is, and then the stage goes on from there.

**Stages already done are not touched** unless the user explicitly asks.
