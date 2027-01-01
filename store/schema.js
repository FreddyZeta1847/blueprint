/*
 * The definition of Blueprint's data: every JSON file of `blueprint/`, field by field. This file is
 * the one place that says which fields exist, which are needed and what goes in them. The store
 * checks every write against it, `read fields <kind>` shows it to Claude, the converter and the
 * pages build on its names. In which file each piece goes: store/layout.js.
 *
 * A field is { type, words, ... }:
 *   line / text   one line / free text (Markdown is allowed in a text)
 *   bool, date (YYYY-MM-DD), time (ISO, with the hour), id (lowercase-with-dashes)
 *   enum          one of `values`
 *   ref           the id of something else: `to` is stage | decision | element | area | group | contract | about
 *   list          many of `of`
 *   record        an object with `fields`; many() is a list of records, `key` is what tells two apart
 * need: a new item without it is refused · max: characters · auto: written by the tool, refused from
 * outside · only: the stage types that have the field.
 *
 * Adding a field: write it here. Old files stay valid because no field is ever required on reading,
 * only when something new is written. Never rename or reuse a field: add another one.
 */

const F = (type) => (words, more = {}) => ({ type, words, ...more });
const line = F('line');
const text = F('text');
const bool = F('bool');
const date = F('date');
const time = F('time');
const id = F('id');
const one = (values, words, more = {}) => ({ type: 'enum', values, words, ...more });
const ref = (to, words, more = {}) => ({ type: 'ref', to, words, ...more });
const list = (of, words, more = {}) => ({ type: 'list', of, words, ...more });
const many = (fields, words, more = {}) => ({ type: 'list', of: { type: 'record', fields }, words, ...more });

const need = { need: true };
const auto = { auto: true };

const STAGE_TYPES = ['discussion', 'implementation', 'delivery', 'quick_task'];
const STATUSES = ['todo', 'in_progress', 'done', 'postponed'];
/** What a decision is about. behaviour: what the thing does and how it must be (requirements, design,
 * experience, budget, way of working). architecture: what it is made of. contract: how two elements talk. */
const KINDS = ['behaviour', 'architecture', 'contract'];
const DECIDERS = ['user', 'claude', 'rule', 'discovery', 'inherited'];

// ---------------------------------------------------------------- shapes used in more than one file

const NOTES = many({
  title: line('a few words'),
  text: text('the note, in plain words', need),
  by: line('who wrote it'),
  date: date('when'),
  stage: ref('stage', 'the stage it comes from'),
}, 'facts worth keeping that are not decisions: a limit found, a risk accepted, a doubt answered, something still to verify', { key: 'text' });

const LINKS = many({
  label: line('what it is', need),
  to: line('address, or path in the project', need),
}, 'where to read more: documentation, a source, a file', { key: 'to' });

const CHECKS = many({
  what: line('what was checked, as the person who uses it would say it', need),
  how: text('what it was tried on, and what happened'),
  outcome: one(['ok', 'failed', 'not_tried'], 'how it went', need),
  at: time('when', auto),
}, 'what was tried, one by one, with how it went', { key: 'what' });

// ---------------------------------------------------------------- project/context.json

const context = {
  project: line('the name of the project', need),
  confirmed: date('the day the user said yes to the card; missing while it is a draft'),
  size: one(['small', 'medium', 'project'], 'how big the work is'),
  size_why: line('why that size, in one line'),
  difficulty: text('what makes it hard, in plain words'),
  pace: text('how calm or rushed, and what follows from it'),
  answers: many({
    id: id('the id of the question in data/context-questions.json, or a new one', need),
    title: line('for a point of your own: what it is about, as people read it'),
    source: one(['user', 'deduced', 'not_needed', 'open'], 'who gave the answer; `open` while it is unknown', need),
    text: text('the answer', need),
  }, 'one answer for each thing that must be known', { key: 'id' }),
  notes: NOTES,
};

// ---------------------------------------------------------------- plan.json: the short list

const SHORT = {
  id: id('never changes', need),
  name: line('the name people read', need),
  type: one(STAGE_TYPES, 'which loop it follows', need),
  status: one(STATUSES, 'where it is', need),
  phase: line('the phase it is in, for the types with one phase per stage; discussions keep it on each topic', auto),
  deadline: date('when it must be finished'),
};

const plan = {
  version: { type: 'version', words: 'the format of this folder: 4', auto: true },
  project: line('the name of the project', need),
  stages: many(SHORT, 'the stages, in order: only what is needed to list them. Everything else is in the folder of each', { key: 'id' }),
};

// ---------------------------------------------------------------- stages/<number>-<name>/stage.json

const PHASE_LOG = many({ id: line('the phase', need), at: time('when it started', need) }, 'when each phase started', auto);

const QUESTIONS = many({
  id: id('the id the decision will have', need),
  question: line('the question, in full', need),
  options: many({
    name: line('the option in a few words', need),
    words: text('what it means in practice'),
    pros: text('what is good about it'),
    cons: text('what it costs'),
  }, 'the options really on the table, the recommended one first', { key: 'name' }),
  recommended: line('the name of the option Claude recommends'),
  why: text('why it beats the others'),
  risks: text('what can go wrong with it'),
  chosen: line('the name of the option chosen; missing while the user has not answered'),
}, 'the questions of this topic while they are discussed. A decision, once written, lives in the project folder', { key: 'id' });

const notDiscussion = { only: ['implementation', 'delivery', 'quick_task'] };
const building = { only: ['implementation'] };
const publishing = { only: ['implementation', 'quick_task'] };
const delivering = { only: ['delivery'] };

const stage = {
  goal: text('what the stage must leave behind, so that anyone can check it'),
  outcome: text('how it ended, in one or two sentences, for someone who did not follow the work'),
  how: text('how it is carried out: sessions, tools, limits agreed with the user'),
  opened: time('when it was opened', auto),
  closed: time('when it was closed', auto),
  phases: PHASE_LOG,
  skipped: many({ id: line('the phase', need), reason: line('why', need) }, 'optional phases left out', { key: 'id' }),
  topics: many({
    name: line('one line, never a phase; unique in the stage, never changed', need),
    title: line('a shorter name, when the first is long or technical', { max: 40 }),
    text: line('one sentence: what it is about; once done, how it ended', { max: 160 }),
    done: bool('finished', auto),
    phase: line('where it is, only in a discussion', auto),
    phases: PHASE_LOG,
    postponed: line('why it was left for later'),
    questions: { ...QUESTIONS, only: ['discussion'] },
  }, 'what the stage is about', { key: 'name' }),
  parts: list(line('the name of a topic'), 'the topics that can be built at the same time, each by its own session', building),
  branch: line('the git branch of the work', publishing),
  // --- how to try it, and what changes
  start: list(text('one action'), 'how to start the thing, step by step, as given to the user: only steps really run', notDiscussion),
  tries: list(text('one thing to try, and what should happen'), 'what the user should try before saying yes', notDiscussion),
  changes: many({ title: line('a few words', need), text: text('one or two sentences') }, 'what is different now for the person who uses it', { ...notDiscussion, key: 'title' }),
  checks: { ...CHECKS, only: notDiscussion.only },
  files: many({
    name: line('what it is', need),
    at: line('path in the project, or address', need),
    words: text('what to look at in it'),
  }, 'what was made or used: mockups, videos, documents', { key: 'name' }),
  pull_request: line('address of the pull request', publishing),
  release: { type: 'record', fields: { version: line('for example 3.12.0'), at: line('address of the release'), date: date('when') }, words: 'the version it was published as', ...publishing },
  // --- a delivery
  audience: line('who it is for', delivering),
  format: line('in what form: video, page, slides', delivering),
  length: line('how long it is, or how much', delivering),
  message: text('the one thing that must stay in their mind', delivering),
  limits: text('what it must not do or say, and other limits', delivering),
  place: line('where and how it reaches them', delivering),
  pieces: many({
    name: line('a piece of the thing to show', need),
    words: text('what it holds'),
    state: one(['todo', 'doing', 'done'], 'where it is', need),
    file: line('path or address, once it exists'),
  }, 'what is being prepared, piece by piece', { ...delivering, key: 'name' }),
  plan_b: text('what to do if something fails on the day', delivering),
  comments: many({
    text: text('the comment, as it was said', need),
    by: line('who said it'),
    date: date('when'),
    then: one(['done', 'stage', 'decision', 'note', 'dropped'], 'where it went: done at once, a new stage, a decision, kept as a note, left out'),
    where: line('the id of that stage or decision'),
    answer: text('what was done about it, or why not'),
  }, 'what they said, and where each comment went', { ...delivering, key: 'text' }),
  removed: { type: 'record', auto: true, words: 'it was taken out of the plan; this file keeps what it held', fields: { name: line('its name'), type: one(STAGE_TYPES, 'its type'), date: date('when'), why: text('why') } },
  notes: NOTES,
};

/** What to write when a stage enters a phase, by type: the tool says it at every move. */
const FILL = {
  discussion: {
    convergence: ['topics.questions: the questions, with their options, the one you recommend, then the one the user chose'],
  },
  implementation: {
    clarify: ['goal', 'how'],
    plan: ['the plan: `save plan`, first the letters'],
    build: ['branch', 'each sub-task as it is finished: `tick`'],
    review: ['the findings: `save review`'],
    first_use: ['start', 'checks: one for each «done when» line of the plan, with how it went'],
    integrate: ['start', 'tries', 'changes', 'pull_request'],
  },
  delivery: {
    clarify: ['goal', 'audience', 'format', 'length', 'message', 'limits'],
    prepare: ['pieces: each with its state'],
    rehearse: ['checks', 'plan_b'],
    deliver: ['files', 'place', 'tries'],
    feedback: ['comments: each with where it went'],
  },
  quick_task: {
    clarify: ['goal', 'how'],
    check: ['checks: what you verified, and how it went'],
    report: ['outcome', 'changes'],
  },
  close: ['topics.text: how each one ended'],
};

// ---------------------------------------------------------------- the build plan: plan.json and technical-plan.json of a stage

const buildPlan = {
  words: text('the whole stage in one or two plain sentences, for the user'),
  goal: text('one sentence: what this stage builds'),
  approach: text('two or three sentences: how, and with what'),
  tools: text('languages, libraries, commands that check the work'),
  sources: text('what the plan starts from: a mockup, a message, a document'),
  decisions: list(ref('decision', 'a decision'), 'the decisions it relies on'),
  rules: list(text('one rule, with the exact values'), 'what holds for every task'),
  watch: list(text('one input or failure, and what a person would expect'), 'what would most likely go wrong that nobody asked about'),
  letters: many({
    id: { type: 'letter', words: 'A, B, C… unique in the plan', need: true },
    title: line('a short title, never a status', need),
    words: text('one or two plain sentences: what the user gets'),
    session: line('the part that builds it, named as in the stage; missing: the main session'),
    correction: bool('added later, to fix something'),
    tests: many({
      run: line('the command, or the test file, that runs only this letter\'s tests; no other letter has the same'),
      covers: text('what they prove, in plain words'),
    }, 'how it is tested'),
    no_tests: text('why it has no test of its own and is checked by looking; only with no `tests`'),
    done_when: list(text('one thing to check by using the work'), 'when it is finished'),
    tasks: many({
      id: { type: 'task', words: 'A1, A2… after its letter', need: true },
      title: line('a short title', need),
      words: text('one or two plain sentences'),
      steps: many({
        id: { type: 'step', words: 'A1.1, A1.2… after its task' },
        title: line('a result you can stop after', need),
        words: text('one plain sentence'),
        done: bool('finished', auto),
        at: time('when it was finished', auto),
      }, 'the sub-tasks: two to four results', { key: 'id' }),
      files: text('files to create, change and test'),
      uses: text('what it takes from other tasks or contracts, with exact names'),
      gives: text('what other tasks rely on: names, parameters, types'),
      work: list(text('one action with a result you can check; code goes in a fenced block'), 'the technical steps'),
      more: text('anything else a developer needs for this task'),
    }, 'the tasks, each small enough to be accepted or refused alone', { key: 'id' }),
    more: text('anything else that holds for the whole letter'),
    commit: line('the last git commit there was when its last sub-task was ticked', auto),
  }, 'the work, letter by letter', { key: 'id' }),
  test_all: line('the command that runs every test together; its counts are the total, of no letter'),
  notes: NOTES,
};

/** What of the plan is for who writes the code: it goes in technical-plan.json, the rest in plan.json. */
const TECHNICAL = { plan: ['goal', 'approach', 'tools', 'sources', 'decisions', 'rules', 'watch'], letter: ['more'], task: ['files', 'uses', 'gives', 'work', 'more'] };

const pick = (fields, names) => Object.fromEntries(names.map((n) => [n, fields[n]]));
const without = (fields, names) => Object.fromEntries(Object.entries(fields).filter(([n]) => !names.includes(n)));
const inside = (spec, fields) => ({ ...spec, of: { type: 'record', fields } });
const OF = ref('stage', 'the stage it belongs to', auto);

/** The two halves of a plan, each with the same letters and tasks. */
function halvesOf(whole) {
  const letters = whole.letters;
  const tasks = letters.of.fields.tasks;
  const half = (cut) => inside(letters, { ...cut(letters.of.fields, TECHNICAL.letter), tasks: inside(tasks, cut(tasks.of.fields, TECHNICAL.task)) });
  const technical = (fields, names) => ({ ...pick(fields, ['id', 'title']), ...pick(fields, names) });
  return {
    plain: { stage: OF, ...without(whole, TECHNICAL.plan), letters: half(without) },
    technical: { stage: OF, ...pick(whole, TECHNICAL.plan), letters: half(technical) },
  };
}

// ---------------------------------------------------------------- decisions, in the project's files by type

const area = {
  id: id('never changes', need),
  name: line('the name people read', need),
  words: text('what it covers, in one sentence'),
  elements: list(ref('element', 'an element'), 'the elements that make it real; none: nobody does it yet'),
  notes: NOTES,
};

const decision = {
  id: id('the question it answers, in a few words; never changes', need),
  type: one(KINDS, 'behaviour: what it does and how it must be · architecture: what it is made of · contract: how two elements talk', need),
  about: ref('about', 'behaviour: an area · architecture: an element · contract: a contract', need),
  question: line('the question, in full', need),
  title: line('the subject, never the answer («Database», not «Database SQL»): it stays right when the choice changes. The only name the user sees', { need: true, max: 40 }),
  short: line('what was decided, in one sentence that says the thing itself: of a choice in many parts, how many and what they are («six trials, from the phone to a payment that fails», never «we use more trials»)', { need: true, max: 140 }),
  more: text('two or three sentences: how it works in practice, what it costs', need),
  important: bool('it changes what the user sees or does, or other decisions rest on it. At most three per stage'),
  choice: text('what was chosen, exactly and whole. The page shows it under the short sentence: many parts are a list, one per line («- …»), each clear to the user too', need),
  why: text('how it works and why, for whoever works on it later', need),
  rejected: many({ what: line('the option', need), why: text('why not') }, 'what was really weighed and left out; needed when it is hard to change', { key: 'what' }),
  hard: bool('hard or expensive to change later. Then the user decides it, never Claude', need),
  change_cost: text('what changing it later would mean, or why it is easy'),
  by: one(DECIDERS, 'who decided', need),
  date: date('when what holds now was chosen; today if you leave it out'),
  stage: ref('stage', 'the stage where it was born; the one in progress if you leave it out'),
  topic: line('the topic it belongs to, in a few plain words'),
  changes: many({
    stage: ref('stage', 'where it changed'),
    topic: line('the topic of that stage'),
    date: date('when'),
    by: one(DECIDERS, 'who changed it'),
    before: text('the choice before this change', need),
    before_by: one(DECIDERS, 'who had chosen it'),
    before_date: date('when it had been chosen'),
    before_why: text('why it had been chosen'),
    before_words: text('how it was told in plain words'),
    before_rejected: many({ what: line('the option', need), why: text('why not') }, 'what had been left out then'),
    before_hard: bool('it was hard to change then'),
    why: text('why it changed'),
  }, 'every time the choice changed, oldest first', auto),
  depends_on: list(ref('decision', 'a decision'), 'decisions it rests on'),
  affects: list(ref('about', 'an area, an element or a contract'), 'what else it touches'),
  facts: text('numbers and properties useful later'),
  links: LINKS,
  notes: NOTES,
  retired: { type: 'record', auto: true, words: 'it no longer holds, and nothing took its place', fields: { stage: ref('stage', 'where'), date: date('when'), why: text('why') } },
};

/** A decision as the stage left it: a copy the tool makes, so that a stage's folder tells the whole stage. */
const decisionCopy = {
  id: decision.id,
  event: one(['new', 'changed', 'retired'], 'what this stage did: took it · changed one that was there · said it no longer holds'),
  ...without(decision, ['id', 'type', 'stage', 'changes', 'retired']),
  before: text('what held before this stage'),
  before_stage: ref('stage', 'where that had been decided'),
  because: text('why it changed'),
  words: text('how it was told in plain words then'),
  changed_later_in: ref('stage', 'the stage that changed it after this one: here is how it was'),
  retired: decision.retired,
};

const decisions = {
  areas: many(area, 'the subjects of the behaviour decisions', { key: 'id' }),
  dismissed: many({ id: line('the finding'), title: line('in words'), about: list(line('id'), 'what it is about'), date: date('when'), reason: text('why it is no problem') }, 'findings of the checks that the user said are no problem'),
};

// ---------------------------------------------------------------- project/architecture.json

const element = {
  id: id('never changes', need),
  name: line('the name people read', need),
  group: ref('group', 'the group it is drawn in', need),
  kind: one(['ours', 'outside', 'store', 'person'], 'something we build · a service or tool of others · a place where data stays · somebody', need),
  words: text('what it does, in one sentence', need),
  made_with: line('the technology or the product chosen'),
  to_choose: bool('the product or technology is still to be chosen'),
  where: list(line('a path'), 'its files in the project'),
  tests: line('the command or the files that test it'),
  state: one(['planned', 'building', 'built'], 'whether it exists yet'),
  unknowns: list(text('one thing'), 'what we do not know about it'),
  ask: line('who can answer'),
  links: LINKS,
  notes: NOTES,
};

const architecture = {
  goal: text('what the whole thing is for'),
  defaults: list(text('one rule'), 'what holds everywhere unless a decision says otherwise'),
  groups: many({ id: id('never changes', need), name: line('the name people read', need), words: text('what it holds') }, 'how the elements are gathered on the map', { key: 'id' }),
  elements: many(element, 'what it is made of', { key: 'id' }),
  baseline: { type: 'record', words: 'the code that was there before Blueprint', fields: { branch: line('the branch'), commit: line('the commit'), date: date('when') } },
  notes: NOTES,
};

// ---------------------------------------------------------------- project/contracts.json

const message = {
  name: line('what travels, in a few words', need),
  when: line('when, or how often'),
  channel: line('how it gets there: a file, HTTP, an event'),
  format: line('its real shape: JSON, a WAV file, text'),
  shape: text('the shape, when the fields are not enough: a schema, a path, where it is written down'),
  fields: many({
    name: line('the field', need),
    example: { type: 'any', words: 'a believable value' },
    words: line('what it is, in a few words'),
  }, 'what is inside, one by one', { key: 'name' }),
  if_lost: text('what happens if it does not arrive'),
};

const contract = {
  id: id('never changes', need),
  title: line('what the two tell each other, in a few words', need),
  from: ref('element', 'who sends', need),
  to: ref('element', 'who receives', need),
  words: text('what it is for, in one sentence'),
  messages: many(message, 'what travels on it', { key: 'name' }),
  links: LINKS,
  notes: NOTES,
};

const step = {
  kind: one(['message', 'check', 'repeat', 'end'], 'something that travels · a check that can stop it · steps done more than once · how it ends', need),
  contract: ref('contract', 'the contract the message travels on'),
  message: line('the name of the message in that contract'),
  at: ref('element', 'who does the check, or where it ends'),
  words: line('what happens, in one line'),
  if_fails: text('what happens when the check does not pass'),
  times: line('how many times, or for each what'),
};
step.steps = many(step, 'the steps that are repeated');

const contracts = {
  contracts: many(contract, 'who talks to whom, one for each pair and direction', { key: 'id' }),
  paths: many({
    id: id('never changes', need),
    name: line('the story, in a few words', need),
    words: text('when it happens and why it matters'),
    columns: list(ref('element', 'an element'), 'who takes part, left to right'),
    steps: many(step, 'the steps in order; the last one is an `end`'),
  }, 'stories that cross more than one contract', { key: 'id' }),
};

// ---------------------------------------------------------------- the other files

const document = {
  title: line('its name', need),
  words: text('what is in it, in one or two sentences', need),
  date: date('when it was written'),
  stage: ref('stage', 'the stage it comes from'),
  sections: many({ title: line('a heading'), text: text('Markdown: paragraphs, tables, code') }, 'the text, one section at a time'),
};

const review = {
  v: { type: 'any', words: '1', auto: true },
  round: { type: 'any', words: 'which round this is; three at most for the same work', auto: true },
  foundAt: time('when', auto),
  commit: line('the git commit that was reviewed', auto),
  tools: list(line('a tool'), 'every tool that ran', need),
  findings: many({
    id: line('f1, f2…', need),
    tool: line('who found it', need),
    severity: one(['high', 'medium', 'low'], 'how bad it is', need),
    text: text('one line, plain words: what goes wrong and when', need),
    status: one(['open', 'sent', 'fixed'], 'waits for the user · being fixed · done', need),
    letter: line('the letter of the plan it belongs to; needed when the stage has a plan'),
    fix: text('how it was fixed'),
  }, 'the problems of this round', { key: 'id' }),
  history: { type: 'any', words: 'the rounds before, whole', auto: true },
};

const notes = {
  notes: many({ stage: ref('stage', 'the stage', need), text: text('the note', need), read: bool('already told to the user'), at: time('when') }, 'what the user wrote for a stage, from the panel or by hand'),
};

/** The counts of the tests, written by the panel when Claude runs them, or by `save tests`. */
const tests = {
  v: { type: 'any', words: '1', auto: true },
  groups: { type: 'any', words: 'by letter of the plan («A»), and «all» for the command that runs everything: {passed, total, failed: [names], source: seen or told, at; runs: the same of each command, when a letter has more than one}' },
};

/** The counts of one letter, as Claude gives them when nobody could read them from the output. */
const testCounts = {
  stage: ref('stage', 'the stage in progress when left out'),
  letter: line('the letter of the plan they are of, or «all» for the command that runs everything', need),
  passed: { ...F('count')('how many passed'), ...need },
  total: { ...F('count')('how many ran'), ...need },
  failed: list(line('its name'), 'the ones that fail'),
};

/** One line of decisions-history.jsonl, written by the tool at every change of a decision. */
const history = {
  at: time('when', need), what: one(['added', 'changed', 'reworded', 'edited', 'restored', 'removed', 'retired', 'refused'], 'what happened', need), id: line('the decision, or the thing of that kind', need),
  kind: one(['area', 'element', 'contract', 'context'], 'what was rewritten by hand, when it is no decision'), hand: bool('the user did it by hand, on the page or in the panel'), was: { type: 'any', words: 'what each field that changed said before: what puts it back' },
  choice: text('the choice after it, or the words'), before: text('the choice before it, or the words'), why: text('why'), by: line('who decided'), who: line('who was at the computer'),
  hard: bool('hard to change'), about: line('where it belonged'), stage: line('the stage'), session: line('the session'), status: line('confirmed or not, in the old format'),
};

const TYPED = many(decision, 'the decisions of this type, as they hold today, with every change they had', { key: 'id' });
const copies = { stage: OF, copy_of: line('the file where these decisions live, for the whole project', auto), decisions: many(decisionCopy, 'what this stage decided or changed, as it left it', { key: 'id' }) };
const analysis = { stage: OF, documents: many({ id: id('never changes', need), ...document }, 'long texts, one by one', { key: 'id' }) };
const halves = halvesOf(buildPlan);

/** Every file of the folder, by path; what each is for, in plain words, is in data/files.json. */
const FILES = {
  'plan.json': plan,
  'project/context.json': context,
  'project/behaviour.json': { ...decisions, decisions: TYPED },
  'project/architecture.json': { ...architecture, decisions: TYPED },
  'project/contracts.json': { ...contracts, decisions: TYPED },
  'project/notes.json': notes,
  'project/analysis.json': without(analysis, ['stage']),
  'stages/*/stage.json': { ...SHORT, ...stage },
  'stages/*/behaviour.json': copies,
  'stages/*/architecture.json': copies,
  'stages/*/contracts.json': copies,
  'stages/*/plan.json': halves.plain,
  'stages/*/technical-plan.json': halves.technical,
  'stages/*/tests.json': { stage: OF, ...tests },
  'stages/*/review.json': { stage: OF, ...review },
  'stages/*/analysis.json': analysis,
};

/** What Claude can save by name, for `read fields <kind>`. */
const KIND = {
  context, stage, plan: buildPlan, letter: buildPlan.letters.of.fields, task: buildPlan.letters.of.fields.tasks.of.fields,
  decision, area, element, group: architecture.groups.of.fields, architecture, contract, message, path: contracts.paths.of.fields, step,
  document, review, tests: testCounts, question: QUESTIONS.of.fields, stages: SHORT,
};

module.exports = { FILES, KIND, FILL, KINDS, STATUSES, TECHNICAL, HISTORY: history };
