/*
 * The reader's words, in Italian and English: the texts of the page (sent to the browser as they
 * are, see reader/build.js) and the lines of the `blueprint-reader` command. `word(lang, key, vars)`
 * fills `{name}` holes; an unknown key is returned as it is. The names of the data's fields are in
 * store/labels.js; the phases and stage types use the same words as the panel (hooks/panel/text.ts).
 * `one|more` holds the two forms of a counted word.
 */

const IT = {
  overview: 'Panoramica', skip: 'Vai al contenuto', menu: 'Pagine', search: 'Cerca', close: 'Chiudi', goBack: 'Indietro', onPage: 'In questa pagina', openIt: 'apri',
  done: 'fatto', todo: 'da fare', hard: 'difficile da cambiare',

  // the overview
  stagesDone: '{done} tappe concluse su {all}', oneStageDone: '1 tappa conclusa su {all}', next: 'Le prossime tappe', lastDecisions: 'Le ultime decisioni', allDecisions: 'Tutte le {n} decisioni', inShort: 'Il progetto', contractsBetween: 'Contratti tra loro',
  hardOnes: 'Difficili da cambiare', elements: 'Elementi dell’architettura', toFill: 'Da completare', broken: 'File che non si leggono',
  miss_type: 'Decisioni senza tipo', miss_about: 'Decisioni messe sotto il tipo sbagliato', miss_rejected: 'Decisioni difficili senza alternative scritte', miss_nobody: 'Funzionamenti che nessun elemento realizza',
  miss_choose: 'Elementi ancora da scegliere', miss_alone: 'Elementi che non parlano con nessuno', miss_path: 'Percorsi senza una fine', miss_contract: 'Contratti da completare', miss_lost: 'Rimandi a qualcosa che non c’è più', miss_words: 'Manca la spiegazione semplice',

  // the stages
  st_done: 'conclusa', st_in_progress: 'in corso', st_todo: 'da fare', st_postponed: 'rimandata', doneOnes: 'concluse', due: 'entro il {d}', version: 'versione {v}', closedOn: 'conclusa il {d}',
  type_discussion: 'discussione', type_implementation: 'implementazione', type_delivery: 'consegna', type_quick_task: 'attività breve',
  ph_clarify: 'preparazione', ph_plan: 'piano', ph_build: 'costruzione', ph_test: 'test', ph_review: 'revisione',
  ph_first_use: 'prova d’uso', ph_integrate: 'pubblicazione', ph_proposal: 'proposta', ph_convergence: 'scelta',
  ph_decision: 'decisione', ph_recap: 'rilettura', ph_do: 'fare', ph_check: 'controllo', ph_report: 'resoconto', ph_prepare: 'preparare',
  ph_rehearse: 'prova generale', ph_deliver: 'consegna', ph_feedback: 'parere', skippedPhase: 'Saltata la fase «{p}»:',
  mark_done: 'fatto', mark_now: 'in corso', mark_todo: 'da fare', mark_fail: 'non riuscito', mark_skipped: 'saltato', mark_wait: 'non provato',
  yourTurn: 'Tocca a te', claudeWorks: 'Claude sta lavorando', stepsDone: '{n} passi fatti su {all}', of: '{n} di {all}',
  now_close: 'Tutti gli argomenti sono chiusi', now_noTopics: 'Prepara gli argomenti', now_planWriting: 'Sta scrivendo il piano', now_planDetails: 'Divide le parti in passi', now_building: 'Sta costruendo', now_clarify: 'Raccoglie quello che gli serve per cominciare.', now_proposal: 'Prepara le possibilità tra cui scegliere.', now_convergence: 'Rispondi in chat: Claude aspetta la tua scelta.',
  now_decision: 'Scrive la decisione presa.', now_recap: 'Rilegge con te la decisione scritta.',
  now_implementation_clarify: 'Controlla di avere tutto per cominciare', now_implementation_plan: 'Guarda il piano e rispondi in chat', now_implementation_build: 'La costruzione è completa', now_implementation_test: 'Rilancia tutti i test',
  now_implementation_review: 'Cerca problemi e li corregge', now_implementation_first_use: 'Usa il lavoro come farebbe una persona', now_implementation_integrate: 'Prova il lavoro e scrivi «tutto ok, pubblica»',
  now_delivery_clarify: 'Controlla di avere tutto per cominciare', now_delivery_prepare: 'Prepara la consegna', now_delivery_rehearse: 'Facciamo una prova generale', now_delivery_deliver: 'Guarda il risultato e di’ che cosa ne pensi', now_delivery_feedback: 'Segna i commenti ricevuti',
  now_quick_task_clarify: 'Controlla di avere tutto per cominciare', now_quick_task_do: 'Fa il lavoro', now_quick_task_check: 'Controlla il risultato', now_quick_task_report: 'Racconta com’è andata',
  brief: 'Che cosa serve', covers: 'Che cosa comprende', postponedFor: 'Rimandato:', chosen: 'scelta', recommended: 'consigliata', whyBest: 'Perché quella', risks: 'Rischi',
  planTitle: 'Il piano', planFacts: 'Regole e contesto per chi scrive il codice', howBuilt: 'Come si costruisce', mainSession: 'Sessione principale', correction: 'correzione', letter: 'lettera {l}',
  testsTitle: 'I test', notTried: 'non provato', allTests: 'Tutti i test insieme', failing: 'Non passano:', declared: 'Numeri detti da Claude, non letti dai test.',
  round: 'Giro {n}', nFindings: 'problema trovato|problemi trovati', nOpen: 'aperto|aperti', allFixed: 'tutti corretti', noFindings: 'Nessun problema', checkedWith: 'Controllato con {t}.',
  sev_high: 'grave', sev_medium: 'medio', sev_low: 'lieve', fd_open: 'aperto', fd_sent: 'in correzione', fd_fixed: 'corretto',
  firstUse: 'La prova da primo utente', checksTitle: 'I controlli', then_stage: 'Diventa una tappa', then_note: 'Diventa una nota', then_decision: 'Diventa una decisione', then_done: 'Già fatto', then_dropped: 'Lasciato cadere',
  changedHere: 'Cambiate in questa tappa', yourNotes: 'Le tue note', record: 'La scheda della tappa', opened: 'Aperta', closed: 'Conclusa', phaseTimes: 'Le fasi',

  // the decisions
  kind_behaviour: 'Funzionamento', kind_architecture: 'Architettura', kind_contract: 'Contratti', kindWords_behaviour: 'Come si comporta, per chi lo usa.', kindWords_architecture: 'Con che cosa è fatto, elemento per elemento.', kindWords_contract: 'Che cosa si dicono due elementi.',
  decisionsIntro: 'Ogni scelta presa, divisa per quello che riguarda. Dentro ognuna: perché, che cosa è stato scartato e com’è cambiata.', allOfThem: 'Tutte', noKind: 'Senza tipo', noGroup: 'Senza gruppo', noDrawing: 'La mappa non si riesce a disegnare. I contratti sono tutti nell’elenco di fianco.', noDecisions: 'Qui non c’è ancora nessuna decisione.',
  only_important: 'Importanti', only_hard: 'Difficili da cambiare', only_changed: 'Cambiate', important: 'importante', changed: 'cambiata', retired: 'non vale più',
  question: 'La domanda', story: 'Com’è cambiata', chBefore: 'Prima', chBeforeWhy: 'Perché allora', chAfter: 'Dopo', chWhy: 'Perché è cambiata', usedBy: 'Ci si appoggiano', idOf: 'Nome nei dati', chosen: 'Che cosa abbiamo scelto', firstWords: 'Com’erano scritti all’inizio', madeBy: 'La realizzano',
  sameSubject: 'Le altre su «{p}»', history: 'Registro delle scelte', historyIntro: 'Ogni volta che una decisione è stata aggiunta, cambiata, corretta o tolta, dalla più recente.', nEntries: 'cambio|cambi', dismissed: 'Segnalazioni lasciate cadere',
  f_title: 'Titolo', f_name: 'Nome', f_short: 'In breve', f_more: 'Come funziona',

  // architecture and contracts
  allElements: 'Tutti', makes: 'Realizza', talksWith: 'Con chi parla', sendsTo: 'manda a {e}', getsFrom: 'riceve da {e}', nDecisions: 'decisione|decisioni', nContracts: 'contratto|contratti', nElements: 'elemento|elementi',
  map: 'Mappa', asStory: 'Percorso', chooseStory: 'Scegli il percorso', shutGroups: 'Chiudi i gruppi', openGroups: 'Apri i gruppi', openGroup: 'Apri il gruppo {g}', mapLabel: 'Mappa di chi parla con chi',
  state_full: '{n} decisi', state_part: '{n} in parte', state_none: '{n} da decidere', toDecide: 'da decidere', fieldsToDecide: 'campi da decidere', noMessages: 'messaggi da decidere', toChoose: 'da scegliere',
  sendsWord: 'manda a', sendsList: 'Manda', getsList: 'Riceve', openElement: 'Apri la scheda dell’elemento', inStories: 'Nei percorsi', repeat: 'Si ripete',

  // context, search, empty pages
  confirmedOn: 'Confermato il {d}', draft: 'Bozza da confermare', saidByUser: 'l’hai detto tu',
  q_goal: 'Obiettivo', q_kind: 'Per chi è', q_approver: 'Chi approva', q_timing: 'Tempi', q_existing: 'Che cosa c’è già', q_risk: 'Quanto costa un errore', q_constraints: 'Vincoli', q_roles: 'Chi decide che cosa', q_parts: 'Le parti del lavoro', q_documentation: 'Dove restano le decisioni',
  searchHint: 'Scrivi una o più parole: cerca in tappe, decisioni, piani, architettura, contratti e analisi.', noHits: 'Niente con «{q}». Prova con una parola sola.', moreHits: 'I primi {n} risultati di {total}: aggiungi una parola per restringere.',
  hit_stage: 'Tappa', hit_letter: 'Piano', hit_task: 'Piano', hit_decision: 'Decisione', hit_area: 'Funzionamento', hit_element: 'Elemento', hit_contract: 'Contratto', hit_path: 'Percorso', hit_context: 'Contesto', hit_document: 'Analisi',
  noPlan: 'Questo progetto non ha ancora un piano. Appare qui appena lo approvi in chat.', noElements: 'L’architettura non è ancora scritta. Appare qui appena si decide con che cosa è fatto il progetto.', noContracts: 'Nessun contratto ancora. Appaiono qui appena si decide che cosa si dicono due elementi.',
  noContext: 'Il contesto non è ancora scritto. È la prima cosa che Claude raccoglie con te.', noDocuments: 'Nessuna analisi. Qui stanno i testi lunghi che non sono tappe né decisioni: ricerche, confronti, misure.', lost: 'Questa pagina non c’è', lostWords: 'Forse il suo nome è cambiato. Cercala, o torna alla panoramica.',

  files: 'File', filesIntro: 'Tutto quello che Blueprint sa di questo progetto sta in questa cartella, accanto al codice. Scegli un file per sapere che cos’è.', filesIntroOld: 'Questo progetto tiene ancora i dati nei file di prima della versione 4. Per passare a quelli nuovi c’è il comando `/blueprint:update`: i file di prima restano in archivio.',
  fileWho: 'Chi lo scrive', fileWhen: 'Quando compare', fileLocal: 'Resta fuori: sta solo su questo computer.', fileRead: 'Da leggere qui', fileInside: 'Che cosa contiene', notOurs: 'Non è un file che Blueprint conosce.', oldFile: 'Un file di prima della versione 4.',

  help: 'Uso: blueprint-reader [cartella] [--at=<pagina>] [--no-open]\n\nCrea la pagina che mostra i dati di un progetto Blueprint e la apre nel browser.\nSenza cartella parte da quella in cui sei e risale fino al progetto.\n\n  --at=…      apre a una pagina, per esempio stages/<tappa> o decision/<nome>\n  --no-open   crea la pagina senza aprirla\n  --help      questo aiuto',
  noProject: 'Nessun progetto Blueprint in {dir}: manca una cartella blueprint/ con il piano, il contesto o le decisioni.',
  noFolder: 'La cartella {dir} non esiste.', badOption: 'Opzione sconosciuta: {option}. Prova blueprint-reader --help.',
  notOpened: 'Non riesco ad aprire il browser. Apri la pagina a mano.', failed: 'La pagina non è stata creata: {why}',
};

const EN = {
  overview: 'Overview', skip: 'Skip to the content', menu: 'Pages', search: 'Search', close: 'Close', goBack: 'Back', onPage: 'On this page', openIt: 'open',
  done: 'done', todo: 'to do', hard: 'hard to change',

  stagesDone: '{done} of {all} stages completed', oneStageDone: '1 of {all} stages completed', next: 'The next stages', lastDecisions: 'The latest decisions', allDecisions: 'All {n} decisions', inShort: 'The project', contractsBetween: 'Contracts between them',
  hardOnes: 'Hard to change', elements: 'Elements of the architecture', toFill: 'To complete', broken: 'Files that cannot be read',
  miss_type: 'Decisions with no kind', miss_about: 'Decisions filed under the wrong kind', miss_rejected: 'Hard decisions with no option left out', miss_nobody: 'Behaviour no element makes real',
  miss_choose: 'Elements still to choose', miss_alone: 'Elements that talk with nobody', miss_path: 'Paths with no end', miss_contract: 'Contracts to complete', miss_lost: 'References to something that is gone', miss_words: 'Not told in plain words',

  st_done: 'completed', st_in_progress: 'in progress', st_todo: 'to do', st_postponed: 'postponed', doneOnes: 'completed', due: 'by {d}', version: 'version {v}', closedOn: 'completed on {d}',
  type_discussion: 'discussion', type_implementation: 'implementation', type_delivery: 'delivery', type_quick_task: 'quick task',
  ph_clarify: 'getting ready', ph_plan: 'plan', ph_build: 'build', ph_test: 'test', ph_review: 'review',
  ph_first_use: 'trial run', ph_integrate: 'publishing', ph_proposal: 'proposal', ph_convergence: 'choice',
  ph_decision: 'decision', ph_recap: 'read-back', ph_do: 'do', ph_check: 'check', ph_report: 'report', ph_prepare: 'prepare',
  ph_rehearse: 'rehearsal', ph_deliver: 'delivery', ph_feedback: 'feedback', skippedPhase: 'Skipped the phase “{p}”:',
  mark_done: 'done', mark_now: 'in progress', mark_todo: 'to do', mark_fail: 'failed', mark_skipped: 'skipped', mark_wait: 'not tried',
  yourTurn: 'Your turn', claudeWorks: 'Claude is working', stepsDone: '{n} of {all} steps done', of: '{n} of {all}',
  now_close: 'Every topic is closed', now_noTopics: 'Prepares the topics', now_planWriting: 'Writing the plan', now_planDetails: 'Splitting the parts into steps', now_building: 'Building it', now_clarify: 'Gathers what it needs to begin.', now_proposal: 'Prepares the options to choose from.', now_convergence: 'Answer in the chat: Claude is waiting for your choice.',
  now_decision: 'Writes the decision down.', now_recap: 'Reads the written decision back to you.',
  now_implementation_clarify: 'Checks it has everything to begin', now_implementation_plan: 'Read the plan and answer in the chat', now_implementation_build: 'The build is complete', now_implementation_test: 'Runs every test again',
  now_implementation_review: 'Looks for problems and fixes them', now_implementation_first_use: 'Uses the work as a person would', now_implementation_integrate: 'Try the work and write “all fine, publish”',
  now_delivery_clarify: 'Checks it has everything to begin', now_delivery_prepare: 'Prepares the delivery', now_delivery_rehearse: 'Time for a rehearsal', now_delivery_deliver: 'Look at the result and say what you think', now_delivery_feedback: 'Writes down the comments',
  now_quick_task_clarify: 'Checks it has everything to begin', now_quick_task_do: 'Does the work', now_quick_task_check: 'Checks the result', now_quick_task_report: 'Tells how it went',
  brief: 'What is needed', covers: 'What it covers', postponedFor: 'Postponed:', chosen: 'chosen', recommended: 'recommended', whyBest: 'Why that one', risks: 'Risks',
  planTitle: 'The plan', planFacts: 'Rules and context for who writes the code', howBuilt: 'How it is built', mainSession: 'Main session', correction: 'correction', letter: 'letter {l}',
  testsTitle: 'The tests', notTried: 'not tried', allTests: 'Every test together', failing: 'Failing:', declared: 'Counts given by Claude, not read from the tests.',
  round: 'Round {n}', nFindings: 'problem found|problems found', nOpen: 'open|open', allFixed: 'all fixed', noFindings: 'No problem', checkedWith: 'Checked with {t}.',
  sev_high: 'serious', sev_medium: 'medium', sev_low: 'minor', fd_open: 'open', fd_sent: 'being fixed', fd_fixed: 'fixed',
  firstUse: 'The first-use trial', checksTitle: 'The checks', then_stage: 'Becomes a stage', then_note: 'Becomes a note', then_decision: 'Becomes a decision', then_done: 'Already done', then_dropped: 'Left out',
  changedHere: 'Changed in this stage', yourNotes: 'Your notes', record: 'The record of the stage', opened: 'Opened', closed: 'Completed', phaseTimes: 'The phases',

  kind_behaviour: 'Behaviour', kind_architecture: 'Architecture', kind_contract: 'Contracts', kindWords_behaviour: 'How it behaves, for who uses it.', kindWords_architecture: 'What it is made with, element by element.', kindWords_contract: 'What two elements say to each other.',
  decisionsIntro: 'Every choice made, by what it is about. Inside each one: why, what was left out and how it changed.', allOfThem: 'All', noKind: 'With no kind', noGroup: 'With no group', noDrawing: 'The map cannot be drawn. Every contract is in the list beside it.', noDecisions: 'No decision here yet.',
  only_important: 'Important', only_hard: 'Hard to change', only_changed: 'Changed', important: 'important', changed: 'changed', retired: 'no longer holds',
  question: 'The question', story: 'How it changed', chBefore: 'Before', chBeforeWhy: 'Why then', chAfter: 'After', chWhy: 'Why it changed', usedBy: 'Resting on it', idOf: 'Name in the data', chosen: 'What was chosen', firstWords: 'How they were first written', madeBy: 'Made real by',
  sameSubject: 'The others about “{p}”', history: 'Register of choices', historyIntro: 'Every time a decision was added, changed, corrected or taken away, newest first.', nEntries: 'change|changes', dismissed: 'Findings let go',
  f_title: 'Title', f_name: 'Name', f_short: 'In short', f_more: 'How it works',

  allElements: 'All', makes: 'Makes real', talksWith: 'Who it talks with', sendsTo: 'sends to {e}', getsFrom: 'receives from {e}', nDecisions: 'decision|decisions', nContracts: 'contract|contracts', nElements: 'element|elements',
  map: 'Map', asStory: 'Path', chooseStory: 'Choose the path', shutGroups: 'Close the groups', openGroups: 'Open the groups', openGroup: 'Open the group {g}', mapLabel: 'Map of who talks with whom',
  state_full: '{n} decided', state_part: '{n} in part', state_none: '{n} to decide', toDecide: 'to decide', fieldsToDecide: 'fields to decide', noMessages: 'messages to decide', toChoose: 'to choose',
  sendsWord: 'sends to', sendsList: 'Sends', getsList: 'Receives', openElement: 'Open the page of the element', inStories: 'In the paths', repeat: 'Repeats',

  confirmedOn: 'Confirmed on {d}', draft: 'Draft, to be confirmed', saidByUser: 'you said so',
  q_goal: 'Goal', q_kind: 'Who it is for', q_approver: 'Who approves', q_timing: 'Timing', q_existing: 'What is already there', q_risk: 'What a mistake costs', q_constraints: 'Constraints', q_roles: 'Who decides what', q_parts: 'The parts of the work', q_documentation: 'Where the decisions stay',
  searchHint: 'Write one or more words: it searches stages, decisions, plans, architecture, contracts and analyses.', noHits: 'Nothing with “{q}”. Try a single word.', moreHits: 'The first {n} results of {total}: add a word to narrow them.',
  hit_stage: 'Stage', hit_letter: 'Plan', hit_task: 'Plan', hit_decision: 'Decision', hit_area: 'Behaviour', hit_element: 'Element', hit_contract: 'Contract', hit_path: 'Path', hit_context: 'Context', hit_document: 'Analysis',
  noPlan: 'This project has no plan yet. It appears here as soon as you approve it in the chat.', noElements: 'The architecture is not written yet. It appears here as soon as you decide what the project is made with.', noContracts: 'No contract yet. They appear here as soon as you decide what two elements say to each other.',
  noContext: 'The context is not written yet. It is the first thing Claude gathers with you.', noDocuments: 'No analysis. Here go the longer texts that are neither stages nor decisions: research, comparisons, measures.', lost: 'This page is not here', lostWords: 'Its name may have changed. Search for it, or go back to the overview.',

  files: 'Files', filesIntro: 'All Blueprint knows about this project is in this folder, next to the code. Choose a file to see what it is.', filesIntroOld: 'This project still keeps its data in the files of before version 4. The command `/blueprint:update` moves it to the new ones: the files of before stay in the archive.',
  fileWho: 'Who writes it', fileWhen: 'When it appears', fileLocal: 'Left out: it is on this computer only.', fileRead: 'Readable here', fileInside: 'What it holds', notOurs: 'Not a file Blueprint knows.', oldFile: 'A file of before version 4.',

  help: 'Usage: blueprint-reader [folder] [--at=<page>] [--no-open]\n\nMakes the page that shows a Blueprint project\'s data and opens it in the browser.\nWithout a folder it starts where you are and climbs up to the project.\n\n  --at=…      open at a page, for example stages/<stage> or decision/<name>\n  --no-open   make the page without opening it\n  --help      this help',
  noProject: 'No Blueprint project in {dir}: there is no blueprint/ folder with a plan, a context or decisions.',
  noFolder: 'The folder {dir} does not exist.', badOption: 'Unknown option: {option}. Try blueprint-reader --help.',
  notOpened: 'The browser could not be opened. Open the page by hand.', failed: 'The page was not made: {why}',
};

// correcting a decision: only the page this computer serves has these (reader/page/edit.js)
const EDIT_IT = {
  edit: 'Modifica', editing: 'Modifica', editSave: 'Salva', editCancel: 'Annulla', editSaved: 'Decisione modificata', editHow: 'Prende il posto di quello che c’è scritto. Ctrl+Invio per salvare.',
  editResumed: 'Hai ripreso quello che stavi scrivendo.', editRefused: 'Non salvata.', editLost: 'Non salvata: la pagina non è più collegata.', editLostHow: 'Riaprila con «Leggi i file» nel pannello, o con blueprint-reader, poi salva di nuovo da qui. Quello che hai scritto resta in questa scheda.',
  editMeanwhile: 'Intanto è stata cambiata. Adesso dice:', editMeanwhileHow: 'Salva di nuovo per tenere la tua, oppure annulla.', editKeepMine: 'Tieni la mia', nothingThere: 'niente',
  hint_title: 'L’argomento, non la risposta.', hint_short: 'Che cosa è stato deciso, in una frase.', hint_choice: 'Se ha più parti, una per riga con «- » davanti.',
  leftWhat: 'Alternativa', leftWhy: 'Perché no', leftAdd: 'Aggiungi un’alternativa', leftRemove: 'Togli questa alternativa', wrongEmpty: 'Questo non può restare vuoto.', wrongLong: 'Troppo lungo di {n} caratteri.', wrongLeft: 'Scrivi qual era l’alternativa, o toglila.',
  editSavedOther: 'Modifica salvata', hintLines: 'Uno per riga.', notSaid: 'non detto', andMore: 'e altre {n}', one_stage: 'tappa', one_area: 'argomento', one_element: 'elemento', one_contract: 'contratto', one_path: 'percorso',
  addDecision: 'Aggiungi una decisione', addHow: 'Bastano titolo e «In breve»: il resto puoi scriverlo dopo. Ctrl+Invio per salvare.', addSaved: 'Decisione aggiunta', addMore: 'Il resto, se vuoi', chooseAbout: 'Scegli che cosa riguarda',
  retire: 'Non vale più', retireAsk: 'Questa decisione non vale più?', retireHow: 'Resta qui e nel registro, barrata. Puoi rimetterla in vigore quando vuoi.', retireWhy: 'Perché (se vuoi)', retireYes: 'Non vale più', retireDone: 'Decisione ritirata', revive: 'Rimetti in vigore', reviveDone: 'Decisione di nuovo in vigore',
  putBack: 'Rimetti com’era', putAsk: 'Da allora è cambiata ancora. Andrebbe via quello che dice adesso:', putDone: 'Rimessa com’era', putMeanwhile: 'Intanto è stata cambiata: ricarica la pagina e guarda di nuovo.', tryAgain: 'Riprova',
  messageName: 'Nome del messaggio', messageAdd: 'Aggiungi un messaggio', messageRemove: 'Togli questo messaggio', fieldName: 'Campo', fieldExample: 'Esempio', fieldWords: 'Che cos’è', fieldAdd: 'Aggiungi un campo', fieldRemove: 'Togli questo campo',
  wrongName: 'Ogni messaggio e ogni campo ha bisogno di un nome.', wrongTwice: 'Due messaggi hanno lo stesso nome.', wrongAnswer: 'Una risposta non può restare vuota.',
};
const EDIT_EN = {
  edit: 'Edit', editing: 'Edit', editSave: 'Save', editCancel: 'Cancel', editSaved: 'Decision edited', editHow: 'It takes the place of what is written. Ctrl+Enter to save.',
  editResumed: 'This is what you were writing.', editRefused: 'Not saved.', editLost: 'Not saved: the page is no longer connected.', editLostHow: 'Open it again with “Read the files” in the panel, or with blueprint-reader, then save again from here. What you wrote stays in this tab.',
  editMeanwhile: 'It was changed meanwhile. Now it says:', editMeanwhileHow: 'Save again to keep yours, or cancel.', editKeepMine: 'Keep mine', nothingThere: 'nothing',
  hint_title: 'The subject, not the answer.', hint_short: 'What was decided, in one sentence.', hint_choice: 'If it has many parts, one per line starting with “- ”.',
  leftWhat: 'Alternative', leftWhy: 'Why not', leftAdd: 'Add an alternative', leftRemove: 'Remove this alternative', wrongEmpty: 'This cannot be left empty.', wrongLong: 'Too long by {n} characters.', wrongLeft: 'Write what the alternative was, or remove it.',
  editSavedOther: 'Saved', hintLines: 'One per line.', notSaid: 'not said', andMore: 'and {n} more', one_stage: 'stage', one_area: 'subject', one_element: 'element', one_contract: 'contract', one_path: 'path',
  addDecision: 'Add a decision', addHow: 'A title and “In short” are enough: the rest can be written later. Ctrl+Enter to save.', addSaved: 'Decision added', addMore: 'The rest, if you want', chooseAbout: 'Choose what it is about',
  retire: 'No longer holds', retireAsk: 'Does this decision no longer hold?', retireHow: 'It stays here and in the register, struck out. You can put it back in force whenever you want.', retireWhy: 'Why (if you want)', retireYes: 'No longer holds', retireDone: 'Decision retired', revive: 'Put back in force', reviveDone: 'The decision holds again',
  putBack: 'Put it back', putAsk: 'It was changed again since then. What it says now would go:', putDone: 'Put back as it was', putMeanwhile: 'It was changed meanwhile: reload the page and look again.', tryAgain: 'Try again',
  messageName: 'Name of the message', messageAdd: 'Add a message', messageRemove: 'Remove this message', fieldName: 'Field', fieldExample: 'Example', fieldWords: 'What it is', fieldAdd: 'Add a field', fieldRemove: 'Remove this field',
  wrongName: 'Every message and every field needs a name.', wrongTwice: 'Two messages have the same name.', wrongAnswer: 'An answer cannot be left empty.',
};

const wordsOf = (lang) => (lang === 'it' ? IT : EN);
const editWordsOf = (lang) => (lang === 'it' ? EDIT_IT : EDIT_EN);

function word(lang, key, vars = {}) {
  const raw = Object.hasOwn(wordsOf(lang), key) ? wordsOf(lang)[key] : key;
  return raw.replace(/\{(\w+)\}/g, (hole, name) => (Object.hasOwn(vars, name) ? String(vars[name]) : hole));
}

module.exports = { word, wordsOf, editWordsOf };
