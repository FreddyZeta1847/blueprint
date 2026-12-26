---
description: "Move a project from the old Markdown files to Blueprint 4's data: nothing is lost, the old files are kept, then the decisions are divided into behaviour, architecture and contracts"
---

# /blueprint:convert

<!--
Header comment: the conversion of a project begun before Blueprint 4 (context.md, plan.json version 3,
plans/*.md, a decisions folder, a single decisions file or a legacy vault). The program does what is
mechanical (store/convert.js) and checks that no line was lost; this command is what needs a head:
the type of each decision, what the project is made of, the sentences for people.
-->

The user typed this, or said yes to your proposal: that is the go. Talk to them in plain words, in their
language. `<cli>` is `node "${CLAUDE_PLUGIN_ROOT}/store/cli.js"` (the plugin's folder is one up from this file).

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
decisions a piece at a time (`read decisions`, with `stage`), then, in this order:

1. **What the project is made of**: groups, elements (with their files), contracts, the paths that matter.
   Look at the code too, not only at the decisions.
2. **The areas**, with the names the user would use: 5–12.
3. **Each decision** gets `type` and `about`: `save decision` with a list, 20–30 at a time. The choice, who took it
   and when stay as they are. A title that tells the answer («Everything in SQL») becomes the subject («Database»).
4. **Two that answer the same question**: show both to the user, in plain words, and ask which one holds; that one
   stays, with the other as what it was before (`save change`), the other goes with `retire`.

## 4. Fill what is missing

`read missing`, until it says that nothing is. A sentence for people, a goal, an outcome: write them from what
the data already says. A stage still being built needs a test command of its own for each letter, or the
reason it has none, before it leaves `build`. What only the user knows is asked at the end, all together; never invent it.

## 5. Show it

Say how many stages, plans and decisions there were and there are, where the old files are, and what you added.
Then the panel, or the page (`blueprint-reader`), so that they see it.
