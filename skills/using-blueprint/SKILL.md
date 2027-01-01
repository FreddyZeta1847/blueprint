---
name: using-blueprint
description: "How Blueprint works: the pipeline, the hard rules, routing to its skills and tools, what it does not do, shared concepts (one-way/two-way, who decides). Read at the start of a session in a Blueprint project."
---

# Using Blueprint

<!--
Header comment: the entry point of Blueprint. The pipeline, the hard rules every other Blueprint
skill assumes, the routing table, the boundary between planning (Blueprint) and execution (not
Blueprint) and the shared concepts. It does not size requests: get-context does. Keep it short:
details belong to the skill that uses them.
-->

## How Blueprint works

Blueprint gives the **pipeline**: **context → plan → stages**.

1. **Context** (`blueprint:get-context`). Every new request starts here. Claude derives what it needs to
   know from what it already has, asks only what it cannot derive, and concludes how big the work
   is, how difficult, at what pace:
   - **tiny** (no hard-to-change choice, one session, nothing to discuss) → one line saying it is
     done directly, without Blueprint, then do it: no files, no plan. A hard-to-change choice
     that shows up midway stops it: propose to continue with Blueprint;
   - **fits the existing plan** → re-planning: new topics or a new stage, before → after;
   - a **correction** to a stage not published yet («this didn't work», a screenshot) is no new
     request: it is fixed inside that stage (`blueprint:create-plan`, Corrections);
   - **new work** → the context card and the plan: one yes for both, or, for a project, the card's
     yes first.
2. **Plan** (`blueprint:create-plan`). Stages, each of one type, with topics and deadlines, saved after the
   user's OK, which opens the first stage. It can change (before → after, the user confirms).
3. **Stages.** Each runs through the fixed loop of its type (`data/loops.json`): **discussion**,
   **implementation**, **delivery**, **quick task**. Every loop starts with a **context check**: do I have
   enough to carry this out on my own? If not, a short talk with the user fills the gap. A stage opens by itself:
   Claude names it and its topics, and stops only for what it needs from the user.

Everything is kept in `blueprint/` as data, read and written with four tools: `read`, `save`, `move`,
`tick` (`blueprint:docs-management`). The panel and the reader's page show it to the user.

## The boundary — what Blueprint does not do

**How a stage is executed is not Blueprint's business**: implementing, checking, design, sessions,
plugins, git. You choose how, with whatever the user has, and ask them only its real choices (a tool to
turn on or pay for, an access).

**Blueprint never hides other plugins.** It decides only *which phase* the work is in: inside any phase
every plugin, skill and agent of the user stays available, and several can serve the same stage. A
mockup as a quick task: the context check with Blueprint, the mockup with a design plugin, the check
with whatever the user checks with. Being in a Blueprint project is never a reason to skip a tool.

Exceptions, because the panel and the hooks rely on them:
- **Discussion** is Blueprint's own job (`blueprint:topic-discussion`): deciding is its trade.
- **The plan of an implementation** (`blueprint:implementation-planning`): its letters and names.
- **Parallel work**: the stage's `parts` say what can be built at the same time; the same skill says how
  one session per part is started, followed and merged. The user's own preferences are added to it.

## Hard rules — these override everything else in this project

1. **Speak the user's language, in plain words.** Never show Blueprint's machinery in chat: no
   field names, no JSON, no tool names, no "status", "phase id". Never explain how Blueprint works either:
   no list of phases, no steps of a discussion, no specialists, no "how I would do it", no context
   check that came out fine. Say results, choices and questions; the rest is done without being announced.
2. **Every new request goes through `blueprint:get-context` first**, even a small one. For a tiny
   request it takes one line; it is never a questionnaire. A correction to a stage not published
   yet stays in that stage, with no card and no new plan.
   **Small things asked while a stage is open** are no request either: a question gets its answer;
   a change that is clear, low risk and touches no decision, no data and no contract is done at once
   («small change, on it»), tested and committed. Plan and phase stay as they are.
3. **No plan is written before the user's yes to it and to the context card.** After that the work goes
   on by itself and stops only for what just the user can give: a choice that is hard to change,
   something to judge by looking, money, an access, the OK on a build's skeleton, «publish», a
   change to what they approved.
4. **Discussion never writes production code.** It produces decisions only. If a decision needs something
   to look at (a mockup, a small demo), that is a delivery stage, or a quick task when it only has
   to find something out.
5. **Specialists belong to discussions** — dispatched by `blueprint:topic-discussion`, and nowhere
   else in Blueprint.
6. **Blueprint's plan wins over other planning, and only over planning.** A planning skill from
   another plugin never re-plans what Blueprint has planned or decided; it may still help *inside* a stage.
7. **The decisions live in the same repository as the code.** Parallel work only sees them there. Two
   repositories is a one-way decision for the user.
8. **Answer short.** Every message says only what changed, what was found or what you need from
   the user, in as few lines as that takes. Reasons, comparisons and details come when the user
   asks for them, or for a choice that is hard to change. Never repeat what the user already knows
   or what your previous message said. If they want more, they ask.
9. **`blueprint/` is written only with the tools**, as things happen: a decision when it is taken, a
   sub-task when it is finished, a phase when it has given what it must. The user follows the work there, and may write in it
   by hand; a message «[Blueprint] The user corrected…» tells you what. Those words are theirs: build on them, never
   put the old ones back, and say what no longer fits.

## Routing

| Use | Name | When |
|---|---|---|
| **Start** | `/blueprint` (command) | Starting Blueprint in a repo. Explicit only. |
| **Context** | `blueprint:get-context` | Every new request: derive the context, draw the conclusions, route. |
| **Understand existing code** | `blueprint:discovery` | Code exists that Claude doesn't know. On request, or proposed by get-context. |
| **Plan** | `blueprint:create-plan` | With the card, or after its yes for a project; re-planning; opening, running and closing a stage. |
| **Discuss & decide** | `blueprint:topic-discussion` | Every topic of a discussion stage. |
| **Plan an implementation** | `blueprint:implementation-planning` | The `plan` phase of an implementation stage; its `parallel.md` when the build has parts. |
| **The data** | `blueprint:docs-management` | Before writing a decision, an element, a contract or a plan. |
| **Update, copy** | `/blueprint:update`, `/blueprint:to-md` (commands) | A project to today's data and division, from Markdown too; readable Markdown copies. |
| **Semantic review** | `/deep-review` (command) | Opt-in, expensive check of the decisions' meaning. Explicit only. |

Messages signed `[Blueprint]` come from the hooks and the tools. When one refuses something, read its
reason and fix the cause; never work around it. A clash between decisions goes to the user in one plain line,
before anything changes.

## Where to pick up

At the start of a session a hook says where the work is; `read` with nothing given says it again, with
the questions still open in a discussion and what is not written yet.
- A stage in progress → continue its phase (a discussion: its topic, with the options already on the table).
- The current stage is not opened yet → when the user goes on with the plan, open it and start; wait
  only if you need something from them.
- A draft context card → resume `blueprint:get-context` from its open points.
- A confirmed card and no plan → `blueprint:create-plan`.
- No plan → every new request starts with `blueprint:get-context`. Don't start coding on your own.

## Shared concepts

### 1. One-way or two-way — the test

A decision is **one-way** (hard to change: `hard`) if any of these is yes:
- changing it later means **migrating stored data** (ids, date formats, the database engine once
  data exists);
- **people or systems outside the code** depend on it (links sent by email, a public API, a
  domain, accounts already created, a payment provider);
- changing it means **rebuilding more than one part**, or re-doing a contract between parts;
- it moves **where the code or the data lives** (repository, provider, region with legal weight).

Otherwise it is two-way. **When in doubt, it is one-way.** For every two-way decision, say in one
line *why* it is easy to change (`change_cost`: «no data depends on it, switching is a setting»).

### 2. Who decides

The card's `roles` answer says, area by area, whether the **user** or **Claude** decides it. The
user can switch an area at any time: update the card in the same turn.
- In a user-owned area, the user confirms every decision that matters.
- In a Claude-owned area, Claude settles the two-way decisions and records them.
- **Every one-way decision comes back to the user, whoever owns the area.** The tools refuse it otherwise.

### 3. The three kinds of decisions

By what they are about, never by the stage they were born in: **behaviour** (what the product does and how it must
be), **architecture** (what it is made of), **contract** (what two elements tell each other). The tests
are in `blueprint:docs-management` §3. Contracts are what parallel parts share, so they come first.

### 4. Plain summaries

At the end of every topic, one short recap read back from what was just saved: every decision in one
line, marking the ones that are hard to change later. It does not wait for a yes: the next topic
starts in the same turn, and the user says if something is wrong. There is no second summary before it.

### 5. Ratification at contact

A decision found in existing code (Discovery) is not confirmed in bulk. It becomes a real
"confirm, correct, or decide fresh?" question only when a discussion touches it.

### 6. Questions to the user

At real forks, ask a multiple-choice question: options in plain words, your recommendation first.
If no multiple-choice tool is available, ask as plain text with numbered options, and stop until
the user answers. Small or obvious choices stay in prose.
