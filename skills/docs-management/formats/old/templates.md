# Old format: the decisions folder's file templates (before Blueprint 4)

Only for a project still in Markdown whose user does not want to convert it (docs-management §7).

## 11. File templates

### `_architecture.md`
````markdown
---
tags: [index]
---

# Architecture

## Goal and focus
What the project is for, in a few sentences.

## Global defaults
Defaults every section inherits (e.g. resilience, security, scale targets).

## Components and how they communicate
```mermaid
flowchart LR
  WEB[Web frontend] -->|REST| API[Backend API]
  API --> DB[(PostgreSQL)]
```

## Dependency graph
```mermaid
graph TD
  CLOUD --> DB
  DB --> BOOKINGS-API
  BOOKINGS-API --> SIGNUP
```

## Foundation areas
| Area | Covers | Status |
|---|---|---|
| [[DB]] | engine, hosting, backups, migrations | locked |

## Contracts
| Contract | Exposed by | Used by |
|---|---|---|
| [[BOOKINGS-API]] | backend | SIGNUP, ADMIN |

## Baseline
(Discovery only) `main` at `<sha>` on `<date>`.

## Unconfirmed decisions
Areas still holding `discovery` / `inherited` blocks: [[...]]
````

### `_sections.md`
```markdown
---
tags: [index]
---

# Sections

| Section | Depends on | Contracts used | Contracts exposed | Acceptance tests | Status |
|---|---|---|---|---|---|
| [[SIGNUP]] | DB, AUTH | BOOKINGS-API | — | `tests/acceptance/signup/` | pending |
```

### `foundations/AREA/AREA.md`
```markdown
---
tags: [foundation]
---

# DB

## What it covers
Engine, hosting, backups, migrations.

## Decisions
### db-engine — Which database engine does the system use?
- **Choice:** ...

## Added for <stage>
### orders-table — ...

## Links
- [[DB--details]] · [[_architecture]] · [[SIGNUP]]
```

### `*--details.md`
```markdown
---
tags: [details]
---

# DB — details decided by Claude

Two-way decisions Claude made on its own. Any of them can be promoted to a user decision.

### db-connection-pool — How large is the connection pool?
- **Title:** Ten connections at a time
- **In short:** Up to ten requests can use the database at the same moment.
- **More:** The others wait a moment. The number is a setting: it can grow with the visitors.
- **Choice:** 10
- **Reversibility:** two-way
- **Decided by:** claude (2026-11-04)
- **Why:** default for the expected load
- **Stage:** foundations
- **Topic:** Database
```

### `contracts/NAME.md`
```markdown
---
tags: [contract]
---

# BOOKINGS-API

## Exposed by / used by
Backend → SIGNUP, ADMIN.

## Shape
Endpoints, types or events, as a table or a short schema.

## Decisions
### api-style — Which API style do the frontend and backend use?
- ...
```
A contract changes only through a discussion (a revision), never as a side effect of building.

### `sections/SECTION/SECTION.md`
```markdown
---
tags: [section]
---

# SIGNUP

## What the user gets
## Uses
Foundations and contracts it relies on: [[DB]], [[BOOKINGS-API]].
## Adds to the foundations
What it needs that a foundation area now holds (written there too, under `## Added for <stage>`).
## Acceptance tests
## Decisions
```

### `foundations/INTEGRATIONS/SYSTEM.md`
```markdown
---
tags: [foundation, needs-review]
---

# STRIPE

## What it is and who uses it
## Where its code and docs live
Repos, paths, classes, links.
## Calls we use
Endpoint or method, parameters, data shapes — as found.
## Known unknowns
Written explicitly: "error codes of refunds: we don't have them".
## Examples to copy
## Open questions for its owner
Who to ask, and what.
## Decisions
```

### `_index.md`
```markdown
---
tags: [index]
---

# Decisions Index

## Top
- [[_architecture]] · [[_sections]] · [[_current-task]]
- `_audit.md` — decision changelog
## Foundations
- [[DB]] · [[DB--details]]
## Contracts
- [[BOOKINGS-API]]
## Sections
- [[SIGNUP]]
```
A map and nothing else: no descriptions, no status prose. Update it on every file add or remove.

### `_current-task.md`
```markdown
---
tags: [index]
---

# Current Task

## Now discussing — <AREA or SECTION> (<date>)

### <the decision just reached>
- **Chosen:** ...
- **Why:** ...
- **Pros:** ...
- **Cons:** ...
- **Risks:** ... or "none identified"
```
Working notes, not decision blocks: they use `Chosen`, not `Choice`, and the hook does not parse
them.

### `_doc-rules.md`
Plain Markdown, frontmatter `tags: [index]`, one rule per bullet ("every external API gets a table
of its error codes", "write the decisions in Italian"). Written by the user, or by you when the user
says "from now on, always …" about the docs. Read before every write to the decisions folder. Never turned into
decisions.

### `Vocabulary/` — exact shapes
Read by hook code: a wrong shape fails silently.
```json
// Vocabulary/registry.json
{ "entries": [ { "id": "db-engine", "question": "which database engine does the system use?" } ] }
```
```json
// Vocabulary/dismissed.json
{ "entries": [ { "id": "d-001", "title": "<the finding, verbatim>", "features": ["DB", "SIGNUP"],
                 "date": "2026-11-04", "reason": "<why it is not real>" } ] }
```
```json
// Vocabulary/ignored-values.json — the starter seed, verbatim
{ "values": ["none", "n/a", "not-applicable", "default", "standard", "disabled", "tbd"] }
```
Empty lists use `{ "entries": [] }`, never a bare `[]`.
