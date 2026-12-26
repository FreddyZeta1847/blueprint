---
description: "Start Blueprint in a repository: creates blueprint/, offers Discovery on unknown code, then starts get-context"
---

# /blueprint

<!--
Header comment: the start command of the Blueprint plugin. It sees what the project already has, offers
Discovery when the repo holds code Claude doesn't know, and starts blueprint:get-context. The first `save`
creates blueprint/: nothing is created by hand. Idempotent: it never overwrites anything.
-->

Start Blueprint's pipeline (context → plan → stages) in this repository. No arguments. Plugin
commands are namespaced, so the user may type `/blueprint:blueprint`; `/blueprint` also reaches
this command when nothing else has that name.

## 1. Check what is already there

`read` with nothing given (from the shell: `node "${CLAUDE_PLUGIN_ROOT}/store/cli.js" read`).

- **A plan** → Blueprint is already running here. Say in one line where the plan stands (stage, phase) and
  ask what the user wants to do: go on, or start new work (then `blueprint:get-context`).
- **A card but no plan** → show the card briefly. Confirmed → `blueprint:create-plan`; not yet → go on with
  `blueprint:get-context` to finish it.
- **It still keeps its data in Markdown** (Blueprint before version 4, or a `vault-<project>/` folder) → propose, in one
  line, to move it to the new data: `/blueprint:convert`. Nothing is lost, the old files are kept. If they say
  no, go on with the files as they are.

## 2. The `blueprint/` folder

The first thing saved (the draft card) creates it. Until then the tools `read` and `save` are not in the
session: use the same from the shell (`blueprint:docs-management` §2).

Say once, in plain words, that `blueprint/` is committed with the code so every branch sees the
context, the plan and the decisions at its own version, and that a private project can opt out by
ignoring the folder.

**Blueprint creates nothing outside `blueprint/`.** No source files. The user's own conventions
(for example a `tree.md`) still apply.

## 3. Route

Check whether the repo holds code (source files outside `blueprint/`, `.git`, `.claude/` and
`docs/`).

- **Code Claude doesn't know** → offer Discovery: *"There is code here I don't know yet. Shall I
  read it first? It fills several context answers by itself."* Yes → `blueprint:discovery`, then
  `blueprint:get-context`. No → `blueprint:get-context` directly.
- **Empty repo** → `blueprint:get-context` right away: start with what the user wants to build.

Re-running `/blueprint` is safe: it re-checks what is there and the route.
