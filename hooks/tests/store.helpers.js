/*
 * A small invented project in the JSON format, for the tests of store/: a library that lends books.
 * makeStore() writes it to a throw-away folder; makeOld() writes one in the old Markdown format.
 */
const path = require('path');
const { makeProject, write } = require('./helpers');
const files = require('../../store/files');
const { homeOf, save } = require('../../store/ops');

const AREA = { id: 'loans', name: 'Loans', words: 'How a book is lent and given back.' };
const DECISION = {
  id: 'loan-length', type: 'behaviour', about: 'loans', question: 'How long does a loan last?', title: 'Length of a loan',
  short: 'A loan lasts three weeks.', more: 'After three weeks the reader gets a reminder.', choice: 'Three weeks', why: 'It is what readers are used to.', hard: false, by: 'claude',
};

/** An answer for every question of data/context-questions.json: without them no card is confirmed. */
const ANSWERS = require('../../data/context-questions.json').questions.map((q) => ({ id: q.id, source: 'user', text: q.id === 'goal' ? 'Lend books' : 'As usual' }));

function makeStore() {
  const { dir } = makeProject({ vault: null });
  const home = homeOf(dir);
  save(home, 'context', { project: 'Library', size: 'medium', size_why: 'two parts', difficulty: 'Easy', pace: 'Calm', confirmed: '2026-01-02', answers: ANSWERS });
  save(home, 'stages', {
    project: 'Library', stages: [
      { id: 'rules', name: 'The rules', type: 'discussion', goal: 'The rules of a loan', topics: [{ name: 'Loans', text: 'How long' }, { name: 'Fines' }] },
      { id: 'site', name: 'The site', type: 'implementation', topics: [{ name: 'Pages' }, { name: 'Server' }], parts: ['Pages', 'Server'] },
      { id: 'demo', name: 'Demo for the staff', type: 'delivery' },
      { id: 'prices', name: 'What the hosting costs', type: 'quick_task' },
    ],
  });
  return { dir, home, load: () => files.load(dir) };
}

/** A new decision outside a discussion, the question about the ones already taken answered. */
function saveNew(home, data) {
  try { return save(home, 'decision', data); } catch (e) {
    const [, seen] = /seen: "([0-9a-f]{6})"/.exec(e.message) || [];
    if (!seen) throw e;
    return save(home, 'decision', data, { seen });
  }
}

/** The message of a refusal. */
function refused(work) {
  try { work(); } catch (e) { return e.message; }
  throw new Error('it was not refused');
}

const PLAN = `# Plan — The site

Two pages and a server.

## Pages

### A. The list of books
The reader sees every book.
- Test (node --test a.test.js): the list is complete
- Done when: the list opens on a phone

#### A1. The page
One page with the books.
- [ ] A1.1 The list
  Every book with its title.
- [ ] A1.2 The search

## Server

### B. The books
Where the books come from.
- Test (node --test b.test.js): a book is read
- Done when: the server answers

#### B1. The store
- [ ] B1.1 The table
`;

const TECHNICAL = `# The site — technical plan

**Goal:** a list of books
**Approach:** one page, one server
**Decisions:** \`loan-length\`

## Rules for every Task
- Node 18

## A. The list of books

### A1. The page
**Files:** create \`src/list.js\`
**Uses:** nothing
**Gives:** \`render(books)\`

1. Test \`shows every book\`
2. Write \`render(books)\`
`;

const at = (dir, rel) => path.join(dir, 'blueprint', rel);

function makeOld() {
  const { dir } = makeProject({ vault: null });
  write(at(dir, 'context.md'), '# Context — Library\nConfirmed: 2026-01-02\nSize: medium — two parts\nDifficulty: easy\nPace: calm\n\n## Answers\n- **goal** · user — Lend books\n- **timing** · not needed — no date\n');
  write(at(dir, 'plan.json'), JSON.stringify({
    version: 3, project: 'Library', stages: [
      { id: 'rules', name: 'The rules', type: 'discussion', status: 'done', topics: [{ name: 'Loans', done: true, phase: 'recap', text: 'Three weeks' }] },
      { id: 'site', name: 'The site', type: 'implementation', status: 'in_progress', phase: 'build', how: 'one session', topics: [{ name: 'Pages', done: false }] },
    ],
  }));
  write(at(dir, 'plans/site.md'), PLAN.replace('- [ ] A1.1', '- [x] A1.1').replace('## Pages\n', '').replace('## Server\n', ''));
  write(at(dir, 'plans/site--technical.md'), TECHNICAL);
  write(at(dir, 'decisions/sections/LOANS/LOANS.md'), [
    '---', 'tags: [section]', '---', '', '# LOANS — how a book is lent', '', '## Goal', 'Lend books with little work.', '', '## Decisions', '',
    '### loan-length — How long does a loan last?',
    '- **Title:** Length of a loan', '- **In short:** A loan lasts three weeks.', '- **More:** Then a reminder.',
    '- **Choice:** three weeks', '- **Reversibility:** one-way', '- **Decided by:** user (2026-01-03)', '- **Rejected:** two weeks — too short for a long book; a month — books come back late',
    '- **Why:** it is what readers know', '- **Stage:** rules', '- **Topic:** Loans', '- **Changed:** site (2026-01-09) — before: two weeks', '',
    '**Accepted risk:** some books come back late.', '',
  ].join('\n'));
  write(at(dir, 'decisions/contracts/BOOKS-API.md'), [
    '# BOOKS-API — the books the page reads', '', '| Field | Meaning |', '|---|---|', '| title | the name of the book |', '', '## Decisions', '',
    '### api-shape — What does the page get?', '- **Choice:** a list of titles', '- **Reversibility:** two-way', '- **Decided by:** claude', '- **Why:** the page shows nothing else', '- **Stage:** site', '',
  ].join('\n'));
  write(at(dir, 'costs.md'), '# What it costs\n\nTen euro a month.\n');
  return { dir };
}

module.exports = { ANSWERS, makeStore, makeOld, refused, at, AREA, DECISION, PLAN, TECHNICAL, saveNew };
