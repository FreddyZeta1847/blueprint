---
name: docs-management
description: "Blueprint's data: what blueprint/ holds, the tools that read and write it (read, save, move, tick), where a decision goes (behaviour, architecture, contract), its words and language. Load before writing a decision, an element, a contract or a plan."
---

# Docs Management

<!--
Header comment: how a project's data is kept since Blueprint 4: JSON files in blueprint/, read and
written only by the tools of store/. Every other Blueprint skill points here instead of repeating
it. The fields of each kind are said by the tools (`read fields <kind>`), from store/schema.js. The
formats before version 4 are in formats/old/, for a project not converted yet.
-->

A project's data is JSON in `blueprint/`. **Only Blueprint's tools read and write it**: never open
those files, never write them with Write, Edit or the shell (a hook refuses the first two). The **main
session is the only writer**; agents may read, and a session that builds one part only ticks.

## 1. What there is

| In `blueprint/` | It holds | Written with |
|---|---|---|
| `plan.json` | the stages in order, and where each one is | `save stages`, `move` |
| `project/context.json` | the context card | `save context` |
| `project/behaviour.json` | what the product does: areas and decisions | `save area`, `save decision`, `save change` |
| `project/architecture.json` | what it is made of: groups, elements, decisions | `save element`, `save group`, `save architecture` |
| `project/contracts.json` | what the elements tell each other: contracts, paths, decisions | `save contract`, `save path` |
| `project/analysis.json` | longer texts: an analysis, the costs, a design direction | `save document` |
| `project/notes.json`, `project/decisions-history.jsonl` | the user's notes; every change of a decision | the panel; the tools |
| `stages/<number>-<name>/`: `stage.json` | one stage: goal, topics, what it left, how it ended | `save stage`, `move` |
| … `plan.json`, `technical-plan.json` | the plan of a building stage (`formats/plan.md`) | `save plan`, `tick` |
| … `tests.json`, `review.json` | test counts of each letter, review findings; out of git | the panel, `save tests`; `save review` |
| … `analysis.json` | the longer texts of this stage | `save document` |

A decision is written **once**, in `project/`, with every value it had. A stage's own (as it left
them), `full-plan.json`, `reader/` (the page the user opens) and `md/` (`/blueprint:to-md`) are copies: never read
them as a source.

The folder is committed with the code; a private project ignores it.
`archive/` and `sessions/` are its own too; other folders are not.

## 2. The tools

`read`, `save`, `move` and `tick` of the server `blueprint`. Not there? The same from Bash:
`node "${CLAUDE_PLUGIN_ROOT}/store/cli.js" help` (the plugin's folder is two up from this file); the fields go in as
JSON: `… save decision <<'E'` … `E`.

- **`read`** gives one piece at a time, as short text. Nothing given: where the work is. Ask for what
  you need (`read stage <id>`, `read decisions` with a filter, `read plan` with `part: "A1"`), not for everything.
- **`save`** adds or changes one record, or a list of one kind, all or nothing. Send only the fields that
  change. **Before a kind you have not written yet in this session: `read fields <kind>`.**
- **`move`** opens a stage, takes it (or a topic) to a phase, closes it. It answers with what the phase
  must leave and its rules: follow them.
- **`tick`** marks sub-tasks as done, one at a time, as soon as each is.

A refusal says what is wrong: fix it and save again, never work around it. Too long → rewrite it shorter. `ok: true` only when the user has just said yes to that change.
Write each thing when you know it; `read missing` says what is still a hole.

## 3. Where a decision goes

One place per decision, by what it is **about**, never by the stage or the topic it was born in.

| Type | What it says | It is about | Example |
|---|---|---|---|
| `behaviour` | what the product does, how it looks, the rules we follow | an **area** | «A booking can be cancelled up to 2 hours before» |
| `architecture` | what it is made of, where it runs, where data stays | an **element** | «The data is in PostgreSQL, managed by the provider» |
| `contract` | what two elements tell each other, in what shape | a **contract** | «Dates travel as UTC text» |

- Would it still hold with another technology? `behaviour`. Must two elements change together? `contract`.
- **An area** is something the user would name («Bookings», «Payments», «How it looks», «How we
  release»): never a technology, a stage, a topic or a file. Look at `read areas` first and reuse one.
- Before the first element, contract or path: `formats/architecture.md`.
- **Every stage writes the choices it takes**, not only discussions: a quick task, a build forced to
  correct one, a delivery's feedback. A choice that lives only in the chat is lost.
- **It changes** → `save change`: `id`, the new `choice`, `because`, `by` (who decides now) and the
  words that change. What it was is kept by itself: never a second decision beside it. **It no longer holds** →
  `save decision {id, retire: "why", by}`, nothing else in it.
- **New, or a change?** Another answer to the same question is a change, also in other words («Cosmos» where it
  was «SQL»). Only who reads can tell, so the tools give you what was decided before: **once, at the opening of a
  discussion**; elsewhere **when you add one**, with a code to send back (`seen`) if it is new. Read it each time.
- **Who decided** (`by`): `user` or `rule` (a binding rule of the project) count as decided. `claude`:
  yours, only when easy to change; a hard one is refused until the user has chosen, and so is a change of its
  choice or of its words: with their yes, `by: "user"`. `discovery` and `inherited`: found in the code,
  waiting to be confirmed.
- **Hard to change** needs what was left out and why (`rejected`).
- **No decision**: a fact, a limit found, a risk accepted, something to verify → a `note` on the thing
  it is about. A longer text → a `document`.

## 4. The words

`title`, `short` and `more` are what the panel and the page show, for someone who did not follow the
work, as you would tell a friend who opens the project today: the thing itself and what happens to
people; no file names, fields, commands, versions, nor words nobody explained. So too a topic's `text`, a goal, an outcome.
Not «The stage of origin is not touched: the change writes where and when», but «When a decision changes,
you still see what was chosen before».

`choice` and `why`: exact, with names and values. `choice` is shown: **many parts, a list**. `important` only
when it changes what the user sees or does, or others rest on it: **at most three per stage**.

**The title is the subject, never the answer**: «Database», not «Everything in SQL». It stays right when the
choice changes, and the next session finds by it what was already decided.

## 5. Language

Everything a person reads is in **the language the user speaks with you**. Ids are short English words
with dashes (`db-engine`), and never change.

## 6. When a message is signed `[Blueprint]`

It comes from a hook or a tool. A clash between decisions, or a doubt on one of the user's: explain it
in one plain line and let the user decide. A form fix (a missing sentence, a wrong id) is yours: do it.

## 7. A project still in Markdown

Before version 4 the same things were Markdown files; a hook says so at the start. `read` works, the
other tools don't. **Propose once, in one line, to convert it** (`/blueprint:update`: nothing is lost, the old files
are kept). If they say no, go on with Write and Edit in the old formats, which the hooks still check:
decisions `formats/old/decisions-folder.md`, new files `formats/old/templates.md`; plans `formats/old/plain-plan.md`;
card and plan `formats/old/context-and-plan.md`; `formats/old/checks.md`, `formats/old/reviews.md`.
