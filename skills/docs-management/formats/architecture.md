# Elements, contracts and paths (docs-management §3)

What a project is made of, drawn as a map the user can read: boxes (elements) in groups, arrows
(contracts) between them, stories (paths) that cross it. Fields: `read fields element`, `contract`,
`path`.

## Elements

An element is something you could point at: a part we build, a service of others, a place where data
stays, a person who takes part.

- **Few and real**: 5–15 for a project. Split one when its pieces live in different places, or when
  something else talks to one piece only. No «utilities», no layers, no element per folder.
- `words` says what it does, in one sentence, with no technology; `made_with` is the technology.
  Not chosen yet → `to_choose: true`: the map shows it as open.
- **`where`: its files** (folders or patterns). Always, for what we build: when they change, a hook
  reminds you of the decisions about it. A file two elements share goes in both.
- `state`: `planned` → `building` → `built`, when it is true.
- A system of others also has `unknowns` («the refund errors: we don't have them») and `ask`, who
  can answer.
- `group`: people read the map by it («The app», «Data», «Outside»). 2–6 groups, saved before their
  elements.
- An area lists the `elements` that make it real: it ties what the product does to what it is made of.

## Contracts

A contract is **one arrow**: who sends, who receives, what travels. Two ways of talking are two
contracts (the request and its answer may be one, when they are always together).

- `title` in plain words: «What the calendar asks», not «GET /slots».
- Each `message`: `when`, `channel` (HTTP, a file, an event), `format`, and the `fields`, each with a
  **believable example** and a few words. The example is what people read: `"2026-05-04T18:30"`,
  never `"string"`.
- `if_lost`: what happens when it does not arrive. Always for something that crosses a network.
- **A part is built on its contracts**: they are written, with their fields, before the parts start.
  A contract changes only by a decision, never as a side effect of building.

## Paths

A path is a story told step by step: «A member books a class». Write one for each thing the project
exists for, and for what must not go wrong (a payment refused); 2–6 for a project.

- The steps are messages of the contracts, `check` (someone verifies: `if_fails` says what happens),
  `repeat` (steps done more than once), and one `end`.
- A step that has no contract means a contract is missing: write it first.

## Example

```json
{ "kind": "contract", "data": {
  "id": "book-class", "title": "Booking a place", "from": "app", "to": "server",
  "words": "The member asks for a place in a class; the server says yes or no.",
  "messages": [
    { "name": "The request", "when": "at every press of «Book»", "channel": "HTTP POST", "format": "JSON",
      "fields": [
        { "name": "class", "example": "yoga-2026-05-04-1830", "words": "which class" },
        { "name": "member", "example": 4821, "words": "who books" } ],
      "if_lost": "The app says so and keeps the button active: nothing is booked." },
    { "name": "The answer", "when": "right after, within a second", "channel": "HTTP 200", "format": "JSON",
      "fields": [ { "name": "result", "example": "full", "words": "booked, full or closed" } ] } ] } }
```
