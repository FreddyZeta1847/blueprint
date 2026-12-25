/*
 * The data of the two pages the reader makes by itself.
 * - stagesOf(plan, loops, pages): the stages of plan.json, each with one segment per phase of its
 *   loop but the context one, Claude's own (the rules of the panel's hooks/panel/plan-data.ts), its topics, deadline and plain plan,
 *   and (3.8.0) its decisions by topic: those born in it, with where they changed later, and those
 *   of earlier stages changed in it. The panel finds the same ones (decisions-by-stage.fixture.mjs).
 * - hardOf(pages): the hard-to-change decisions — the one-way blocks of blueprint/decisions/, and the
 *   bold bullets of decisions.md and of the card's decisions that say so (the panel's rule) — each
 *   with the line it is on. Code and comments are left out. The blocks are read by the rules of
 *   hooks/lib/decisions.js, written again here because that one knows neither lines, nor comments,
 *   nor the frontmatter, nor every kind of fence, and trips on U+2028; a test compares the two, text
 *   by text.
 * A missing or broken plan gives no stages: nothing here throws.
 */
const { str } = require('./project');
const { lines, headingOf, plain } = require('./page/markdown');

const HARD = /one-way|difficile da cambiare|irreversibil|hard to change/i;
const NOT_HARD = /two-way/i;
const list = (v) => (Array.isArray(v) ? v.filter((x) => x && typeof x === 'object') : []);

// ---------------------------------------------------------------- the stages

const CONTEXT = 'clarify';
const shownLoop = (loop) => ({ ...loop, phases: loop.phases.filter((p) => p.id !== CONTEXT) });

/** The phase a stage has reached: its own, or that of the topic being discussed; from the context one, the first shown. */
function phaseOf(stage, loop) {
  const lead = loop && loop.cycle === 'per_step' ? list(stage.topics).find((t) => !t.done && t.phase) : stage;
  const phase = lead ? str(lead.phase) : '';
  return phase === CONTEXT && loop && loop.phases.length ? loop.phases[0].id : phase;
}

function segmentsOf(stage, loop) {
  const phases = loop ? loop.phases : [];
  const perStep = loop && loop.cycle === 'per_step';
  const skipped = new Set(perStep ? [] : list(stage.skipped).map((s) => s.id));
  const at = phases.findIndex((p) => p.id === phaseOf(stage, loop));
  return phases.map((p, i) => {
    if (stage.status === 'done') return skipped.has(p.id) || (!perStep && at >= 0 && i > at) ? 'skipped' : 'done';
    if (stage.status !== 'in_progress' || at < 0 || i > at) return 'todo';
    return i === at ? 'now' : skipped.has(p.id) ? 'skipped' : 'done';
  });
}

function stagesOf(plan, loops, pages) {
  const paths = new Set(pages.map((p) => p.path));
  const names = new Map(list(plan && plan.stages).map((s) => [str(s.id), str(s.name) || str(s.id)]));
  return list(plan && plan.stages).map((stage) => {
    const type = str(stage.type);
    const loop = loops && loops.types && Object.hasOwn(loops.types, type) ? shownLoop(loops.types[type]) : null;
    const file = `plans/${str(stage.id)}.md`;
    return {
      name: str(stage.name) || str(stage.id), type, status: str(stage.status) || 'todo',
      segments: segmentsOf(stage, loop), phases: loop ? loop.phases.map((p) => p.id) : [], phase: stage.status === 'in_progress' ? phaseOf(stage, loop) : '',
      topics: list(stage.topics).map((t) => ({ name: str(t.title) || str(t.name), done: t.done === true, postponed: str(t.postponed) })),
      deadline: str(stage.deadline), plan: paths.has(file) ? file : '',
      decisions: decisionsOf(stage, names, pages),
    };
  });
}

// ---------------------------------------------------------------- the decisions of a stage (3.8.0)

// «· cambiata in «Migrazione» (2026-11-20)» on the bullet where it was born; «(dalla tappa «Basi»)» on
// the bullet of the change. The panel (hooks/panel/plan-extras.ts) reads the same marks.
const CHANGED_IN = /(?:cambiat[ao]|changed) in «([^»]+)»/i;
const FROM = /(?:dalla tappa|from stage) «([^»]+)»/i;
const CHANGE = /^`?([a-z0-9]+(?:-[a-z0-9]+)*)`?\s*(?:\(([^)]*)\))?\s*(?:[—–-]+\s*(?:prima|before)?\s*:?\s*([^]*))?$/i;

/** The changes a block's `Changed` lists: `migrazione (2026-11-20) — before App Service; …`. */
function changesOf(value) {
  return value.split(';').map((s) => CHANGE.exec(s.trim())).filter(Boolean).map((m) => ({ stage: m[1], before: plain((m[3] || '').trim()) }));
}

const isOneWay = (reversibility) => /^one-way/.test(reversibility.toLowerCase().replace(/[`*]/g, '').replace(/[\s_]+/g, '-'));
const some = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v));

/** The bold bullets under `## <stage name>` of the single file, with the `###` topic they sit under. */
function fromSingleFile(page, stage, add) {
  let inside = false;
  let topic = '';
  for (const { t, n } of openLines(page.text)) {
    const heading = headingOf(t);
    if (heading && heading.level <= 2) { inside = heading.level === 2 && plain(heading.body) === stage.name; topic = ''; continue; }
    if (!inside) continue;
    if (heading && heading.level === 3) { topic = plain(heading.body); continue; }
    const bold = /^\s*[-*+]\s+\*\*([^]+?)\*\*/.exec(t);
    if (!bold) continue;
    add(topic, page.path, { line: n, title: plain(bold[1]), hard: HARD.test(t) && !NOT_HARD.test(t),
      ...some({ changedIn: (CHANGED_IN.exec(t) || [])[1], from: (FROM.exec(t) || [])[1] }) });
  }
}

/** The blocks of a decisions-folder file decided in the stage, or changed in it. */
function blocksOfStage(page, stage, names, add) {
  const heading = openLines(page.text).map(({ t }) => headingOf(t)).find((h) => h && h.level === 1);
  const fallback = heading ? plain(heading.body) : page.path.split('/').pop().replace(/\.md$/i, '');
  const nameOf = (id) => names.get(id) || id;
  for (const b of blocksOf(page.text)) {
    const born = b.stage.replace(/`/g, '').trim();
    const changes = changesOf(b.changed);
    const base = { line: b.line, ...wordsOf(b), hard: isOneWay(b.reversibility) };
    const topic = plain(b.topic) || fallback;
    if (born === stage.id) {
      add(topic, page.path, { ...base, ...(changes.length ? some({ before: changes[0].before, changedIn: nameOf(changes[changes.length - 1].stage) }) : {}) });
    }
    for (const c of changes) if (c.stage === stage.id && born !== stage.id) add(topic, page.path, { ...base, ...some({ before: c.before, from: nameOf(born) }) });
  }
}

/** [{ topic, path, items }]: the stage's decisions by topic, in the order they are found. */
function decisionsOf(stage, names, pages) {
  const groups = new Map();
  const add = (topic, path, item) => {
    const key = `${topic}\u0000${path}`;
    if (!groups.has(key)) groups.set(key, { topic, path, items: [] });
    groups.get(key).items.push(item);
  };
  const named = { id: str(stage.id), name: str(stage.name) || str(stage.id) };
  for (const page of pages) {
    if (page.path === 'decisions.md') fromSingleFile(page, named, add);
    else if (page.path.startsWith('decisions/')) blocksOfStage(page, named, names, add);
  }
  return [...groups.values()];
}

// ---------------------------------------------------------------- the hard-to-change decisions

const dateIn = (s, re) => (re.exec(s) || ['', ''])[1];

// every key of a block: a deeper one, or one after a stranger, is told from the words of the key above
const KEYS = new Map([
  ['choice', 'choice'], ['scelta', 'choice'], ['decided by', 'by'], ['deciso da', 'by'],
  ['reversibility', 'reversibility'], ['reversibilità', 'reversibility'], ['reversibilita', 'reversibility'],
  ['title', 'short'], ['titolo', 'short'], ['in short', 'brief'], ['in breve', 'brief'],
  ['stage', 'stage'], ['tappa', 'stage'], ['topic', 'topic'], ['argomento', 'topic'], ['changed', 'changed'], ['cambiata', 'changed'], ['cambiato', 'changed'],
  ...['more', 'in più', 'in piu', 'important', 'importante', 'rejected', 'alternative scartate', 'why', 'perché', 'perche', 'perchè', 'depends on', 'dipende da', 'used by', 'usata da', 'usato da', 'facts', 'fatti'].map((k) => [k, k]),
]);
const TITLE = /^\S+\s+(?:—|–|--?)\s+(\S[^]*)$/;
const LONGEST = 2000;

/** The key a bullet's words begin with, and its value; nothing when it is no key. */
function keyOf(words) {
  const m = /^\*{0,2}([^*:]{1,80}?)\*{0,2}\s{0,9}:/.exec(words.slice(0, 100));
  const key = m && KEYS.get(m[1].trim().toLowerCase().replace(/\s+/g, ' '));
  return key ? { key, value: words.slice(m[0].length).trimStart().replace(/^\*{1,2}/, '').trim() } : null;
}

/** One line of a block: a key, a point below the last key, a line that goes on, or a stranger. */
function readLine(block, t) {
  const bullet = /^(\s*)[-*+]\s+([^]*)$/.exec(t);
  const { last } = block;
  if (!bullet) {
    if (last && /^\s{2,}\S/.test(t)) last.words.push(t.trim());
    return;
  }
  const indent = bullet[1].length;
  const field = !last || indent <= last.indent ? keyOf(bullet[2]) : null;
  if (field) {
    block.last = { indent, words: [field.value], points: [] };
    block.fields[field.key] = block.last;
  } else if (last && indent > last.indent) last.points.push(bullet[2].trim());
  else block.last = null;
}

/** The decisions `### id — question` of a text: those with a choice, and the line each begins at. */
function blocksOf(text) {
  const blocks = [];
  let block = null;
  for (const { t, n, code } of lines(text)) {
    if (code) continue;
    if (/^ {0,3}#{1,6}\s/.test(t)) { // up to three spaces before it, as Markdown and the checks
      const heading = headingOf(t);
      const m = heading && heading.level === 3 ? TITLE.exec(heading.body) : null;
      block = m ? { line: n, question: m[1], fields: {}, last: null } : null;
      if (block) blocks.push(block);
    } else if (block) readLine(block, t);
  }
  const valueOf = ({ fields }, key) => (fields[key] ? [...fields[key].words, ...fields[key].points].join(' ').trim().slice(0, LONGEST) : '');
  const read = (b, ...keys) => Object.fromEntries(keys.map((k) => [k, valueOf(b, k)]));
  return blocks.map((b) => ({ ...b, ...read(b, 'choice', 'by', 'reversibility', 'stage', 'topic', 'changed', 'short', 'brief') })).filter((b) => b.choice);
}

/** A block's title and sentence; its question and choice when it was written without them. */
const wordsOf = (b) => ({ title: plain(b.short || b.question), choice: plain((b.short && b.brief) || b.choice), ...(b.short ? { titled: true } : {}) });

function fromBlocks(page) {
  return blocksOf(page.text).filter((b) => isOneWay(b.reversibility)).map((b) => (
    { path: page.path, line: b.line, ...wordsOf(b), date: dateIn(b.by, /(\d{4}-\d{2}-\d{2})/) }));
}

const isHardBullet = (line) => /^\s*[-*]\s+\*\*/.test(line) && HARD.test(line) && !NOT_HARD.test(line);
const openLines = (text) => lines(text).filter((l) => !l.code);

/** The bold words of a bullet; «Reversibility: one-way» is said of the title above it. */
function titleOf(bullet, above) {
  const bold = plain((/\*\*([^]+?)\*\*/.exec(bullet) || ['', ''])[1]).replace(/:$/, '');
  return /^reversibilit/i.test(bold) && above ? above : bold;
}

function fromBullets(page, rows) {
  let above = '';
  return rows.flatMap(({ t, n }) => {
    const heading = headingOf(t);
    if (heading) above = plain(heading.body);
    if (!isHardBullet(t)) return [];
    return [{ path: page.path, line: n, title: titleOf(t, above), choice: '', date: dateIn(t, /(\d{4}-\d{2}-\d{2})\D*$/) }];
  });
}

/** The card's lines under «## Decisions» / «## Decisioni», up to the next level-2 title. */
function cardDecisions(text) {
  let inside = false;
  return openLines(text).filter(({ t }) => {
    if (/^##\s/.test(t)) { inside = /^##\s+(Decisions|Decisioni)\s*$/i.test(t); return false; }
    return inside;
  });
}

function hardOf(pages) {
  return pages.flatMap((page) => {
    if (page.path.startsWith('decisions/')) return fromBlocks(page);
    if (page.path === 'decisions.md') return fromBullets(page, openLines(page.text));
    return page.path === 'context.md' ? fromBullets(page, cardDecisions(page.text)) : [];
  });
}

module.exports = { stagesOf, hardOf, HARD, NOT_HARD };
