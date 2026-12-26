/*
 * The plan of a building stage as text, both ways. Claude writes a plan as text (it is shorter than
 * JSON and easy to show); the store keeps it as data. The same readers convert the two Markdown
 * plans a stage had before 4.0.0.
 *
 *   readPlain(text)      `## session`, `### A. letter`, `#### A1. task`, `- [ ] A1.1 sub-task`, plain
 *                        words, `- Test (command): …` or `- No tests: why`, `- Done when: …`; on top
 *                        `- All tests (command)`
 *   readTechnical(text)  Goal, Approach, Rules, Review focus, then the tasks with Files / Uses / Gives
 *                        and their numbered steps
 *   merge(plain, technical)   one plan: each task holds its words and its technical part
 *   number(plan)         a name (A, A1, A1.1) for what has none
 *   writePlain(plan), writeTechnical(plan), writeTask(task), writeLetter(letter)   back to text
 *
 * No line is ever lost: what has no field of its own goes into `more` or into `notes`.
 */

const { proseLines, headingOf } = require('../hooks/lib/decisions');

const FENCE = /^\s*(`{3,}|~{3,})/;
const BOX = /^(\s*)[-*+]\s+\[([ xX])\]\s+(.*)$/;
const ITEM = /^(\s*)(?:[-*+]|\d{1,3}[.)])\s+(.*)$/;
const LETTER = /^([A-Z]{1,2})\.\s+(.+)$/;
const TASK = /^([A-Z]{1,2}\d+)[.:]?\s+(.+)$/;
const STEP = /^([A-Z]{1,2}\d+(?:\.\d+)+|\d+(?=\.))\.?\s+(.+)$/;
const TEST = /^[-*+]\s+\**Tests?\**\s*(?:\((.+)\)|\(\))?\s*:\**\s*(.*)$/i;
const DONE = /^[-*+]\s+\**(?:Finita quando|Finito quando|Done when)\**\s*:\**\s*(.*)$/i;
const NO_TEST = /^[-*+]\s+\**(?:No tests?|Senza test)\**\s*:\**\s*(.+)$/i;
const ALL_TESTS = /^[-*+]\s+\**(?:All tests|Tutti i test)\**\s*(?:\((.+)\))?\s*:?\**\s*(.*)$/i;
const MAIN = /^(?:madre|mother|main)$/i;

const linesOf = (text) => proseLines(text, { keepCode: true });
const join = (lines) => lines.join('\n').replace(/^\n+|\s+$/g, '');
const dedent = (lines) => {
  const pads = lines.filter((l) => l.trim()).map((l) => /^\s*/.exec(l)[0].length);
  const cut = pads.length ? Math.min(...pads) : 0;
  return lines.map((l) => l.slice(cut));
};
const addTo = (target, key, value) => { if (value) target[key] = target[key] ? `${target[key]}\n${value}` : value; };
/** The same, for what may be there already: a plan is often saved twice from the same text. */
const addOnce = (target, key, value) => { if (value && !`\n${target[key] || ''}\n`.includes(`\n${value}\n`)) addTo(target, key, value); };

/** The headings of a text, each with the lines under it; code is never read as a heading. */
function chapters(lines) {
  const out = [{ level: 0, title: '', body: [] }];
  let fence = '';
  for (const line of lines) {
    const mark = FENCE.exec(line);
    if (mark) fence = !fence ? mark[1] : line.trim().startsWith(fence) ? '' : fence;
    const head = !fence && !mark && headingOf(line);
    if (head) out.push({ ...head, body: [] });
    else out[out.length - 1].body.push(line);
  }
  return out;
}

// ---------------------------------------------------------------- the plain plan

/** The lines under a title of the plain plan: sub-tasks, the test and done lines, the words. */
function readWords(body, holder, { letter, task }) {
  let last = null; // the sub-task the indented lines belong to
  const words = [];
  for (const line of body) {
    if (!line.trim()) { if (!last && words.length) words.push(''); continue; }
    const box = BOX.exec(line);
    const test = !box && TEST.exec(line);
    const done = !box && !test && DONE.exec(line);
    const all = !box && !letter && ALL_TESTS.exec(line);
    const none = !box && letter && NO_TEST.exec(line);
    if (box) {
      const named = STEP.exec(box[3]);
      last = { ...(named ? { id: named[1], title: named[2] } : { title: box[3] }), ...(box[2] !== ' ' && { done: true }) };
      (task ? task.steps : holder.loose).push(last);
    } else if (test && letter) {
      letter.tests.push({ ...(test[1] && { run: test[1] }), ...(test[2] && { covers: test[2] }) });
      last = null;
    } else if (all) holder.test_all = (all[1] || all[2]).replace(/`/g, '');
    else if (none) {
      letter.no_tests = none[1];
      last = null;
    } else if (done && letter) {
      letter.done_when.push(done[1]);
      last = null;
    } else if (last && /^\s/.test(line)) addTo(last, 'words', line.trim());
    else { last = null; words.push(line.trim()); }
  }
  addTo(task || letter || holder, 'words', join(words));
}

function readPlain(text) {
  const plan = { letters: [], notes: [], loose: [] };
  let session = '';
  let letter = null;
  let task = null;
  for (const part of chapters(linesOf(text))) {
    const asLetter = part.level === 2 || part.level === 3 ? LETTER.exec(part.title) : null;
    const asTask = part.level === 4 ? TASK.exec(part.title) : null;
    if (part.level === 1) plan.title = part.title;
    if (part.level <= 1) { readWords(part.body, plan, {}); continue; }
    if (part.level === 2 && !asLetter) {
      session = part.title;
      letter = task = null;
      const words = join(part.body.filter((l) => l.trim()));
      if (words) plan.notes.push({ title: part.title, text: words });
      continue;
    }
    if (part.level <= 3) {
      letter = { ...(asLetter ? { id: asLetter[1], title: asLetter[2] } : { title: part.title }), ...(session && !MAIN.test(session) && { session }), tests: [], done_when: [], tasks: [], loose: [] };
      if (/^(correzione|correction)\b/i.test(letter.title)) letter.correction = true;
      plan.letters.push(letter);
      task = null;
      readWords(part.body, letter, { letter });
      continue;
    }
    if (!letter) { plan.notes.push({ title: part.title, text: join(part.body) }); continue; }
    task = { ...(asTask ? { id: asTask[1], title: asTask[2] } : { title: part.title }), steps: [] };
    letter.tasks.push(task);
    readWords(part.body, letter, { letter, task });
  }
  for (const l of plan.letters) {
    // before 3.4.0 the sub-tasks sat under the letter, with no task: the letter is its own task
    if (l.loose.length) l.tasks.unshift({ id: `${l.id || 'A'}1`, title: l.title, steps: l.loose });
    delete l.loose;
  }
  if (plan.loose.length) plan.notes.push({ title: '', text: plan.loose.map((s) => s.title).join('\n') });
  delete plan.loose;
  return plan;
}

// ---------------------------------------------------------------- the technical plan

const TOP = [
  ['goal', /^(?:goal|obiettivo)$/i], ['approach', /^(?:approach|architecture|architettura|approccio)$/i],
  ['tools', /^(?:tech stack|tecnologie|tools|strumenti)$/i], ['sources', /^(?:spec|specifica|sources|fonti)$/i], ['decisionsText', /^(?:decisions|decisioni)$/i],
];
const RULES = /^(?:global constraints|rules for every task|vincoli globali|regole per ogni task)$/i;
const WATCH = /^(?:review focus|punti da sorvegliare nella review)$/i;
const TECH_TASK = /^(?:Task\s+)?([A-Z]{0,2}\d+(?:\/[A-Z]{0,2}\d+)?)\s*(\([^)]*\))?\s*[.:]\s+(.+)$/;
const LABEL = /^\*\*([^*:]{2,60}?):?\*\*:?\s*(.*)$/;
const PART = [['files', /^files?\b(.*)$/i], ['uses', /^(?:uses|consumes|usa)\b(.*)$/i], ['gives', /^(?:gives|produces|interfacce prodotte|dà|produce)\b(.*)$/i], ['interfaces', /^(?:interfaces|interfacce)\b(.*)$/i]];

/** List items with what is indented, or fenced, under each; and the lines that are no item. */
function readItems(body) {
  const items = [];
  const rest = [];
  let fence = '';
  let base = null;
  for (const line of body) {
    const mark = FENCE.exec(line);
    const inside = Boolean(fence);
    if (mark) fence = !fence ? mark[1] : line.trim().startsWith(fence) ? '' : fence;
    const item = !inside && !mark && ITEM.exec(line);
    if (item && (base === null || item[1].length <= base)) {
      base = item[1].length;
      const box = BOX.exec(line);
      items.push([box ? box[3] : item[2]]);
    } else if (items.length && (inside || mark || /^\s/.test(line) || !line.trim())) items[items.length - 1].push(line);
    else if (line.trim() || rest.length) rest.push(line);
  }
  return { items: items.map(([first, ...more]) => join([first, ...dedent(more)])), rest: join(rest) };
}

/** `**Interfaces:**` held both sides: the lines that begin with Consumes are what it uses. */
function splitInterfaces(task, value) {
  const { items, rest } = readItems(value.split('\n'));
  if (!items.length) { addTo(task, /^(?:consumes|uses)\b/i.test(value) && !/produces/i.test(value) ? 'uses' : 'gives', value); return; }
  addTo(task, 'gives', rest);
  for (const item of items) {
    const m = /^(Consumes|Uses|Produces|Gives)\s*:?\s*([^]*)$/i.exec(item);
    addTo(task, m && /^[cu]/i.test(m[1]) ? 'uses' : 'gives', m ? m[2] : item);
  }
}

function readTask(part, head) {
  const task = { id: head[1], title: head[3] };
  if (head[2] && !/^\((?:group|gruppo)\s/i.test(head[2])) addTo(task, 'more', head[2]);
  const blocks = [{ key: '', lines: [] }];
  let fence = '';
  for (const line of part.body) {
    const mark = FENCE.exec(line);
    if (mark) fence = !fence ? mark[1] : line.trim().startsWith(fence) ? '' : fence;
    const label = !fence && !mark && LABEL.exec(line);
    // the steps begin: what follows a label is over
    const stepsBegin = !fence && blocks[blocks.length - 1].key && (/^\d{1,3}[.)]\s/.test(line) || BOX.test(line));
    if (label) blocks.push({ key: label[1], lines: [label[2]] });
    else if (stepsBegin) blocks.push({ key: '', lines: [line] });
    else blocks[blocks.length - 1].lines.push(line);
  }
  for (const block of blocks) {
    const value = join(block.lines);
    if (!value) continue;
    if (!block.key) {
      const { items, rest } = readItems(block.lines);
      if (items.length) task.work = [...(task.work || []), ...items];
      addTo(task, 'more', rest);
      continue;
    }
    const known = PART.map(([name, re]) => [name, re.exec(block.key)]).find(([, m]) => m);
    if (!known) { addTo(task, 'more', `**${block.key}:** ${value}`); continue; }
    const aside = known[1][1].trim();
    const words = aside ? `${aside} ${value}` : value;
    if (known[0] === 'interfaces') splitInterfaces(task, words);
    else addTo(task, known[0], words);
  }
  return task;
}

function readTechnical(text) {
  const plan = { rules: [], watch: [], chapters: [], notes: [] };
  let chapter = null;
  for (const part of chapters(linesOf(text))) {
    if (part.level === 1) plan.title = part.title;
    if (part.level <= 1) { readTop(part.body, plan); continue; }
    if (part.level === 2 && (RULES.test(part.title) || WATCH.test(part.title))) {
      const { items, rest } = readItems(part.body);
      plan[RULES.test(part.title) ? 'rules' : 'watch'].push(...items);
      if (rest.replace(/^-{3,}$/gm, '').trim()) plan.notes.push({ title: part.title, text: rest });
      continue;
    }
    const head = part.level >= 2 ? TECH_TASK.exec(part.title) : null;
    const isLetter = part.level === 2 ? LETTER.exec(part.title) : null;
    if (part.level === 2 && !head) {
      chapter = { title: part.title, ...(isLetter && { id: isLetter[1], name: isLetter[2] }), text: join(part.body.filter((l) => !/^-{3,}\s*$/.test(l))), tasks: [] };
      plan.chapters.push(chapter);
      continue;
    }
    if (!chapter) { chapter = { title: '', tasks: [] }; plan.chapters.push(chapter); }
    if (head) chapter.tasks.push(readTask({ ...part, body: part.body.filter((l) => !/^-{3,}\s*$/.test(l)) }, head));
    else chapter.text = join([chapter.text || '', `${'#'.repeat(part.level)} ${part.title}`, ...part.body]);
  }
  return plan;
}

function readTop(body, plan) {
  const loose = [];
  let last = null;
  for (const line of body) {
    if (/^-{3,}\s*$/.test(line)) continue;
    const label = LABEL.exec(line);
    const known = label && TOP.find(([, re]) => re.test(label[1]));
    if (known) { last = known[0]; addTo(plan, last, label[2]); } else if (label) { last = null; loose.push(line); } else if (!line.trim()) { last = null; loose.push(''); } else if (last) addTo(plan, last, line.trim()); else loose.push(line);
  }
  if (join(loose)) plan.notes.push({ title: '', text: join(loose) });
}

// ---------------------------------------------------------------- one plan from two

const TECH = ['files', 'uses', 'gives', 'work', 'more'];
const ALPHABET = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'];
const letterOf = (id) => (/^([A-Z]+)\d/.exec(id || '') || [])[1] || '';

/** The task of the plain plan a technical one describes: the same name, or, before the names were
 * shared, «Task 3» for the only task of the third letter. */
function matching(plan, id, byOrder) {
  for (const letter of plan.letters) {
    const task = letter.tasks.find((t) => t.id === id);
    if (task) return { letter, task };
  }
  const letter = byOrder && /^\d+$/.test(id) ? plan.letters[Number(id) - 1] : null;
  return letter && letter.tasks.length === 1 ? { letter, task: letter.tasks[0] } : null;
}

function freeLetter(taken) {
  let n = 1;
  while (taken.includes(letterName(n))) n++;
  taken.push(letterName(n));
  return letterName(n);
}

function newLetter(plan, id, title) {
  const letter = { id, title, tests: [], done_when: [], tasks: [] };
  plan.letters.push(letter);
  return letter;
}

function merge(plain, technical) {
  const { title, ...there } = plain || {};
  const plan = { ...there, letters: there.letters || [], notes: [...(there.notes || [])] };
  if (!technical) return plan;
  for (const key of ['goal', 'approach', 'tools', 'sources', 'decisionsText', 'rules', 'watch']) if (technical[key] && technical[key].length) plan[key] = technical[key];
  const note = (n) => { if (!plan.notes.some((x) => x.text === n.text)) plan.notes.push(n); };
  const taken = [...plan.letters.map((l) => l.id), ...technical.chapters.flatMap((c) => [c.id, ...c.tasks.map((t) => letterOf(t.id))])];
  for (const chapter of technical.chapters) {
    let letter = chapter.id && (plan.letters.find((l) => l.id === chapter.id) || newLetter(plan, chapter.id, chapter.name));
    for (const tech of chapter.tasks) {
      const [id, second] = tech.id.split('/');
      const found = matching(plan, id, plain && !chapter.id);
      if (found) {
        letter = found.letter;
        for (const key of TECH) if (tech[key]) found.task[key] = tech[key];
        if (found.task.title !== tech.title) addOnce(found.task, 'more', `«${tech.title}»`);
        if (second) addOnce(found.task, 'more', tech.id);
        continue;
      }
      const wanted = letterOf(id);
      if (wanted ? !letter || letter.id !== wanted : !letter || chapter.first !== letter) {
        letter = (wanted && plan.letters.find((l) => l.id === wanted))
          || newLetter(plan, wanted || freeLetter(taken), chapter.name || chapter.title || tech.title);
        chapter.first = letter;
      }
      letter.tasks.push({ steps: [], ...tech });
    }
    const name = chapter.name || chapter.title;
    const isNamed = letter && (!name || letter.title === name || chapter.title === letter.session);
    if (!chapter.id) {
      if (chapter.text) note({ title: chapter.title, text: chapter.text });
      else if (letter && !isNamed) addOnce(letter, 'more', `«${name}»`);
      continue;
    }
    // the two plans may name a chapter in two ways: both names stay
    if (!isNamed) addOnce(letter, 'more', `«${name}»`);
    addOnce(letter, 'more', chapter.text);
  }
  technical.notes.forEach(note);
  return plan;
}

const MOST = 26 + 26 * 26;
/** 1 → A, 26 → Z, 27 → AA… up to ZZ, the longest name a letter may have. */
function letterName(n) {
  if (n > MOST) throw new Error(`a plan has at most ${MOST} letters`);
  return n <= 26 ? ALPHABET[n - 1] : ALPHABET[Math.floor((n - 27) / 26)] + ALPHABET[(n - 27) % 26];
}

/** Every letter, task and sub-task gets its name, A · A1 · A1.1: what already has a right one keeps it. */
function number(plan) {
  const next = (used, make) => { for (let n = 1; ; n++) if (!used.has(make(n))) { used.add(make(n)); return make(n); } };
  const letters = new Set(plan.letters.map((l) => l.id).filter(Boolean));
  for (const letter of plan.letters) {
    if (!letter.id) letter.id = next(letters, letterName);
    const tasks = new Set(letter.tasks.map((t) => t.id).filter((id) => letterOf(id) === letter.id));
    for (const task of letter.tasks) {
      if (!tasks.has(task.id)) {
        if (task.id) addTo(task, 'more', `Task ${task.id}`);
        task.id = next(tasks, (n) => `${letter.id}${n}`);
      }
      const isRight = (id) => String(id || '').startsWith(`${task.id}.`);
      const steps = new Set((task.steps || []).map((s) => s.id).filter(isRight));
      for (const step of task.steps || []) if (!isRight(step.id)) step.id = next(steps, (n) => `${task.id}.${n}`);
    }
  }
  return plan;
}

// ---------------------------------------------------------------- back to text

const WORD = {
  en: { test: 'Test', none: 'No tests', all: 'All tests', done: 'Done when', main: 'Main', files: 'Files', uses: 'Uses', gives: 'Gives', goal: 'Goal', approach: 'Approach', tools: 'Tools', sources: 'Sources', decisions: 'Decisions', rules: 'Rules for every task', watch: 'Review focus' },
  it: { test: 'Test', none: 'Senza test', all: 'Tutti i test', done: 'Finita quando', main: 'Madre', files: 'File', uses: 'Usa', gives: 'Dà', goal: 'Obiettivo', approach: 'Approccio', tools: 'Strumenti', sources: 'Fonti', decisions: 'Decisioni', rules: 'Regole per ogni task', watch: 'Punti da sorvegliare nella review' },
};
const indent = (text, pad) => text.split('\n').map((l) => (l ? pad + l : l)).join('\n');
const named = (x) => (x.id ? `${x.id}${/\./.test(x.id) ? '' : '.'} ${x.title}` : x.title);

function writeSteps(task) {
  return (task.steps || []).flatMap((s) => [`- [${s.done ? 'x' : ' '}] ${named(s)}`, ...(s.words ? [indent(s.words, '  ')] : [])]);
}

function writeLetter(letter, lang = 'en') {
  const w = WORD[lang] || WORD.en;
  const out = [`### ${named(letter)}`];
  if (letter.words) out.push(letter.words);
  for (const t of letter.tests || []) out.push(`- ${w.test}${t.run ? ` (${t.run})` : ''}: ${t.covers || ''}`.trimEnd());
  if (letter.no_tests) out.push(`- ${w.none}: ${letter.no_tests}`);
  for (const d of letter.done_when || []) out.push(`- ${w.done}: ${d}`);
  for (const task of letter.tasks || []) out.push('', `#### ${named(task)}`, ...(task.words ? [task.words] : []), ...writeSteps(task));
  return out.join('\n');
}

/** The letters gathered by session, in the order the sessions first appear. */
function sessionsOf(plan) {
  const out = [];
  for (const letter of plan.letters || []) {
    const name = letter.session || '';
    const found = out.find((s) => s.name === name);
    if (found) found.letters.push(letter); else out.push({ name, letters: [letter] });
  }
  return out;
}

function writePlain(plan, { title = '', lang = 'en' } = {}) {
  const sessions = sessionsOf(plan);
  const parallel = sessions.some((s) => s.name);
  const body = sessions.flatMap((s) => [...(parallel ? [`## ${s.name || (WORD[lang] || WORD.en).main}`] : []), ...s.letters.map((l) => writeLetter(l, lang))]);
  const all = plan.test_all ? [`- ${(WORD[lang] || WORD.en).all} (${plan.test_all})`] : [];
  return [...(title ? [`# ${title}`] : []), ...(plan.words ? [plan.words] : []), ...all, ...body].join('\n\n') + '\n';
}

function writeTask(task, lang = 'en') {
  const w = WORD[lang] || WORD.en;
  const out = [`### ${named(task)}`];
  if (task.words) out.push(task.words);
  for (const key of ['files', 'uses', 'gives']) if (task[key]) out.push(`**${w[key]}:**${/^(?:[-*] |```|\|)/.test(task[key]) ? '\n' : ' '}${task[key]}`);
  if (task.work && task.work.length) out.push('', ...task.work.map((s, i) => `${i + 1}. ${indent(s, '   ').trimStart()}`));
  if (task.more) out.push('', task.more);
  return out.join('\n');
}

function writeTechnical(plan, { title = '', lang = 'en' } = {}) {
  const w = WORD[lang] || WORD.en;
  const out = [...(title ? [`# ${title}`] : [])];
  for (const key of ['goal', 'approach', 'tools', 'sources']) if (plan[key]) out.push(`**${w[key]}:** ${plan[key]}`);
  if ((plan.decisions || []).length) out.push(`**${w.decisions}:** ${plan.decisions.join(', ')}`);
  for (const key of ['rules', 'watch']) if ((plan[key] || []).length) out.push(`## ${w[key]}\n${plan[key].map((r) => `- ${indent(r, '  ').trimStart()}`).join('\n')}`);
  for (const letter of plan.letters || []) {
    out.push(`## ${named(letter)}`, ...(letter.more ? [letter.more] : []), ...(letter.tasks || []).map((t) => writeTask({ ...t, words: '' }, lang)));
  }
  for (const n of plan.notes || []) out.push(`${n.title ? `## ${n.title}\n` : ''}${n.text}`);
  return out.join('\n\n') + '\n';
}

module.exports = { readPlain, readTechnical, merge, number, writePlain, writeTechnical, writeLetter, writeTask, chapters, readItems };
