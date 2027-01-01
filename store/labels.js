/*
 * The words people read for the fields and values of the data, in Italian and English: one place for
 * the readable copies (store/to-md.js) and the reader's page. A name with no word shows as it is.
 *
 *   label(lang, key, isValue)   langOf(data) -> 'it' | 'en', the language the project is written in
 */
const IT = {
  goal: 'Obiettivo', outcome: 'Com’è finita', how: 'Come si fa', topics: 'Argomenti', skipped: 'Fasi saltate', parts: 'Parti costruite insieme', branch: 'Branch', start: 'Come si avvia', tries: 'Che cosa provare', changes: 'Che cosa cambia', checks: 'Controlli', files: 'File', pull_request: 'Richiesta di unione', release: 'Versione pubblicata', audience: 'Per chi', format: 'Formato', length: 'Durata', message: 'Il messaggio', limits: 'Limiti', place: 'Dove e come arriva', pieces: 'I pezzi', plan_b: 'Piano B', comments: 'Commenti', notes: 'Note', postponed: 'Rimandata perché',
  words: 'In breve', approach: 'Come', tools: 'Strumenti', sources: 'Fonti', decisions: 'Decisioni', rules: 'Regole per ogni compito', watch: 'Da guardare nella revisione', tests: 'Come si prova', done_when: 'Finita quando', uses: 'Usa', gives: 'Dà', work: 'Passi', more: 'In più',
  question: 'Domanda', short: 'In breve', important: 'Importante', choice: 'Scelta', why: 'Perché', rejected: 'Alternative scartate', hard: 'Difficile da cambiare', change_cost: 'Se si cambia', by: 'Deciso da', date: 'Data', stage: 'Tappa', topic: 'Argomento', depends_on: 'Si appoggia a', affects: 'Tocca anche', facts: 'Dati utili', links: 'Collegamenti', retired: 'Non vale più', reworded: 'Riscritta', type: 'Tipo', about: 'Riguarda',
  defaults: 'Vale ovunque', groups: 'Gruppi', group: 'Gruppo', elements: 'Elementi', baseline: 'Il codice di partenza', made_with: 'Fatto con', where: 'Dove sta', state: 'Stato', unknowns: 'Che cosa non si sa', ask: 'A chi chiedere', kind: 'Che cos’è', to_choose: 'Da scegliere',
  when: 'Quando', channel: 'Come viaggia', shape: 'Forma', fields: 'Che cosa contiene', if_lost: 'Se non arriva', messages: 'Che cosa passa', from: 'Chi manda', to: 'Chi riceve', steps: 'Passi', columns: 'Chi partecipa', if_fails: 'Se non passa', times: 'Quante volte', contract: 'Contratto', at: 'Dove',
  size: 'Grandezza', size_why: 'Perché', difficulty: 'Difficoltà', pace: 'Ritmo', confirmed: 'Confermata', answers: 'Risposte', deadline: 'Entro', status: 'Stato', opened: 'Aperta', closed: 'Chiusa', version: 'Versione',
  behaviour: 'funzionamento', architecture: 'architettura', user: 'utente', claude: 'Claude', rule: 'regola', discovery: 'trovata nel codice', inherited: 'ereditata', deduced: 'dedotta', not_needed: 'non serve', open: 'da sapere',
  small: 'piccolo', medium: 'medio', project: 'progetto', todo: 'da fare', in_progress: 'in corso', done: 'fatta', doing: 'in corso', ok: 'riuscito', failed: 'non riuscito', not_tried: 'non provato',
  ours: 'nostro', outside: 'di altri', store: 'archivio', person: 'persona', planned: 'da costruire', building: 'in costruzione', built: 'costruito',
  discussion: 'discussione', implementation: 'costruzione', delivery: 'consegna', quick_task: 'attività breve', check: 'controllo', repeat: 'si ripete', end: 'fine',
  plan: 'Piano', stages: 'Tappe', context: 'Contesto', contracts: 'Contratti', paths: 'Percorsi', documents: 'Analisi', technical: 'Come si costruisce', yes: 'sì', no: 'no', before: 'Prima', before_by: 'L’aveva deciso', before_date: 'Il', before_why: 'Perché allora', before_words: 'Com’era spiegata', commit: 'Commit', test_all: 'Tutti i test insieme', no_tests: 'Perché non ha test suoi', before_rejected: 'Scartate allora', added: 'aggiunta', changed: 'cambiata', reworded: 'riscritta', edited: 'corretta a mano', restored: 'rimessa com’era', removed: 'tolta', refused: 'rifiutata', history: 'Storia',
};
const EN = {
  edited: 'Edited by hand', restored: 'Put back as it was',
  documents: 'Analysis', tries: 'What to try', changes: 'What changes', skipped: 'Phases left out', parts: 'Parts built together', start: 'How to start it', outcome: 'How it ended', how: 'How it is done', plan_b: 'Plan B', done_when: 'Done when', depends_on: 'Rests on', affects: 'Also touches', by: 'Decided by', hard: 'Hard to change', change_cost: 'If it changes', retired: 'No longer holds', reworded: 'Reworded', made_with: 'Made with', if_lost: 'If it is lost', if_fails: 'If it fails', to_choose: 'To choose', not_needed: 'not needed', not_tried: 'not tried', in_progress: 'in progress', quick_task: 'quick task', size_why: 'Why', watch: 'To watch in the review', rules: 'Rules for every task', words: 'In short', rejected: 'Left out', technical: 'How it is built', defaults: 'Holds everywhere', from: 'Who sends', to: 'Who receives', kind: 'What it is', work: 'Steps', about: 'About', place: 'Where and how', audience: 'For whom', pull_request: 'Pull request', messages: 'What travels', columns: 'Who takes part', unknowns: 'What is not known', ask: 'Who to ask', pieces: 'The pieces', fields: 'What is inside', shape: 'Shape', channel: 'How it travels', when: 'When', baseline: 'The code it started from', before_by: 'Chosen by', before_date: 'On', before_why: 'Why then', before_words: 'How it was told', commit: 'Commit', test_all: 'Every test together', no_tests: 'Why it has no tests of its own', before_rejected: 'Left out then',
};
const spaced = (key) => key.replace(/_/g, ' ');
const upper = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/** The word for a field's name (a title) or, with `value`, for a value (in the running text). */
function label(lang, key, isValue = false) {
  const word = (lang === 'it' ? IT[key] : EN[key]) || spaced(key);
  return isValue ? word.charAt(0).toLowerCase() === word.charAt(0) || key === 'claude' ? word : word.toLowerCase() : upper(word);
}

/** Its words say it: the little ones of a language are in every sentence. */
function langOf(data) {
  const text = JSON.stringify([data.context, data.plan, data.stages]).toLowerCase();
  const count = (re) => (text.match(re) || []).length;
  return count(/(?<![\p{L}\p{N}])(?:il|la|di|che|non|una|gli|del|della|sono|è)(?![\p{L}\p{N}])/gu) > count(/(?<![\p{L}\p{N}])(?:the|of|and|to|is|with|that|are|not)(?![\p{L}\p{N}])/gu) ? 'it' : 'en';
}

module.exports = { label, langOf, IT, EN };
