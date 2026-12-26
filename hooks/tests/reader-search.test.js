/*
 * Tests of the reader's search (reader/page/search.js): what can be found and where it leads, found
 * by all its words whatever the accents and the case, and the words lit in what is shown.
 *
 * Run: node --test hooks/tests/reader-search.test.js
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const { entriesOf, find, highlight } = require('../../reader/page/search');

const DATA = {
  plan: { stages: [{ id: 'soci', name: 'Sito dei soci' }] },
  stages: { soci: { goal: 'Le **prenotazioni** dal telefono', topics: [{ name: 'Orari', text: 'Quando è aperto' }] } },
  plans: { soci: { letters: [{ id: 'A', title: 'La lista', words: 'Tutti i corsi', tasks: [{ id: 'A1', title: 'La pagina', steps: [{ id: 'A1.1', title: 'Il calendario' }] }] }] } },
  decisions: { areas: [{ id: 'corsi', name: 'I corsi', words: 'Come si tiene un corso' }], decisions: [{ id: 'posti-liberi', title: 'Posti liberi', short: 'Il posto si libera da solo.', choice: 'dopo un’ora', why: 'nome_lungo del motivo' }] },
  architecture: { elements: [{ id: 'server', name: 'Il server', words: 'Dà i corsi' }] },
  contracts: { contracts: [{ id: 'elenco', title: 'L’elenco', words: 'i corsi di oggi' }], paths: [{ id: 'prenota', name: 'Una prenotazione' }] },
  context: { answers: [{ id: 'goal', text: 'Perché serve alla palestra' }] },
  documents: { costi: { title: 'Quanto costa', words: 'Dieci euro', sections: [{ title: 'Hosting', text: 'riga uno\nl’affitto del server' }, { text: 'coda finale' }] } },
};
const ENTRIES = entriesOf(DATA);
const at = (q, limit) => find(ENTRIES, q, limit).hits.map((h) => h.to);

test('everything the project knows is found, and leads to its page', () => {
  assert.deepEqual(at('calendario'), ['#/stages/soci/plan']);
  assert.deepEqual(at('orari'), ['#/stages/soci']);
  assert.deepEqual(at('dopo un’ora'), ['#/decision/posti-liberi']);
  assert.deepEqual(at('tiene un corso'), ['#/decisions/behaviour/corsi']);
  assert.deepEqual(at('il server'), ['#/architecture/server']);
  assert.deepEqual(at('di oggi'), ['#/contracts/elenco']);
  assert.deepEqual(at('una prenotazione'), ['#/paths/prenota']);
  assert.deepEqual(at('palestra'), ['#/context']);
  assert.deepEqual(at('affitto'), ['#/documents/costi/s0']);
  assert.deepEqual(at('coda'), ['#/documents/costi/s1']);
});

test('the plan of a stage, the architecture as a whole and the questions of the context are found too', () => {
  const data = structuredClone(DATA);
  Object.assign(data.plans.soci, { goal: 'Tutto in un tocco', rules: ['mai un indirizzo'] });
  data.architecture.goal = 'Poca manutenzione';
  const own = entriesOf(data, { q_goal: 'A che cosa serve', architecture: 'Architettura' });
  const to = (q) => find(own, q).hits.map((h) => h.to);
  assert.deepEqual(to('un tocco'), ['#/stages/soci/plan']);
  assert.deepEqual(to('mai un indirizzo'), ['#/stages/soci/plan']);
  assert.deepEqual(to('manutenzione'), ['#/architecture']);
  assert.equal(find(own, 'palestra').hits[0].title, 'A che cosa serve');
});

test('accents, case and underscores do not matter, either way', () => {
  assert.deepEqual(at('PERCHE'), ['#/context']);
  assert.deepEqual(at('perché'), ['#/context']);
  assert.deepEqual(at('nome lungo'), ['#/decision/posti-liberi']);
  assert.deepEqual(at('nome_lungo'), ['#/decision/posti-liberi']);
});

test('every word must be there, in any order; first what has them in its title', () => {
  assert.deepEqual(at('liberi posti'), ['#/decision/posti-liberi']);
  assert.deepEqual(at('liberi palestra'), []);
  assert.equal(at('corsi')[0], '#/decisions/behaviour/corsi');
  assert.ok(at('corsi').length > 3);
});

test('the line shown is the one with the words, without its marks', () => {
  assert.equal(find(ENTRIES, 'telefono').hits[0].text, 'Le prenotazioni dal telefono');
  assert.equal(find(ENTRIES, 'affitto').hits[0].text, 'l’affitto del server');
});

test('a limit, and how many there were; nothing asked, nothing found', () => {
  const many = entriesOf({ ...DATA, documents: Object.fromEntries(Array.from({ length: 50 }, (_, i) => [`d${i}`, { title: `Zeta ${i}` }])) });
  assert.deepEqual([find(many, 'zeta', 40).hits.length, find(many, 'zeta', 40).total], [40, 50]);
  assert.deepEqual(find(ENTRIES, '   '), { hits: [], total: 0 });
  assert.deepEqual(find([], 'x'), { hits: [], total: 0 });
});

test('a big project, and a line of a hundred thousand blanks, are searched quickly', () => {
  const text = `${'Una riga **normale** con `codice` e città.\n'.repeat(30_000)}a${' '.repeat(100_000)}ago`;
  const big = entriesOf({ ...DATA, documents: { big: { title: 'x', sections: [{ text }] } } });
  const t = Date.now();
  assert.equal(find(big, 'citta normale').total, 1);
  assert.equal(find(big, 'ago').total, 1);
  assert.ok(Date.now() - t < 2500, `${Date.now() - t} ms`);
});

test('highlight marks the words and escapes the rest', () => {
  assert.equal(highlight('Perché <b> no', 'perche no'), '<mark>Perché</mark> &lt;b&gt; <mark>no</mark>');
  assert.equal(highlight('a < b', '<'), 'a <mark>&lt;</mark> b');
  assert.equal(highlight('niente', ''), 'niente');
});

test('highlight stays on its letters when a letter folds into none or two', () => {
  assert.equal(highlight('a\u0301bc', 'bc'), 'a\u0301<mark>bc</mark>');
  assert.equal(highlight('İstanbul posto', 'posto'), 'İstanbul <mark>posto</mark>');
});

test('a long line is cut around the first word found', () => {
  const out = highlight(`${'parola '.repeat(60)}ago ${'coda '.repeat(60)}`, 'ago');
  assert.ok(out.includes('<mark>ago</mark>'));
  assert.ok(out.length < 260, String(out.length));
  assert.match(out, /^… .* …$/s);
});
