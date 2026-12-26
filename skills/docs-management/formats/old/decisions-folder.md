# Old format: the decisions folder (before Blueprint 4)

Only for a project still in Markdown whose user does not want to convert it (docs-management §7).

## 2. The decisions folder — hierarchy and structure

Three levels, kept visibly separate:
1. **`_architecture.md`** — the entry point. Goal, global defaults, components and how they
   communicate, the dependency graph, links to every foundation area and contract.
2. **Foundations and contracts** — the shared choices that are expensive to get wrong
   (`foundations/`, `contracts/`).
3. **Sections** — pieces of user value that *use* the foundations (`sections/`).

Inside every area and section, decisions are split by who made them:
- the main file (`AREA.md`, `SECTION.md`) holds decisions the user made or confirmed, rules,
  inherited/discovered decisions, and every one-way decision;
- `AREA--details.md` / `SECTION--details.md` holds **only** two-way decisions Claude made on its own.

```
blueprint/decisions/
├── .gitignore               derived files (§3)
├── _index.md                map of every file
├── _architecture.md         TOP: goal, defaults, components, graph, areas, contracts
├── _sections.md             table of sections
├── _current-task.md         the discussion in progress
├── _audit.md                decision changelog (hook-written)
├── _doc-rules.md            rules on how to write these docs (optional)
├── foundations/
│   ├── DB/
│   │   ├── DB.md            foundation decisions (user, rule, inherited, one-way)
│   │   └── DB--details.md   two-way decisions made by Claude
│   └── INTEGRATIONS/
│       └── <SYSTEM>.md      one file per external system: facts, unknowns, whom to ask
├── contracts/
│   └── <NAME>.md            one contract per file (API, types, events)
├── sections/
│   └── SIGNUP/
│       ├── SIGNUP.md
│       └── SIGNUP--details.md
├── Vocabulary/
│   ├── registry.json        shared question ids
│   ├── dismissed.json       findings the user ruled not real
│   └── ignored-values.json  absent-answer values the value-inversion check skips
└── _index/                  derived by the hooks, not versioned
```

Who decides each area is not a decisions file: it is the `roles` answer of the context card.

## 3. Creating the decisions folder

Create the decisions folder right after the plan is confirmed, unless the card keeps the decisions in
the card alone. Write each file with `Write`; for an empty folder write a `.gitkeep` inside it.

| File | Starting content |
|---|---|
| `.gitignore` | the lines below |
| `_index.md` | template (§11), no entries yet |
| `_architecture.md` | template (§11), sections empty |
| `_sections.md` | template (§11), empty table |
| `_current-task.md` | frontmatter `tags: [index]` + `# Current Task` (this title as it is), nothing else: any other text counts as a discussion to resume |
| `Vocabulary/registry.json` | `{ "entries": [] }` |
| `Vocabulary/dismissed.json` | `{ "entries": [] }` |
| `Vocabulary/ignored-values.json` | `{ "values": ["none", "n/a", "not-applicable", "default", "standard", "disabled", "tbd"] }` |
| `foundations/.gitkeep`, `contracts/.gitkeep`, `sections/.gitkeep` | empty |

```gitignore
_index/
**/modules.json
```

- Write the Markdown files in the user's language (§5); file and folder names stay as above.
- Every list file uses the `{ "entries": [...] }` wrapper, **never a bare `[]`**. Keep `yes` and
  `no` out of the ignored values on purpose: a yes/no choice means a question was written wrong.
- Not created here: `_audit.md` and `_index/` (the hooks create them), `_doc-rules.md` (only when
  the user gives rules on how to write the docs).
- If the decisions folder already exists, create only the missing files and never overwrite one.

**From the single file to the folder.** A project begun before 3.9.0 may keep its decisions in
`blueprint/decisions.md` (a hook says so): propose the folder once, in one line. If the user says no,
write «single file, the user's choice» in the card's `documentation` answer. On the user's yes:
- every bullet becomes one block, in the area, contract or section the tests of
  `blueprint:using-blueprint` §3 give it: never a file per stage or per topic, the views do that;
- `Stage` is the id of the stage it was under, `Topic` its `###` title or a few plain words; a choice
  that changed is **one** block, with today's choice and a `Changed` entry;
- what is no decision (a fact, a one-off note) stays as prose under `## Notes` of the file it is about;
- a hard-to-change one with no clear word of the user is `inherited`: ask them, don't decide it;
- count the bullets before and the blocks and notes after: none may be lost. Then move the old file out
  of `blueprint/`, or it shows twice, and change the card's `documentation` answer.

## 4. Naming and versioning

| Type | Convention | Example |
|---|---|---|
| Foundation area | `foundations/AREA/AREA.md` — caps, hyphens | `foundations/CI-CD/CI-CD.md` |
| Area details | `foundations/AREA/AREA--details.md` | `foundations/DB/DB--details.md` |
| External system | `foundations/INTEGRATIONS/SYSTEM.md` | `foundations/INTEGRATIONS/STRIPE.md` |
| Contract | `contracts/NAME.md` — caps, hyphens | `contracts/BOOKINGS-API.md` |
| Section | `sections/SECTION/SECTION.md` | `sections/SIGNUP/SIGNUP.md` |
| Section details | `sections/SECTION/SECTION--details.md` | `sections/SIGNUP/SIGNUP--details.md` |
| Decision id | lowercase kebab-case | `db-engine` |

What makes something an area, a contract or a section is decided by the tests in
`blueprint:using-blueprint` §3, never by the plan: no file per stage or per topic (the panel and the
reader's page make those views from `Stage` and `Topic`).

**`blueprint/` is committed by default.** Every branch and worktree then holds the card, the plan
and the foundations at its own version, and git keeps their history. A project that must keep them
private (someone else's repo, an NDA) ignores the folder in its own `.gitignore`, accepting that
parallel worktrees won't see it. Not versioned: what the hooks derive (`_index/`, `modules.json`) —
rebuilt in a second. `_audit.md` is versioned: it is machine-written but not re-derivable.

**The code and the decisions live in the same repository.** Fixed, not a decision to discuss. If the
user explicitly wants two repositories, it is a one-way decision: raise it, explain what is lost
(parallel work no longer reads the foundations), and record it with `Decided by: user`.

## 6. Decision blocks — the only source of decisions

Every decision is written once, in Markdown, as a level-3 heading followed by a list with fixed
keys. The hooks read these blocks directly; there is no other decision file.

```markdown
### db-engine — Which database engine does the system use?
- **Title:** One archive for everything
- **In short:** Orders and customers live in the same database, on the server.
- **More:** The site and the app always see the same data, and there are no copies to keep in step. It costs a little every month.
- **Important:** yes
- **Choice:** PostgreSQL (Azure Flexible Server)
- **Reversibility:** one-way
- **Decided by:** user (2026-11-04)
- **Rejected:** Cosmos DB — cost and relational queries; SQLite — no concurrent access
- **Why:** the data is relational (orders, users) and queries are standard SQL
- **Stage:** foundations
- **Topic:** Database
- **Depends on:** cloud-provider
- **Used by:** SIGNUP, ORDER-HISTORY
```

**Heading:** `### <id> — <question>`. The separator is an em dash `—`; ` - ` is also accepted.
`<id>` is lowercase kebab-case and is the question id in `Vocabulary/registry.json`. The question is
written in full, never a bare noun: a noun like `db` invites two questions to collide under one id.

| Key | Required | Content |
|---|---|---|
| `Title` | yes | what the decision is about, in at most 35 characters; the only name the user sees |
| `In short` | yes | what was decided, in one sentence of at most 110 characters |
| `More` | yes | two or three sentences: how it works in practice and why, what it costs or excludes |
| `Important` | few | `yes` when it changes what the user sees or does, or when other decisions rest on it. At most three per stage; left out otherwise |
| `Choice` | yes | the value decided |
| `Reversibility` | yes | `one-way` (hard or expensive to change later) or `two-way` |
| `Decided by` | yes | one of the five values below, optional date in parentheses |
| `Why` | yes | in 1–3 plain sentences, how the choice works and why (for whoever works on it later). For a **two-way** decision in a foundation area or a contract, it also says *why* it is easy to change |
| `Rejected` | yes if one-way | alternatives really weighed, each with a short reason, separated by `;` |
| `Stage` | when a plan exists | the id of the plan stage that **first** took the decision; it never changes afterwards. Missing or unknown → the hook reports it |
| `Topic` | yes | the topic in a few plain words («Database», «Hosting e rilascio»): the reader's page groups the stage's decisions under it. Missing → the file's `# ` title |
| `Changed` | when it changed | each later change: `<stage id> (<date>) — before <old choice>`, several separated by `;` |
| `Depends on` | no | other decision ids this one presumes, separated by `,` |
| `Used by` | no | section names that rely on this decision, separated by `,` |
| `Facts` | no | secondary properties useful to later checks |

**The words are for someone who did not follow the work.** `Title`, `In short` and `More` are what the
panel and the reader's page show: write them as you would tell a friend who opens the project today.
Say the thing itself, not how it is stored or built: no file names, field names, commands, hooks,
version numbers, nor words born in this project that nobody explained. Say what happens to people.
- No: «The stage of origin is not touched: the change writes where and when».
- Yes: «When a decision changes, you still see what was chosen before.»

**A decision that changes** (a revision, or a correction a build forces): write the new `Choice` and its words,
keep `Stage` as it is and add a `Changed` entry with the stage of the change. The panel and the
reader's page then show it in its first stage with «cambiata in …» and what it was before, and
in the stage of the change as «dalla tappa …». The hook warns when a `Choice` changes with no new
`Changed` entry, or when `Stage` is rewritten.

**`Decided by` values:**

| Decided by | Meaning | Where the block goes |
|---|---|---|
| `user` | the user made or confirmed it | main file |
| `claude` | Claude decided it alone; **two-way only** | `--details.md` |
| `rule` | a binding project rule (from the card's `constraints`, or the user's own rules) | main file |
| `discovery` | found in the code, with an inferable reason; awaits ratification | main file |
| `inherited` | inherited, no known reason; awaits ratification | main file |

- "Counts as decided" means `user` or `rule`. Everything else is a guess until ratified.
- A `claude` block marked `one-way` is **blocked** by the one-way guard before it is written. The
  fix is to ask the user and write `Decided by: user`, never to relabel the reversibility.
- **A rule** becomes a block only after you showed the user how you read it ("I read this as a
  binding rule: authentication always uses JWT. Right?"). A rule is always one-way; its `Rejected`
  lists what the rule excludes, or "any other option — excluded by a project rule".
- A block whose heading parses but whose keys are missing or invalid is reported by the hook, never
  silently dropped.
- Prose around the blocks is free; the parser reads every `###` block under any `##`.
- A decision added to an existing area because another part needed it (an **addition**) goes under
  `## Added for <stage>`, so the area reads as "stage 1 needs X, stage 4 adds Y".

**Never shown to the user.** In conversation the user only sees decisions in plain words.

## 7. Frontmatter tags and colours

Every Markdown file of the decisions folder begins with YAML frontmatter carrying exactly one type tag.
A file with decision blocks also has `title:`, its name for people (`title: Payments`, `title: "How the site looks"`): the
panel lists the files by it.

| File | Tag |
|---|---|
| `_*.md`, `_doc-rules.md` | `index` |
| `foundations/AREA/AREA.md`, `foundations/INTEGRATIONS/*.md` | `foundation` |
| `contracts/*.md` | `contract` |
| `sections/SECTION/SECTION.md` | `section` |
| `*--details.md` | `details` |
| holds unconfirmed content (Discovery drafts, inherited decisions) | add `needs-review` |
| a future, not-yet-built placeholder | add `parked` |

Obsidian graph groups (Graph view → Settings → Groups): `tag:#foundation` red · `tag:#contract`
orange · `tag:#section` blue · `tag:#details` light grey · `tag:#index` grey · `tag:#needs-review`
yellow · `tag:#parked` muted orange.

**Diagrams use Mermaid** fenced blocks, never ASCII art.

## 8. How the hooks talk

Every hook message starts with `[Blueprint]` and reaches the session that made the write — the main
conversation, since it is the only writer.

| Hook | Event | What it does |
|---|---|---|
| `orientation` | SessionStart | A few lines: current stage, phase, deadline, new notes; a discussion to resume; a draft card to resume; with no plan, "new requests start with get-context"; the rules of the implementation phase in progress |
| `plan-guard` | PreToolUse on `blueprint/plan.json` | Refuses a plan that breaks the shape (topics included), the loop order or a skip without a reason; refuses leaving `build` with an open box of the plain plan or a child's ticks not carried over; asks before a done stage changes |
| `one-way-guard` | PreToolUse on the decisions folder and `blueprint/decisions.md` | Refuses a `one-way` block with `Decided by: claude`, and a new hard-to-change bullet of `decisions.md` decided by Claude |
| `file-watcher` | PostToolUse | Reads the decision blocks and runs the checks (§10), keeps the audit; gives the rules of the phase a stage enters; notes the plan titles and the worktrees that are no part of a parallel stage |
| `step-close` | Stop | At the end of a turn: is the context card still a draft, is a phase finished, did the work change a written decision? |

**Findings are presented, never resolved alone.** Explain each finding to the user in one plain line
("the database we picked for SIGNUP clashes with the one in DB"), conflicts first, and let the user
decide before anything is changed, dismissed or added to `ignored-values.json`.

## 9. The save sequence

When a discussion settles:

1. **Register** every genuinely new question id in `Vocabulary/registry.json` (reuse an existing id
   when the question is the same). Otherwise the vocabulary check flags every new decision.
2. **Write the blocks.** `user`, `rule`, `discovery`, `inherited` blocks go in the main file;
   Claude's two-way blocks go in `--details.md`. `Title`, `In short` and `More` always (§6), `Stage` when a plan exists, `Topic` always; a changed block keeps its `Stage` and gets a
   `Changed` entry. `Write` or `Edit`
   only.
3. **Read the hook messages** returned by those writes: a guard denial, unreadable blocks, check
   findings.
4. **Resolve with the user.** Guard denial → ask the user about that decision in plain words, then
   rewrite it as `Decided by: user`. Findings → explain them, let the user decide, then fix.
5. **Update** `_architecture.md`, `_sections.md`, `_index.md` if they changed; record the topic's phase in
   `blueprint/plan.json`; clear `_current-task.md` when the topic is done.
6. **Only then** show the user the recap of what was written (`blueprint:topic-discussion` §7).

Before every write to the decisions folder, read `_doc-rules.md` if it exists (and `~/.claude/blueprint/doc-rules.md`
for rules valid in every project; the project file wins on conflicts).

## 10. Checks, audit and the live log

On every write of a `.md` in `foundations/`, `contracts/` or `sections/`, the file-watcher reads the
blocks and runs the checks. Scope: everything in `foundations/` and `contracts/`, plus the
**one-way** decisions in `sections/`.

| Check | Question it answers |
|---|---|
| Vocabulary | does every decision id exist in `Vocabulary/registry.json`? |
| Conflict | same id, different choice, in two different places? |
| Value inversion | the same literal choice answering two different ids? (skips `ignored-values.json`) |
| Orphan | does every `Depends on` point to an existing decision id? |
| Used by | does every name in `Used by` exist as a folder in `sections/`? |
| Stage | does a new or changed block name a stage of `plan.json`? |
| Unreadable block | a heading that parses, with missing or invalid keys |

These are real scripts, never Claude comparing files by reading them.

**The audit.** `_audit.md` is appended by the hook on every change to the decisions (added /
changed / removed), with who, when and the `Why`. It also logs every one-way-guard block. Never
hand-edited.

**`_current-task.md`** is the live log of **one discussion at a time**. Write into it the moment a
decision is reached, never batched: the chosen option, why, pros, cons, known risks. A revised
decision shows the current answer only. Clear it once the topic is written to its permanent home;
git keeps the history.
