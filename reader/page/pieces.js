/*
 * The three things more than one page shows: a decision, a build plan and the phases of a stage.
 * Each function takes the data and gives back HTML. Joined after core.js by reader/build.js.
 */

// ---------------------------------------------------------------- a decision

const changedOf = (d) => (d.changes || []).length > 0;
const tagsOf = (d) => [
  d.retired && `<span class="tag old">${esc(w('retired'))}</span>`,
  d.important && `<span class="tag">${ICON.star}${esc(w('important'))}</span>`,
  d.hard && `<span class="tag">${ICON.lock}${esc(w('hard'))}</span>`,
  changedOf(d) && `<span class="tag was">${esc(w('changed'))}</span>`,
].filter(Boolean).join('');

/** The name of a field of a decision where it is told with one: some are read without. */
const fieldName = (f) => (f === 'choice' ? w('chosen') : Object.hasOwn(DATA.words, `f_${f}`) ? w(`f_${f}`) : f === 'question' ? w('question') : L(f));

/** What was chosen before, change by change, down to what holds now. */
function changesHtml(d) {
  if (!changedOf(d)) return '';
  const today = { before: d.choice, before_why: d.why, before_words: [d.short, d.more].filter(Boolean).join(' '), before_rejected: d.rejected };
  const next = (i, field = 'before') => (d.changes[i + 1] ? d.changes[i + 1][field] : today[field]);
  const old = (c, i, field) => c[field] && JSON.stringify(c[field]) !== JSON.stringify(next(i, field)) && c[field]; // what stayed the same is said below, once
  const one = (c, i) => `<li><small>${[day(c.date), c.stage && stageLink(c.stage)].filter(Boolean).join(' · ')}</small>${rows([
    [w('chBefore'), c.before && `${inline(c.before)}${c.before_by || c.before_date ? `<small>${esc(comma([c.before_by && low(L(c.before_by)), day(c.before_date)]))}</small>` : ''}`], [L('before_words'), old(c, i, 'before_words') && inline(c.before_words)], [w('chBeforeWhy'), old(c, i, 'before_why') && inline(c.before_why)],
    [L('before_rejected'), old(c, i, 'before_rejected') && listOf(c.before_rejected.map((r) => `${inline(r.what)}${r.why ? ` (${inline(r.why)})` : ''}`))],
    [w('chAfter'), inline(next(i))], [w('chWhy'), c.why && inline(c.why)],
  ])}</li>`;
  return `<ol class="story">${d.changes.map(one).join('')}</ol>`;
}

const usedBy = (id) => DECISIONS.filter((d) => (d.depends_on || []).includes(id));
const listOf = (items) => (items.length ? items.join(', ') : '');

/** What was chosen, whole: the short sentence often says only that a choice was made. Not when it is that sentence again. */
function chosenHtml(d) {
  const bare = (s) => String(s || '').toLowerCase().replace(/[\s.]+/g, ' ').trim();
  return d.choice && bare(d.choice) !== bare(d.short) ? `<div class="chosen"><h4>${esc(w('chosen'))}</h4>${text(d.choice)}</div>` : '';
}

function decisionBody(d) {
  const rejected = (d.rejected || []).map((r) => `<li><strong>${inline(upper(r.what))}</strong>${r.why ? `<br>${inline(r.why)}` : ''}</li>`).join('');
  const touches = (d.affects || []).map((id) => { const p = anyPlace(id); return p ? placeLink(p.type, id) : esc(id); });
  return `${chosenHtml(d)}${d.more ? `<div class="lead">${text(d.more)}</div>` : ''}${rows([
    [w('question'), d.question && inline(d.question)],
    [L('why'), d.why && text(d.why)],
    [L('rejected'), rejected && `<ul class="plain">${rejected}</ul>`],
    [w('story'), changesHtml(d)],
    [L('retired'), d.retired && [d.retired.stage && stageLink(d.retired.stage), day(d.retired.date), d.retired.why && inline(d.retired.why)].filter(Boolean).join(' · ')],
    [L('change_cost'), d.change_cost && inline(d.change_cost)],
    [L('facts'), d.facts && text(d.facts)],
    [L('notes'), notesHtml(d.notes)],
    [L('links'), linksOf(d.links)],
  ])}${rows([
    [L('about'), d.about && placeLink(d.type, d.about)],
    [L('stage'), d.stage && stageLink(d.stage)],
    [L('topic'), d.topic && esc(d.topic)],
    [L('by'), [d.by && esc(low(L(d.by))), day(d.date)].filter(Boolean).join(', ')],
    [L('depends_on'), listOf((d.depends_on || []).map(decisionLink))],
    [w('usedBy'), listOf(usedBy(d.id).map((x) => decisionLink(x.id)))],
    [L('affects'), listOf(touches)],
    [w('idOf'), `<code>${esc(d.id)}</code>`],
  ], 'small')}`;
}

/** The pencil, only where the page can write (reader/page/edit.js); what it turns into a form is the `data-dec` around it. */
const pencil = (d) => (DATA.edit ? `<button type="button" class="pencil" data-edit="${esc(d.id)}">${ICON.pen}${esc(w('edit'))}</button>` : '');
const editable = (d, html) => (DATA.edit ? `<div data-dec="${esc(d.id)}">${html}</div>` : html);

/** `side`: what the row says on the right (where it belongs, or when it was taken). */
const decisionRow = (d, side = '', open = false) => fold(`d:${d.id}`, `<span class="say"><b>${esc(d.title || d.question || d.id)}</b><span>${inline(d.short || d.choice)}</span>${tagsOf(d) ? `<span class="tags">${tagsOf(d)}</span>` : ''}</span>${side ? `<em>${esc(side)}</em>` : ''}`, editable(d, `${pencil(d)}${decisionBody(d)}`), { cls: `dec${d.retired ? ' gone' : ''}`, id: `d-${d.id}`, open });
const decisionList = (list, side = () => '') => (list.length ? `<div class="folds">${list.map((d) => decisionRow(d, side(d))).join('')}</div>` : '');

// ---------------------------------------------------------------- the tests

/** The last counts of each group of a stage, whoever ran them. */
function testsOf(stageId) {
  const found = {};
  for (const [name, file] of Object.entries(D.checks || {})) {
    if (name.replace(/--[^]*$/, '') !== stageId) continue;
    for (const [group, r] of Object.entries(file.groups || {})) if (!found[group] || String(found[group].at) < String(r.at)) found[group] = r;
  }
  const letters = lettersOf(planOf(stageId));
  const nameOf = (id) => { const l = by(letters, id); return l ? `${id}. ${l.title}` : id === 'all' ? w('allTests') : id; };
  return Object.entries(found).map(([letter, r]) => ({ name: nameOf(letter), ...r, letter, isGreen: r.total > 0 && r.passed === r.total }));
}
const testState = (r) => (r.isGreen ? 'done' : r.total ? 'fail' : 'wait');
const testCount = (r) => (r.total ? w('of', { n: r.passed, all: r.total }) : w('notTried'));

// ---------------------------------------------------------------- a build plan

const lettersOf = (plan) => (plan && plan.letters) || [];
const countOf = (letters) => { const steps = stepsOf(letters); return { done: steps.filter((s) => s.done).length, all: steps.length }; };
const stateOf = ({ done, all }, isNow) => (all && done === all ? 'done' : isNow ? 'now' : 'todo');
const nextStep = (plan) => stepsOf(lettersOf(plan)).find((s) => !s.done);

function technical(t, keep) {
  const work = (t.work || []).length ? `<ol class="nums">${t.work.map((x) => `<li>${text(x)}</li>`).join('')}</ol>` : '';
  const body = rows([[L('files'), t.files && text(t.files)], [L('uses'), t.uses && text(t.uses)], [L('gives'), t.gives && text(t.gives)], [L('work'), work], [L('more'), t.more && text(t.more)]]);
  return body ? fold(keep, esc(w('howBuilt')), body, { cls: 'tech' }) : '';
}

function taskHtml(t, stageId, now) {
  const steps = (t.steps || []).map((s) => `<li class="${s.done ? 'is-done' : s === now ? 'is-now' : ''}">${mark(s.done ? 'done' : s === now ? 'now' : 'todo')}<div><b>${inline(s.title)}</b>${s.words ? `<span>${inline(s.words)}</span>` : ''}</div></li>`).join('');
  return `<div class="task"><h4><i>${esc(t.id)}</i>${inline(t.title)}</h4>${t.words ? `<p>${inline(t.words)}</p>` : ''}${steps ? `<ul class="steps">${steps}</ul>` : ''}${technical(t, `t:${stageId}:${t.id}`)}</div>`;
}

function letterHtml(l, stageId, now, tests) {
  const count = countOf([l]);
  const isNow = Boolean(now) && stepsOf([l]).includes(now);
  const runs = (l.tests || []).map((t) => `<li>${t.run ? `<code>${esc(t.run)}</code>` : ''}${t.covers ? `<span>${inline(t.covers)}</span>` : ''}</li>`).join('');
  const seen = tests.filter((r) => r.letter === l.id).map((r) => `<p class="seen">${mark(testState(r))}${esc(testCount(r))}</p>`).join('');
  const facts = rows([[L('done_when'), bullets(l.done_when)], [L('tests'), runs || seen || l.no_tests ? `${runs ? `<ul class="plain runs">${runs}</ul>` : ''}${l.no_tests ? inline(l.no_tests) : ''}${seen}` : ''], [L('commit'), l.commit && `<code>${esc(l.commit)}</code>`], [L('more'), l.more && text(l.more)]]);
  const head = `${mark(stateOf(count, isNow))}<span class="say"><b><i>${esc(l.id)}</i>${inline(l.title)}</b>${l.words ? `<span>${inline(l.words)}</span>` : ''}${l.correction ? `<span class="tags"><span class="tag was">${esc(w('correction'))}</span></span>` : ''}</span><em>${count.all ? esc(w('of', { n: count.done, all: count.all })) : ''}</em>`;
  return fold(`l:${stageId}:${l.id}`, head, `${facts}${(l.tasks || []).map((t) => taskHtml(t, stageId, now)).join('')}`, { cls: 'letter', open: isNow });
}

/** The letters under the session that builds them; with one session only there is no title. */
function planTree(plan, stageId, isRunning) {
  const letters = lettersOf(plan);
  const now = isRunning ? nextStep(plan) : null;
  const tests = testsOf(stageId);
  const sessions = [...new Set(letters.map((l) => l.session || ''))];
  return sessions.map((name) => {
    const own = letters.filter((l) => (l.session || '') === name);
    const count = countOf(own);
    const title = sessions.length > 1 ? `<h3>${esc(name || w('mainSession'))}<small>${esc(w('of', { n: count.done, all: count.all }))}</small></h3>` : '';
    return `${title}<div class="folds">${own.map((l) => letterHtml(l, stageId, now, tests)).join('')}</div>`;
  }).join('');
}

/** What holds for the whole plan: for who writes the code. */
function planFacts(plan, stageId) {
  const body = rows([
    [L('goal'), plan.goal && text(plan.goal)], [L('approach'), plan.approach && text(plan.approach)], [L('tools'), plan.tools && text(plan.tools)], [L('test_all'), plan.test_all && `<code>${esc(plan.test_all)}</code>`],
    [L('sources'), plan.sources && text(plan.sources)], [L('decisions'), listOf((plan.decisions || []).map(decisionLink))],
    [L('rules'), bullets(plan.rules)], [L('watch'), bullets(plan.watch)], [L('notes'), notesHtml(plan.notes)],
  ]);
  return body ? fold(`p:${stageId}`, esc(w('planFacts')), body, { cls: 'tech' }) : '';
}

// ---------------------------------------------------------------- the phases of a stage

const phasesOf = (s) => DATA.loops[s.type] || [];
const reasonOf = (s, id) => ((stageMore(s.id).skipped || []).find((x) => x.id === id) || {}).reason;

/** Each phase with where it is; a discussion has none of its own: its topics do. */
function phaseStates(s) {
  const phases = phasesOf(s);
  const at = phases.findIndex((p) => p.id === s.phase);
  return phases.map((p, i) => ({ ...p, skipped: reasonOf(s, p.id), state: reasonOf(s, p.id) !== undefined ? 'skipped' : s.status === 'done' || i < at ? 'done' : i === at && s.status === 'in_progress' ? 'now' : 'todo' }));
}

function phaseLine(s) {
  if (s.type === 'discussion') return '';
  const line = phaseStates(s);
  const cut = line.filter((p) => p.state === 'skipped').map((p) => `<li>${esc(w('skippedPhase', { p: w(`ph_${p.id}`) }))} ${inline(p.skipped)}</li>`).join('');
  return `<ol class="phases">${line.map((p) => `<li class="${p.state}"${p.state === 'now' ? ' aria-current="step"' : ''}>${mark(p.state)}<span>${esc(w(`ph_${p.id}`))}</span></li>`).join('')}</ol>${cut ? `<ul class="cut">${cut}</ul>` : ''}`;
}

/** Who has to move, and what about: the one thing to read first in a stage at work. */
function nowOf(s) {
  if (s.type === 'discussion') {
    const topic = topicNow(s);
    if (!topic) return { isUser: false, title: w((stageMore(s.id).topics || []).length ? 'now_close' : 'now_noTopics'), words: '' };
    const phase = phasesOf(s).find((p) => p.id === topic.phase);
    const open = (topic.questions || []).filter((q) => !q.chosen);
    return { isUser: Boolean(phase && phase.user), title: topic.title || topic.name, words: phase && phase.user && open.length ? open.map((q) => q.question).join(' ') : w(`now_${topic.phase || 'clarify'}`), to: 'topics' };
  }
  const phase = phasesOf(s).find((p) => p.id === s.phase);
  const letters = lettersOf(planOf(s.id));
  const step = s.phase === 'build' ? nextStep(planOf(s.id)) : null;
  const isUser = Boolean(phase && phase.user);
  // the user is waited for on the letters alone (as in the panel): before them and after, Claude is writing
  if (s.phase === 'plan' && !letters.length) return { isUser: false, title: w('now_planWriting'), words: '' };
  if (s.phase === 'plan' && letters.some((l) => (l.tasks || []).length)) return { isUser: false, title: w('now_planDetails'), words: '' };
  if (s.phase === 'build' && !step && !stepsOf(letters).length) return { isUser: false, title: w('now_building'), words: '' };
  if (step) return { isUser, title: step.title, words: step.words || '', to: 'plan' };
  return { isUser, title: w(`now_${s.type}_${s.phase || 'clarify'}`), words: '' };
}
const nowBox = (s, isLinked) => {
  const n = nowOf(s);
  const plan = planOf(s.id);
  const count = s.phase === 'build' && plan ? countOf(lettersOf(plan)) : null;
  const bar = count && count.all ? `<div class="bar" role="img" aria-label="${esc(w('stepsDone', { n: count.done, all: count.all }))}"><i style="width:${Math.round((100 * count.done) / count.all)}%"></i></div><small>${esc(w('stepsDone', { n: count.done, all: count.all }))}</small>` : '';
  return `<div class="nowbox${n.isUser ? ' you' : ''}"><small>${esc(w(n.isUser ? 'yourTurn' : 'claudeWorks'))}</small><strong>${isLinked ? link(url('stages', s.id), inline(n.title)) : inline(n.title)}</strong>${n.words ? `<p>${inline(n.words)}</p>` : ''}${bar}</div>`;
};
