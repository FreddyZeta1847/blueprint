---
name: implementation-planning
description: "How to write the plan of an implementation stage: find what can be built in parallel, the letters in plain words (A, B…) for the user, then how each task is done, with the same names (A1, A2…). Use it in every `plan` phase, in place of any other planning skill."
---

# Implementation Planning

<!--
Header comment: Blueprint's own way to plan an implementation stage, so that it needs no other
plugin. It owns the order of the work in the `plan` phase and the technical text; the form of the
plain text is in blueprint:docs-management (formats/plan.md). parallel.md is for the main session when
the stage has parts, child.md for each session building one (the hooks give it to them).
The technical method is adapted from the `writing-plans` skill of superpowers
(https://github.com/obra/superpowers), MIT License: the notice is in LICENSE-superpowers.txt.
-->

One plan with two sides and one set of names. **In plain words** it lets the user follow the work, in the
panel and in the page. **How each task is done** is for whoever writes the code. Both are saved as text with
`save plan` (`stage`, `text`): the tool puts them together by name. Use this skill even when another planning skill is
installed: the panel and the hooks read these names.

## The order

1. **Read** the stage (`read stage`), the card, the decisions it relies on (`read decisions`, by area or
   element), the contracts between its parts, the code it touches.
2. **Find the files**, then group the work into letters (below).
3. **Skeleton**: the plain text with its letters only (form: `formats/plan.md` of
   `blueprint:docs-management`). Show it to the user, with how many sessions in parallel there will be and what
   each builds, and wait for the OK: the one approval of this phase.
4. **How it is done**: the technical text on those letters (below), then its self-review.
5. **Tasks and sub-tasks**, in plain words, under each letter: `#### A1. Title`, and 2–4 sub-tasks
   (`- [ ] A1.1 Title`), results you can stop after and resume from.
6. **Start the build in the same turn. No second OK**, unless this changes what the user
   approved: a letter added, dropped or with another result, more sessions, a choice that is hard to
   change, something to pay. Then say it as before → after and wait.

## Letters, and what can go in parallel

List the files to create or change and what each is responsible for: files that change together stay
together, one clear purpose each, following the patterns the code already has. Then:
- a **letter** is work that touches the same files and has tests of its own: a command no other letter has, so that
  a red test says which piece is broken. No test possible → `- No tests: why`, and the first use checks it;
- two letters are **independent** when they share no file and neither needs the other's result, only a
  contract (an API, a type, an event) already written;
- when the stage has `parts`, each is a section `## <part>` of the plain text, named exactly like it, with
  its letters; shared files, contracts and the final merge are letters of the main session (`## Main`,
  `## Madre`);
- letters that touch the same file go to the same session. If a Task needs a file of another session,
  the grouping is wrong: fix it now;
- at most 3–4 sessions: each costs a check and a merge. Small parts are faster one after the other;
- a contract made of code is **tried the way the parts will use it**, from a second file, before the
  parts start: a limit found later costs every session's work.

If you find independent parts the plan does not have, or the planned ones share files, say so when
you show the skeleton, and correct the stage's `parts` after the OK. One session → no `## ` sections.
With parts, read `parallel.md` (next to this file) when the build starts.

## How each task is done

Write it for a good developer who has seen neither this code nor the discussions. They can write the
code once they know the interface and the test; they cannot know **what you decided**: files, names,
signatures, exact values, tests. Write those, and nothing else.

````markdown
# <Stage name> — technical plan

**Goal:** <one sentence>
**Approach:** <2–3 sentences, with the main technologies>
**Decisions:** <the ids of the decisions it relies on: `booking-window`, `api-style`>

## Rules for every Task
<project-wide limits, one line each, with the exact values: versions, names, texts, platforms>

## Review focus
<up to five inputs or failures nobody asked about that would most likely bite a person using this, one
line each with the behaviour they would expect; each has its test in the Task that owns the code>

## A. <the letter's title, as in the plain text>

### A1. <Task title>
**Files:** create `src/x.ts`; change `src/y.ts:20-45`; test `tests/x.test.ts`
**Uses:** <what it takes from earlier Tasks or contracts, exact signatures>
**Gives:** <names, parameters and types later Tasks rely on>

1. Test `rejects a full class`: `expect(book(full)).toEqual({ ok: false, reason: 'full' })`
2. Run `npm test -- booking` → it fails: `book` is not defined
3. Write `book(slot: Slot): Result` in `src/x.ts` <one line on the approach, if a choice is left>
4. Run `npm test -- booking` → it passes
5. Commit
````

- **A Task** is the smallest piece with its own tests that could be accepted or refused alone. Setup,
  configuration and documents go inside the Task that needs them.
- **A step** is one action with a result you can check. A test step carries its assertions, as code,
  with the real values. A code step carries the signature, the file and the fixed values, not the
  body: a body only for an algorithm the test and the signature do not determine, or a fixed text.
- **Test first**, whenever the result can be tested; otherwise say how it is checked.
- **Uses / Gives** matter most between sessions: each session sees only its own letters.
- The simplest thing that works: no option, layer or "for later" that nobody asked for.
- A plan longer than the code it describes has written the code. A line that decides nothing ("handle
  errors", "add validation", "tests for the above") is a hole.

## Self-review, before the build

Read the stage and the decisions again and check your plan against them; fix what you find in place.
1. Every topic and every decision has a Task that does it.
2. Every step leaves exactly one reasonable thing to write, and no step says more than that.
3. Names, types and signatures are the same wherever they appear.
4. Every line of «Review focus» has its test. An empty list means you looked and found nothing.
5. No file belongs to two sessions; every Task is in one letter only, with the same name on both sides.

Work found while building goes into the plan before it is done. Names never change once written.
