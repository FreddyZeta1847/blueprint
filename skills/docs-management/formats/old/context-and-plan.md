# Old format: the card and the plan (before Blueprint 4)

Only for a project still in Markdown whose user does not want to convert it (docs-management §7).

## `blueprint/context.md`

```markdown
# Context — <project>
Size: <small | medium | project> — <one line why>
Difficulty: <plain words>
Pace: <plain words>

## Answers
- **goal** · user — <answer>
- **kind** · deduced — <answer>
- **approver** · not needed — <reason>
- **account-access** · user — <an extra point the work needed>
- **timing** · open — <what is still unknown>   ← only while it is a draft
```

- One line per `id` of the questions file, each id exactly once, in the file's order; then any
  extra point you asked about, with a kebab-case id of your choice.
- Source is `user`, `deduced` or `not needed` (`utente`, `dedotta`, `non serve` in Italian); in the
  draft, a point not known yet is `open` (`aperto`). The hooks read the `open` points to bring you
  back here. In the draft the three conclusion lines may say "to be drawn".
- **Before asking for the yes, no point is `open`** and the conclusions are drawn.
- Keep the headings, ids, size values and source values as above; write everything else in the
  user's language.
- Project name: the repo folder, or the manifest's `name`.
- The user's yes adds the line `Confirmed: <YYYY-MM-DD>` right under the title; before it the card is a draft.
- Decisions of a one-off with no decisions folder go in plain words under `## Decisions`, after the answers.

## `blueprint/plan.json`, version 3

```json
{
  "version": 3,
  "project": "Gym bookings",
  "context": "blueprint/context.md",
  "stages": [
    {
      "id": "foundations",
      "name": "Foundations",
      "type": "discussion",
      "status": "todo",
      "topics": [
        { "name": "Stack and hosting", "text": "What the site is made with, and who keeps it online.", "done": false },
        { "name": "API contract between frontend and backend", "title": "How the parts talk", "text": "What the pages ask the server, and what it answers.", "done": false }
      ]
    },
    {
      "id": "frontend-demo",
      "name": "Frontend demo",
      "type": "implementation",
      "status": "todo",
      "deadline": "2026-11-13",
      "independent_parts": ["Calendar", "Booking and cancellation"],
      "topics": [
        { "name": "Calendar", "done": false },
        { "name": "Booking and cancellation", "done": false }
      ]
    },
    {
      "id": "publish-demo",
      "name": "Publish the demo",
      "type": "implementation",
      "status": "todo"
    }
  ]
}
```

- `id`: lowercase kebab-case (`frontend-demo`), unique, never changed later. `name` and topic
  names in the user's language; topic names are unique inside a stage (they identify the topic).
- `type`: a key of `loops.json`. `status`: `todo` · `in_progress` · `done` · `postponed`.
- `deadline` optional (`YYYY-MM-DD`). `independent_parts` only where practice 1 applies.
- A stage not open yet has no `phase`, no `how`, no `skipped`: those are set when it opens (§7).
- `topics` (see "Topics" in §3): required, at least one, in discussion stages;
  optional in implementation, delivery and quick task stages (the parts to do, when there are
  several). Each topic is `{ "name", "text", "done" }`, with `title` when needed; `phase` and `postponed` are added while the stage
  runs (§7).
- Only the main session writes this file, with `Write` or `Edit` — never with the shell
  (`cat >`, `printf >`, heredocs): the hooks check only Write and Edit. The same holds for every
  file in `blueprint/`.

**The plan-guard hook checks every write.** If it refuses, read its reason, fix the file and
write again. Never work around it. If it asks for confirmation (a `done` stage being changed),
that change needs the user's explicit request.

Unless the card keeps the decisions in the card alone, create `blueprint/decisions/` now, if it does
not exist yet, with the scaffold in `blueprint:docs-management` §3.

While a stage runs, the same file keeps where it is: `status`, `phase` (on the stage; on each topic only in a
discussion), `skipped` (`{ "id": "<phase>", "reason": "…" }`), `how`, a topic's `postponed`. Every move of a
phase is a write of this file.
