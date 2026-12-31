---
name: topic-discussion
description: "Blueprint's discussion engine, for each topic of a discussion stage: specialists, one divergent proposal with a recommendation, the user's choice, the decision saved and read back, then the next topic."
---

# Topic-Discussion

<!--
Header comment: the only "how" Blueprint keeps. It runs the phases of a discussion stage's topics
(data/loops.json, type `discussion`: clarify → proposal → convergence → decision → recap): the
context check, specialists, one divergent proposal, the user's choice, the decision saved with the
tools, then the recap of what was saved and, in the same turn, the next topic. Where a decision goes
and its words are in blueprint:docs-management; the one-way/two-way test and the hard rules in
blueprint:using-blueprint.
-->

Every topic of a **discussion** stage goes through here. First read `blueprint:using-blueprint`.
The rules that matter most here:
- **Context check first**, then **specialists**, then **one proposal** to the user that opens many
  options and recommends.
- **Plain words only** in chat. End each topic with one short recap of what was saved, marking what is hard to change.
- **No production code.** If a decision needs something to look at first (a mockup, a test), that
  is a delivery stage or a quick task before this one: propose it as re-planning.

## What comes out of a topic

Decisions, of one of three kinds (`blueprint:docs-management` §3, read it before saving the first):

| The talk is about | Kind | What you save with it |
|---|---|---|
| what the product does, how it looks, how we work | behaviour | the **area** it belongs to, when it is new |
| what it is made of, where it runs, where data stays | architecture | the **element**: what it does, what it is made with |
| what two parts tell each other | contract | the **contract** with its messages, fields and examples; the **path** they serve |

A topic on what the product does is usually light: most of it is detail Claude settles. It becomes a real
discussion only where it touches what many things rest on.

## The phases and the plan

`clarify` (the context check) → `proposal` (divergent) → `convergence` (the user) → `decision` → `recap`. Only
`convergence` waits for the user. Each topic moves through all of them, with **two moves per topic**: `move
convergence` when the proposal is shown, `move done` (with `topic`) when the decision is saved. If the user
says the proposal misread the context, the topic goes back to `clarify`; if the recap shows a decision
the user does not recognise, back to `convergence`. A topic is done when its decision is saved and read back
(§7), or left for later with a reason told to the user.

## Entry

1. **Read** the stage and its topic, the card, and what is already decided near it: `read areas`, `read
   architecture`, `read decisions` with `about` or `text`. Reuse the id of a question already asked.
2. **Who decides** comes from the card's `roles` answer. If this is not listed there, ask once
   with a multiple-choice question and add the answer to the card.
3. **Ask one question if it applies:** for what depends on tools or recent facts (design,
   AI models, cloud services, prices), ask *"Do you already use or want to use a tool for this?"*
4. **Context check (`clarify`).** Ask yourself: *"Do I have enough context to take this topic on
   my own?"* Usually yes — the discussion is where the context comes from — so move on without
   saying it. If not (what this topic is for, a limit someone set, a word you don't understand),
   ask one or two questions first. Same when the user tells you the context was misread.
5. **Unknowns.** If a decision depends on something nobody knows yet (does this library handle our
   case? what does it cost at our volume?), don't guess a one-way decision: leave that topic for later
   and propose a quick task that finds out (re-planning).
6. **Dispatch the specialists. This is your first real action of the proposal phase.** Don't open
   the discussion before they have reported. While they work, stay quiet.

## The discussion loop

### 1. Specialists work (diverge)

- **Pick 1–3 specialists** from the agent types actually available, matching this item. None fits →
  `general-purpose`, briefed as that specialist. Never the whole roster.
- **Depth from the card:** high risk or a calm pace → 2–3 specialists and the full range of
  questions, including the operational ones (failure recovery, caching, security, state); low
  risk or a rushed pace → 1 specialist, only the decisions that are hard to change. Depth changes
  how many decisions are discussed, never how well.
- **Brief them** with: the card's goal and constraints, this item's scope, what is already decided near
  it, the user's tool answer, and the open questions. Ask for, per question: real options, trade-offs, a
  recommendation, and whether the choice is **one-way**, judged with the test in
  `blueprint:using-blueprint` concept 1 (copy its four questions into the brief).
- **Fixed points are not options.** The decisions live in the same repository as the code (hard rule 7).
- **Research.** If the item depends on tools or recent facts, the specialists (or you, before
  briefing them) search online and check which libraries or services exist. The sources go in the decision's
  `links`, so a later session doesn't search again.
- **Ratification at contact:** if the discussion touches a decision found in existing code (`by`:
  `discovery` or `inherited`), raise it: confirm, correct, or decide fresh.

**Gate:** you may not present anything to the user until the specialists have produced real
alternatives — many of them, not the first two that come to mind.

### 2. One divergent proposal

Combine the specialists' work into **one message**, in plain words. It is **divergent**: it opens
the range first, then recommends.
- **The decisions that matter** (one-way, or a real choice), each with: **the possible options —
  the whole serious range, including the less obvious ones** — what each means in practice, then
  **your recommendation and why it beats the others**, and where the views really disagree. If two or
  more options are still alive on a one-way decision, ask it as a multiple-choice question,
  recommendation first.
- **The details** (two-way, low stakes): your choice for each, all in one line together.
  The user doesn't need to discuss them; they can object to any.
- **Every two-way decision that others rest on carries its reason** ("two-way: …"). If you can't write
  that reason in one line, the decision is one-way.
- **Length: about 10 lines.** Decisions that matter first, each option in a few words; explanations only
  when asked. More than about 5 decisions → split the proposal over two rounds.

**Before you show it, save the questions on the topic** (`save stage`, `topics` → `questions`: the options with
pros and cons, the one you recommend and why), then `move convergence`. The panel shows them next to
the chat, where the user can compare and choose; and a session opened tomorrow finds them.

### 3. Talk it through (convergence)

- The user asks, pushes back or leans to an option. **Relay** every real question or objection
  to the same specialists (`SendMessage` if still addressable, otherwise re-dispatch with the
  previous context) and bring the answer back. Trivial wording or a scope trim you can answer
  yourself.
- **Repeat until you agree.** No limit on rounds. Each answer goes on its question at once (`chosen`, a new
  option, a `risks` line).
- **Anti-sycophancy:** if you see a real problem with the user's direction, push back **once**,
  say what is being traded away, then defer.
- **In a Claude-owned area:** you settle the two-way decisions yourself with the specialists'
  input; every one-way decision still goes to the user in this loop.

### 4. Agreement — no separate summary

When the user has agreed in step 3, do not send a summary of what was just agreed: save it, and
the recap (§7) is the one check.
- **Every one-way decision needs an explicit answer from the user.** If one is still unanswered
  when the others are settled, ask it in one line before saving. Never take silence as agreement.
- **No surprises:** save only decisions already raised in step 2 or 3.
- **"None" is suspicious.** A topic on what many things rest on, with no one-way decision at all, gets a
  second look with the test; if it is still none, the recap says why in one line.

### 5. Recheck (internal, before saving)

- **Is it one decision or two?** While discussing the reminders you chose a message queue: what the product
  does is one decision, what it is made of another, tied with `depends_on`.
- **Does it belong to an area, an element or a contract that is not there yet?** Save that first. If it
  changes the plan (a new part to build), propose it as re-planning (`blueprint:create-plan` §6).
- **Does it answer again something already decided?** You got the list of what was decided when the stage opened (gone
  after a compaction: `read decisions`). Compare by meaning, not by words: an addition or a revision (below).

### 6. Save, read the answer, *then* speak

Never show the recap before the decisions are saved. In the user's language, all of a topic in one `save`:

```json
{ "kind": "decision", "data": [
  { "id": "db-engine", "type": "architecture", "about": "database",
    "question": "Which database engine does the system use?",
    "title": "Database",
    "short": "Orders and customers live in the same database, on the server.",
    "more": "The site and the app always see the same data. It costs a little every month.",
    "important": true, "hard": true, "by": "user",
    "choice": "PostgreSQL, managed by the provider",
    "why": "Orders and customers are relational and the queries are standard SQL.",
    "rejected": [ { "what": "MongoDB", "why": "the data is relational" }, { "what": "SQLite", "why": "no concurrent access" } ],
    "change_cost": "Moving the data and rewriting the queries.",
    "topic": "Database", "depends_on": ["cloud-provider"] } ] }
```

- **Title:** what it is about, never the answer, at most 40 characters: it has to stay right when the choice changes.
- **In short:** what was decided, one sentence, at most 140 characters. The thing itself: of six trials, say that they
  are six and what they try, not that «we use more trials».
- **Choice:** exact and whole; the page shows it too. Many parts are a list, one per line («- …»).
- **More:** how it works in practice and what it costs. Title, In short and More are for someone who did not follow the work.
- **Important:** only when it changes what the user sees or does, or others rest on it; at most three per stage.
- **A refusal** says why. A hard decision marked as yours: ask the user in plain words ("This one is hard to
  change later, so I need your clear OK: …"), then save it as theirs; never relabel it to get past. A clash
  with another decision: explain it, let the user decide. A form mistake: fix it.
- Then the topic: `move done` with its name and, in `outcome`, how it ended in one sentence (at most 160
  characters). A question that became no decision keeps it open. In the same turn, the next topic.

### 7. Recap (recap phase): show back what was saved, and go on

Show the user, **as the tool gives it back** (`read decisions` with `topic`, not from memory of the chat), each
decision of the topic, and start the next topic in the same turn: no «is this right?», no yes to wait for.

> **DB — written:**
> - Which engine: PostgreSQL, managed by the provider, because orders and users are relational.
>   Rejected MongoDB (the data is relational). **Hard to change later.**
> - Details I settled: daily backups kept 7 days; table names in snake_case.
>
> **Hosting.** Three ways to do it: …

The recap opens the message that ends with the next topic's proposal: what you write halfway through
a turn may go unread.

- Every decision of the topic in one line: question, choice, why, and **only the closest rejected
  option** with its why. The others, the doubts and the accepted risks stay in the data. The easy-to-change
  details go together in one line. **"Details I settled"** lists every two-way decision Claude took
  without the user, inside a user-owned area too: a notice, not a discussion.
- Plain words, the same ones the user used; no field names.
- **It was the last topic** → close the stage, open the next one (`blueprint:create-plan` §7) and work on it **before
  you write**: the recap opens the message that ends with that stage's first question or result.
- **The user says it is not what we agreed**, now or some topics later → that topic goes back to
  `convergence`: talk it through again, `save change` on the decision, recap again. The other topics
  stay where they are. Was the stage already closed? Moving its topic opens it again (with the user's word,
  `ok: true`); leave the stage opened after it until the topic is settled.
- Never skip the recap: it is how the user sees what was **written**.

## Additions and revisions (something decided needs to change)

When a later discussion, a build or a delivery needs something from what is already decided:
- **Addition** — new decisions that contradict nothing ("add a queue", "add a field to the request"). Light:
  saved straight away and told in the recap; one that is hard to change still needs the user's clear choice.
- **Revision** — an existing decision changes. A real discussion of that point, with its specialists,
  decided by whoever owns the area. `save change` on the **same id**: the new choice, `because`, `by` (who decides it now), the
  `topic` of today, the words that change with it. Then tell the user, in plain words, what it was and what it is, and what rests on it. A
  **correction** forced by an implementation (the chosen library cannot do what we need) is a revision too.
- If it is unclear which of the two it is, ask as a multiple-choice question.
- If the change is not part of the current plan, propose it as new topics first (re-planning).

## What NOT to do

- Don't skip the context check, and don't open a discussion without dispatching its specialists first
- Don't propose only the option you like: open the range, then recommend
- Don't send the specialists' reports to the user one by one — one combined proposal
- Don't show field names, JSON or a full architecture dump in chat
- Don't write production code, and don't start building after a decision: that is another stage
- Don't slip in a decision that wasn't raised before, nor save a one-way decision as yours
- Don't send a summary before saving, nor a line before the recap (except a clash to settle)
- Don't ask for a yes on the recap, nor whether to go on to the next topic
