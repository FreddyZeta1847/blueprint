/*
 * Reads a project whose data is still in Markdown (before 4.0.0) and returns it in the shape of the
 * JSON files, the same that store/files.js loads. Pure: nothing is written. Used by the `convert`
 * command, which saves the result, and by the reader, which shows an old project with today's pages.
 *
 *   convert(projectDir) -> { …the data of files.load, history, converted: true,
 *                            renamed: [[old id, new id, about]] }   two decisions had the same id
 *   loadAny(projectDir) -> the same data, from the JSON files when the project has them
 *
 * What it reads: context.md, plan.json (version 1 to 3), plans/*.md, the decisions folder (or an
 * older vault), the single decisions.md, the card's `## Decisions`, notes.json, reviews/, checks/,
 * and every other Markdown file, which becomes a document. What has no field of its own is kept as a
 * note or in a document: nothing is dropped.
 *
 * What it cannot know it leaves out: the `type` of a decision that was not in contracts/, and who
 * sends and who receives in a contract. `check` lists them afterwards.
 */
const fs = require('fs');
const path = require('path');
const { parseDecisionBlocks, unitOf } = require('../hooks/lib/decisions');
const { findVaultRoot, slug } = require('../hooks/lib/common');
const T = require('./plan-text');
const { isRecord, ID } = require('./rules');
const files = require('./files');
const { byLetter } = require('./letters');

/** Hundreds of blanks in a row say nothing, and would keep the patterns below busy for minutes. */
const calm = (text) => text.replace(/\s{200,}/g, (run) => (run.includes('\n') ? '\n\n' : ' '));
const read = (file) => calm((files.textOf(file) || '').replace(/\r\n?/g, '\n'));
const json = (file) => { try { return JSON.parse(read(file)); } catch { return null; } };
const DATE = /\d{4}-\d{2}-\d{2}/;
const some = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== undefined && v !== '' && !(Array.isArray(v) && !v.length)));
const plain = (s) => String(s || '').replace(/\*\*([^*]+)\*\*/g, '$1').trim();
const word = (v) => (typeof v === 'string' || typeof v === 'number' ? String(v) : '');
const idOf = (text) => slug(String(text)) || 'senza-nome';

const isMarkdown = (name) => /\.md$/i.test(name);
/** Every Markdown file (or the `wanted` ones) under a folder, as paths with `/`; links and the reader's page are left out. */
function markdownUnder(dir, base = '', wanted = isMarkdown) {
  let entries = [];
  if (!files.isOwn(path.join(dir, base))) return [];
  try { entries = fs.readdirSync(path.join(dir, base), { withFileTypes: true }); } catch { return []; }
  return entries.flatMap((e) => {
    const rel = base ? `${base}/${e.name}` : e.name;
    if (e.isDirectory()) return ['reader', 'archive', 'node_modules'].includes(e.name) || e.name.startsWith('.') || rel === 'md' ? [] : markdownUnder(dir, rel, wanted);
    return e.isFile() && wanted(e.name) ? [rel] : [];
  }).sort();
}

/** The front matter and the chapters of a file: { tags, title, name, intro, parts: [{title, text}] }. */
function fileParts(text) {
  const front = /^---\n([^]*?)\n---\n?/.exec(text);
  const meta = (key) => (front ? (new RegExp(`^${key}:\\s*(.+)$`, 'm').exec(front[1]) || [])[1] || '' : '');
  const out = { tags: meta('tags').replace(/[[\]]/g, '').split(',').map((t) => t.trim()).filter(Boolean), title: meta('title').replace(/^["']|["']$/g, ''), name: '', intro: '', parts: [] };
  const body = [];
  for (const part of T.chapters((front ? text.slice(front[0].length) : text).split('\n'))) {
    if (part.level === 1 && !out.name) { out.name = plain(part.title); body.push(...part.body); continue; }
    if (part.level === 0) { body.push(...part.body); continue; }
    if (part.level <= 2) { out.parts.push({ title: plain(part.title), lines: part.body }); continue; }
    const lines = [`${'#'.repeat(part.level)} ${part.title}`, ...part.body];
    if (out.parts.length) out.parts[out.parts.length - 1].lines.push(...lines); else body.push(...lines);
  }
  const tidy = (lines) => lines.join('\n').replace(/^\n+|\s+$/g, '');
  out.intro = tidy(body);
  out.parts = out.parts.map((p) => ({ title: p.title, text: tidy(p.lines) }));
  return out;
}

function toDocument(rel, text) {
  const f = fileParts(text);
  const sections = [...(f.intro ? [{ text: f.intro }] : []), ...f.parts.map((p) => some(p))];
  return { title: f.title || f.name || path.basename(rel, '.md') || rel, ...(sections.length && { sections }) };
}

/** Two names may give the same id: the second one takes a number, never the place of the first. */
function addDocument(data, rel, text) {
  const id = idOf(rel.replace(/\.md$/i, ''));
  let free = id;
  for (let n = 2; data.documents[free]; n++) free = `${id}-${n}`;
  data.documents[free] = toDocument(rel, text);
}

// ---------------------------------------------------------------- the card

const SOURCES = { utente: 'user', user: 'user', dedotta: 'deduced', dedotto: 'deduced', deduced: 'deduced', 'non serve': 'not_needed', 'not needed': 'not_needed', open: 'open', aperto: 'open', aperta: 'open' };
const HEAD = { confirmed: /^(?:Confirmed|Confermat[ao])\s*:\s*(.*)$/i, size: /^(?:Size|Dimensione|Grandezza)\s*:\s*(.*)$/i, difficulty: /^(?:Difficulty|Difficoltà)\s*:\s*(.*)$/i, pace: /^(?:Pace|Ritmo)\s*:\s*(.*)$/i };
const SIZES = { small: 'small', piccolo: 'small', piccola: 'small', medium: 'medium', medio: 'medium', media: 'medium', project: 'project', progetto: 'project' };

/** `day`: when the file was written, for a yes whose date nobody can read. */
function readCard(text, day) {
  if (!text.trim()) return null;
  const f = fileParts(text);
  const card = { project: f.name.replace(/^(?:Context|Contesto)\s*[—–-]\s*/i, '') || 'Progetto', answers: [], notes: [] };
  const loose = [];
  for (const line of f.intro.split('\n')) {
    const found = Object.entries(HEAD).map(([key, re]) => [key, re.exec(line.replace(/\*\*/g, ''))]).find(([, m]) => m);
    if (!found) { if (line.trim()) loose.push(line); continue; }
    const [key, [, value]] = found;
    if (key === 'confirmed') { card.confirmed = (DATE.exec(value) || [value.trim() ? day : undefined])[0]; if (value.replace(DATE, '').trim()) loose.push(line); continue; }
    if (key !== 'size') { card[key] = value; continue; }
    const m = /^(\S+?)\s*(?:[—–-]+\s*([^]*))?$/.exec(value);
    if (m && SIZES[m[1].toLowerCase()]) Object.assign(card, some({ size: SIZES[m[1].toLowerCase()], size_why: m[2] })); else loose.push(line);
  }
  let decisions = '';
  for (const part of f.parts) {
    if (/^(?:Decisions|Decisioni)$/i.test(part.title)) { decisions = part.text; continue; }
    if (!/^(?:Answers|Risposte)$/i.test(part.title)) { card.notes.push(some(part)); continue; }
    let last = null;
    for (const line of part.text.split('\n')) {
      const m = /^\s*[-*+]\s*\*\*([^*]+)\*\*\s*·\s*([a-zà-ù ]+?)\s*(?:[—–-]+\s*([^]*))?$/i.exec(line);
      if (m && SOURCES[m[2].toLowerCase()]) { last = { id: idOf(m[1]), source: SOURCES[m[2].toLowerCase()], text: m[3] || '' }; card.answers.push(last); } else if (line.trim()) { if (last) last.text = `${last.text}\n${line.trim()}`.trim(); else loose.push(line); }
    }
  }
  if (loose.length) card.notes.push({ text: loose.join('\n') });
  return { card, decisions };
}

// ---------------------------------------------------------------- the plan

const SHORT = ['id', 'name', 'type', 'status', 'phase', 'deadline'];
const LONG = { how: 'how', topics: 'topics', skipped: 'skipped', independent_parts: 'parts' };

function readStages(plan) {
  const short = [];
  const stages = {};
  for (const s of plan && Array.isArray(plan.stages) ? plan.stages : []) {
    if (!isRecord(s)) continue;
    const id = ID.test(word(s.id)) ? word(s.id) : idOf(word(s.id) || word(s.name)); // an id becomes a file's name
    short.push(some({ ...Object.fromEntries(SHORT.map((k) => [k, word(s[k])])), id }));
    const more = {};
    for (const [from, to] of Object.entries(LONG)) if (s[from] !== undefined) more[to] = s[from];
    for (const name of ['topics', 'skipped']) if (more[name] && !Array.isArray(more[name])) delete more[name];
    if (more.topics) more.topics = more.topics.filter(isRecord).map((t) => ({ ...t, done: t.done === true }));
    if (more.skipped) more.skipped = more.skipped.filter(isRecord).map((k) => ({ id: k.id || k.phase, reason: k.reason || '—' }));
    // a field somebody added by hand is not lost
    const other = Object.keys(s).filter((k) => !SHORT.includes(k) && !LONG[k]);
    if (other.length) more.notes = other.map((k) => ({ title: k, text: typeof s[k] === 'string' ? s[k] : JSON.stringify(s[k]) }));
    if (Object.keys(more).length) stages[id] = more;
  }
  return { short, stages };
}

/** The build plan of a stage, from its two files. A `Child «x»` chapter is the work of that session. */
function readBuildPlan(simple, technical, parts) {
  const plan = T.number(T.merge(simple ? T.readPlain(simple) : null, technical ? T.readTechnical(technical) : null));
  if (plan.decisionsText) plan.sources = [plan.sources, plan.decisionsText].filter(Boolean).join('\n');
  delete plan.decisionsText;
  for (const letter of plan.letters) {
    const child = /(?:Child|Figlia)\s+«([^»]+)»/i.exec(`${letter.title}`);
    const part = child && (parts || []).find((p) => slug(p) === slug(child[1]));
    if (!part) continue;
    letter.more = [letter.more, letter.title].filter(Boolean).join('\n');
    Object.assign(letter, { title: part, session: part });
  }
  plan.letters.sort((a, b) => (a.id < b.id ? -1 : 1));
  return some(plan);
}

/** The plain plan a child session of an old project ticks in its own copy. */
const readPlanFile = (file) => readBuildPlan(read(file), '');

// ---------------------------------------------------------------- decisions

const CHANGE = /^`?([a-z0-9]+(?:-[a-z0-9]+)*)`?\s*(?:\(([^)]*)\))?\s*(?:[—–-]+\s*(?:prima|before)?\s*:?\s*([^]*))?$/i;

function changesOf(value) {
  const out = [];
  for (const piece of String(value || '').split(';').map((s) => s.trim()).filter(Boolean)) {
    const m = CHANGE.exec(piece);
    if (m) out.push(some({ stage: m[1], date: (DATE.exec(m[2] || '') || [])[0], before: m[3] || '—' }));
    else if (out.length) out[out.length - 1].before += `; ${piece}`; // a `;` inside the old choice
  }
  return out;
}

const REJECTED = /^([^]+?)\s+[—–]\s+([^]+)$/;
const NONE = /^(?:-|—|–|none|n\/a|nessun[ao]?)$/i;

function fromAtom(atom) {
  const when = DATE.exec(atom.decided_on || '');
  const tidy = (s) => String(s || '').replace(/^[\s,;.:·—–-]+|[\s,;:·—–-]+$/g, '');
  const YES = /^(?:sì|si|yes|true)(?![\p{L}\p{N}])/iu;
  const { cost = '', who = '' } = atom.beside || {};
  const asides = [tidy((atom.decided_on || '').replace(DATE, '')), tidy(who), YES.test(atom.important || '') ? tidy(atom.important.replace(YES, '')) : ''];
  return some({
    id: atom.id, question: atom.question, title: atom.title || atom.question, short: atom.brief, more: atom.more,
    important: YES.test(atom.important || '') || undefined,
    choice: atom.choice, why: [atom.rationale, ...asides].filter(Boolean).join('\n'), change_cost: cost,
    rejected: (atom.rejected || []).map((r) => { const m = REJECTED.exec(r); return m ? { what: m[1], why: m[2] } : { what: r }; }),
    hard: atom.reversibility === 'one-way', by: atom.decided_by, date: when ? when[0] : undefined,
    stage: atom.stage, topic: atom.topic, changes: changesOf(atom.changed),
    depends_on: (atom.depends_on || []).map((d) => d.replace(/`/g, '')).filter((d) => !NONE.test(d)),
    facts: [atom.facts, ...(atom.used_by || []).filter((u) => !NONE.test(u)).map((u) => `Usata da: ${u}`)].filter(Boolean).join('\n'),
  });
}

const COVERS = /^(?:What it covers|Cosa copre|What the user gets|Che cosa riceve l['’]utente|Cosa riceve l['’]utente|Purpose|Scopo)$/i;
const ENDS = /^(?:Who writes(?: it)?, who reads(?: it)?|Chi lo scrive, chi lo legge|Between|Tra chi)$/i;
const SHAPE = /^(?:Shape|Forma|Schema)$/i;
const NOTES = /^(?:Notes?|Note)$/i;
const LISTS = /^(?:Decisions|Decisioni|Details|Dettagli|Links|Collegamenti|Added for .*|Aggiunt[ao] per .*)$/i;
const SIGNED = /\s*(?:(Federico|Claude)[;,.]?\s+)?(\d{4}-\d{2}-\d{2})\.?\s*$/;

/** `- **Title** — words. Who; 2026-12-01`, one note for each bullet; what is no bullet is one more. */
function readNotes(text) {
  const { items, rest } = T.readItems(text.split('\n'));
  const notes = items.map((item) => {
    const m = /^\*\*([^]+?)\*\*[\s:—–-]*([^]*)$/.exec(item);
    const body = m ? m[2] : item;
    const sign = SIGNED.exec(body);
    const words = (sign ? body.slice(0, sign.index) : body).trim();
    return some({ title: m && words ? m[1] : undefined, text: words || (m ? m[1] : body), by: sign ? sign[1] : undefined, date: sign ? sign[2] : undefined });
  });
  return rest ? [...notes, { text: rest }] : notes;
}

const KEY_LINE = /^[-*+]\s+\**[^*:]{1,80}\**\s*:/;
const LABELLED = /\*\*([^*]{2,80}?):\*\*\s*/g;

/** What a decision says after its keys, id → notes: «**Accepted risk:** …», a paragraph, a table. */
function asides(text) {
  const out = new Map();
  let id = '';
  let last = false; // a key is open: the indented lines are its own
  for (const line of text.split('\n')) {
    const h = /^ {0,3}(#{1,6})\s+(\S+)/.exec(line);
    if (h) { id = h[1].length === 3 ? h[2] : h[1].length > 3 ? id : ''; last = false; if (h[1].length <= 3) continue; }
    if (!id) continue;
    if (KEY_LINE.test(line)) { last = true; continue; }
    if (last && /^\s+\S/.test(line)) continue;
    if (line.trim()) last = false;
    out.set(id, [...(out.get(id) || []), line]);
  }
  return new Map([...out].map(([k, lines]) => [k, notesOf(lines.join('\n').trim())]).filter(([, n]) => n.length));
}

/** A paragraph cut at its labels: one note for «Accepted risk», one for «Doubts». */
function notesOf(text) {
  return text.split(/\n{2,}/).filter((p) => p.trim()).flatMap((part) => {
    const at = [...part.matchAll(LABELLED)];
    if (!at.length || at[0].index > 0) return [{ text: part.trim() }];
    return at.map((m, i) => ({ title: m[1].trim(), text: part.slice(m.index + m[0].length, at[i + 1] ? at[i + 1].index : undefined).trim() || '—' }));
  });
}

const withoutBlocks = (text) => {
  const { atoms } = parseDecisionBlocks(text);
  const ids = new Set(atoms.map((a) => a.id));
  const out = [];
  let skip = false;
  for (const line of text.split('\n')) {
    const h = /^ {0,3}(#{1,6})\s+(\S+)/.exec(line);
    if (h) skip = h[1].length === 3 && ids.has(h[2]);
    if (!skip) out.push(line);
  }
  return out.join('\n').trim();
};

/** One file of the decisions folder: its decisions, and what it says around them. */
function readUnit(vault, rel, data) {
  const meta = unitOf(rel) || { scope: 'foundation', unit: path.basename(rel, '.md') };
  const text = read(path.join(vault, rel));
  const f = fileParts(text);
  const name = meta.unit.split('/').pop();
  const isContract = meta.scope === 'contract';
  const place = isContract ? data.contracts.contracts : data.decisions.areas;
  const id = idOf(name);
  let home = place.find((p) => p.id === id);
  if (!home) { home = isContract ? { id, title: name, notes: [] } : { id, name, notes: [] }; place.push(home); }
  const heading = f.name.replace(/^[A-Z0-9_-]+\s+[—–-]\s+/, ''); // «LOANS — how a book is lent»
  if (!/--details\.md$/i.test(rel) && (f.title || heading)) home[isContract ? 'title' : 'name'] = f.title || heading;
  if (f.tags.includes('needs-review')) home.notes.push({ title: 'needs-review', text: 'Segnato come da confermare nel file di prima.' });
  const extra = (title, body) => { if (body) home.notes.push(some({ title, text: body })); };
  extra('', withoutBlocks(f.intro));
  for (const part of f.parts) {
    const body = withoutBlocks(part.text);
    if (!body) continue;
    if (COVERS.test(part.title) || ENDS.test(part.title)) home.words = [home.words, body].filter(Boolean).join('\n');
    else if (NOTES.test(part.title)) home.notes.push(...readNotes(body));
    else if (SHAPE.test(part.title)) extra(part.title, body);
    else if (!LISTS.test(part.title) || !/^(?:[-*]\s*)?(?:\[\[[^\]]+\]\][\s·,.-]*)+$/.test(body)) extra(part.title, body);
  }
  const more = asides(text);
  for (const atom of parseDecisionBlocks(text, { source: rel, words: true }).atoms) {
    data.decisions.decisions.push({ ...fromAtom(atom), ...(more.has(atom.id) && { notes: more.get(atom.id) }), ...(isContract && { type: 'contract' }), about: id });
  }
}

const HARD = /one-way|difficile da cambiare|irreversibil|hard to change/i;
const NOT_HARD = /two-way|facile da cambiare|easy to change/i;
const CHANGED_IN = /(?:cambiat[ao]|changed) in «([^»]+)»\s*(?:\((\d{4}-\d{2}-\d{2})\))?/i;
const BORN_IN = /(?:dalla tappa|from stage) «([^»]+)»/i;
const BY_CLAUDE = /\b(?:decis[oa]|scelt[oa]|decided|chosen) (?:da|by) claude\b/i; // also when it waits for the user's word

/** The bold bullets of the single decisions.md, or of the card: `- **choice** — words; …; date`. */
function readBullets(text, stages, about) {
  const byName = new Map(stages.flatMap((s) => [[s.name, s.id], [s.id, s.id]]));
  const taken = new Set();
  const out = [];
  let stage = '';
  let topic = '';
  let last = null;
  for (const part of T.chapters(text.split('\n'))) {
    const title = plain(part.title);
    if (part.level && part.level <= 2) { stage = title; topic = ''; } else if (part.level) topic = title;
    for (const line of part.body) {
      const m = /^\s*[-*+]\s+(\*\([^]+?\)\*\s+)?\*\*([^]+?)\*\*\s*([^]*)$/.exec(line);
      if (!m) { if (line.trim() && last) last.why = `${last.why}\n${line.trim()}`.trim(); last = line.trim() ? last : null; continue; }
      const choice = plain(m[2]).replace(/[.:]$/, '');
      const words = [m[3].replace(/^[\s:—–-]+/, '').trim(), (m[1] || '').trim()].filter(Boolean).join('\n');
      const gone = CHANGED_IN.exec(words);
      const born = BORN_IN.exec(words);
      const dates = words.match(/\d{4}-\d{2}-\d{2}/g) || [];
      let id = idOf(choice.split(/\s+/).slice(0, 7).join(' ')).slice(0, 60).replace(/-+$/, '');
      while (taken.has(id)) id = `${id}-2`;
      taken.add(id);
      last = some({
        id, question: /\?$/.test(topic) ? topic : undefined, title: choice, choice, why: words || choice, hard: HARD.test(line) && !NOT_HARD.test(line),
        by: BY_CLAUDE.test(words) || (/\bclaude\b/i.test(words) && !/\b(?:federico|utente|user)\b/i.test(words)) ? 'claude' : 'user',
        date: dates[dates.length - 1], stage: byName.get(stage), topic: topic || (byName.has(stage) ? '' : stage), about,
        facts: born ? `Cambia una decisione della tappa «${born[1]}»` : undefined,
      });
      if (gone) last.retired = some({ stage: byName.get(gone[1]), date: gone[2], why: `Cambiata in «${gone[1]}»` });
      out.push(last);
    }
  }
  return out;
}

// ---------------------------------------------------------------- the register of changes

const ENTRY = /^## (\d{4}-\d{2}-\d{2})(?: (\d{2}:\d{2}))? — ([^\n]*?) \/ ([^\n]+)$/;
const DID = { added: 'added', changed: 'changed', removed: 'removed', refused: 'refused', blocked: 'refused', denied: 'refused' };

function readAudit(text) {
  const entries = [];
  for (const line of text.split('\n')) {
    const head = ENTRY.exec(line);
    if (head) { entries.push({ at: head[2] ? `${head[1]}T${head[2]}` : head[1], what: 'changed', id: head[4].trim(), about: head[3] }); continue; }
    const last = entries[entries.length - 1];
    if (!last) continue;
    for (const piece of line.replace(/^- /, '').split(/ · (?=\*\*)/)) {
      const m = /^\*\*([a-z ]+):\*\*\s*([^]*)$/i.exec(piece.trim());
      if (!m) { if (piece.trim()) last.why = [last.why, piece.trim()].filter(Boolean).join('\n'); continue; }
      const value = m[2].replace(/^`([^]*)`$/, '$1');
      if (m[1] === 'what') {
        const w = /^([a-z]+)[^—]*(?:— choice `([^]*)`)?/.exec(m[2]);
        last.what = DID[w[1]] || 'changed';
        last.choice = w[2] || (DID[w[1]] ? undefined : m[2]);
      } else if (m[1] === 'was') last.before = value;
      else if (m[1] === 'decided by') last.by = value;
      else if (m[1] === 'reversibility') last.hard = value === 'one-way';
      else if (['why', 'who', 'status', 'session'].includes(m[1])) last[m[1]] = value;
      else if (m[1] === 'source') last.about = value;
      else last.why = [last.why, piece.trim()].filter(Boolean).join('\n');
    }
  }
  return entries.map(some);
}

// ---------------------------------------------------------------- everything

const GOAL = /^(?:Goal(?: and focus)?|Obiettivo(?: e focus)?)$/i;
const DEFAULTS = /^(?:Global defaults|Valori generali|Defaults)$/i;

function readArchitecture(text, data) {
  if (!text) return;
  const rest = [];
  for (const part of fileParts(text).parts) {
    if (GOAL.test(part.title)) data.architecture.goal = part.text;
    else if (DEFAULTS.test(part.title)) { const { items, rest: more } = T.readItems(part.text.split('\n')); data.architecture.defaults = [...items, ...(more ? [more] : [])]; } else if (part.text) rest.push(part);
  }
  if (rest.length) data.documents['architettura-di-prima'] = { title: 'L’architettura com’era scritta prima', words: 'Componenti, dipendenze ed elenchi della cartella delle decisioni, prima del passaggio ai dati.', sections: rest };
}

const SERVICE = /(?:^|\/)(?:_index|_audit|README)\.md$/i; // lists that say nothing of their own, and the register

function convert(projectDir) {
  const dir = files.root(projectDir);
  const data = files.load(projectDir);
  Object.assign(data, { stages: {}, plans: {}, documents: {}, history: [], converted: true, context: null });
  data.decisions = { areas: [], decisions: [], dismissed: [] };
  data.architecture = { groups: [], elements: [] };
  data.contracts = { contracts: [], paths: [] };
  const done = new Set(['context.md']);

  const old = json(path.join(dir, 'plan.json'));
  const { short, stages } = readStages(old);
  data.plan = old ? { version: files.VERSION, project: word(old.project) || path.basename(projectDir), stages: short } : null;
  data.stages = stages;

  const cardFile = path.join(dir, 'context.md');
  const cardText = read(cardFile);
  const card = cardText && readCard(cardText, fs.statSync(cardFile).mtime.toISOString().slice(0, 10));
  if (card) data.context = card.card;

  for (const rel of markdownUnder(path.join(dir, 'plans')).map((f) => `plans/${f}`)) {
    const id = path.basename(rel).replace(/(?:--technical|-?-tecnico|-piano-tecnico)?\.md$/i, '');
    if (!stages[id] && !short.some((s) => s.id === id)) continue;
    done.add(rel);
    if (data.plans[id]) continue;
    const technical = [`${id}--technical.md`, `${id}--tecnico.md`, `${id}-tecnico.md`, `${id}-piano-tecnico.md`].find((f) => fs.existsSync(path.join(dir, 'plans', f)));
    data.plans[id] = readBuildPlan(read(path.join(dir, 'plans', `${id}.md`)), technical ? read(path.join(dir, 'plans', technical)) : '', stages[id] && stages[id].parts);
  }

  readOldJson(dir, data);

  const vault = findVaultRoot(projectDir);
  const inside = vault ? path.relative(dir, vault).replace(/\\/g, '/') : '';
  if (vault) readVault(vault, inside.startsWith('..') ? null : inside, data, done);

  const bullets = [];
  const single = read(path.join(dir, 'decisions.md'));
  if (single) { done.add('decisions.md'); bullets.push(...readBullets(single, short, 'progetto')); }
  if (card && card.decisions) bullets.push(...readBullets(card.decisions, short, 'progetto'));
  const isKnown = (b) => data.decisions.decisions.some((d) => d.id === b.id && d.choice === b.choice);
  for (const b of bullets) if (!isKnown(b)) data.decisions.decisions.push(b);
  data.renamed = freeIds(data.decisions.decisions);
  if (bullets.length) data.decisions.areas.push({ id: 'progetto', name: 'Decisioni del progetto' });

  for (const rel of markdownUnder(dir)) {
    const text = done.has(rel) ? '' : read(path.join(dir, rel));
    if (text.trim()) addDocument(data, rel, text);
  }
  return data;
}

/** Notes, findings and test counts were JSON already, each in a place of its own. */
function readOldJson(dir, data) {
  const take = (rel) => {
    const { value, broken } = files.readFile(path.join(dir, rel));
    if (broken) data.broken.push({ file: rel, why: broken, local: true });
    return value;
  };
  data.notes = { notes: [], ...take('notes.json') };
  for (const folder of ['reviews', 'checks']) for (const name of markdownUnder(path.join(dir, folder), '', (n) => n.endsWith('.json'))) {
    const value = take(`${folder}/${name}`);
    const stage = name.slice(0, -5).split('--')[0];
    if (value && !data.plan?.stages.some((s) => s.id === stage)) data.broken.push({ file: `${folder}/${name}`, why: 'its stage is not in the plan', local: true });
    else if (value) data[folder][name.slice(0, -5)] = folder === 'reviews' ? { findings: [], ...value } : { ...value, groups: byLetter(value.groups) };
  }
}

/** Two files could use the same id: the second decision takes a number, in the links of its own file too. */
function freeIds(list) {
  const taken = new Set(list.map((d) => d.id));
  const seen = new Set();
  const renamed = [];
  for (const d of list) {
    if (!seen.has(d.id)) { seen.add(d.id); continue; }
    const old = d.id;
    let n = 2;
    while (taken.has(`${old}-${n}`)) n++;
    d.id = `${old}-${n}`;
    taken.add(d.id);
    renamed.push([old, d.id, d.about]);
    for (const x of list) if (x.about === d.about && x.type === d.type && x.depends_on) x.depends_on = x.depends_on.map((r) => (r === old ? d.id : r));
  }
  return renamed;
}

/** What the old folders hold that is neither text nor made again from it: modules.json, the atoms.json of the first format. */
function otherFiles(projectDir) {
  const vault = findVaultRoot(projectDir);
  if (!vault) return [];
  const others = markdownUnder(vault, '', (name) => /\.[a-z0-9]+$/i.test(name) && !isMarkdown(name));
  return others.filter((f) => !/^(?:_index|Vocabulary)\//.test(f)).map((f) => `${path.basename(vault)}/${f}`);
}

function readVault(vault, inside, data, done) {
  const claim = (rel) => { if (inside !== null) done.add(inside ? `${inside}/${rel}` : rel); };
  for (const rel of markdownUnder(vault)) {
    if (SERVICE.test(rel)) { claim(rel); continue; }
    if (rel === '_architecture.md') { claim(rel); readArchitecture(read(path.join(vault, rel)), data); continue; }
    if (unitOf(rel) || rel === 'management-info.md') { claim(rel); readUnit(vault, rel, data); continue; }
    if (inside !== null) continue; // the loop on blueprint/ makes it a document
    const text = read(path.join(vault, rel));
    if (text.trim()) addDocument(data, rel, text);
  }
  data.history = readAudit(read(path.join(vault, '_audit.md')));
  const dismissed = json(path.join(vault, 'Vocabulary', 'dismissed.json'));
  for (const d of dismissed && Array.isArray(dismissed.entries) ? dismissed.entries : []) {
    data.decisions.dismissed.push(some({ id: idOf(d.id || d.title || 'finding'), title: d.title, date: (DATE.exec(d.date || '') || [])[0], reason: d.reason || d.note || JSON.stringify(d) }));
  }
  for (const place of [...data.decisions.areas, ...data.contracts.contracts]) if (!place.notes.length) delete place.notes;
}

/** The data of any project: as it is, or read from its Markdown, in memory (then `converted` is true). */
const loadAny = (projectDir) => (files.isStore(projectDir) ? files.load(projectDir) : convert(projectDir));

module.exports = { convert, loadAny, readPlanFile, markdownUnder, otherFiles };
