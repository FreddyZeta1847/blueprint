/*
 * The panel's words, in Italian and English. The language follows Claude Code's `language`
 * setting: Italian when it starts with "it", English otherwise. tr() fills {placeholders}; many()
 * picks the form of a counted word, `one|more`. The names of phases and stage types are the same as
 * the reader page's (reader/words.js).
 */
import type { Lang } from './types'

const IT = {
  // the pane
  piano: 'Piano', sessioni: 'Sessioni', legenda: 'Legenda', stageOf: 'tappa {n} di {m}',
  noPlan: 'Nessun piano in questo progetto. Inizia con /blueprint.', readFiles: 'Leggi i file', readerOpened: 'Pagina aperta nel browser.',
  readerFailed: 'La pagina non si è aperta: {why}', opened: 'Pannello di Blueprint aperto.', closed: 'Pannello di Blueprint chiuso.',
  cmdDescription: 'Apre o chiude il pannello di Blueprint (piano | sessioni | legenda)', statusLine: 'Blueprint · tappa {n}/{m}',
  statusYourTurn: 'Blueprint · tocca a te: tappa {n}', pushYourTurn: 'Blueprint: tocca a te nella tappa «{stage}»',
  dataUnreadable: 'I dati del progetto non si leggono in questo momento ({why}). Se qui sotto c’è un piano, è l’ultimo letto bene.',
  filesUnreadable: 'Questi file non si leggono, il resto è aggiornato: {files}',
  // stages and phases
  yourTurn: 'tocca a te', kids: '{n} sessione in parallelo|{n} sessioni in parallelo', due: 'entro {d}', type_discussion: 'discussione', type_implementation: 'implementazione',
  type_delivery: 'consegna', type_quick_task: 'attività breve', ph_plan: 'piano', ph_build: 'costruzione', ph_test: 'test', ph_review: 'revisione',
  ph_first_use: 'prova d’uso', ph_integrate: 'pubblicazione', ph_proposal: 'proposta', ph_convergence: 'scelta', ph_decision: 'decisione',
  ph_recap: 'rilettura', ph_do: 'fare', ph_check: 'controllo', ph_report: 'resoconto', ph_prepare: 'preparare', ph_rehearse: 'prova generale',
  ph_deliver: 'consegna', ph_feedback: 'parere', ps_done: 'fatta', ps_running: 'in corso', ps_stopped: 'tocca a te', ps_todo: 'da fare',
  ps_skipped: 'saltata', stageTodo: 'da fare', stageParked: 'rimandata', phaseOf: 'fase {n} di {m}: {phase}',
  topicOf: 'argomento {n} di {m}: {phase}', topics: 'Contenuto', noTopics: 'Nessun elenco: è un lavoro unico.', stageRunning: 'in corso',
  otherStages: 'Le altre tappe', allStages: 'Le tappe', stagesDone: '{n} di {m} finite', ofAll: '{n} di {m}', about: 'Di che cosa si tratta',
  open: 'Apri', leftFor: 'Rimandato: {why}',
  // counted words, one | more
  part: '{n} parte|{n} parti', step: '{n} passo|{n} passi', thing: '{n} cosa|{n} cose', file: '{n} file|{n} file',
  comment: '{n} commento|{n} commenti', tool: '{n} controllo|{n} controlli', problem: '{n} problema|{n} problemi',
  working: '{n} sessione al lavoro|{n} sessioni al lavoro', sessWaiting: '{n} in attesa',
  testPassed: '{n} prova passata|{n} prove passate', fixedOne: '{n} problema corretto|{n} problemi corretti',
  usedOk: '{n} controllo d’uso riuscito|{n} controlli d’uso riusciti',
  failedIn: '{n} prova non passa in «{group}»|{n} prove non passano in «{group}»',
  // an implementation: plan and build
  mainSession: 'Sessione principale', motherSession: 'Madre', planLookOne: 'Guarda il piano e rispondi in chat',
  planLook: 'Guarda le {n} parti e rispondi in chat', planLookSub: 'Con il tuo ok Claude comincia a costruire.',
  planWriting: 'Claude sta scrivendo il piano', planWritingSub: 'Appena le parti sono pronte te le mostra e aspetta il tuo ok.',
  planDetails: 'Claude divide le parti in passi', planDetailsSub: 'Poi comincia a costruire da solo.', noPlanYet: 'Il piano non è ancora scritto.',
  whatBuilt: 'Che cosa si costruisce', openPlan: 'Apri il piano completo', nowIs: 'Adesso: {what}', nextIs: 'Dopo: {what}',
  building: 'Claude sta costruendo', buildDone: 'Tutti i passi sono fatti', buildDoneSub: 'Adesso Claude rilancia tutte le prove.',
  motherWaits: 'aspetta le altre per unire il lavoro', childNotYet: 'non è ancora partita', waitChild: '{who} aspetta una tua risposta in chat',
  stoppedFor: 'ferma da {t}', kidStuck: '{who} è ferma da {t}', progress: 'Avanzamento', stepsDone: '{n} passi su {m}',
  // the tests
  testsRunning: 'Claude sta rilanciando tutte le prove', testsNotYet: 'Il risultato compare qui appena finiscono.',
  testsNoCount: 'Per questa tappa non sono rimasti i numeri delle prove.', testsGreenOne: 'La prova passa', testsGreen: 'Tutte le {m} prove passano',
  testsRedOne: 'Una prova su {m} non passa', testsRed: '{n} prove su {m} non passano', testsFixingOne: 'Claude la sta correggendo.',
  testsFixing: 'Claude le sta correggendo.', testsLast: 'Ultimo giro: {t}.', testsByPart: 'Parte per parte', failing: 'Non passa: {names}',
  failingMany: 'Non passano: {names}', untried: 'non provato', notHeld: 'non è riuscito', untriedSub: 'Nessuna prova automatica: si controlla nella prova d’uso.',
  notRunYet: 'Le sue prove non sono ancora partite.', allTests: 'Tutte le prove insieme',
  testToldNote: '* numero scritto da Claude: Blueprint non ha saputo leggere l’uscita del comando.',
  // the review
  reviewRunning: 'Claude sta cercando problemi', reviewRunningSub: 'Quelli che trova compaiono qui, e li corregge da solo.',
  reviewNotYet: 'La revisione comincia dopo le prove.', reviewNoList: 'Per questa tappa non è rimasto l’elenco dei problemi trovati.',
  toFix: '{n} problema da correggere|{n} problemi da correggere', toFixSubOne: 'Claude lo corregge da solo. Se non vuoi aspettare, fallo partire tu.',
  toFixSub: 'Claude li corregge da solo. Se non vuoi aspettare, fai partire tu.', inFix: '{n} problema in correzione|{n} problemi in correzione',
  inFixSub: 'Poi Claude controlla di nuovo tutto.', stuckLeft: 'Resta {n} problema: decidi tu|Restano {n} problemi: decidi tu',
  stuckSub: 'Dopo tre giri Claude si ferma. Falli correggere ancora, o scrivi in chat che vanno bene così.', noneOpen: 'Nessun problema aperto',
  leftBefore: 'Resta {n} problema dei giri prima|Restano {n} problemi dei giri prima', leftBeforeSub: 'L’ultimo giro è pulito, ma questi non sono segnati come corretti.',
  foundFixed: '{n} trovato, già corretto.|{n} trovati, tutti corretti.', noneFound: 'La revisione non ha trovato niente.', roundN: 'giro {n}',
  roundOf: 'Giro {n} di massimo {m}', reviewFixAll: 'Correggi tutto ora', reviewFix: 'Correggi', reviewSent: 'in correzione', sev_high: 'grave',
  sev_medium: 'medio', sev_low: 'lieve', foundBy: 'Trovato da {tool}', alreadyFixed: 'Già corretti', howFound: 'Come sono stati trovati',
  nothing: 'niente',
  fixPrompt: 'Correggi questi problemi trovati dalla revisione ({where}, giro {r}). Poi rilancia i test e segnali `fixed` lì; prima del terzo giro rilancia anche gli strumenti di revisione e scrivi lì il giro successivo, dal terzo in poi vai avanti con la tappa:\n{list}',
  // first use and publishing
  useNow: 'Claude lo sta usando come faresti tu', useSub: '{n} controlli su {m} riusciti. Se uno fallisce, si torna a costruire.',
  useDone: '{n} controlli d’uso su {m} riusciti', useNone: 'Per questa tappa non sono rimasti i controlli fatti.',
  skippedWhy: 'Saltata: {why}', viewFailed: 'Questa vista non si può mostrare: {why}', useTodo: 'Che cosa controllerà Claude', useTodoSub: 'Dopo la revisione Claude lo usa come faresti tu.',
  publishYou: 'Provalo, poi scrivi «tutto ok, pubblica»', publishYouSub: 'Se qualcosa non va, scrivilo in chat: si corregge qui.',
  publishTodo: 'Alla fine lo provi tu', publishTodoSub: 'Quando dici che va bene, Claude lo unisce e lo pubblica.', howToTry: 'Come si prova',
  whatChanges: 'Che cosa cambia per te', checksTitle: 'Controlli', published: 'Versione {v}', openPr: 'Apri la richiesta di unione su GitHub',
  openRelease: 'Apri la versione pubblicata',
  // a quick task
  doing: 'Claude sta facendo il lavoro', toDo: 'Che cosa c’è da fare', checking: 'Claude controlla il risultato',
  checkingSub: 'Una cosa alla volta; ogni controllo compare qui.', checksNone: 'I controlli di questa tappa non sono scritti qui.',
  checksLater: 'I controlli compaiono qui quando il lavoro è pronto.', reporting: 'Claude sta scrivendo com’è andata',
  reportLater: 'Alla fine trovi qui com’è andata e che cosa è cambiato.', whatChanged: 'Che cosa è cambiato',
  whatChecked: 'Che cosa è stato controllato', whatReady: 'Che cosa è pronto',
  // a delivery
  forWhom: 'Per chi', inForm: 'Che cosa', where: 'Dove', message: 'Messaggio', limits: 'Limiti', howFar: 'A che punto è', planB: 'Piano B',
  preparing: 'Claude sta preparando la consegna', rehearsing: 'È il momento della prova generale',
  rehearsingSub: 'Si prova tutto come il giorno vero, dall’inizio alla fine.', deliverYou: 'È pronto: guardalo',
  deliverYouSub: 'Scrivi in chat che cosa cambieresti, oppure che va bene.', feedbackNow: 'Claude segna i commenti ricevuti',
  feedbackNowSub: 'Quello che hanno detto scrivilo in chat: Claude dice dove va ognuno.', deliveredOn: 'Consegnato il {d}', delivered: 'Consegnato',
  feedbackLater: 'I commenti di chi lo vede compaiono qui.', wasFor: 'Per chi era e in che forma', whatAsked: 'Che cosa è stato chiesto',
  then_done: 'fatto', then_stage: 'diventa una tappa', then_decision: 'diventa una decisione', then_note: 'diventa una nota',
  then_dropped: 'lasciato cadere',
  // a discussion
  discProposal: 'Claude prepara le possibilità: {t}', discProposalSub: 'Appena sono pronte le confronti qui e scegli.', discChoose: 'Scegli: {t}',
  discChooseSub: 'Premi «Scelgo» sull’opzione che preferisci, oppure rispondi in chat.',
  discAnswer: 'Rispondi in chat: Claude aspetta la tua scelta.', discDecision: 'Claude scrive la decisione: {t}',
  discDecisionSub: 'Con il perché e con quello che si è scartato.', discRecap: 'Rileggi la decisione: {t}',
  discRecapSub: 'Se qualcosa non torna, scrivilo in chat.', chosen: 'la tua scelta', sent: 'mandata a Claude', recommended: 'consigliata',
  pick: 'Scelgo', pros: 'A favore', cons: 'Contro', whyBest: 'Perché', risks: 'Rischi', talk: 'Ne parliamo', sentToClaude: 'Mandato a Claude.', notSent: 'Non è partito: riprova, o scrivilo in chat.',
  pickPrompt: 'Sull’argomento «{topic}», domanda «{q}», scelgo: {o}. Riassumi in breve che cosa comporta e chiedimi l’ok prima di scrivere la decisione.',
  talkPrompt: 'Sull’argomento «{topic}» voglio parlare ancora della domanda «{q}» prima di scegliere.',
  // the decisions
  decisions: 'Decisioni', decCount: '{n}, di cui {k} importanti', decCountOne: '{n}, di cui 1 importante', decImportant: 'importante',
  decHard: 'difficile da cambiare', decOn: 'decisa il {d}', decByYouOn: 'decisa da te il {d}', decByClaudeOn: 'decisa da Claude il {d}',
  decChangedIn: 'cambiata in «{s}»', decFrom: 'dalla tappa «{s}»', decBefore: 'prima {c}', decisionsAbout: 'Di che cosa parlano',
  kind_behaviour: 'funzionamento', kind_architecture: 'architettura', kind_contract: 'contratto', theOthers: 'Le altre',
  decOpenFile: 'Apri nella pagina', decisionsNone: 'Nessuna ancora: compaiono qui appena le scegliete.',
  decEdit: 'Modifica', decRests: 'Ci si appoggiano: {l}', decSave: 'Salva', decCancel: 'Annulla', decEdited: 'Decisione modificata.', decNotEdited: 'Non salvata: {why}', decEmpty: '«{f}» non può restare vuoto.',
  decMeanwhile: 'Non salvata: intanto «{f}» è cambiato e ora dice «{v}». Premi di nuovo «Salva» per tenere la tua.',
  f_title: 'Titolo', f_short: 'In breve', f_choice: 'Che cosa abbiamo scelto', f_more: 'Come funziona', f_why: 'Perché',
  // the notes
  notes: 'Note', addNote: 'Aggiungi una nota…', noteSaved: 'nota salvata', noteNotSaved: 'nota non salvata: il file delle note non si legge',
  noteEdited: 'nota modificata', noteDeleted: 'nota cancellata', noteChanged: 'la nota è cambiata nel frattempo: niente è stato toccato',
  // the sessions view
  session: 'sessione', context: 'contesto', timeCost: 'tempo · costo', mother: 'madre', thisSession: 'questa sessione',
  waitingKids: 'attende le figlie', idleMother: 'in attesa', enter: '↗ entra nella sessione', copied: 'comando copiato: {cmd}',
  others: 'altre sessioni', st_ended: 'terminata', st_done: 'finita', st_running: 'al lavoro', st_blocked: 'ferma: aspetta te',
  total: 'Totale tappa: {cost} · sessioni: {n}', noParallel: 'Nessuna tappa in parallelo in corso.', notifySwitch: 'Avvisami quando tocca a me',
  switchOn: 'attivo', switchOff: 'spento', nowSince: 'da {t}',
  // the legend
  lgYours: 'tocca a te', lgOptional: 'facoltativa', lgRepeats: 'Le fasi si ripetono per ogni argomento della tappa.', lgMarks: 'Colori e segni',
  lgTypes: 'Le tappe e le loro fasi', lgMarkDone: 'cerchio con spunta (barra grigia): finita', lgMarkRunning: 'cerchio blu (barra blu): in corso',
  lgMarkStopped: 'cerchio giallo (barra gialla): aspetta te', lgMarkTodo: 'cerchio vuoto (barra scura): da fare',
  lgMarkSkipped: 'trattino: fase saltata', lgFlow: 'Come lavora Claude, di base',
  lgFlow1: 'Apre le tappe da solo e si ferma solo se gli serve qualcosa da te.',
  lgFlow2: 'Quando finisce una fase la segna nel piano; nessuna fase obbligatoria si può saltare.',
  lgFlow3: 'Nelle fasi «tocca a te» si ferma e aspetta la tua risposta: la barra diventa gialla.',
  lgFlow4: 'Il pannello guarda i dati del progetto ogni 5 secondi e si ridisegna solo se qualcosa è cambiato.', lgSessions: 'Come funziona Sessioni',
  lgSes1: 'Serve nelle tappe con parti in parallelo: la madre (la chat principale) e una figlia per parte.',
  lgSes2: 'Ogni figlia è una sessione a parte, collegata alla parte del piano che ha lo stesso nome (es. «Area admin» → area-admin).',
  lgSes3: 'Stati: al lavoro (con lo strumento che usa) · ferma: aspetta te · finita · terminata.',
  lgSes4: 'Contesto e costo: quanto è piena la memoria della sessione e quanto ha speso.',
  lgSes5: '«↗ entra nella sessione» copia il comando per aprirla nel terminale.',
  lgSes6: '«Avvisami» manda una notifica sul telefono quando una figlia aspetta te (spenta di base).',
  lgSes7: 'Senza una tappa in parallelo c’è solo la riga di questa sessione.', purpose_discussion: 'Serve a decidere, senza scrivere codice.',
  purpose_implementation: 'Serve a costruire, con test e prova da primo utente.', purpose_delivery: 'Serve a preparare qualcosa da mostrare.',
  purpose_quick_task: 'Serve a un lavoro breve e a basso rischio.', phd_proposal: 'tante opzioni, poi la raccomandazione di Claude.',
  phd_convergence: 'si sceglie insieme; le scelte difficili da cambiare sono tue.',
  phd_decision: 'la decisione viene scritta, con il perché e che cosa si è scartato.',
  phd_recap: 'Claude ti rilegge domanda, scelta e l’opzione scartata più vicina da ciò che ha scritto e passa subito all’argomento dopo; se qualcosa non torna, lo dici.',
  phd_plan: 'approvi le parti del lavoro; poi Claude scrive i passi e costruisce.', phd_build: 'si costruisce.',
  phd_test: 'si rilanciano tutte le prove; quelle che non passano si correggono qui.',
  phd_review: 'revisione del lavoro; i problemi si correggono qui da soli, al massimo tre giri.',
  phd_first_use: 'Claude lo usa come una persona e spunta i controlli concreti del piano; se no si torna a costruire.',
  phd_integrate: 'lo provi tu; con «tutto ok, pubblica» si unisce e si pubblica.', phd_do: 'il lavoro vero e proprio.',
  phd_check: 'si verifica il risultato.', phd_report: 'il risultato in poche righe.', phd_prepare: 'si prepara quello da mostrare.',
  phd_rehearse: 'prova generale se si presenta dal vivo; se è per te, è fatta appena è pronto.',
  phd_deliver: 'viene mostrato a te o a chi è destinato.', phd_feedback: 'i pareri vengono registrati.',
  lgFrames: 'In cima c’è la tappa in corso, con la cornice blu (gialla quando aspetta te). Sotto ci sono le altre, in ordine; quelle finite hanno il nome attenuato.',
  lgSteps: 'In un’implementazione ogni lettera è una parte del lavoro: A è la parte, A1 un compito, A1.1 un passo. I nomi in verde acqua sono le sessioni che lavorano in parallelo.',
}

type TextKey = keyof typeof IT

const EN: Record<TextKey, string> = {
  // the pane
  piano: 'Plan', sessioni: 'Sessions', legenda: 'Legend', stageOf: 'stage {n} of {m}', noPlan: 'No plan in this project. Start with /blueprint.',
  readFiles: 'Read the files', readerOpened: 'Page opened in the browser.', readerFailed: 'The page did not open: {why}',
  opened: 'Blueprint panel opened.', closed: 'Blueprint panel closed.',
  cmdDescription: 'Opens or closes the Blueprint panel (plan | sessions | legend)', statusLine: 'Blueprint · stage {n}/{m}',
  statusYourTurn: 'Blueprint · your turn: stage {n}', pushYourTurn: 'Blueprint: your turn in stage «{stage}»',
  dataUnreadable: 'The project’s data cannot be read right now ({why}). A plan below is the last one read well.',
  filesUnreadable: 'These files cannot be read, the rest is up to date: {files}',
  // stages and phases
  yourTurn: 'your turn', kids: '{n} session in parallel|{n} sessions in parallel', due: 'by {d}', type_discussion: 'discussion', type_implementation: 'implementation',
  type_delivery: 'delivery', type_quick_task: 'quick task', ph_plan: 'plan', ph_build: 'build', ph_test: 'test', ph_review: 'review',
  ph_first_use: 'trial run', ph_integrate: 'publishing', ph_proposal: 'proposal', ph_convergence: 'choice', ph_decision: 'decision',
  ph_recap: 'read-back', ph_do: 'do', ph_check: 'check', ph_report: 'report', ph_prepare: 'prepare', ph_rehearse: 'rehearsal', ph_deliver: 'delivery',
  ph_feedback: 'feedback', ps_done: 'done', ps_running: 'running', ps_stopped: 'your turn', ps_todo: 'to do', ps_skipped: 'skipped',
  stageTodo: 'to do', stageParked: 'postponed', phaseOf: 'phase {n} of {m}: {phase}', topicOf: 'topic {n} of {m}: {phase}', topics: 'Content',
  noTopics: 'No list: it is a single piece of work.', stageRunning: 'running', otherStages: 'The other stages', allStages: 'The stages',
  stagesDone: '{n} of {m} finished', ofAll: '{n} of {m}', about: 'What it is about', open: 'Open', leftFor: 'Postponed: {why}',
  // counted words, one | more
  part: '{n} part|{n} parts', step: '{n} step|{n} steps', thing: '{n} thing|{n} things', file: '{n} file|{n} files',
  comment: '{n} comment|{n} comments', tool: '{n} check|{n} checks', problem: '{n} problem|{n} problems',
  working: '{n} session at work|{n} sessions at work', sessWaiting: '{n} waiting', testPassed: '{n} test passed|{n} tests passed',
  fixedOne: '{n} problem fixed|{n} problems fixed', usedOk: '{n} trial check held|{n} trial checks held',
  failedIn: '{n} test fails in «{group}»|{n} tests fail in «{group}»',
  // an implementation: plan and build
  mainSession: 'Main session', motherSession: 'Mother', planLookOne: 'Look at the plan and answer in the chat',
  planLook: 'Look at the {n} parts and answer in the chat', planLookSub: 'With your ok Claude starts building.',
  planWriting: 'Claude is writing the plan', planWritingSub: 'As soon as the parts are ready it shows them and waits for your ok.',
  planDetails: 'Claude is splitting the parts into steps', planDetailsSub: 'Then it starts building by itself.',
  noPlanYet: 'The plan is not written yet.', whatBuilt: 'What is being built', openPlan: 'Open the whole plan', nowIs: 'Now: {what}',
  nextIs: 'Next: {what}', building: 'Claude is building', buildDone: 'Every step is done', buildDoneSub: 'Now Claude runs every test again.',
  motherWaits: 'waits for the others to join the work', childNotYet: 'has not started yet', waitChild: '{who} is waiting for your answer in the chat',
  stoppedFor: 'stopped for {t}', kidStuck: '{who} has been stopped for {t}', progress: 'Progress', stepsDone: '{n} of {m} steps',
  // the tests
  testsRunning: 'Claude is running every test again', testsNotYet: 'The result shows here as soon as they end.',
  testsNoCount: 'No test numbers were kept for this stage.', testsGreenOne: 'The test passes', testsGreen: 'All {m} tests pass',
  testsRedOne: 'One test of {m} fails', testsRed: '{n} tests of {m} fail', testsFixingOne: 'Claude is fixing it.',
  testsFixing: 'Claude is fixing them.', testsLast: 'Last run: {t}.', testsByPart: 'Part by part', failing: 'Fails: {names}',
  failingMany: 'Fail: {names}', untried: 'not tried', notHeld: 'it did not hold', untriedSub: 'No automatic test: it is checked in the trial run.',
  notRunYet: 'Its tests have not run yet.', allTests: 'Every test together', testToldNote: '* a number Claude wrote: Blueprint could not read the command’s output.',
  // the review
  reviewRunning: 'Claude is looking for problems', reviewRunningSub: 'The ones it finds show here, and it fixes them by itself.',
  reviewNotYet: 'The review starts after the tests.', reviewNoList: 'No list of the problems found was kept for this stage.',
  toFix: '{n} problem to fix|{n} problems to fix', toFixSubOne: 'Claude fixes it by itself. If you would rather not wait, start it yourself.',
  toFixSub: 'Claude fixes them by itself. If you would rather not wait, start it yourself.',
  inFix: '{n} problem being fixed|{n} problems being fixed', inFixSub: 'Then Claude checks everything again.',
  stuckLeft: '{n} problem is left: you decide|{n} problems are left: you decide',
  stuckSub: 'After three rounds Claude stops. Have them fixed again, or write in the chat that they can stay.', noneOpen: 'No open problem', leftBefore: '{n} problem of the earlier rounds is left|{n} problems of the earlier rounds are left', leftBeforeSub: 'The last round is clean, but these are not marked as fixed.',
  foundFixed: '{n} found, already fixed.|{n} found, all fixed.', noneFound: 'The review found nothing.', roundN: 'round {n}',
  roundOf: 'Round {n} of at most {m}', reviewFixAll: 'Fix all now', reviewFix: 'Fix', reviewSent: 'being fixed', sev_high: 'serious',
  sev_medium: 'medium', sev_low: 'minor', foundBy: 'Found by {tool}', alreadyFixed: 'Already fixed', howFound: 'How they were found',
  nothing: 'nothing',
  fixPrompt: 'Fix these problems found by the review ({where}, round {r}). Then run the tests again and mark them `fixed` there; before the third round also run the review tools again and write the next round there, from the third on go on with the stage:\n{list}',
  // first use and publishing
  useNow: 'Claude is using it as you would', useSub: '{n} of {m} checks held. If one fails, it goes back to building.',
  useDone: '{n} of {m} trial checks held', useNone: 'The checks made for this stage were not kept.', skippedWhy: 'Skipped: {why}', viewFailed: 'This view cannot be shown: {why}', useTodo: 'What Claude will check',
  useTodoSub: 'After the review Claude uses it as you would.', publishYou: 'Try it, then write «all fine, publish»',
  publishYouSub: 'If something is wrong, write it in the chat: it is fixed here.', publishTodo: 'In the end you try it',
  publishTodoSub: 'When you say it is fine, Claude merges and publishes it.', howToTry: 'How to try it', whatChanges: 'What changes for you',
  checksTitle: 'Checks', published: 'Version {v}', openPr: 'Open the pull request on GitHub', openRelease: 'Open the published version',
  // a quick task
  doing: 'Claude is doing the work', toDo: 'What there is to do', checking: 'Claude is checking the result',
  checkingSub: 'One thing at a time; each check shows here.', checksNone: 'The checks of this stage are not written here.',
  checksLater: 'The checks show here when the work is ready.', reporting: 'Claude is writing how it went',
  reportLater: 'In the end you find here how it went and what changed.', whatChanged: 'What changed', whatChecked: 'What was checked',
  whatReady: 'What is ready',
  // a delivery
  forWhom: 'For whom', inForm: 'What', where: 'Where', message: 'Message', limits: 'Limits', howFar: 'How far it is', planB: 'Plan B',
  preparing: 'Claude is preparing the delivery', rehearsing: 'It is time to rehearse',
  rehearsingSub: 'Everything is tried as on the real day, from start to end.', deliverYou: 'It is ready: look at it',
  deliverYouSub: 'Write in the chat what you would change, or that it is fine.', feedbackNow: 'Claude writes down the comments',
  feedbackNowSub: 'Write in the chat what they said: Claude says where each goes.', deliveredOn: 'Delivered on {d}', delivered: 'Delivered',
  feedbackLater: 'What people say of it shows here.', wasFor: 'For whom it was and in what form', whatAsked: 'What was asked', then_done: 'done',
  then_stage: 'becomes a stage', then_decision: 'becomes a decision', then_note: 'becomes a note', then_dropped: 'dropped',
  // a discussion
  discProposal: 'Claude is preparing the options: {t}', discProposalSub: 'As soon as they are ready you compare them here and choose.',
  discChoose: 'Choose: {t}', discChooseSub: 'Press «I choose this» on the option you prefer, or answer in the chat.',
  discAnswer: 'Answer in the chat: Claude is waiting for your choice.', discDecision: 'Claude is writing the decision: {t}',
  discDecisionSub: 'With its reason and what was left out.', discRecap: 'Read the decision again: {t}',
  discRecapSub: 'If something is off, write it in the chat.', chosen: 'your choice', sent: 'sent to Claude', recommended: 'recommended',
  pick: 'I choose this', pros: 'For', cons: 'Against', whyBest: 'Why', risks: 'Risks', talk: 'Let’s talk about it', sentToClaude: 'Sent to Claude.', notSent: 'It was not sent: try again, or write it in the chat.',
  pickPrompt: 'On «{topic}», question «{q}», I choose: {o}. Sum up briefly what it means and ask for my ok before writing the decision.',
  talkPrompt: 'On «{topic}» I want to talk more about the question «{q}» before choosing.',
  // the decisions
  decisions: 'Decisions', decCount: '{n}, {k} important', decCountOne: '{n}, 1 important', decImportant: 'important', decHard: 'hard to change',
  decOn: 'decided on {d}', decByYouOn: 'decided by you on {d}', decByClaudeOn: 'decided by Claude on {d}', decChangedIn: 'changed in «{s}»',
  decFrom: 'from stage «{s}»', decBefore: 'was {c}', decisionsAbout: 'What they are about', kind_behaviour: 'behaviour',
  kind_architecture: 'architecture', kind_contract: 'contract', theOthers: 'The others', decOpenFile: 'Open in the page',
  decisionsNone: 'None yet: they show here as soon as they are chosen.',
  decEdit: 'Edit', decRests: 'Resting on it: {l}', decSave: 'Save', decCancel: 'Cancel', decEdited: 'Decision edited.', decNotEdited: 'Not saved: {why}', decEmpty: '“{f}” cannot be left empty.',
  decMeanwhile: 'Not saved: meanwhile “{f}” changed, and now says “{v}”. Press “Save” again to keep yours.',
  f_title: 'Title', f_short: 'In short', f_choice: 'What was chosen', f_more: 'How it works', f_why: 'Why',
  // the notes
  notes: 'Notes', addNote: 'Add a note…', noteSaved: 'note saved', noteNotSaved: 'note not saved: the notes file cannot be read',
  noteEdited: 'note changed', noteDeleted: 'note deleted', noteChanged: 'the note changed meanwhile: nothing was touched',
  // the sessions view
  session: 'session', context: 'context', timeCost: 'time · cost', mother: 'mother', thisSession: 'this session',
  waitingKids: 'waiting for the children', idleMother: 'waiting', enter: '↗ enter the session', copied: 'command copied: {cmd}',
  others: 'other sessions', st_ended: 'ended', st_done: 'finished', st_running: 'working', st_blocked: 'stopped: waiting for you',
  total: 'Stage total: {cost} · sessions: {n}', noParallel: 'No parallel stage running.', notifySwitch: 'Notify me when it is my turn',
  switchOn: 'on', switchOff: 'off', nowSince: 'for {t}',
  // the legend
  lgYours: 'your turn', lgOptional: 'optional', lgRepeats: 'The phases repeat for each topic of the stage.', lgMarks: 'Colours and marks',
  lgTypes: 'Stages and their phases', lgMarkDone: 'ticked circle (grey bar): finished', lgMarkRunning: 'blue circle (blue bar): in progress',
  lgMarkStopped: 'yellow circle (yellow bar): waiting for you', lgMarkTodo: 'empty circle (dark bar): to do', lgMarkSkipped: 'dash: phase skipped',
  lgFlow: 'How Claude works, by default', lgFlow1: 'It opens the stages by itself and stops only when it needs something from you.',
  lgFlow2: 'When a phase ends it marks it in the plan; no mandatory phase can be skipped.',
  lgFlow3: 'In «your turn» phases it stops and waits for your answer: the bar turns yellow.',
  lgFlow4: 'The panel looks at the project’s data every 5 seconds and draws again only when something changed.', lgSessions: 'How Sessions works',
  lgSes1: 'It is for stages with parts in parallel: the mother (the main chat) and one child per part.',
  lgSes2: 'Each child is a separate session, tied to the plan part with the same name (e.g. «Area admin» → area-admin).',
  lgSes3: 'States: working (with the tool it uses) · stopped: waiting for you · finished · ended.',
  lgSes4: 'Context and cost: how full the session\'s memory is and what it has spent.',
  lgSes5: '«↗ enter the session» copies the command to open it in the terminal.',
  lgSes6: '«Notify me» sends a phone notification when a child waits for you (off by default).',
  lgSes7: 'Without a parallel stage there is only the row of this session.', purpose_discussion: 'For deciding, without writing code.',
  purpose_implementation: 'For building, with tests and a first-use check.', purpose_delivery: 'For preparing something to show.',
  purpose_quick_task: 'For a short, low-risk job.', phd_proposal: 'many options, then Claude\'s recommendation.',
  phd_convergence: 'you choose together; the hard-to-change choices are yours.',
  phd_decision: 'the decision is written, with its reason and what was left out.',
  phd_recap: 'Claude reads back the question, the choice and the closest rejected option from what it wrote and goes on to the next topic; say so if something is wrong.',
  phd_plan: 'you approve the parts of the work; then Claude writes the steps and builds.', phd_build: 'it is built.',
  phd_test: 'every test runs again; the ones that fail are fixed here.',
  phd_review: 'the work is reviewed; problems are fixed here by Claude, three rounds at most.',
  phd_first_use: 'Claude uses it as a person would and ticks the concrete checks of the plan; if not, back to build.',
  phd_integrate: 'you try it; «all fine, publish» merges and publishes it.', phd_do: 'the job itself.', phd_check: 'the result is checked.',
  phd_report: 'the result in a few lines.', phd_prepare: 'what is to be shown is prepared.',
  phd_rehearse: 'a full run-through if shown live; if it is for you, done as soon as it is ready.', phd_deliver: 'shown to you or to whom it is for.',
  phd_feedback: 'the feedback is recorded.',
  lgFrames: 'At the top there is the running stage, in a blue frame (yellow when it waits for you). Under it the others, in order; the finished ones have a dimmed name.',
  lgSteps: 'In an implementation every letter is a part of the work: A is the part, A1 a task, A1.1 a step. The names in teal are the sessions working in parallel.',
}

export type { TextKey }

export function langFrom(setting: unknown): Lang {
  return typeof setting === 'string' && setting.trim().toLowerCase().startsWith('it') ? 'it' : 'en'
}

export function tr(lang: Lang, key: TextKey | string, vars: Record<string, string | number> = {}): string {
  const table = (lang === 'it' ? IT : EN) as Record<string, string>
  const raw = table[key] ?? key
  return raw.replace(/\{(\w+)\}/g, (m, name) => (name in vars ? String(vars[name]) : m))
}

/** «1 passo», «3 passi»: the first form for one, the second for any other number. */
export function many(lang: Lang, key: TextKey | string, n: number, vars: Record<string, string | number> = {}): string {
  const forms = tr(lang, key, { n, ...vars }).split('|')
  return forms[n === 1 ? 0 : 1] ?? forms[0]!
}

const MONTHS = {
  it: ['gen', 'feb', 'mar', 'apr', 'mag', 'giu', 'lug', 'ago', 'set', 'ott', 'nov', 'dic'],
  en: ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'],
}

/** "2026-11-20" → "20 nov"; anything else as it is. */
export function shortDate(lang: Lang, iso: string): string {
  const m = /^\d{4}-(\d{2})-(\d{2})/.exec(iso)
  const month = m ? MONTHS[lang][Number(m[1]) - 1] : undefined
  return m && month ? `${Number(m[2])} ${month}` : iso
}

/** "2026-12-24T00:56:00Z" → «24 dic, 01:56», in the computer's own time. */
export function momentOf(lang: Lang, iso: string): string {
  const d = new Date(iso)
  if (Number.isNaN(d.getTime())) return iso || '?'
  const two = (n: number) => String(n).padStart(2, '0')
  return `${d.getDate()} ${MONTHS[lang][d.getMonth()]}, ${two(d.getHours())}:${two(d.getMinutes())}`
}
