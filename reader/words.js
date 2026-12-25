/*
 * The reader's words, in Italian and English: the names of the files and groups (reader/project.js),
 * the texts of the page (sent to the browser as they are, see reader/build.js) and the lines of the
 * `blueprint-reader` command. `word(lang, key, vars)` fills `{name}` holes; an unknown key is
 * returned as it is. The phases and stage types use the same words as the panel (hooks/panel/text.ts).
 */

const IT = {
  context: 'Scheda del progetto', decisions: 'Decisioni', details: '{name}: dettagli', techPlan: '{name}: piano tecnico',
  _architecture: 'Architettura', _index: 'Mappa dei file', _sections: 'Elenco delle sezioni', _audit: 'Registro delle scelte',
  '_current-task': 'Discussione in corso', '_doc-rules': 'Regole dei documenti',
  gProject: 'Progetto', gPlans: 'Piani', gFoundations: 'Scelte di fondo', gContracts: 'Contratti', gSections: 'Sezioni', gService: 'Di servizio',

  search: 'Cerca in tutti i file', files: 'File', openFiles: "Apri l'elenco dei file", onPage: 'In questa pagina', citedBy: 'Citata da',
  citedByNone: 'Nessun altro file la nomina.', fFile: 'File', fDate: 'Modificato', fBoxes: 'Caselle', boxes: '{done} di {all}', boxesNone: 'nessuna',
  generated: 'pagina creata dal piano', noFiles: 'Qui non ci sono ancora file da leggere.', noFile: 'Questo file non esiste più.',
  noHits: 'Niente con «{q}». Prova con una parola sola, o controlla come è scritta nei file.', moreHits: 'Le prime {n} righe di {total}: aggiungi una parola per restringere.',
  hard: 'difficile da cambiare', done: 'fatto', todo: 'da fare',

  stages: 'Le tappe', stagesShort: 'Tappe', stagesNone: 'Questo progetto non ha ancora un piano.', stagesIntro: 'Tappe concluse: {done} di {all}.',
  decChangedIn: 'cambiata in «{s}»', decFrom: 'dalla tappa «{s}»', decBefore: 'prima {c}', decGeneral: 'Altre scelte',
  hardPage: 'Difficili da cambiare', hardShort: 'Difficili', hardNone: 'Nessuna scelta difficile da cambiare, per ora.',
  hardIntro: 'Le scelte che, cambiate dopo, costano una migrazione o rompono qualcosa fuori dal codice. Prima di toccarne una, leggi perché è stata presa.',
  st_done: 'conclusa', st_in_progress: 'in corso', st_todo: 'da fare', st_postponed: 'rimandata', due: 'entro il {d}', topicsOf: 'argomenti {done} di {all}',
  seg_done: 'fatta', seg_now: 'in corso', seg_todo: 'da fare', seg_skipped: 'saltata',
  type_discussion: 'discussione', type_implementation: 'implementazione', type_delivery: 'consegna', type_quick_task: 'attività breve',
  ph_plan: 'piano', ph_build: 'costruzione', ph_test: 'test', ph_review: 'revisione',
  ph_first_use: 'prova primo utente', ph_integrate: 'controllo e pubblicazione', ph_proposal: 'proposta', ph_convergence: 'scelta',
  ph_decision: 'decisione', ph_recap: 'rilettura', ph_do: 'fare', ph_check: 'controllo', ph_report: 'resoconto', ph_prepare: 'preparare',
  ph_rehearse: 'prova generale', ph_deliver: 'consegna', ph_feedback: 'parere',

  help: 'Uso: blueprint-reader [cartella] [--at=<file>[:<riga>]] [--no-open]\n\nCrea la pagina che legge la cartella blueprint/ di un progetto e la apre nel browser.\nSenza cartella parte da quella in cui sei e risale fino al progetto.\n\n  --at=…      apre la pagina su un file di blueprint/, alla riga indicata\n  --no-open   crea la pagina senza aprirla\n  --help      questo aiuto',
  noProject: 'Nessun progetto Blueprint in {dir}: manca una cartella blueprint/ con il piano, la scheda o le decisioni.',
  noFolder: 'La cartella {dir} non esiste.', badOption: 'Opzione sconosciuta: {option}. Prova blueprint-reader --help.',
  notOpened: 'Non riesco ad aprire il browser. Apri la pagina a mano.', failed: 'La pagina non è stata creata: {why}',
};

const EN = {
  context: 'Project card', decisions: 'Decisions', details: '{name}: details', techPlan: '{name}: technical plan',
  _architecture: 'Architecture', _index: 'File map', _sections: 'List of sections', _audit: 'Decision log',
  '_current-task': 'Discussion in progress', '_doc-rules': 'Document rules',
  gProject: 'Project', gPlans: 'Plans', gFoundations: 'Foundations', gContracts: 'Contracts', gSections: 'Sections', gService: 'Housekeeping',

  search: 'Search every file', files: 'Files', openFiles: 'Open the list of files', onPage: 'On this page', citedBy: 'Cited by',
  citedByNone: 'No other file names it.', fFile: 'File', fDate: 'Changed', fBoxes: 'Boxes', boxes: '{done} of {all}', boxesNone: 'none',
  generated: 'page made from the plan', noFiles: 'There are no files to read here yet.', noFile: 'This file is gone.',
  noHits: 'Nothing with “{q}”. Try a single word, or check how the files spell it.', moreHits: 'The first {n} lines of {total}: add a word to narrow them.',
  hard: 'hard to change', done: 'done', todo: 'to do',

  stages: 'The stages', stagesShort: 'Stages', stagesNone: 'This project has no plan yet.', stagesIntro: 'Stages completed: {done} of {all}.',
  decChangedIn: 'changed in «{s}»', decFrom: 'from stage «{s}»', decBefore: 'was {c}', decGeneral: 'Other choices',
  hardPage: 'Hard to change', hardShort: 'Hard', hardNone: 'No hard-to-change decision so far.',
  hardIntro: 'The decisions that, changed later, cost a migration or break something outside the code. Before touching one, read why it was made.',
  st_done: 'completed', st_in_progress: 'in progress', st_todo: 'to do', st_postponed: 'postponed', due: 'by {d}', topicsOf: 'topics {done} of {all}',
  seg_done: 'done', seg_now: 'in progress', seg_todo: 'to do', seg_skipped: 'skipped',
  type_discussion: 'discussion', type_implementation: 'implementation', type_delivery: 'delivery', type_quick_task: 'quick task',
  ph_plan: 'plan', ph_build: 'build', ph_test: 'test', ph_review: 'review',
  ph_first_use: 'first use', ph_integrate: 'check and publish', ph_proposal: 'proposal', ph_convergence: 'choice',
  ph_decision: 'decision', ph_recap: 'read-back', ph_do: 'do', ph_check: 'check', ph_report: 'report', ph_prepare: 'prepare',
  ph_rehearse: 'rehearsal', ph_deliver: 'delivery', ph_feedback: 'feedback',

  help: 'Usage: blueprint-reader [folder] [--at=<file>[:<line>]] [--no-open]\n\nMakes the page that reads a project\'s blueprint/ folder and opens it in the browser.\nWithout a folder it starts where you are and climbs up to the project.\n\n  --at=…      open the page at a file of blueprint/, on that line\n  --no-open   make the page without opening it\n  --help      this help',
  noProject: 'No Blueprint project in {dir}: there is no blueprint/ folder with a plan, a card or decisions.',
  noFolder: 'The folder {dir} does not exist.', badOption: 'Unknown option: {option}. Try blueprint-reader --help.',
  notOpened: 'The browser could not be opened. Open the page by hand.', failed: 'The page was not made: {why}',
};

const wordsOf = (lang) => (lang === 'it' ? IT : EN);

function word(lang, key, vars = {}) {
  const raw = Object.hasOwn(wordsOf(lang), key) ? wordsOf(lang)[key] : key;
  return raw.replace(/\{(\w+)\}/g, (hole, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : hole));
}

module.exports = { word, wordsOf };
