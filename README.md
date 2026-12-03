<p align="center">
  <h1 align="center"><img src="assets/logo.png" alt="Blueprint logo" width="48" height="48" /> Blueprint</h1>
  <p align="center"><b>Think it through with Claude before you build.</b></p>
  <p align="center">A Claude Code plugin that turns a request into a written context and a staged plan, gives each stage a fixed loop, and checks it with hooks, so Claude always knows where the work stands.</p>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-3.8.0-1F4E8C?style=for-the-badge" />
  <img src="https://img.shields.io/badge/Claude_Code-Plugin-D97757?style=for-the-badge&logo=anthropic&logoColor=white" />
  <img src="https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" />
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" />
  <img src="https://img.shields.io/badge/Obsidian-readable-7C3AED?style=for-the-badge&logo=obsidian&logoColor=white" />
</p>

**Contents:** [Why](#why) · [How it works](#how-it-works) · [The panel](#the-panel) · [Read the files](#read-the-files) · [Install](#install) · [Reference](#reference) · [Status](#status)

## Why

Claude Code forgets everything between sessions, and its plans live and die inside one chat. It starts building before it knows what matters (who approves? is there a deadline? how costly is a mistake?). By week 6 it no longer knows which stage the work is in, or what was decided in week 1.

Blueprint finds out what shapes a plan before planning, writes the plan to a file every session reads, and gives each stage a fixed loop. A stage cannot be called done before its tests, review or decisions exist.

> Writing code is becoming cheap; **deciding well** is not. I believe engineers are becoming architects and decision-makers, with AI agents as builders. So the source of truth should be the written decisions.

Blueprint plans and discusses. **How** a stage is built (your tools, sessions, git workflow) is up to you. Blueprint never names your tools and never hides them.

## How it works

<picture>
  <source media="(max-width: 600px)" srcset="assets/how-it-works-phone.svg">
  <img src="assets/how-it-works.svg" width="100%" alt="From a request to a plan (get-context, its size, the card, create-plan), then the loop of the stages: open a stage, run the loop of its type, close it, next stage, until the plan is done. The steps are written below.">
</picture>

1. **Context.** `get-context` works out what a plan needs from the repo and the conversation. It asks only what is missing, then states the size, difficulty and pace. The result is the card `blueprint/context.md`, which you confirm. On code Claude does not know, `/blueprint:blueprint` first offers Discovery. A tiny request gets no card and no plan: one line of confirmation and it is done. One that fits the plan changes it, before → after, and you confirm.
2. **Plan.** `create-plan` proposes stages with one-line topics, built on written best practices. After your OK it writes `blueprint/plan.json`.
3. **Stages.** Each stage runs the fixed loop of its type. Every loop starts with a context check: does Claude know enough to do this stage alone? A phase marked **(you)** waits for your answer. When a stage closes, its result is written and the next one opens with your OK, until the plan is done.
   - **Discussion**, for each topic: context check, proposal, choice (you), decision, recap (you).
   - **Implementation**: context check, plan (you), build, test, review, first use, check and publish (you). Until you say publish, a problem in first use or in your check goes back to build.
   - **Delivery**: context check, prepare, rehearse (you, optional), deliver (you), feedback.
   - **Quick task**: context check, do, check, report (you).
4. **Hooks.** Plain Node scripts check the plan, the decisions and the phase changes. No model is involved, so they cost nothing.

## The panel

In a project with a plan, Blueprint opens a pane beside the chat. It rereads `blueprint/plan.json` every 5 seconds.

- **«Adesso» card.** Who works on what, what waits for you, and what went wrong (failed tests, open review findings). Each signal opens the stage on the right phase.
- **Plan.** One row per stage with a bar of its phases. Open a stage and step through its phases with the arrows.
- **Work tree** (implementation). The plain plan `blueprint/plans/<stage>.md`: session, letter A, Task A1, sub-task A1.1. The sub-task in progress colours the path above it. It holds only the build; you approve it, with the technical plan, before the build starts. A child session ticks a copy in its own folder.
- **Test counts.** Each group shows a fraction like «14/14», read from the real output of its test command.
- **Review dashboard.** Every round added up (fixed and open, per severity, per tool). Each open finding has a **Correggi** (fix) button. A new round is sent to Claude after 30 seconds. Three rounds in a row with problems still open: your turn.
- **Decision cards** (discussion). Each decision shows if it is hard to change, who decided, and when opened, why and what was rejected.
- **Notes.** Add, edit or delete a note on a stage. Claude reads the new ones when the next session starts.
- **Sessions and Legend.** The mother session and one child per parallel part. A legend of the marks and of every stage type.

`/blueprint-panel` opens or closes it (`/blueprint-panel piano | sessioni | legenda` picks a screen). Two plugin options: `autoOpen` (on) opens it where there is a plan; `notifyWhenWaiting` (off) sends a phone notification when something waits for you. The panel follows Claude Code's language setting (Italian or English).

## Read the files

The plan, the decisions and the card are Markdown files. The reader turns them into one page you open in the browser: no server, no internet, no tokens. It has readable names instead of paths, links you can click, a search in every file that takes you to the line, an index, «Cited by», and two pages it makes by itself: the stages, each with its decisions by topic and where they changed later (3.8.0), and the decisions that are hard to change.

**From the panel:** press «Read the files». Nothing to install: the plugin has it (3.7.0 or later).

**From any terminal:** the `blueprint-reader` command. The plugin does not install it, so do it once, from any folder (it needs Node.js 18 or later and git):

```
npm install -g FreddyZeta1847/blueprint
```

It ends with «added 1 package». Then go to a project (any folder inside it will do) and run it:

```
cd path/to/your-project
blueprint-reader
```

| To | Run |
|---|---|
| read another project | `blueprint-reader path/to/project` |
| make the page without opening it | `blueprint-reader --no-open` |
| see the options | `blueprint-reader --help` |
| update the command | `npm install -g FreddyZeta1847/blueprint` |
| remove it | `npm uninstall -g blueprint-reader` |

- «`blueprint-reader` is not recognized» or «command not found»: the install above has not been run. If it has, open a new terminal; if it still fails, the folder that `npm prefix -g` prints (on Mac and Linux its `bin/`) is missing from your PATH.
- npm downloads this repository from GitHub, copies only the reader (`reader/`, `hooks/lib/`, `data/`) into its global folder and puts a `blueprint-reader` launcher next to it. With the Blueprint plugin installed the command uses the plugin's copy, so it needs no updating of its own.
- Removing the command leaves the pages already made: delete `blueprint/reader/` in each project for those, and `~/.claude/blueprint/reader/`, which only remembers that you asked for them.

The page is `blueprint/reader/index.html`, in the project (3.7.1; before, it was in `~/.claude/blueprint/reader/`). It holds all your texts, so its folder has a `.gitignore` of its own and git does not see it. It is made only when you ask for it: that consent stays in `~/.claude/blueprint/reader/`, so a project you download cannot give it to itself, and another project put in the same folder does not inherit it. What a downloaded project may already hold there is written again before it is opened, and links are refused; a `git pull` that brings a page of its own shows until the next writing. From then on a hook makes it again when a file of `blueprint/` changes while Claude works, and an open page reloads by itself where you were. A file changed by hand shows up at Claude's next write or command, or when you run the command again. Mermaid diagrams stay text.

## Install

```
claude plugin marketplace add FreddyZeta1847/blueprint
cd your-project
claude plugin install blueprint@blueprint --scope project
```

Use `--scope user` to enable it in every project. Then start `claude` in your project and type `/blueprint:blueprint`.

Inside a running session:

```
/plugin marketplace add FreddyZeta1847/blueprint
/plugin install blueprint@blueprint
```

To update:

```
claude plugin marketplace update blueprint
claude plugin update blueprint@blueprint
```

**Requirements:** Claude Code, Node.js (the hooks are Node scripts), git.

## Reference

<details>
<summary><b>What the context must say</b></summary>

`data/context-questions.json` lists what a plan needs to know. It is not a questionnaire: each point is derived first, and only the gaps become questions (one or two at a time, multiple choice, with a recommendation). Unless the work is tiny, the card is saved at once as a draft, with unknown points marked `open`. If a session restarts, the hooks bring Claude back to them.

| id | What it asks | What it is for |
|---|---|---|
| `goal` | What do you want to achieve, and how will we know it is done? | the last stage and how it is verified |
| `kind` | Personal, for your company, or for a client? | pace, who approves, what goes into git |
| `approver` | Who approves the result? | delivery stages and pull requests |
| `timing` | Who decides the timing? Any deadlines? | stage deadlines and pace |
| `existing` | What already exists: code, decisions, constraints? | Discovery, what is not up for discussion |
| `risk` | How costly is a mistake? | how much to discuss, whether a decisions folder is needed |
| `constraints` | Budget, mandatory technologies, rules? | choices already decided |
| `roles` | What do you decide, and what do you leave to Claude? | who decides each area |
| `parts` | Which parts is the work made of? | parallel work: contracts first |
| `documentation` | A decisions folder, a single decisions file, or the card alone? | Claude proposes, you confirm |

The **size** is tiny, small, medium or project. The **pace** is never asked: «personal, no deadline» is calm, «demo tomorrow» is rushed.

</details>

<details>
<summary><b>Planning best practices</b></summary>

1. **Aim to parallelize.** With 2 or more independent parts, discuss their shared contracts first, then build the parts in parallel.
2. **First what other things rest on.** Shared choices and contracts come first.
3. **Unknowns first.** A quick task that finds out cost or feasibility comes before the discussion that needs it.
4. **Early feedback.** If someone else approves, plan an early mockup or demo.
5. **Work backwards from deadlines.** Rushed pace: less discussion, more parallel work, a plan B.
6. **Discuss what is hard to change.** Easy choices go to whoever owns the area.
7. **Every stage has a verifiable result.**
8. **One-line topics.** «Booking and cancellation», not «create `BookingService.ts`».
9. **Small stages.** «Database + API + login» in one stage gets split.
10. **Small work, small plan.** No stages for completeness.
11. **Try to break it.** For a project, a fresh agent may attack the plan before you see it.

Rough sizes: tiny means no plan, small 1–3 stages, medium 2–5, a full project about 8–12.

</details>

<details>
<summary><b>Stage types and their loops</b></summary>

The loops are in `data/loops.json`. They say which phases a stage goes through and what each must produce. They never say how.

| Type | For | Phases |
|---|---|---|
| `discussion` | deciding, no production code | context check, divergent proposal, convergence (you), decision, **recap** (you) — for each topic |
| `implementation` | building parts | context check, plan (you approve both plans), build, test, review, **first use** (Claude uses it, with concrete checks), **check and publish** (you try it; «publish» merges and releases it) |
| `delivery` | something to show: mockup, demo, document | context check, prepare, *rehearse* (you), deliver (you), feedback |
| `quick_task` | a short, low-risk job | context check, do, check, report (you) |

- *Italic* phases are optional and skipped only with a written reason. `test` and `review` fix a problem in place, with no new steps in the plan; `first use` and `check and publish` go back to `build`, with a new letter in the plan.
- The **divergent proposal** lays out the serious options, then recommends one and says why.
- The **recap** reads back the question, the choice and the closest rejected option from what was written. Doubts and risks stay in the file.
- **First use** is mandatory and tests do not replace it: Claude starts the work with the instructions you will get and uses it, ticking concrete checks chosen for the kind of project (an app, a firmware, an LLM system).
- **Check and publish** is yours and closes the stage: you try the work; until you say «publish», a problem found in the first use or by you is a correction inside the same stage (a new letter of the plan, the usual round, no confirmations, a test for each fixed error, a stop after three rounds in a row with the problem still there); red tests and review findings are fixed inside their own phase. «Publish» merges the work and, when the project has versions, releases it.
- A **topic** is one line of what a stage is about. In a discussion each topic is one decision. In other stages topics are optional and list parts. `independent_parts` are the topics that can be built in parallel.
- In an implementation, the plain plan `blueprint/plans/<stage>.md` is the index of the technical plan. Review findings go in `blueprint/reviews/<stage>.json`, with past rounds in `history`.

A stage in `plan.json`:

```json
{
  "id": "frontend-demo",
  "name": "Frontend demo",
  "type": "implementation",
  "status": "in_progress",
  "phase": "build",
  "independent_parts": ["Calendar", "Booking and cancellation"],
  "how": "the two parts in parallel on the fixed API contract",
  "topics": [
    { "name": "Calendar", "done": true },
    { "name": "Booking and cancellation", "done": false }
  ]
}
```

The plan changes when you ask, a deadline moves, or the work proves a decision wrong. Claude proposes the change as **before → after**, and you confirm.

</details>

<details>
<summary><b>The files in your project</b></summary>

Everything sits in one folder, committed with the code, so every branch sees the context, plan and decisions at its own version.

```
blueprint/
├── context.md      the context card: conclusions, then one line per point
├── plan.json       stages, topics, current phase, how, deadlines
├── notes.json      optional notes per stage
├── plans/          the plain plan of each implementation stage
├── checks/         test counts per group, read by the panel
├── reviews/        review findings per stage, with past rounds
├── decisions.md    the single decisions file, for light work
└── decisions/      the decisions folder, only when the card says the project needs it
    ├── _architecture.md, _sections.md, _current-task.md, _audit.md
    ├── foundations/    shared choices
    ├── contracts/      API, types, events
    └── sections/       pieces of value for your users
```

You get one place for decisions, chosen with the card: the folder, the single file `decisions.md`, or the card alone. The folder holds only decisions. Each is a small Markdown block: choice, reversibility, who decided, rejected options, why, and the stage. Your decisions and every hard-to-change one go in the main file. Details Claude settled alone go in `--details.md`. It is plain Markdown, readable in Obsidian.

</details>

<details>
<summary><b>Hooks</b></summary>

| Hook | Event | What it guarantees |
|---|---|---|
| `orientation` | SessionStart | Claude reads where the work stands: a few short lines from `plan.json`, new notes, plus any discussion to resume or draft card to finish. In a child session: the main folder's plan, and a warning when the child has no copy of the plain plan |
| `plan-guard` | PreToolUse on `plan.json` | A valid plan: known types and phases, phases in order, optional ones skipped only with a reason, done only after the last mandatory phase with every topic done. A finished stage cannot be changed without asking you. A stage does not leave the build with a box of its plan still open, or with a child's ticks not carried over |
| `file-watcher` | PostToolUse | Saved decisions are indexed and checked for contradictions and broken links; a choice changed without a new Changed line, or a Stage rewritten, is told to Claude (3.8.0). In a stage built in parallel, Claude is told when a plan title or a child's worktree does not carry its part's name. The reader's page, if you made one, is made again when a file of `blueprint/` changed |
| `one-way-guard` | PreToolUse on the decisions folder | A hard-to-change decision is never saved as decided by Claude alone. No permission mode bypasses it |
| `step-close` | Stop | At the end of a turn: is the card still a draft? Is a phase finished? Did the work change a decision? Each asked once |

</details>

<details>
<summary><b>Commands and skills</b></summary>

| Type | Name | What it does |
|---|---|---|
| Command | `/blueprint:blueprint` | Starts Blueprint in a repo, offers Discovery on unknown code, then starts get-context |
| Command | `/blueprint:deep-review` | Optional, costs tokens. Agents re-read the decisions to catch contradictions of meaning |
| Skill | `using-blueprint` | The pipeline, hard rules and routing |
| Skill | `get-context` | Derive the context, ask what is missing, write the card |
| Skill | `create-plan` | The life of a stage; in its own files, read when they serve: making and changing a plan, and the rules of each implementation phase (a hook gives them to Claude when the phase begins, and again after a compaction) |
| Skill | `topic-discussion` | The discussion engine: one divergent proposal, your choice, the decision written |
| Skill | `discovery` | Reads an existing codebase first |
| Skill | `docs-management` | The map of `blueprint/`; each format in its own file, read when it serves |

</details>

<details>
<summary><b>What changed from 2.0</b></summary>

- Blueprint now covers the whole way from the first message to the plan, plus each stage's loop.
- New: `get-context`, `create-plan`, `blueprint/context.md`, `blueprint/plan.json`, `data/loops.json`, the `plan-guard` hook.
- One folder: the vault became `blueprint/decisions/`, created only when needed.
- The «does it touch the foundations?» gate is gone: `get-context` sizes every request.
- Removed: the `brainstorming`, `feature-detection`, `user-agent`, `management-info`, `engineering-sheets` and `pre-publish-check` skills, and the `profile-updater` and `sheet-designer` agents. Ten skills became six.
- A 2.0 `vault-<project>/` folder is still read by the hooks, but not converted.

</details>

<details>
<summary><b>Good to know</b></summary>

- A global `CLAUDE.md` with another planning workflow, or another planning plugin, can compete with Blueprint.
- Without a plan the session-start hook is silent, so for a tiny request Claude may not load Blueprint. Say so in your `CLAUDE.md` if you want a confirmation line before small changes.
- Discussions with specialists and `/blueprint:deep-review` spend tokens. The hook checks do not.

</details>

<details>
<summary><b>Repository layout</b></summary>

```
.claude-plugin/   plugin.json, marketplace.json
commands/         blueprint.md, deep-review.md
data/             context-questions.json, loops.json
skills/           6 skills (one folder each: SKILL.md, and for the two long ones the pieces it names)
hooks/            hooks.json, the Node hooks, lib/, tests/ (node --test hooks/tests/*.test.js)
hooks/panel.tsx   the panel (TSX), with its parts and tests in hooks/panel/ (claude plugin test .)
reader/           the reader: the blueprint-reader command and its page (package.json lets npm install it)
types/            the panel's types
assets/           the logo, the picture of «How it works» and the script that draws it
PROGRESS.md       log of design milestones
TEST-FINDINGS.md  what the live test runs found, and what was fixed
```

</details>

## Status

v3.8.0 — decisions by stage: the panel and the reader's page show each stage's decisions grouped by topic; a decision changed later keeps the stage that first took it, shows the old choice struck and «changed in …», and appears in the stage of the change «from stage …»; each decision card shows how the choice works and why in about three lines, whole when opened, while the rejected options stay in the file; Claude writes the change in a new Changed line (Topic too), and a hook warns when it is missing or when Stage is rewritten. v3.7.1 — fewer tokens, and the rules that were forgotten are enforced: `create-plan` and `docs-management` are short maps (a third and a fifth of what they were) whose text is in pieces, read only when they serve; a hook gives Claude the rules of the implementation phase that begins, at the start of a session and again after a compaction, which used to cut the end of long skills; a stage cannot leave the build with an open box in its plan, or with a child's ticks not carried over; the one-way guard works from a subfolder, on `decisions.md` too, and on texts that used to hide a decision from it; the reader's page is in the project, `blueprint/reader/index.html`, out of git; of two stages built in parallel the panel gives the children to the one being worked on. v3.7.0 — the reader: one offline page for every Markdown file of `blueprint/`, with clickable links, search, index, «Cited by» and two generated pages (the stages, the hard-to-change decisions); made by the panel's «Read the files» button or by `blueprint-reader` from any terminal, kept up to date by a hook, without tokens. v3.6.4 — children recognised: Claude is told when a title of a parallel plan or a child's worktree does not carry its part's name (with a wrong title the panel drew the child as the main session's work); in the panel a child is at work only once its worktree exists, the main session is at work until the children start, nothing is in progress before the build, and a removed session is shown ended at once. v3.6.3 — shorter recaps and step words: a topic's recap names only the closest rejected option, while doubts and risks stay in the file; in the build view of the panel a step's plain words take about two lines, whole in the plan view. v3.6.2 — shorter answers: a new hard rule asks Claude to say only what changed, what it found or what it needs from you, with details when you ask; a discussion topic has a shorter proposal and one recap of what was written instead of a summary before and a recap after. v3.6.1 — shorter stage openings: Claude names the stage and its topics and asks only what it needs from you (missing context, a real choice); it no longer explains phases, discussion steps, specialists or a context check that came out fine. v3.6.0 — an implementation stage ends with your «check and publish»: until you say publish, a problem found in the first use or by you is a correction in the same stage (a new letter of the plan, the usual round, no confirmations, a test for each fixed error, a stop after three rounds in a row with the problem still there); the first use has concrete checks chosen for the kind of project. v3.5.3 — the same as v3.5.1 (the 3.5.2 work tree is withdrawn for now). v3.5.1 — fixes from a real parallel build: the plan holds only the build and is approved whole, red test runs are counted, child sessions tick a copy of the plan and are warned when it is missing, a contract is tried before the children start, and a lighter panel and skill list. v3.5.0 — the panel as a dashboard. Older versions: see [PROGRESS.md](PROGRESS.md).
