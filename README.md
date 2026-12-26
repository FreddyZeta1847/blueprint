<p align="center">
  <h1 align="center"><img src="assets/logo.png" alt="Blueprint logo" width="48" height="48" /> Blueprint</h1>
  <p align="center"><b>Think it through with Claude before you build.</b></p>
  <p align="center">A Claude Code plugin that turns a request into a written context and a staged plan, gives each stage a fixed loop, and checks it with hooks, so Claude always knows where the work stands.</p>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-4.0.0-1F4E8C?style=for-the-badge" />
  <img src="https://img.shields.io/badge/Claude_Code-Plugin-D97757?style=for-the-badge&logo=anthropic&logoColor=white" />
  <img src="https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" />
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" />
</p>

**Contents:** [Why](#why) · [Install](#install) · [How it works](#how-it-works) · [The panel](#the-panel) · [The page](#the-page) · [Reference](#reference) · [Development](#development)

## Why

Claude Code forgets everything between sessions, and its plans live and die inside one chat. It starts building before it knows what matters (who approves? is there a deadline? how costly is a mistake?), and a few weeks in it no longer knows which stage the work is in or what was decided at the start.

Blueprint keeps the context, the plan and the decisions as data every session reads, a piece at a time, and gives each stage a fixed loop that is checked at every step. It works on its own, with no other plugin: it writes the technical plan, builds independent parts in parallel and reviews the work. Your tools and habits are added to it: Blueprint never hides your other plugins.

> Writing code is becoming cheap; **deciding well** is not. Engineers are becoming architects and decision-makers, with AI agents as builders, so the source of truth should be the written decisions.

## Install

**Requirements:** Claude Code, Node.js 18 or later (the hooks are Node scripts), git.

```
claude plugin marketplace add FreddyZeta1847/blueprint
claude plugin install blueprint@blueprint --scope user
```

`--scope user` turns it on in every project; use `--scope project` from inside a project to turn it on there only. Then start `claude` in your project and type:

```
/blueprint:blueprint
```

Blueprint offers to read the existing code first (Discovery), then asks only what it cannot work out and proposes a plan.

The first time Claude saves something, Claude Code asks whether it may use Blueprint's tools: pick «always allow» and it won't ask again.

**Update:** `claude plugin marketplace update blueprint`, then `claude plugin update blueprint@blueprint`, and restart Claude Code.

**A project begun before version 4** kept everything in Markdown. It still works; `/blueprint:convert` moves it to the new data and keeps the old files.

## How it works

<picture>
  <source media="(max-width: 600px)" srcset="assets/how-it-works-phone.svg">
  <img src="assets/how-it-works.svg" width="100%" alt="From a request to a plan (get-context, its size, the card, create-plan), then the loop of the stages: open a stage, run the loop of its type, close it, next stage, until the plan is done. Last, an implementation up close: the plan, one session per independent part, the main session that merges, then test, review, the trial run and your check. The steps are written below.">
</picture>

1. **Context.** Claude works out what the plan needs from the repo and the chat, asks only what is missing, and writes the context card. A tiny request gets no card and no plan: one line and it is done.
2. **Plan.** Claude proposes stages with one-line topics. Card and plan arrive together: one yes for both, and the first stage starts (in a big project you confirm the card first). The plan changes only as **before → after**, with your OK.
3. **Stages.** Each stage opens by itself, stops only for a question only you can answer, and runs the fixed loop of its type; a phase marked (you) waits for you:
   - **Discussion**, for each topic: context check, proposal, choice (you), decision, recap.
   - **Implementation**: context check, plan (you), build, test, review, trial run, publishing (you).
   - **Delivery**: context check, prepare, rehearse (you, optional), deliver (you), feedback.
   - **Quick task**: context check, do, check, report.
4. **Checks.** Claude reads and writes the data only through four small tools, plain Node scripts that check every plan, decision and phase change and refuse what does not hold. No model is involved, so the checks cost no tokens.

### Inside an implementation

You say yes twice: to the parts of the plan, and at the end. Between the two, Claude goes on by itself.

1. **One plan, two readings.** In simple words, what each part (A, B…) gives you; under it, how each task (A1, A2…) is built. You approve the parts; Claude writes the rest and stops again only if it changes what you approved.
2. **Build.** One sub-task, one tick, one commit. When the plan has two or more independent parts, each can get its own session in the background, with its own folder and branch; the panel shows them live. The main session checks each part, merges it and closes its session.
3. **Test.** Every group of tests again, on the merged work.
4. **Review.** Agents that did not write the code look for problems; Claude fixes them at once. Three rounds at most: a serious problem still open after the third is yours to decide.
5. **Trial run.** Claude starts the result and uses it like a person. Skipped only when there is nothing to use, and it says why.
6. **Publishing.** You get what changed, how to try it, and the link of the pull request. Nothing is published before your «publish».

**You ask for something midway?** A small, clear request is done at once and the plan stays as it is. A bigger one changes the plan, as before → after, with your OK.

No other plugin is needed for any of this: the review uses `/code-review`, which comes with Claude Code, and uses other review plugins only if you have them.

### Three kinds of decisions

| Kind | It answers | Filed under |
|---|---|---|
| **How it works** | what does it do, what rule does it follow? | an area: «Signup», «Checkout» |
| **Architecture** | what is it made of, where does it run? | an element: the site, the server, the database |
| **Contracts** | what do two parts tell each other? | a contract, with its messages, fields and examples |

Each decision has a title, one clear sentence, the choice, why it won and what was left out. The few that matter most are marked **important**; a hard-to-change one is never decided by Claude alone. When one changes, the old choice stays with it.

## The panel

In a project with a plan, a pane opens beside the chat and follows the work:

- **The stage in progress** at the top: where it stands or what you have to do. Amber when it is your turn, blue while Claude works.
- **Every phase has its own view**: the options side by side while you choose, the plan by letters and sessions, the steps one by one, the tests, the problems found round by round, the checks of the trial run, how to try it and how to publish.
- **The decisions** of every stage, grouped by kind; open one for the rest, or go to it in the page.
- **Notes** on a stage, read by Claude at the next session; **Sessions** for work in parallel; a **Legend**.

`/blueprint-panel` opens or closes it. The panel follows Claude Code's language (Italian or English).

## The page

One offline page to read the whole project: the plan, every stage with its phases, the decisions by kind and by stage, a map of what the project is made of, the contracts with their fields and examples, and the path of a request step by step. With search, light and dark. No server, no tokens.

**From the panel:** press «Read the files». Nothing to install.

**From any terminal:** install the command once, then run it inside a project:

```
npm install -g FreddyZeta1847/blueprint
cd path/to/your-project
blueprint-reader
```

| To | Run |
|---|---|
| read another project | `blueprint-reader path/to/project` |
| make the page without opening it | `blueprint-reader --no-open` |
| open it at a stage or a decision | `blueprint-reader --at=stages/checkout`, `--at=decision/db-engine` |
| update the command | `npm install -g FreddyZeta1847/blueprint` |
| remove it | `npm uninstall -g blueprint-reader` |

The page is `blueprint/reader/index.html`, in the project and out of git. It is made only where you asked for it, and that consent is kept in `~/.claude/blueprint/reader/`, so a downloaded project cannot give it to itself. While Claude works it is kept up to date, and an open page reloads by itself. If the command is «not recognized», open a new terminal; if it still fails, the folder printed by `npm prefix -g` is missing from your PATH.

**Prefer Markdown?** `/blueprint:to-md` writes readable copies of everything in `blueprint/md/`.

## Reference

<details>
<summary><b>What the context card holds</b></summary>

`data/context-questions.json` lists what a plan needs to know. Each point is worked out first; only the gaps become questions, one or two at a time, with a recommendation.

| id | What it asks |
|---|---|
| `goal` | What do you want to achieve, and how will we know it is done? |
| `kind` | Personal, for your company, or for a client? |
| `approver` | Who approves the result? |
| `timing` | Who decides the timing? Any deadlines? |
| `existing` | What already exists: code, decisions, constraints? |
| `risk` | How costly is a mistake? |
| `constraints` | Budget, mandatory technologies, rules? |
| `roles` | What do you decide, and what do you leave to Claude? |
| `parts` | Which parts is the work made of? |

From the answers Claude states the size (tiny, small, medium, project), the difficulty and the pace. A small job gets 1–3 stages, a full project about 8–12.

</details>

<details>
<summary><b>Stage types and their loops</b></summary>

The loops are in `data/loops.json`: which phases a stage goes through and what each must produce, never how (the phases are listed in [How it works](#how-it-works)).

| Type | For |
|---|---|
| `discussion` | deciding; it writes decisions, never production code |
| `implementation` | building a part of the work |
| `delivery` | something to show: a mockup, a demo, a document |
| `quick_task` | a short, low-risk job |

- **Context check**: every loop starts by asking whether Claude knows enough to do the stage alone.
- **Trial run**: Claude starts the work with the instructions you will get and uses it, ticking concrete checks. Tests do not replace it; it is skipped only when there is nothing to use.
- **Publishing**: you try the work. Until you say «publish», a small change is made at once, a bigger problem goes back to build inside the same stage; «publish» merges it and, when the project has versions, releases it.
- **On its own**: once you approve the plan, Claude goes from build to the trial run without stopping. Along the way, red tests and review findings are fixed inside their own phase.
- **The technical side of the plan**: Blueprint writes it itself, on the same letters you follow in the panel.
- **Parallel work**: one background session per independent part, each in its own folder and branch; the main session checks and merges them, and the panel shows what each is doing.
- **Review**: `/code-review`, plus `differential-review` and `ponytail-review` if you have them (otherwise a separate agent covers security and unneeded code); three rounds at most. If the third still finds a serious problem, Claude stops and calls you.
- **Small requests**: a question, another button, a small bug do not touch the plan. Claude does them and goes on; what changes a decision, the data or the plan waits for your OK.

</details>

<details>
<summary><b>The files in your project</b></summary>

```
blueprint/
├── context.json        the context card
├── plan.json           the stages, in order
├── stages/             one file per stage: goal, topics, phases, how it ended
├── plans/              the plan of each implementation stage, down to the single step
├── decisions.json      the decisions and the areas they belong to
├── architecture.json   what the project is made of
├── contracts.json      what the parts tell each other, and the paths of a request
├── documents/          the longer texts
├── notes.json          your notes per stage
├── history.jsonl       what changed, and when
├── checks/             test counts (local only)
├── reviews/            review findings, round by round (local only)
├── reader/             the page (local only)
└── archive/            the old Markdown files, after a conversion
```

Claude never opens these files whole: it asks for the piece it needs («the running stage», «the decisions about payments») and saves one thing at a time. That costs fewer tokens than reading documents, and a wrong field is refused before it is written.

| Tool | What it does |
|---|---|
| `read` | where the work is, one stage, one decision, one contract, a search, what is still missing |
| `save` | adds or changes one thing, or a list of the same kind, all or nothing |
| `move` | takes a stage or a topic to its next phase, and gives back the rules of that phase |
| `tick` | marks the steps of a plan as done |

They are there only in a project that has a `blueprint/` folder. From a terminal: `node store/cli.js help`, in the plugin's folder.

</details>

<details>
<summary><b>Hooks</b></summary>

| Hook | When | What it guarantees |
|---|---|---|
| `orientation` | session start | Claude knows where the work stands, the rules of its phase, new notes, and what to resume |
| `plan-guard`, `one-way-guard` | before a file is written | the data is written only by the tools, which check it; in a Markdown project, the same rules on the files |
| `file-watcher` | after a write | the page is made again; in a Markdown project, the decisions are indexed and checked |
| `step-close` | end of a turn | a draft card, a finished phase, a changed decision: each asked once |

What is always refused, by the tools and by the hooks: a phase skipped, a stage that leaves build with a step still open, a finished stage changed without asking you, a hard-to-change decision taken by Claude alone.

</details>

<details>
<summary><b>Commands and skills</b></summary>

| Type | Name | What it does |
|---|---|---|
| Command | `/blueprint:blueprint` | Starts Blueprint in a repo |
| Command | `/blueprint:convert` | Moves a project from the old Markdown files to the new data |
| Command | `/blueprint:to-md` | Writes readable Markdown copies in `blueprint/md/` |
| Command | `/blueprint:deep-review` | Optional, costs tokens: agents re-read the decisions for contradictions of meaning |
| Command | `/blueprint-panel` | Opens or closes the panel (`piano`, `sessioni`, `legenda` pick a screen) |
| Skill | `using-blueprint` | The pipeline, the hard rules, the routing |
| Skill | `get-context` | Works out the context and writes the card |
| Skill | `create-plan` | Makes and changes the plan; opens, runs and closes stages |
| Skill | `implementation-planning` | Writes the plan of a build; builds independent parts in parallel |
| Skill | `topic-discussion` | One proposal, your choice, the decision saved |
| Skill | `discovery` | Reads an existing codebase first |
| Skill | `docs-management` | The data of `blueprint/`: what goes where, and in which words |

</details>

<details>
<summary><b>Options and good to know</b></summary>

- Plugin options: `autoOpen` (on) opens the panel where there is a plan; `notifyWhenWaiting` (off) sends a phone notification when something waits for you.
- Another planning workflow in your `CLAUDE.md`, or another planning plugin, competes with Blueprint.
- Discussions with specialists and `/blueprint:deep-review` spend tokens; the hooks do not.
- Tried on Windows; not yet on macOS and Linux.

</details>

## Development

```
node --test hooks/tests/     # hooks, skills and reader
claude plugin test .         # the panel
claude plugin validate .
```

| Folder | Holds |
|---|---|
| `skills/`, `commands/`, `data/` | what Claude reads: skills, commands, the context points and the loops |
| `store/` | the data: its fields (`schema.js`), the tools, the conversion |
| `hooks/` | the Node hooks with `lib/` and `tests/`; `panel.tsx` and `panel/` for the panel |
| `reader/` | the `blueprint-reader` command and its page |
| `assets/` | logo and the «How it works» picture (`how-it-works.js` draws it) |

The technical plan's method is adapted from the `writing-plans` skill of [superpowers](https://github.com/obra/superpowers) by Jesse Vincent (MIT, [licence](skills/implementation-planning/LICENSE-superpowers.txt)). The map of the page is laid out by [elkjs](https://github.com/kieler/elkjs) (EPL-2.0, [licence](reader/page/vendor/LICENSE-elkjs.md)).

What changed in each version: [Releases](https://github.com/FreddyZeta1847/blueprint/releases) and [PROGRESS.md](PROGRESS.md).
