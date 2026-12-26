/*
 * The proof that a conversion lost nothing: every line of the old Markdown is looked for, word by
 * word, in the new data. Used by the `convert` command, which shows what it does not find, and by
 * the tests.
 *
 *   lost(projectDir, data) -> [{ file, line, text }]
 *
 * Titles and labels the new format has as fields («Choice», «Global constraints») are not looked
 * for, nor is what the old files repeated: lists of links, the derived index.
 */
const fs = require('fs');
const path = require('path');
const { markdownUnder } = require('./convert');
const { findVaultRoot } = require('../hooks/lib/common');
const { proseLines } = require('../hooks/lib/decisions');
const files = require('./files');

const SKIP = /(?:^|\/)(?:_index|_audit)\.md$/i;
const words = (s) => (String(s).normalize('NFC').toLowerCase().match(/[\p{L}\p{N}_$]+/gu) || []);
const flat = (s) => ` ${words(s).join(' ')} `;

// what a line begins with that is now a field, a name or a mark
const LEAD = [
  /^\s*(?:#{1,6}\s+|>\s+|[-*+]\s+(?:\[[ xX]\]\s+)?|\d{1,3}[.)]\s+)/,
  /^\**(?:Task\s+)?[A-Z]{0,2}\d+(?:\.\d+)?(?:\/[A-Z]{0,2}\d+)?\s*(?:\([^)]*\))?\s*[.:]?\**\s+/,
  /^[A-Z]{1,2}\.\s+/, /^[a-z0-9]+(?:-[a-z0-9]+)*\s+[—–-]\s+/, /^(?:Piano|Plan|Context|Contesto)\s+[—–-]\s+/i,
  /^\**Tests?\**\s*\(.*?\)\s*:\s*/i,
  /^\**(?:Tests?|Finit[ao] quando|Done when|Files?|Interfaces?|Interfacce|Consumes|Produces|Uses|Gives|Usa|Dà|Goal|Obiettivo|Approach|Approccio|Architecture|Architettura|Tech Stack|Tecnologie|Tools|Strumenti|Spec|Specifica|Decisions|Decisioni)\b(?:[^:*]{0,60})?\**\s*:?\**\s*/i,
  /^\**(?:Choice|Scelta|Why|Perché|Perche|Rejected|Alternative scartate|Title|Titolo|In short|In breve|More|In più|Topic|Argomento|Facts|Fatti|Depends on|Dipende da|Used by|Usat[ao] da|Changed|Cambiat[ao])\**\s*:\**\s*/i,
  /^\**(?:Size|Dimensione|Difficulty|Difficoltà|Pace|Ritmo|Confirmed|Confermat[ao])\**\s*:\**\s*/i,
];
// a value the new data writes in another way: what is beside it is looked for
const VALUE = /^\s*[-*+]\s+\**(?:Reversibility|Reversibilit[àa]|Decided by|Deciso da|Stage|Tappa|Important|Importante)\**\s*:[\s*`]*[\p{L}\p{N}-]*[\s*`]*(?:\(?\d{4}-\d{2}-\d{2})?/iu;
const LINKS = /^\s*(?:[-*+]\s*)?(?:\[\[[^\]]+\]\][\s·,.;-]*)+$/;
const RULER = /^[\s|:*_`~=-]*$/;
const HEADING = /^\s{0,3}#{1,6}\s/;
// titles that are now a field, or the name of the file's kind
const FIELD = /^(?:.*(?:technical|implementation|tecnico) plan|.* — piano tecnico|piano — .*|plan — .*|.* — (?:dettagli decisi da claude|details decided by claude|details|dettagli)|global constraints|rules for every task|review focus|vincoli globali|regole per ogni task|punti da sorvegliare nella review|answers|risposte|decisions|decisioni|what it covers|cosa copre|what the user gets|(?:che )?cosa riceve l['’]utente|who writes it, who reads it|chi lo scrive, chi lo legge|global defaults|valori generali|valori di default globali|scelte valide ovunque|impostazioni comuni|components and how they talk|componenti e come comunicano|dependency graph|grafo delle dipendenze|baseline|base di partenza|goal(?: and focus)?|obiettivo(?: e focus)?|notes?|note|links|collegamenti|added for .*|aggiunt[aeio] per .*)$/i;
const CHANGE = /^[a-z0-9-]+\s+\([^)]*\)\s*[—–-]+\s*(?:prima|before)?\s*/i;

function haystack(data) {
  const out = [];
  const walk = (v) => { if (typeof v === 'string') out.push(v); else if (v && typeof v === 'object') Object.values(v).forEach(walk); };
  ['context', 'plan', 'stages', 'plans', 'decisions', 'architecture', 'contracts', 'documents'].forEach((k) => walk(data[k]));
  return flat(out.join('\n'));
}

/** The line as it is, then with one lead after another taken off: found at any point is found. */
function isThere(line, hay) {
  let rest = line;
  for (let i = 0; i <= LEAD.length; i++) {
    if (!words(rest).length || hay.includes(flat(rest))) return true;
    if (i < LEAD.length) rest = rest.replace(LEAD[i], '');
  }
  if (hay.includes(flat(rest.replace(CHANGE, '')))) return true;
  // a line cut in fields: every piece must be somewhere
  const pieces = rest.split(/;|\s[—–·]\s|\*\*|\)\s*:|\s\(|:\s/).map((p) => p.replace(CHANGE, '')).filter((p) => words(p).length);
  return pieces.length > 1 && pieces.every((p) => hay.includes(flat(p)) || words(p).every((w) => /^(?:\d{4}|\d{2}|federico|claude|utente|user|dedotta|deduced|not|needed|non|serve|open|aperto|test|decisa|x)$/.test(w)));
}

function lost(projectDir, data) {
  const dir = files.root(projectDir);
  const vault = findVaultRoot(projectDir);
  const old = markdownUnder(dir).map((f) => [f, path.join(dir, f)]);
  if (vault && path.relative(dir, vault).startsWith('..')) old.push(...markdownUnder(vault).map((f) => [f, path.join(vault, f)]));
  const hay = haystack(data);
  return old.filter(([f]) => !SKIP.test(f)).flatMap(([file, full]) => {
    const text = fs.readFileSync(full, 'utf8').replace(/^\uFEFF?---\r?\n[^]*?\r?\n---\r?\n/, (m) => m.replace(/[^\n]/g, ''));
    return proseLines(text, { keepCode: true }).flatMap((whole, i) => {
      const line = whole.replace(VALUE, '');
      if (RULER.test(line) || LINKS.test(line) || (HEADING.test(line) && FIELD.test(line.replace(/^[\s#]+/, '').trim())) || isThere(line, hay)) return [];
      return [{ file, line: i + 1, text: whole.trim() }];
    });
  });
}

module.exports = { lost };
