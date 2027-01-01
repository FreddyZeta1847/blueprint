<p align="center">
  <h1 align="center"><img src="assets/logo.png" alt="Blueprint logo" width="48" height="48" /> Blueprint</h1>
  <p align="center"><b>Think it through with Claude before you build.</b></p>
  <p align="center">A Claude Code plugin that turns a request into a written context and a staged plan, gives each stage a fixed loop, and checks it with hooks, so Claude always knows where the work stands.</p>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/version-4.3.0-1F4E8C?style=for-the-badge" />
  <img src="https://img.shields.io/badge/licence-MIT-1F4E8C?style=for-the-badge" />
  <img src="https://img.shields.io/badge/Claude_Code-Plugin-D97757?style=for-the-badge&logo=anthropic&logoColor=white" />
  <img src="https://img.shields.io/badge/Node.js-339933?style=for-the-badge&logo=nodedotjs&logoColor=white" />
  <img src="https://img.shields.io/badge/TypeScript-3178C6?style=for-the-badge&logo=typescript&logoColor=white" />
</p>

**Contents:** [Why](#why) · [Install](#install) · [How it works](#how-it-works) · [The panel](#the-panel) · [The page](#the-page) · [The data](#the-data) · [Reference](#reference) · [Development](#development)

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

**A project begun before version 4** kept everything in Markdown. It still works; `/blueprint:update` moves it to the [new data](#the-data), divides what it holds and keeps the old files.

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

Each decision has a title, one clear sentence, the choice in full, why it won and what was left out. The few that matter most are marked **important**; a hard-to-change one is never decided by Claude alone. When one changes, the old choice stays with it ([an example](#what-is-inside-file-by-file)). Claude is shown what is already decided, at the opening of a discussion or when it adds a decision elsewhere, and says whether the one of now is new or changes another.

## The panel

In a project with a plan, a pane opens beside the chat and follows the work:

- **The stage in progress** at the top: where it stands or what you have to do. Amber when it is your turn, blue while Claude works.
- **Every phase has its own view**: the options side by side while you choose, the plan by letters and sessions, the steps one by one, the tests, the problems found round by round, the checks of the trial run, how to try it and how to publish.
- **The decisions** of every stage, grouped by kind; open one for the rest, press «✎ Edit» to correct it there, or go to it in the page.
- **Notes** on a stage, read by Claude at the next session; **Sessions** for work in parallel; a **Legend**.

`/blueprint-panel` opens or closes it. The panel follows Claude Code's language (Italian or English).

## The page

One page to read the whole project, and to correct its decisions: the plan, every stage with its phases, the decisions by kind and by stage, a map of what the project is made of, the contracts with their fields and examples, the path of a request step by step, and what each file of `blueprint/` is. With search, light and dark. It works offline, nothing leaves your computer, and it costs no tokens.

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

### Correct it yourself

Press «Edit» on a decision, a subject, an element, a contract or the context, and write over it. What you save takes the place of what was there, in the JSON, at once: no reason is asked, nothing is marked as changed, and Claude reads your words from then on.

- **On the page** you can rewrite everything above; **in the panel**, the main texts of a decision.
- **Before you save** you see what rests on it: decisions, stages still to finish, contracts, paths.
- **Claude is told** with your next message, in every open session: what you corrected and what rests on it. It says what no longer fits, and never puts the old words back.
- **«Add a decision»** writes one without the chat: a title and a sentence are enough. **«No longer holds»** retires one, and you can put it back in force.
- **A choice you rewrite is yours**: it reads «decided by the user», so Claude does not change it by itself.
- **Nothing is lost**: every correction is a line of the «Register of choices», and «Put it back» there undoes it. What Claude rewrites from 4.3.0 on can be undone too.
- **If Claude rewrote it while you were writing**, nothing is overwritten: you see both, and choose.

This is for correcting. When a choice really changes and the reason matters, tell Claude: the old one then stays in the decision, with why.

To save, the page is served by your own computer: a small Node process on `127.0.0.1`, at an address with a secret key, that ends by itself ten minutes after the last page is closed. A project still in Markdown, or `blueprint/reader/index.html` opened by hand, is there to read only.

**Prefer Markdown?** `/blueprint:to-md` writes readable copies of everything in `blueprint/md/`.

## The data

Everything Blueprint knows about a project is in `blueprint/`, next to the code: small JSON files with fixed fields, one for each kind of thing.

```
blueprint/
├── plan.json                   the stages, in order: name, type, state, phase
├── project/                    what holds for the whole project
│   ├── context.json            the context card
│   ├── behaviour.json          what it does: areas and their decisions
│   ├── architecture.json       what it is made of: elements and their decisions
│   ├── contracts.json          what the parts tell each other: messages, paths, decisions
│   ├── analysis.json           the longer texts
│   ├── notes.json              your notes, stage by stage
│   └── decisions-history.jsonl what changed, when, by whom, and what it said before
├── stages/
│   └── 04-the-booking-page/    one folder per stage: its place in the plan, and its name
│       ├── stage.json          the stage itself, whatever its type
│       ├── plan.json           how it is built, in plain words
│       ├── technical-plan.json the same letters and tasks, for who writes the code
│       ├── tests.json          the test counts, letter by letter (this computer only)
│       ├── review.json         the problems found, round by round (this computer only)
│       ├── analysis.json       its longer texts
│       └── behaviour.json, architecture.json, contracts.json
│                               copies: the decisions this stage took or changed, as it left them
├── full-plan.json              every stage with its plans and decisions, in one file (made by itself, this computer only)
├── reader/                     the page (this computer only)
└── archive/                    the files of before, after a conversion
```

- **A file is there only when it is needed**: a discussion has no build plan, a quick task no test counts.
- **Each thing is written once.** The copies and `full-plan.json` are made again at every save: they are there to be read, never to be written.
- **Lost?** The page has a «Files» section: the same tree, on your project, with what each file is, who writes it and when it appears.

Claude never opens these files whole: it asks for the piece it needs («the running stage», «the decisions about payments») and saves one thing at a time. That costs fewer tokens than reading documents, and a wrong field is refused before it is written.

| Tool | What it does |
|---|---|
| `read` | where the work is, one stage, one decision, one contract, a search, what is still missing |
| `save` | adds or changes one thing, or a list of the same kind, all or nothing |
| `move` | takes a stage or a topic to its next phase, and gives back the rules of that phase |
| `tick` | marks the steps of a plan as done |

They are there only in a project that has a `blueprint/` folder. From a terminal: `node store/cli.js help`, in the plugin's folder.

### What is inside, file by file

One invented project, a gym that takes bookings online. The tools wrote these files, and a test of this repository reads them back.

**The plan** is only the list. All the rest is in the folder of each stage.

`plan.json`

```json
{
  "version": 4,
  "project": "Gym bookings",
  "stages": [
    { "id": "rules", "name": "How booking works", "type": "discussion", "status": "done" },
    {
      "id": "mockup",
      "name": "The look of the site",
      "type": "delivery",
      "status": "done",
      "phase": "feedback"
    },
    {
      "id": "sms-cost",
      "name": "What text messages cost",
      "type": "quick_task",
      "status": "done",
      "phase": "report"
    },
    {
      "id": "booking-page",
      "name": "The booking page",
      "type": "implementation",
      "status": "done",
      "phase": "integrate"
    },
    { "id": "paying", "name": "How members pay", "type": "discussion", "status": "in_progress" }
  ]
}
```

**A stage** has the same record whatever its type: what it is for, when each phase began, how it ended. Then each type has fields of its own.

<details>
<summary><b>A discussion: the questions, with the options on the table</b></summary>

While it is discussed, a question keeps its options, the one Claude recommends and why. Here it waits for you: `chosen` is still missing. Once you choose, it becomes a decision (below).

`stages/05-how-members-pay/stage.json`

```json
{
  "id": "paying",
  "name": "How members pay",
  "type": "discussion",
  "status": "in_progress",
  "goal": "How a member pays for a class",
  "opened": "2026-03-13T09:00:00Z",
  "topics": [
    {
      "name": "Paying online",
      "text": "Whether a class is paid on the site or at the desk",
      "phase": "convergence",
      "phases": [
        { "id": "proposal", "at": "2026-03-13T10:00:00Z" },
        { "id": "convergence", "at": "2026-03-13T11:00:00Z" }
      ],
      "questions": [
        {
          "id": "where-paid",
          "question": "Where does a member pay for a class?",
          "options": [
            {
              "name": "At the desk",
              "words": "The site books, the desk takes the money, as today",
              "pros": "nothing to build",
              "cons": "who does not come does not pay"
            },
            {
              "name": "On the site",
              "words": "Paid by card while booking",
              "pros": "no empty places",
              "cons": "a fee on every payment"
            }
          ],
          "recommended": "On the site",
          "why": "One class in five is booked and then missed."
        }
      ]
    }
  ]
}
```

</details>

<details>
<summary><b>An implementation: how to try it, what changes, where it was published</b></summary>

How it is built is not here: it is in the two plans, further down.

`stages/04-the-booking-page/stage.json`

```json
{
  "id": "booking-page",
  "name": "The booking page",
  "type": "implementation",
  "status": "done",
  "phase": "integrate",
  "goal": "A member books and cancels a class from the phone",
  "outcome": "Members book and cancel from the phone, with the places left always in sight.",
  "opened": "2026-03-10T09:00:00Z",
  "closed": "2026-03-10T18:00:00Z",
  "phases": [
    { "id": "clarify", "at": "2026-03-10T11:00:00Z" },
    { "id": "plan", "at": "2026-03-10T12:00:00Z" },
    { "id": "build", "at": "2026-03-10T13:00:00Z" },
    { "id": "test", "at": "2026-03-10T14:00:00Z" },
    { "id": "review", "at": "2026-03-10T15:00:00Z" },
    { "id": "first_use", "at": "2026-03-10T16:00:00Z" },
    { "id": "integrate", "at": "2026-03-10T17:00:00Z" }
  ],
  "topics": [{ "name": "Classes", "text": "The list of classes and the booking", "done": true }],
  "branch": "feat/booking-page",
  "start": ["npm install", "npm run dev", "Open http://localhost:3000"],
  "tries": ["Book a class, then cancel it: the place comes back."],
  "changes": [{ "title": "Booking from the phone", "text": "A member no longer has to call." }],
  "checks": [
    {
      "what": "On the phone the week fits in one screen",
      "how": "Opened at 390 pixels wide, with seven classes a day",
      "outcome": "ok"
    }
  ],
  "pull_request": "https://github.com/example/gym/pull/12",
  "release": { "version": "1.1.0", "at": "https://github.com/example/gym/releases/tag/v1.1.0", "date": "2026-03-12" }
}
```

</details>

<details>
<summary><b>A delivery: who it is for, its pieces, what they said</b></summary>

Each comment says where it went: done at once (`done`), a new stage, a decision, a note, or left out with the reason.

`stages/02-the-look-of-the-site/stage.json`

```json
{
  "id": "mockup",
  "name": "The look of the site",
  "type": "delivery",
  "status": "done",
  "phase": "feedback",
  "goal": "A look the gym owner approves",
  "outcome": "The owner chose the light version, with larger numbers.",
  "opened": "2026-03-03T09:00:00Z",
  "closed": "2026-03-03T15:00:00Z",
  "phases": [
    { "id": "clarify", "at": "2026-03-03T11:00:00Z" },
    { "id": "prepare", "at": "2026-03-03T12:00:00Z" },
    { "id": "deliver", "at": "2026-03-03T13:00:00Z" },
    { "id": "feedback", "at": "2026-03-03T14:00:00Z" }
  ],
  "skipped": [{ "id": "rehearse", "reason": "only the owner sees it" }],
  "tries": ["Book the yoga class of Tuesday: two taps, then a green tick."],
  "audience": "The owner of the gym",
  "format": "Three pages to click through",
  "message": "A class is booked in two taps",
  "place": "Shown on the owner’s phone",
  "pieces": [
    {
      "name": "List of classes",
      "words": "Day by day, with the places left",
      "state": "done",
      "file": "mockup/classes.html"
    }
  ],
  "comments": [
    {
      "text": "The places left are too small",
      "by": "The owner",
      "then": "done",
      "answer": "Made larger, with a colour when three are left."
    }
  ]
}
```

</details>

<details>
<summary><b>A quick task: what was checked, and the answer</b></summary>

`stages/03-what-text-messages-cost/stage.json`

```json
{
  "id": "sms-cost",
  "name": "What text messages cost",
  "type": "quick_task",
  "status": "done",
  "phase": "report",
  "goal": "The price of a reminder by text message",
  "outcome": "About 4 cents a message: 12 euros a month for the reminders.",
  "opened": "2026-03-04T09:00:00Z",
  "closed": "2026-03-04T15:00:00Z",
  "phases": [
    { "id": "clarify", "at": "2026-03-04T11:00:00Z" },
    { "id": "do", "at": "2026-03-04T12:00:00Z" },
    { "id": "check", "at": "2026-03-04T13:00:00Z" },
    { "id": "report", "at": "2026-03-04T14:00:00Z" }
  ],
  "topics": [{ "name": "Prices", "text": "Three services compared", "done": true }],
  "checks": [
    {
      "what": "The price is the one of the official page",
      "how": "Opened the three price lists on the day",
      "outcome": "ok"
    }
  ]
}
```

</details>

**The plan of an implementation** is in two files with the same letters and tasks, so you read one and who writes the code reads the other.

<details>
<summary><b>The plan you follow: letters, tasks, steps</b></summary>

Each letter has tests of its own, with a command no other letter has, or says why it has none (`no_tests`). `test_all` runs everything.

`stages/04-the-booking-page/plan.json`

```json
{
  "stage": "booking-page",
  "words": "Members see the classes and book one from the phone.",
  "letters": [
    {
      "id": "A",
      "title": "The list of classes",
      "words": "The member sees the classes of the week and the places left.",
      "tests": [{ "run": "npm test -- classes", "covers": "a full class cannot be booked" }],
      "done_when": ["on the phone the week fits in one screen"],
      "tasks": [
        {
          "id": "A1",
          "title": "Classes with their places",
          "words": "Each class says how many places are left.",
          "steps": [
            { "id": "A1.1", "title": "The list of the week", "done": true, "at": "2026-03-10T09:00:00Z" },
            { "id": "A1.2", "title": "A full class is marked", "done": true, "at": "2026-03-10T10:00:00Z" }
          ]
        }
      ]
    }
  ],
  "test_all": "npm test"
}
```

</details>

<details>
<summary><b>The technical plan: files, names, rules</b></summary>

`stages/04-the-booking-page/technical-plan.json`

```json
{
  "stage": "booking-page",
  "goal": "Book and cancel a class from the phone",
  "approach": "One page that asks the server for the week, and one address that books.",
  "decisions": ["cancel-limit"],
  "rules": ["Every date is in the gym’s own time zone"],
  "letters": [
    {
      "id": "A",
      "title": "The list of classes",
      "tasks": [
        {
          "id": "A1",
          "title": "Classes with their places",
          "files": "create `src/classes.ts`; test `tests/classes.test.ts`",
          "gives": "`classesOf(week: string): Promise<Class[]>`",
          "work": [
            "Test `a full class cannot be booked`: `expect(book(full)).toEqual({ ok: false, reason: \"full\" })`",
            "Write `book(classId: string): Result` in `src/classes.ts`"
          ]
        }
      ]
    }
  ]
}
```

</details>

<details>
<summary><b>The results: tests and review</b></summary>

The counts are kept by letter, and so are the problems found: a red letter says which part of the plan is not ready. The panel writes the counts by itself when it can read them (`seen`); otherwise Claude does (`told`).

`stages/04-the-booking-page/tests.json`

```json
{
  "stage": "booking-page",
  "v": 1,
  "groups": {
    "A": { "passed": 6, "total": 6, "failed": [], "source": "told", "at": "2026-03-10T09:00:00Z" },
    "all": { "passed": 31, "total": 31, "failed": [], "source": "told", "at": "2026-03-10T10:00:00Z" }
  }
}
```

`stages/04-the-booking-page/review.json`

```json
{
  "stage": "booking-page",
  "v": 1,
  "round": 1,
  "foundAt": "2026-03-10T09:00:00Z",
  "tools": ["code-review"],
  "findings": [
    {
      "id": "f1",
      "tool": "code-review",
      "severity": "high",
      "text": "Two people who book the last place together both get it.",
      "status": "fixed",
      "letter": "A",
      "fix": "The place is taken and counted in one step."
    }
  ]
}
```

</details>

**A decision** is one record that keeps its name for good. When it changes, the old choice stays inside, with the stage that changed it and why.

<details>
<summary><b>The decision today, for the whole project</b></summary>

The title is the subject («Cancelling a booking»), never the answer: it is still right after the change.

`project/behaviour.json`

```json
{
  "areas": [{ "id": "bookings", "name": "Bookings", "words": "How a class is booked, moved and cancelled." }],
  "decisions": [
    {
      "id": "cancel-limit",
      "type": "behaviour",
      "about": "bookings",
      "question": "Until when can a booking be cancelled?",
      "title": "Cancelling a booking",
      "short": "A booking can be cancelled until eight in the evening of the day before.",
      "more": "The place goes to the first person on the waiting list. Later than that, the class counts as used.",
      "choice": "The evening before",
      "why": "The place goes to the first on the waiting list, who needs the evening to know.",
      "rejected": [{ "what": "Two hours before", "why": "nobody fills a place freed so late" }],
      "by": "user",
      "date": "2026-03-10",
      "stage": "rules",
      "topic": "Cancelling",
      "changes": [
        {
          "stage": "booking-page",
          "topic": "Classes",
          "date": "2026-03-10",
          "by": "user",
          "before": "Two hours before",
          "before_by": "user",
          "before_date": "2026-03-02",
          "before_why": "It is a small gym: a phone call fills the place.",
          "before_words": "A booking can be cancelled up to two hours before the class. After that, the member calls the gym.",
          "before_rejected": [{ "what": "The evening before", "why": "too strict for a small gym" }],
          "why": "With a waiting list, a place freed two hours before stays empty"
        }
      ],
      "hard": false
    }
  ]
}
```

</details>

<details>
<summary><b>The same decision, in the two stages that touched it</b></summary>

The stage that took it keeps what was chosen then, and says where it changed.

`stages/01-how-booking-works/behaviour.json`

```json
{
  "stage": "rules",
  "copy_of": "project/behaviour.json",
  "decisions": [
    {
      "id": "cancel-limit",
      "event": "new",
      "about": "bookings",
      "question": "Until when can a booking be cancelled?",
      "title": "Cancelling a booking",
      "choice": "Two hours before",
      "why": "It is a small gym: a phone call fills the place.",
      "rejected": [{ "what": "The evening before", "why": "too strict for a small gym" }],
      "by": "user",
      "date": "2026-03-02",
      "topic": "Cancelling",
      "words": "A booking can be cancelled up to two hours before the class. After that, the member calls the gym.",
      "changed_later_in": "booking-page"
    }
  ]
}
```

The stage that changed it says what it was before.

`stages/04-the-booking-page/behaviour.json`

```json
{
  "stage": "booking-page",
  "copy_of": "project/behaviour.json",
  "decisions": [
    {
      "id": "cancel-limit",
      "event": "changed",
      "about": "bookings",
      "question": "Until when can a booking be cancelled?",
      "title": "Cancelling a booking",
      "short": "A booking can be cancelled until eight in the evening of the day before.",
      "more": "The place goes to the first person on the waiting list. Later than that, the class counts as used.",
      "choice": "The evening before",
      "why": "The place goes to the first on the waiting list, who needs the evening to know.",
      "rejected": [{ "what": "Two hours before", "why": "nobody fills a place freed so late" }],
      "by": "user",
      "date": "2026-03-10",
      "topic": "Classes",
      "before": "Two hours before",
      "before_stage": "rules",
      "because": "With a waiting list, a place freed two hours before stays empty",
      "hard": false
    }
  ]
}
```

</details>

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
<summary><b>Hooks</b></summary>

| Hook | When | What it guarantees |
|---|---|---|
| `orientation` | session start | Claude knows where the work stands, the rules of its phase, new notes, and what to resume |
| `plan-guard`, `one-way-guard` | before a file is written | the data is written only by the tools, which check it; in a Markdown project, the same rules on the files |
| `file-watcher` | after a write | the page is made again; in a Markdown project, the decisions are indexed and checked |
| `hand-notes` | with your message | Claude knows what you corrected by hand, and what rests on it |
| `step-close` | end of a turn | a draft card, a finished phase, a changed decision: each asked once |

What is always refused: a phase skipped, a stage that leaves build with a step still open, a finished stage changed without asking you, a hard-to-change decision taken by Claude alone. With the JSON data also: a letter whose tests were not run, a review not written, a trial run with nothing tried.

</details>

<details>
<summary><b>Commands and skills</b></summary>

| Type | Name | What it does |
|---|---|---|
| Command | `/blueprint:blueprint` | Starts Blueprint in a repo |
| Command | `/blueprint:update` | Brings the project to today's data: from the old Markdown files, or finishing one already in JSON. `/blueprint:convert` is its old name |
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
| `store/` | the data: its fields (`schema.js`), the tools, what you write by hand (`hand.js`), the conversion |
| `hooks/` | the Node hooks with `lib/` and `tests/`; `panel.tsx` and `panel/` for the panel |
| `reader/` | the `blueprint-reader` command, its page, and the small server that lets it save (`serve.js`) |
| `assets/` | logo and the «How it works» picture (`how-it-works.js` draws it) |

The technical plan's method is adapted from the `writing-plans` skill of [superpowers](https://github.com/obra/superpowers) by Jesse Vincent (MIT, [licence](skills/implementation-planning/LICENSE-superpowers.txt)). The map of the page is laid out by [elkjs](https://github.com/kieler/elkjs) (EPL-2.0, [licence](reader/page/vendor/LICENSE-elkjs.md)).

What changed in each version: [Releases](https://github.com/FreddyZeta1847/blueprint/releases) and [PROGRESS.md](PROGRESS.md).

Blueprint is under the [MIT licence](LICENSE).
