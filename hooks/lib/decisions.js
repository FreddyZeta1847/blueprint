/*
 * Blueprint — the Markdown decision-block parser (spec A2) and the vault-path → unit map (A1).
 *
 * The Markdown is the single source of a decision. Every decision is a level-3 heading
 * `### <id> — <question>` followed by a bullet list with fixed keys (Choice, Reversibility,
 * Decided by, Why, Rejected, Depends on, Used by, Facts, and the optional v3 Stage — Italian
 * aliases accepted). This module turns that text into atoms (the JSON shape the checks compare,
 * kept in memory only) and into a list of problems, so a block written wrong is reported instead
 * of silently disappearing. Unknown keys are ignored.
 *
 * Used by: hooks/lib/vault.js (atoms for the checks and _index/decisions.json),
 * hooks/one-way-guard.js (the floor on Markdown writes).
 */

const DECIDED_BY_STATUS = {
  user: 'ratified',
  claude: 'agent-approved',
  rule: 'locked',
  discovery: 'inferito',
  inherited: 'ereditato-ignoto',
};

// Italian values of "Deciso da", for a vault written in Italian → the canonical English value.
// `claude` is the same word in both languages.
const DECIDED_BY_ALIASES = {
  utente: 'user',
  regola: 'rule',
  scoperta: 'discovery',
  ereditata: 'inherited',
};

// normalized key text → canonical field
const KEY_ALIASES = {
  choice: 'choice',
  scelta: 'choice',
  reversibility: 'reversibility',
  'reversibilità': 'reversibility',
  reversibilita: 'reversibility',
  'decided by': 'decided_by',
  'deciso da': 'decided_by',
  rejected: 'rejected',
  'alternative scartate': 'rejected',
  why: 'why',
  'perché': 'why',
  perche: 'why',
  'perchè': 'why',
  'depends on': 'depends_on',
  'dipende da': 'depends_on',
  'used by': 'used_by',
  'usata da': 'used_by',
  'usato da': 'used_by',
  facts: 'facts',
  fatti: 'facts',
  stage: 'stage',          // v3: the plan stage (blueprint/plan.json id) that took the decision
  tappa: 'stage',
  topic: 'topic',          // 3.8.0: the topic of the stage it belongs to, for the view by stage
  argomento: 'topic',
  changed: 'changed',      // 3.8.0: `<stage id> (date) — before <old choice>`, one per change, `;` between
  cambiata: 'changed',
  cambiato: 'changed',
  title: 'title',          // 3.11.0: the decision's words for people, shown by the panel and the reader's page
  titolo: 'title',
  'in short': 'brief',
  'in breve': 'brief',
  more: 'more',
  'in più': 'more',
  'in piu': 'more',
  important: 'important',
  importante: 'important',
};
// common words in any list: alone they do not make a section a decision
const WORDS = new Set(['title', 'brief', 'more', 'important']);

const LIST_FIELDS = new Set(['rejected', 'depends_on', 'used_by']);
const REQUIRED = [
  ['choice', 'Choice'],
  ['reversibility', 'Reversibility'],
  ['decided_by', 'Decided by'],
  ['why', 'Why'],
];
const EMPTY_VALUES = new Set(['', '-', '—', '–', 'none', 'n/a', 'na', 'nessuna', 'nessuno']);
const ID_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

// ---------------------------------------------------------------- line-level helpers

// [^] and not a dot: a dot stops at U+2028, which a text copied from a chat may hold
const LINE_END_RE = /\r\r\n|\r\n|\r|\n/;
const HEADING_RE = /^ {0,3}(#{1,6})\s+([^]*)$/;
const FENCE_RE = /^\s*(`{3,}|~{3,})([^]*)$/;
const TITLE_RE = /^(\S+)\s+(?:—|–|-{1,2})\s+([^]+)$/;
const BULLET_RE = /^(\s*)[-*+]\s+([^]*)$/;
const KEY_RE = /^\*{0,2}([^*:]{1,80}?)\*{0,2}\s{0,9}:/;

/** { level, title } of a heading line, or null; the closing hashes are not part of the title. */
function headingOf(line) {
  const m = HEADING_RE.exec(line);
  if (!m) return null;
  let body = m[2].trim();
  let end = body.length;
  while (body[end - 1] === '#') end--;
  if (end === 0 || /\s/.test(body[end - 1] || '')) body = body.slice(0, end).trimEnd();
  return { level: m[1].length, title: body };
}

/** The key a bullet begins with, and its value, or null. */
function keyOf(words) {
  const m = KEY_RE.exec(words.slice(0, 100));
  return m ? { key: m[1], value: words.slice(m[0].length).trimStart().replace(/^\*{1,2}/, '').trim() } : null;
}

/** The mark of a fence that opens on this line; code closed on its own line opens nothing. */
function opens(line) {
  const m = FENCE_RE.exec(line);
  return m && !(m[1][0] === '`' && m[2].includes('`')) ? m[1] : null;
}

/** A fence closes with its own mark, at least as long, alone on its line. */
function closes(line, mark) {
  const m = FENCE_RE.exec(line);
  return Boolean(m) && m[1][0] === mark[0] && m[1].length >= mark.length && !m[2].trim();
}

/**
 * Which lines are code. A fence nobody closes hides nothing: better to read a decision in what
 * looks like code than to let one pass unseen. Linear: the longest closing mark still ahead, per
 * character, says at once whether a fence will ever close.
 */
function codeLines(lines) {
  const code = new Set();
  const ahead = { '`': new Array(lines.length + 1).fill(0), '~': new Array(lines.length + 1).fill(0) };
  for (let i = lines.length - 1; i >= 0; i--) {
    ahead['`'][i] = ahead['`'][i + 1];
    ahead['~'][i] = ahead['~'][i + 1];
    const m = FENCE_RE.exec(lines[i]);
    if (m && !m[2].trim()) ahead[m[1][0]][i] = Math.max(ahead[m[1][0]][i], m[1].length);
  }
  for (let i = 0; i < lines.length; i++) {
    const mark = opens(lines[i]);
    if (!mark || ahead[mark[0]][i + 1] < mark.length) continue;
    let end = i + 1;
    while (!closes(lines[end], mark)) end++;
    for (let n = i; n <= end; n++) code.add(n);
    i = end;
  }
  return code;
}

/**
 * The lines of a text as a reader of Markdown sees its prose: code and HTML comments emptied. A
 * comment nobody closes hides nothing, like a fence. `keepCode`: only the comments go.
 */
function proseLines(text, { keepCode = false } = {}) {
  const lines = String(text || '').replace(/^\uFEFF/, '').split(LINE_END_RE);
  const code = codeLines(lines);
  // a `<!--` quoted in a code span opens nothing: it is looked for with the spans blanked out
  const seen = lines.map((line) => line.replace(/`[^`]*`/g, (m) => ' '.repeat(m.length)));
  let lastClose = -1;
  seen.forEach((line, i) => { if (!code.has(i) && line.includes('-->')) lastClose = i; });
  let inside = false;
  return lines.map((line, i) => {
    if (code.has(i)) return keepCode ? line : '';
    let at = 0;
    let kept = '';
    for (;;) {
      if (inside) {
        const end = seen[i].indexOf('-->', at);
        if (end < 0) return kept;
        at = end + 3;
        inside = false;
      }
      const open = seen[i].indexOf('<!--', at);
      const closedHere = open >= 0 && seen[i].indexOf('-->', open + 4) >= 0;
      if (open < 0 || (!closedHere && lastClose <= i)) return kept + line.slice(at);
      kept += line.slice(at, open);
      at = open + 4;
      inside = true;
    }
  });
}

function normalizeKey(raw) {
  return raw.trim().toLowerCase().replace(/\s+/g, ' ');
}

function cleanValue(value) {
  return value.replace(/\s+/g, ' ').trim();
}

function splitList(field, value) {
  const separator = field === 'rejected' ? /;/ : /[,;]/;
  return value
    .split(separator)
    .map((v) => v.trim())
    .filter((v) => !EMPTY_VALUES.has(v.toLowerCase()));
}

/** Split text into sections that start at a level-3 heading, skipping fenced code. */
function headingSections(lines) {
  const sections = [];
  const code = codeLines(lines);
  let current = null;

  lines.forEach((line, index) => {
    if (code.has(index)) return; // a fence ends nothing, but its content is ignored

    const heading = headingOf(line);
    if (heading) {
      if (current) sections.push(current);
      current = heading.level === 3 ? { title: heading.title, line: index + 1, body: [] } : null;
      return;
    }
    if (current) current.body.push({ text: line, line: index + 1 });
  });
  if (current) sections.push(current);
  return sections;
}

/** Read the bullet list under one heading into { field: rawValue | [items] }. */
function readFields(body) {
  const fields = {};
  let last = null;        // { field, indent }
  for (const { text } of body) {
    if (!text.trim()) continue;
    const bullet = text.match(BULLET_RE);
    if (bullet) {
      const indent = bullet[1].length;
      const kv = keyOf(bullet[2]);
      const field = kv ? KEY_ALIASES[normalizeKey(kv.key)] : undefined;
      if (field && (!last || indent <= last.indent)) {
        fields[field] = { value: kv.value, items: [] };
        last = { field, indent };
        continue;
      }
      if (last && indent > last.indent) {
        fields[last.field].items.push(cleanValue(bullet[2]));
        continue;
      }
      last = null;        // an unrelated bullet ends the current key
      continue;
    }
    if (last && /^\s{2,}\S/.test(text)) {
      fields[last.field].value += ' ' + text.trim();   // a wrapped continuation line
    }
  }
  return fields;
}

// ---------------------------------------------------------------- the parser

function problem(problems, source, line, id, message) {
  problems.push({ source: source || '', line, id, message });
}

/**
 * Parse every decision block in a Markdown text.
 * `words` adds what only the person reads (More, Important): the converter of store/ wants it.
 * @returns {{ atoms: object[], problems: {source,line,id,message}[] }}
 */
function parseDecisionBlocks(markdown, { source = '', words = false } = {}) {
  const text = String(markdown || '').replace(/^﻿/, '');
  const lines = text.split(LINE_END_RE);
  const atoms = [];
  const problems = [];
  const seen = new Set();

  for (const section of headingSections(lines)) {
    const fields = readFields(section.body);
    if (Object.keys(fields).every((f) => WORDS.has(f))) continue;      // a heading with no decision keys is just prose

    const title = section.title.match(TITLE_RE);
    if (!title) {
      problem(problems, source, section.line, section.title,
        'has decision keys but the heading is not `### <id> — <question>`');
      continue;
    }
    const id = title[1];
    const question = title[2].trim();
    const where = section.line;

    if (!ID_RE.test(id)) problem(problems, source, where, id, 'the id must be lowercase kebab-case (e.g. `db-engine`)');
    if (seen.has(id)) problem(problems, source, where, id, 'this id appears more than once in the same place');
    seen.add(id);

    const value = (field) => {
      const f = fields[field];
      if (!f) return '';
      if (LIST_FIELDS.has(field)) return f;            // handled separately
      return cleanValue([f.value, ...f.items].filter(Boolean).join(' '));
    };
    const list = (field) => {
      const f = fields[field];
      if (!f) return [];
      return [...splitList(field, f.value), ...f.items.filter((v) => !EMPTY_VALUES.has(v.toLowerCase()))];
    };

    for (const [field, label] of REQUIRED) {
      if (!value(field)) problem(problems, source, where, id, `missing **${label}**`);
    }

    const choice = value('choice');
    // dressed or with a note («`one-way`», «**one-way** (data)», «One way.») it says the same
    const rawReversibility = value('reversibility');
    const said = rawReversibility.replace(/[`*]/g, '').trim().toLowerCase();
    const reversibility = /^one[\s_-]?way\b/.test(said) ? 'one-way' : /^two[\s_-]?way\b/.test(said) ? 'two-way' : said.replace(/[\s_]+/g, '-');
    if (rawReversibility && reversibility !== 'one-way' && reversibility !== 'two-way') {
      problem(problems, source, where, id, `**Reversibility** must be \`one-way\` or \`two-way\` (found \`${rawReversibility}\`)`);
    }

    const rawDecidedBy = value('decided_by').replace(/\*/g, '');
    const decidedMatch = rawDecidedBy.match(/^`?([A-Za-z-]+)`?\s*(?:\(([^)]*)\))?/);
    const decidedRaw = decidedMatch ? decidedMatch[1].toLowerCase() : '';
    const decidedBy = DECIDED_BY_ALIASES[decidedRaw] || decidedRaw;
    const status = DECIDED_BY_STATUS[decidedBy];
    if (rawDecidedBy && !status) {
      problem(problems, source, where, id,
        `**Decided by** must be one of ${Object.keys(DECIDED_BY_STATUS).map((k) => `\`${k}\``).join(', ')} (found \`${rawDecidedBy}\`)`);
    }

    const rejected = list('rejected');
    if (reversibility === 'one-way' && !rejected.length) {
      problem(problems, source, where, id, 'a one-way decision needs **Rejected** (the alternatives it beat)');
    }
    if (reversibility === 'one-way' && decidedBy === 'claude') {
      problem(problems, source, where, id,
        'a one-way decision cannot be decided by claude — ask the user, then write `Decided by: user` (`Deciso da: utente`)');
    }

    if (!choice) continue;                              // nothing to compare without a choice

    const atom = {
      id,
      axis: id,
      question,
      choice,
      rejected,
      rationale: value('why'),
      reversibility: reversibility || undefined,
      decided_by: decidedBy || undefined,
      status,
      depends_on: list('depends_on'),
      used_by: list('used_by'),
      source,
    };
    if (decidedMatch && decidedMatch[2]) atom.decided_on = decidedMatch[2].trim();
    const facts = value('facts');
    if (facts) atom.facts = facts;
    const stage = value('stage').replace(/`/g, '').trim();
    if (stage) atom.stage = stage;
    for (const field of ['topic', 'changed', 'title', 'brief', ...(words ? ['more', 'important'] : [])]) if (value(field)) atom[field] = value(field);
    if (words) {
      const beside = (raw) => raw.replace(/[`*]/g, '').replace(/^[\s.,;:·—–()-]+/, '').trim();
      atom.beside = { cost: beside(rawReversibility.replace(/^[\s`*]*(?:one|two)[\s_-]?way\b/i, '')), who: beside(rawDecidedBy.slice(decidedMatch ? decidedMatch[0].length : 0)) };
    }
    atoms.push(atom);
  }

  return { atoms, problems };
}

// ---------------------------------------------------------------- vault paths → units

/**
 * Map a vault-relative POSIX path (a .md or atoms.json) to the unit it belongs to.
 * Returns null for files that hold no decisions (index files, stray files).
 *   foundations/<AREA>/*.md          → unit foundations/<AREA>
 *   foundations/INTEGRATIONS/<S>.md  → unit foundations/INTEGRATIONS/<S> (one per system)
 *   contracts/<NAME>.md              → unit contracts/<NAME>, folder contracts
 *   contracts/<NAME>/*.md            → unit contracts/<NAME>
 *   sections/<SEC>/*.md              → unit sections/<SEC>
 *   features/<F>/*                   → legacy v1 unit <F>
 */
function unitOf(rel) {
  const parts = String(rel || '').split('/').filter(Boolean);
  if (parts.length < 2) return null;
  const file = parts[parts.length - 1];
  const isMd = file.toLowerCase().endsWith('.md');
  if (!isMd && file !== 'atoms.json') return null;
  // A details file joins its main file's unit (ORDERS-API--details.md → ORDERS-API).
  const stem = file.replace(/\.md$/i, '').replace(/--details$/i, '');

  const [top] = parts;
  if (top === 'foundations' && parts.length === 3) {
    const folder = `foundations/${parts[1]}`;
    if (parts[1] === 'INTEGRATIONS' && isMd) return { scope: 'foundation', folder, unit: `${folder}/${stem}` };
    return { scope: 'foundation', folder, unit: folder };
  }
  if (top === 'contracts' && parts.length === 2) {
    return { scope: 'contract', folder: 'contracts', unit: isMd ? `contracts/${stem}` : 'contracts' };
  }
  if (top === 'contracts' && parts.length === 3) {
    const folder = `contracts/${parts[1]}`;
    return { scope: 'contract', folder, unit: folder };
  }
  if (top === 'sections' && parts.length === 3) {
    const folder = `sections/${parts[1]}`;
    return { scope: 'section', folder, unit: folder };
  }
  if (top === 'features' && parts.length === 3) {
    return { scope: 'feature', folder: `features/${parts[1]}`, unit: parts[1] };
  }
  return null;
}

/** H3: which atoms the Review checks look at. */
function isCheckable(atom) {
  if (!atom) return false;
  if (atom.scope === 'section') return atom.reversibility === 'one-way';
  return true;   // foundation, contract, legacy feature
}

module.exports = { proseLines, headingOf, parseDecisionBlocks, unitOf, isCheckable, DECIDED_BY_STATUS };
