---
name: docs-management
description: "Blueprint's file formats: the blueprint/ folder, the decisions folder and its decision blocks, the plain plan, test counts and review files. Load before writing or reading them."
---

# Docs Management

<!--
Header comment (Markdown has no native comment syntax, so this HTML comment stands in for one):
the canonical file schema of the Blueprint plugin, v3. Every other Blueprint skill points here
instead of carrying its own copy. The hooks (file-watcher, one-way-guard, plan-guard,
orientation, step-close) parse exactly the formats defined below, so the block format, the
Decided-by values and the folder names are an interface, not a style choice. Change them only
together with hooks/.
-->

The single source of truth for where Blueprint's files live and how they are written. The **main
session is the only writer** of `blueprint/`. Agents (specialists, search helpers) may read it;
none of them writes it.

## 1. The `blueprint/` folder

Everything Blueprint keeps in a project sits in one folder at the repo root:

| File | Written by | What it holds |
|---|---|---|
| `blueprint/context.md` | Claude, after the user's yes | the context card: one answer per context question, with its source. Format in `blueprint:get-context` §5 |
| `blueprint/plan.json` | the main session only, after the user's OK | stages, topics, current phase, how, deadlines, independent parts. Format in `blueprint:create-plan` §5; checked by the plan-guard hook |
| `blueprint/plans/<stage id>.md` | Claude | the **plain plan** of an implementation stage, written in its `plan` phase, to follow the work (format in `formats/plain-plan.md`); next to it `<stage id>--technical.md`, the technical plan |
| `blueprint/checks/<stage id>--<session>.json` | the panel (a hook on test commands) | the test counts of each group of the plain plan, one file per session (`main` or the child's worktree), local only (`.gitignore`). Format in `formats/checks.md` |
| `blueprint/reviews/<stage id>.json` | the main session, in the `review` phase | the findings of the review tools, one round at a time; the panel marks the ones it sends to be fixed. Local only (`.gitignore`). Format in `formats/reviews.md` |
| `blueprint/notes.json` | the user (optional) | notes per stage: `{ "notes": [{ "stage": "<id>", "text": "...", "read": false }] }`. Read them when a stage opens; mark them `read` once told to the user |
| `blueprint/decisions/` | Claude, checked by the hooks | **only decisions**: those taken in discussions, and the corrections an implementation or a delivery forces on them — filed by shared area, contract and section. Created **only when the card's `documentation` answer says a decisions folder is needed** |
| `blueprint/decisions.md` | Claude | the **single decisions file**, when the card's `documentation` answer chose it: one `## <stage name>` section per stage, `### <topic>` headings, one bullet per decision (`- **<the choice>** — how it works and why, 1–3 plain sentences; one-way/two-way; decided by user/Claude; date`). A change: the old bullet ends with `· cambiata in «<stage>» (<date>)`, the new one, in the stage of the change, has `(dalla tappa «<first stage>»)` after its bold words. Every stage type writes here. The hooks refuse only a hard-to-change decision decided by Claude |

**The reader's page.** The panel's button and the `blueprint-reader` command show this folder to the
user as a page, `blueprint/reader/index.html`, out of git: it is a copy of these files, so never read it
as a source, nor write in its folder.

**Where a stage writes its decisions**, by the card's `documentation` answer: decisions folder →
`blueprint/decisions/`; single file → `blueprint/decisions.md`; card alone → the card's
`## Decisions` section. This holds for **every** stage type, not only discussions: a choice settled
in a quick task or in the feedback of a delivery is a decision too, and it must not live only in the
chat.

**Where each format is.** Read a file **only when you are about to write or read that kind of file**;
its path is next to this one. The section numbers are the ones the other skills name.

| You are about to write or read | § | Read |
|---|---|---|
| the plain plan, `blueprint/plans/` | §1 | `formats/plain-plan.md` |
| the test counts, `blueprint/checks/` | §1 | `formats/checks.md` |
| the review findings, `blueprint/reviews/` | §1 | `formats/reviews.md` |
| anything in `blueprint/decisions/`: where it goes, the scaffold, names, the decision block, tags, how the hooks talk, the save sequence, the checks | §2, §3, §4, §6, §7, §8, §9, §10 | `formats/decisions-folder.md` |
| a new file of `blueprint/decisions/` | §11 | `formats/templates.md` |
| `blueprint/decisions.md` or the card's `## Decisions` | §1 | nothing more: the table above is enough |

Other folders that the execution of a stage may create inside `blueprint/` are not Blueprint's: never
read them as decisions and never write them from a Blueprint step.

- Create every file with the `Write` tool, never with shell redirection (UTF-16 on Windows).
- A legacy v2 vault (`vault-<project>/` at the repo root) is still read by the hooks; never create
  a new one there.

## 5. Language

**Write the card and the decisions in the language the user speaks with you** — prose, headings, the
questions in block headings, and the block keys. An Italian-speaking user gets Italian decisions.
`_doc-rules.md` can override this ("write the decisions in English").

What stays in English in every language, because tools read it: folder and file names, frontmatter
tags, decision ids, stage ids, the context card's headings and question ids, and the values
`one-way` / `two-way` and `claude`.

Italian keys and values (the hooks accept both languages; never mix them inside one block):

| English | Italian |
|---|---|
| `Choice` | `Scelta` |
| `Reversibility` | `Reversibilità` (values stay `one-way` / `two-way`) |
| `Decided by` — `user` / `claude` / `rule` / `discovery` / `inherited` | `Deciso da` — `utente` / `claude` / `regola` / `scoperta` / `ereditata` |
| `Rejected` | `Alternative scartate` |
| `Why` | `Perché` |
| `Stage` | `Tappa` |
| `Topic` | `Argomento` |
| `Changed` — `before` | `Cambiata` — `prima` |
| `Depends on` | `Dipende da` |
| `Used by` | `Usata da` |
| `Facts` | `Fatti` |

The templates in §11 are written in English; translate their headings too (for example
`## What it covers` → `## Cosa copre`, `## Decisions` → `## Decisioni`).

## 12. When to read

- Session start: the orientation hook summarises the plan; read `blueprint/plan.json` and
  `_current-task.md` when you need more.
- Before a stage opens: its entry in `plan.json`, the card, its notes in `notes.json`.
- Before building a section: its `SECTION.md`, the contracts it uses, the foundation areas it
  depends on — that slice, nothing more.
- Architectural doubt: `_architecture.md` first.
- Before locking a decision: `Vocabulary/registry.json`, to reuse an existing id.
