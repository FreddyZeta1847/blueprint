---
description: "Bring this project to Blueprint's data of today: old Markdown files become JSON with nothing lost, decisions are divided into behaviour, architecture and contracts, and each one says clearly what was chosen"
---

# /blueprint:update

<!--
Header comment: brings the project it is run in to today's data, wherever it starts from: Markdown of before
Blueprint 4 (context.md, plan.json version 3, plans/*.md, a decisions folder, a single decisions file or a
legacy vault), JSON not divided yet, or JSON with holes and unclear words. The program does what is mechanical
(store/convert.js) and checks that no line was lost; this command is what needs a head: the type of each
decision, what the project is made of, the sentences for people. It updates the project, not the plugin.
/blueprint:convert is its old name.
-->

The user typed this, or said yes to your proposal: that is the go. Talk to them in plain words, in their
language. `<cli>` is `node "${CLAUDE_PLUGIN_ROOT}/store/cli.js"` (the plugin's folder is one up from this file).

## 0. Where it starts from

`<cli> read`, in the project's folder. Say in one line what you found and what you will do, then do only what is missing:

- **Still in Markdown** → everything, from §1.
- **Already JSON** → §1, then `<cli> read missing` and `read decisions`. Decisions with no type, or a document
  `conversion-leftovers`: a conversion left halfway, go on from there (§2, the leftovers; §3). Then §4 and §5.
- **Nothing of Blueprint here** → there is nothing to update: propose `/blueprint:blueprint`.

## 1. Before

- Sessions building parts of a stage right now → wait until they are merged: they tick the old files.
- `blueprint/` in git → everything committed first, so that the way back is one command.

## 2. Convert

Run `<cli> convert` in the project's folder. It reads every old file, writes the data, puts the old files in
`blueprint/archive/before-json/` and looks for every old line in the new data. What it could
not place is all in one document, `conversion-leftovers`: save each line where it belongs (a decision, a `note`, a
`document`) before going on, then, with the user's yes, take that document away (`remove: true`, `ok: true`).
Something it cannot read stops it, with nothing changed.

## 3. Divide the decisions

The old folders are not the new kinds. Load `blueprint:docs-management` (§3) and `formats/architecture.md`, read all the
decisions whole, some at a time (`read decision a,b,c`; their ids: `read decisions`, with `stage`), then, in this order:

1. **What the project is made of**: groups, elements (with their files), contracts, the paths that matter.
   Look at the code too, not only at the decisions.
2. **The areas**, with the names the user would use: 5–12.
3. **Each decision** in one go, with a list, 20–30 at a time (`save decision`): `type`, `about`, `question` (only where it has
   none), and its words in their own fields. An old file often had them all in `why`: what was chosen goes in `choice`, what was left
   out in `rejected`. A title that tells the answer («Everything in SQL») becomes the subject («Database»). Leave `by`
   out, who took it and when stay as they are: **the call that gives the type** is the one that can put its words in
   order (the choice only with words it had, and none of them lost); after, a new word is a change like any other.
   One entry with many decisions in it: the first keeps the id, each other one is new, with the `stage`, `date`
   and `by` it had. The new ones go apart from the old ones, one call for each stage: the first time the call is
   refused with the list of what is decided and a code, `seen`, to send back. The call that gives the type also makes
   the words clear, as in §4.
4. **Two that answer the same question**: show both to the user, in plain words, and ask which one holds. The
   **older** keeps its id. The newer one holds → `save change` on the older: the newer's choice and words, `because`, and the
   newer's `by`, `stage` and `date`. Then the newer goes: `save decision {id, retire: "it is in «…» now", by, stage}`. Only a sentence of
   one is out of date → correct that sentence, with their yes.
5. **What is no decision**: a fact worth keeping → the `facts` of the decision it goes with, or a `document`; a reminder or a measure of that day
   → `retire`, saying what it was: first its `type` and `about`, like the others, then, in another call, `{id, retire, by}`.
6. An area made by the conversion only to hold them («Decisions of the project») goes when it is empty:
   `save area {id, remove: true}`.

## 4. Each decision says what was chosen

The page shows `short`, and under it the whole `choice`. Read the decisions whole (those of a project just
converted you have already read), and look for two things:

- **A `choice` with many parts in one line** («the trials: 1…, 2…, 3…») → a list, one part per line, with the
  same words: `save decision {id, choice}`. Parts that have a number keep it («1. …»), the others get «- …». Only the
  lines change, so nobody has to decide it again; another word is refused.
- **A `short` that says only that something was chosen** («We use more trials to test the site») → the thing itself («We try the
  site in six ways, from the phone to a payment that fails»), only with what the decision already says.

The sentences of decisions that are not yours: show them all together, before → after, and with one yes save them, each
with the `by` it had (`by: "user"` for one hard to change). A no leaves them as they are.

## 5. Fill what is missing

`read missing`, until it says that nothing is. A sentence for people, a goal, an outcome: write them from what
the data already says. A stage still being built needs a test command of its own for each letter, or the
reason it has none, before it enters `build`. What only the user knows is asked at the end, all together; never invent it.

## 6. Show it

Say how many stages, plans and decisions there were and there are, where the old files are, what you added, and the
titles and sentences you corrected, from what to what.
Then the panel, or the page (`blueprint-reader`), so that they see it.
