/*
 * The pages of the reader, but the map (map.js): each one takes the parts of the address and gives
 * back { title, index, html, side, back }.
 *   index  the list on the left; on a narrow window it is a page of its own
 *   side   the sections of the page, for «On this page»
 *   back   where the index is, for the button of a narrow window (`backTitle`: when it leads elsewhere)
 */

// ---------------------------------------------------------------- the list on the left

const indexRow = (href, html, isHere, count = '') => `<li><a href="${href}"${isHere ? ' aria-current="page"' : ''}>${html}${count !== '' ? `<b>${esc(String(count))}</b>` : ''}</a></li>`;
const indexGroup = (title, items, href = '') => (items.length ? `<section><h3>${href ? link(href, esc(title)) : esc(title)}</h3><ul>${items.join('')}</ul></section>` : '');

// ---------------------------------------------------------------- overview

const numberOf = (s) => STAGES.indexOf(s) + 1;
const isOpen = (s) => s.status === 'in_progress';
const isDone = (s) => s.status === 'done';
const latest = () => DECISIONS.filter((d) => d.date && !d.retired).sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
const answer = (id) => ((D.context && D.context.answers) || []).find((a) => a.id === id && a.source !== 'open' && a.source !== 'not_needed');

/** Every stage as one small block, in order: how much is behind and how much is ahead. */
const strip = () => `<ol class="strip">${STAGES.map((s) => `<li class="${s.status}"><a href="${url('stages', s.id)}" title="${esc(`${numberOf(s)}. ${s.name}`)}"><span class="sr">${esc(`${s.name}: ${w(`st_${s.status}`)}`)}</span></a></li>`).join('')}</ol>`;

/** What is still to be written, one line for each kind, with the first ones to go to. */
function missingHtml() {
  const kinds = [...new Set(DATA.missing.map((m) => m.kind))];
  const where = { stage: (id) => url('stages', id), decision: (id) => url('decision', id), area: (id) => placeUrl('behaviour', id), element: (id) => url('architecture', id), contract: (id) => url('contracts', id), path: (id) => url('paths', id) };
  const nameAt = (m) => nameOf(m.on === 'decision' ? by(DECISIONS, m.id) : m.on === 'path' ? by(PATHS, m.id) : m.on === 'stage' ? by(STAGES, m.id) : (anyPlace(m.id) || {}).item) || m.id;
  return kinds.map((kind) => {
    const list = DATA.missing.filter((m) => m.kind === kind);
    return fold(`m:${kind}`, `<span class="say"><b>${esc(w(`miss_${kind}`))}</b></span><em>${list.length}</em>`, `<ul class="dots">${list.map((m) => `<li>${link(where[m.on](m.id), esc(nameAt(m)))}</li>`).join('')}</ul>`);
  }).join('');
}

function overview() {
  const now = STAGES.filter(isOpen);
  const next = STAGES.filter((s) => s.status === 'todo').slice(0, 3);
  const goal = D.architecture.goal ? { text: D.architecture.goal } : answer('goal'); // the whole one is in the context
  const release = [...STAGES].reverse().map((s) => ({ s, r: stageMore(s.id).release })).find((x) => x.r && x.r.version);
  // the numbers are how many rows the page behind them shows
  const kinds = [...Object.keys(PLACES).map((k) => [w(`kind_${k}`), link(url('decisions', k), String(DECISIONS.filter((d) => d.type === k).length))]), [w('noKind'), looseOnes().length && link(url('decisions', 'none'), String(looseOnes().length))]];
  const stageRow = (s) => `<li>${link(url('stages', s.id), esc(s.name))}<span>${inline(stageMore(s.id).goal || ((stageMore(s.id).topics || [])[0] || {}).text || '')}</span></li>`;
  const html = `<h1>${esc(DATA.project)}</h1>${goal ? `<div class="lead">${text(upper(goal.text))}</div>` : ''}
    ${STAGES.length ? `${strip()}<p class="under">${link(url('stages'), esc(STAGES.filter(isDone).length === 1 ? w('oneStageDone', { all: STAGES.length }) : w('stagesDone', { done: STAGES.filter(isDone).length, all: STAGES.length })))}</p>` : empty('noPlan')}
    <div class="two"><div>
      ${now.map((s) => `<h2>${link(url('stages', s.id), esc(s.name))}</h2><p class="under">${esc(w(`type_${s.type}`))}</p>${phaseLine(s)}${nowBox(s, true)}`).join('')}
      ${next.length ? `<h2>${esc(w('next'))}</h2><ul class="ways">${next.map(stageRow).join('')}</ul>` : ''}
      ${latest().length ? `<h2>${esc(w('lastDecisions'))}</h2>${decisionList(latest().slice(0, 6), (d) => day(d.date, { day: 'numeric', month: 'short' }))}<p>${link(url('decisions'), esc(w('allDecisions', { n: DECISIONS.length })), 'more')}</p>` : ''}
    </div><div>
      ${DECISIONS.length ? `<h2>${link(url('decisions'), esc(L('decisions')))}</h2>${rows([...kinds, [w('hardOnes'), link(`${url('decisions', 'all')}?hard`, String(DECISIONS.filter((d) => d.hard).length))]], 'numbers')}` : ''}
      ${ELEMENTS.length || release ? `<h2>${esc(w('inShort'))}</h2>${rows([[w('elements'), ELEMENTS.length ? link(url('architecture'), String(ELEMENTS.length)) : ''], [w('contractsBetween'), CONTRACTS.length ? link(url('contracts'), String(CONTRACTS.length)) : ''],
        [L('release'), release ? `${esc(release.r.version)}${release.r.date ? `, ${esc(day(release.r.date))}` : ''}` : '']], 'numbers')}` : ''}
      ${DATA.missing.length ? `<h2>${esc(w('toFill'))}</h2><div class="folds">${missingHtml()}</div>` : ''}
      ${D.broken.length ? `<h2>${esc(w('broken'))}</h2>${bullets(D.broken.map((b) => `\`blueprint/${b.file}\`: ${b.why}`))}` : ''}
    </div></div>`;
  return { title: w('overview'), html, isWide: true };
}

// ---------------------------------------------------------------- stages

const versionOf = (s) => (stageMore(s.id).release || {}).version;
const stageState = (s) => ({ done: 'done', in_progress: 'now', postponed: 'skipped' }[s.status] || 'todo');

function stagesIndex(here) {
  const item = (s) => indexRow(url('stages', s.id), `${mark(stageState(s), w(`st_${s.status}`))}<span>${esc(s.name)}<small>${esc(comma([w(`type_${s.type}`), versionOf(s) && w('version', { v: versionOf(s) }), s.deadline && !isDone(s) && w('due', { d: day(s.deadline, { day: 'numeric', month: 'short' }) })]))}</small></span>`, here && here.id === s.id);
  return [indexGroup(upper(w('st_in_progress')), STAGES.filter(isOpen).map(item)), indexGroup(upper(w('st_todo')), STAGES.filter((s) => s.status === 'todo').map(item)),
    indexGroup(upper(w('st_postponed')), STAGES.filter((s) => s.status === 'postponed').map(item)), indexGroup(upper(w('doneOnes')), STAGES.filter(isDone).reverse().map(item))].join('');
}

/** A question of a discussion: the options side by side, with what speaks for and against each. */
function questionHtml(q) {
  const option = (o) => {
    const isChosen = q.chosen === o.name;
    return `<li class="${isChosen ? 'chosen' : ''}"><b>${inline(o.name)}</b>${isChosen ? `<span class="tag good">${esc(w('chosen'))}</span>` : q.recommended === o.name ? `<span class="tag">${esc(w('recommended'))}</span>` : ''}${o.words ? `<p>${inline(o.words)}</p>` : ''}${rows([[L('pros'), o.pros && inline(o.pros)], [L('cons'), o.cons && inline(o.cons)]], 'small')}</li>`;
  };
  return `<div class="ask"><h4>${inline(q.question)}</h4><ul class="options">${(q.options || []).map(option).join('')}</ul>${rows([[w('whyBest'), q.why && inline(q.why)], [w('risks'), q.risks && inline(q.risks)]], 'small')}</div>`;
}

function topicsHtml(s) {
  const topics = stageMore(s.id).topics || [];
  const now = topicNow(s);
  const isList = s.type !== 'implementation'; // there the topics say what it covers, and the plan what is done
  const one = (t) => {
    const state = t.done || isDone(s) && !t.postponed ? 'done' : t.postponed ? 'skipped' : t === now && isOpen(s) ? 'now' : 'todo';
    const where = s.type === 'discussion' && state === 'now' && t.phase ? `<em>${esc(w(`ph_${t.phase}`))}</em>` : '';
    return `<li>${isList ? mark(state) : ''}<div><b>${esc(t.title || t.name)}</b>${where}${t.text ? `<p>${inline(t.text)}</p>` : ''}${t.postponed ? `<p class="under">${esc(w('postponedFor'))} ${inline(t.postponed)}</p>` : ''}${(t.questions || []).map(questionHtml).join('')}</div></li>`;
  };
  const first = topics.filter((t) => t.title && t.title !== t.name).map((t) => `<li><b>${esc(t.title)}</b>: ${esc(t.name)}</li>`);
  return topics.length ? `<ul class="topics${isList ? '' : ' covers'}">${topics.map(one).join('')}</ul>${first.length ? fold(`n:${s.id}`, esc(w('firstWords')), `<ul class="plain gap">${first.join('')}</ul>`, { cls: 'tech' }) : ''}` : '';
}

function testsHtml(s) {
  const tests = testsOf(s.id);
  if (!tests.length) return '';
  const order = { fail: 0, wait: 1, done: 2 };
  const isTold = tests.every((r) => r.source === 'told'); // then it is said once
  const one = (r) => `<li>${mark(testState(r))}<div><b>${esc(r.name)}</b><em>${esc(testCount(r))}</em>${(r.failed || []).length ? `<p>${esc(w('failing'))} ${esc(r.failed.join(' · '))}</p>` : ''}${r.source === 'told' && !isTold ? `<small>${esc(w('declared'))}</small>` : ''}</div></li>`;
  return `${isTold ? `<p class="under">${esc(w('declared'))}</p>` : ''}<ul class="topics">${tests.sort((a, b) => order[testState(a)] - order[testState(b)] || a.name.localeCompare(b.name, undefined, { numeric: true })).map(one).join('')}</ul>`;
}

function roundHtml(r, isLast, s) {
  const list = r.findings || [];
  const open = list.filter((f) => f.status !== 'fixed');
  const one = (f) => `<li>${mark(f.status === 'fixed' ? 'done' : 'fail', w(`fd_${f.status}`))}<div>${inline(f.text)}<small>${esc(comma([w(`sev_${f.severity}`), f.tool, f.letter && w('letter', { l: f.letter }), w(`fd_${f.status}`)]))}</small>${f.fix ? `<p class="under">${inline(f.fix)}</p>` : ''}</div></li>`;
  const head = `<span class="say"><b>${esc(w('round', { n: r.round }))}</b><span>${esc(list.length ? comma([many(list.length, 'nFindings'), open.length ? many(open.length, 'nOpen') : w('allFixed')]) : w('noFindings'))}</span></span><em>${esc(day(r.foundAt))}</em>`;
  return fold(`r:${s.id}:${r.round}`, head, `${list.length ? `<ul class="topics">${[...open, ...list.filter((f) => f.status === 'fixed')].map(one).join('')}</ul>` : ''}${(r.tools || []).length ? `<p class="under">${esc(comma([w('checkedWith', { t: r.tools.join(', ') }), r.commit && `${low(L('commit'))} ${r.commit}`]))}</p>` : ''}`, { open: isLast && open.length > 0 });
}
function reviewHtml(s) {
  const last = D.reviews[s.id];
  if (!last) return '';
  const rounds = [last, ...(Array.isArray(last.history) ? last.history : [])].sort((a, b) => b.round - a.round);
  return `<div class="folds">${rounds.map((r, i) => roundHtml(r, i === 0, s)).join('')}</div>`;
}

const checksHtml = (list) => (list && list.length ? `<ul class="topics">${list.map((c) => `<li>${mark({ ok: 'done', failed: 'fail' }[c.outcome] || 'wait', L(c.outcome))}<div><b>${inline(c.what)}</b>${c.how ? `<p>${inline(c.how)}</p>` : ''}</div></li>`).join('')}</ul>` : '');
const filesHtml = (list) => (list && list.length ? `<ul class="plain gap">${list.map((f) => `<li><strong>${esc(f.name)}</strong> ${outLink(f.at)}${f.words ? `<br>${inline(f.words)}` : ''}</li>`).join('')}</ul>` : '');
const changesOf = (list) => (list && list.length ? `<ul class="plain gap">${list.map((c) => `<li><strong>${inline(c.title)}</strong>${c.text ? `<br>${inline(c.text)}` : ''}</li>`).join('')}</ul>` : '');
const piecesHtml = (list) => (list && list.length ? `<ul class="topics">${list.map((p) => `<li>${mark({ done: 'done', doing: 'now' }[p.state] || 'todo')}<div><b>${esc(p.name)}</b>${p.words ? `<p>${inline(p.words)}</p>` : ''}${p.file ? `<small>${outLink(p.file)}</small>` : ''}</div></li>`).join('')}</ul>` : '');
function commentsHtml(list) {
  const went = (c) => [c.then && w(`then_${c.then}`), c.where && (by(STAGES, c.where) ? stageLink(c.where) : decisionLink(c.where))].filter(Boolean).join(': ');
  return list && list.length ? `<ul class="plain gap">${list.map((c) => `<li><q>${inline(c.text)}</q>${c.answer ? `<p>${inline(c.answer)}</p>` : ''}<small>${[c.by && esc(c.by), esc(day(c.date)), went(c)].filter(Boolean).join(' · ')}</small></li>`).join('')}</ul>` : '';
}

function planSection(s) {
  const plan = planOf(s.id);
  if (!plan || !(lettersOf(plan).length || plan.words || plan.goal)) return null;
  const count = countOf(lettersOf(plan));
  return section('plan', w('planTitle'), `${plan.words ? text(plan.words) : ''}${planTree(plan, s.id, isOpen(s) && s.phase === 'build')}${planFacts(plan, s.id)}`, count.all ? esc(w('stepsDone', { n: count.done, all: count.all })) : '');
}

function stageDecisions(s) {
  const own = DECISIONS.filter((d) => d.stage === s.id);
  const later = DECISIONS.filter((d) => d.stage !== s.id && (d.changes || []).some((c) => c.stage === s.id));
  const place = (d) => nameOf(placeOf(d));
  const body = `${decisionList([...own].sort((a, b) => Number(Boolean(b.important)) - Number(Boolean(a.important))), place)}${later.length ? `<h3>${esc(w('changedHere'))}</h3>${decisionList(later, place)}` : ''}`;
  return section('decisions', L('decisions'), body, own.length ? String(own.length) : '');
}

/** The phases a person hears of: the first one is Claude's own check. */
const told = (m) => (m.phases || []).filter((p) => p.id !== 'clarify');

function stageFacts(s) {
  const m = stageMore(s.id);
  const plain = rows([
    [L('how'), m.how && inline(m.how)], [L('parts'), listOf((m.parts || []).map(esc))], [L('branch'), m.branch && `<code>${esc(m.branch)}</code>`],
    [L('pull_request'), m.pull_request && outLink(m.pull_request)], [L('release'), m.release && [m.release.version && esc(m.release.version), m.release.date && esc(day(m.release.date)), m.release.at && outLink(m.release.at, w('openIt'))].filter(Boolean).join(', ')],
    [w('opened'), esc(day(m.opened))], [w('closed'), esc(day(m.closed))], [L('deadline'), esc(day(s.deadline))],
    [w('phaseTimes'), told(m).length ? `<ul class="plain">${told(m).map((p) => `<li>${esc(w(`ph_${p.id}`))}: ${esc(day(p.at, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }))}</li>`).join('')}</ul>` : ''],
  ]);
  return section('record', w('record'), plain);
}

function stagePage(s) {
  const m = stageMore(s.id);
  const brief = rows(['audience', 'format', 'length', 'message', 'limits', 'place', 'plan_b'].map((k) => [L(k), m[k] && inline(m[k])]));
  const own = ((D.notes && D.notes.notes) || []).filter((n) => n.stage === s.id);
  const parts = [
    section('brief', w('brief'), brief), section('topics', s.type === 'discussion' ? L('topics') : w('covers'), topicsHtml(s)), section('pieces', L('pieces'), piecesHtml(m.pieces)),
    planSection(s), section('tests', w('testsTitle'), testsHtml(s)), section('review', upper(w('ph_review')), reviewHtml(s)), section('checks', w(s.type === 'implementation' ? 'firstUse' : 'checksTitle'), checksHtml(m.checks)),
    section('changes', L('changes'), changesOf(m.changes)), section('start', L('start'), numbers(m.start)), section('tries', L('tries'), numbers(m.tries)),
    section('files', L('files'), filesHtml(m.files)), section('comments', L('comments'), commentsHtml(m.comments)), stageDecisions(s),
    section('notes', L('notes'), `${notesHtml(m.notes)}${own.length ? `<h3>${esc(w('yourNotes'))}</h3>${notesHtml(own.map((n) => ({ text: n.text, date: n.at })))}` : ''}`), stageFacts(s),
  ].filter(Boolean);
  const facts = [w(`type_${s.type}`), isDone(s) && m.closed ? w('closedOn', { d: day(m.closed) }) : w(`st_${s.status}`), versionOf(s) && w('version', { v: versionOf(s) }), s.deadline && !isDone(s) && w('due', { d: day(s.deadline) })];
  const html = `<h1>${esc(s.name)}</h1><p class="under">${esc(comma(facts))}</p>${phaseLine(s)}${isOpen(s) ? nowBox(s) : ''}${m.outcome ? `<div class="lead">${text(m.outcome)}</div>` : ''}${m.goal ? `<div class="${m.outcome ? 'goal' : 'lead'}">${m.outcome ? `<h2>${esc(L('goal'))}</h2>` : ''}${text(m.goal)}</div>` : ''}${parts.map((p) => p.html).join('')}`;
  return { title: s.name, html, side: parts };
}

function stages([id]) {
  const here = by(STAGES, id) || (id ? null : STAGES.find(isOpen) || STAGES.find((s) => s.status === 'todo') || STAGES[STAGES.length - 1]);
  if (!STAGES.length) return { title: L('stages'), html: `<h1>${esc(L('stages'))}</h1>${empty('noPlan')}` };
  if (!here) return { ...lostPage(), index: stagesIndex(null), back: url('stages') };
  return { ...stagePage(here), index: stagesIndex(here), indexTitle: L('stages'), isIndex: !id, back: url('stages') };
}

// ---------------------------------------------------------------- decisions

const MOST_LISTED = 40; // past these many, the subjects first: a page of all of them tires and helps nobody
/** Decisions that say no subject, or one that is not there: an old project keeps them in one file. */
const looseOnes = () => DECISIONS.filter((d) => !placeOf(d));
const FILTERS = { important: (d) => d.important, hard: (d) => d.hard, changed: changedOf };

function decisionsIndex(type, id) {
  const group = (kind) => {
    const all = DECISIONS.filter((d) => d.type === kind);
    const places = PLACES[kind].filter((p) => all.some((d) => d.about === p.id)).sort((a, b) => about(kind, b.id).length - about(kind, a.id).length);
    return `<section><h3><a href="${url('decisions', kind)}"${type === kind && !id ? ' aria-current="page"' : ''}>${esc(w(`kind_${kind}`))}<b>${all.length}</b></a></h3><ul>${places.map((p) => indexRow(url('decisions', kind, p.id), `<span>${esc(nameOf(p))}</span>`, type === kind && id === p.id, about(kind, p.id).length)).join('')}</ul></section>`;
  };
  const extra = [looseOnes().length && indexRow(url('decisions', 'none'), `<span>${esc(w('noKind'))}</span>`, type === 'none', looseOnes().length), DATA.history.length && indexRow(url('history'), `<span>${esc(w('history'))}</span>`, type === 'history', DATA.history.length)].filter(Boolean);
  return `<ul>${indexRow(url('decisions', 'all'), `<span>${esc(w('allOfThem'))}</span>`, !type || type === 'all', DECISIONS.length)}</ul>${Object.keys(PLACES).filter((k) => DECISIONS.some((d) => d.type === k)).map(group).join('')}${extra.length ? `<section><ul>${extra.join('')}</ul></section>` : ''}`;
}

// `all` in the address is the page of everything: on a narrow window the address without it is the list

/** The filters live in the address (`?hard`): one at a time, a second click takes it off. */
function filterBar(list, on, here) {
  const one = (k) => { const n = list.filter(FILTERS[k]).length; return n ? `<a href="${on === k ? here : `${here}?${k}`}"${on === k ? ' aria-current="true"' : ''}>${esc(w(`only_${k}`))}<b>${n}</b></a>` : ''; };
  return `<div class="filters">${Object.keys(FILTERS).map(one).join('')}</div>`;
}

function decisions([type, id], asked) {
  const on = FILTERS[asked] ? asked : '';
  const kinds = PLACES[type] ? [type] : Object.keys(PLACES);
  const inside = type === 'none' ? looseOnes() : DECISIONS.filter((d) => (!PLACES[type] || d.type === type) && (!id || d.about === id));
  const shown = on ? inside.filter(FILTERS[on]) : inside;
  const place = id && by(PLACES[type] || [], id);
  const when = (d) => day(d.date, { day: 'numeric', month: 'short' });
  const loose = shown.filter((d) => !placeOf(d));
  const groups = kinds.map((kind) => {
    const of = PLACES[kind].filter((p) => shown.some((d) => d.type === kind && d.about === p.id));
    if (!of.length) return '';
    const rowsOf = () => `<ul class="made">${of.map((p) => `<li><a href="${url('decisions', kind, p.id)}"><b>${esc(nameOf(p))}</b><span>${inline(p.words)}</span><em>${esc(many(shown.filter((d) => d.type === kind && d.about === p.id).length, 'nDecisions'))}</em></a></li>`).join('')}</ul>`;
    const listed = () => of.map((p) => `${id ? '' : `<h3>${placeLink(kind, p.id)}</h3>`}${decisionList(shown.filter((d) => d.type === kind && d.about === p.id), when)}`).join('');
    return `${kinds.length > 1 ? `<h2 class="kind">${esc(w(`kind_${kind}`))}<small>${esc(w(`kindWords_${kind}`))}</small></h2>` : ''}${!id && !on && shown.length > MOST_LISTED ? rowsOf() : listed()}`;
  }).join('');
  const words = place ? place.words : PLACES[type] ? w(`kindWords_${type}`) : w('decisionsIntro');
  const madeBy = place && type === 'behaviour' ? rows([[w('madeBy'), listOf((place.elements || []).map((e) => placeLink('architecture', e)))]]) : '';
  const head = `<h1>${esc(place ? nameOf(place) : PLACES[type] ? w(`kind_${type}`) : type === 'none' ? w('noKind') : L('decisions'))}</h1>${words ? `<div class="lead">${text(words)}</div>` : ''}${madeBy}`;
  const html = `${place && type === 'behaviour' ? editable('area', id, pencil() + head) : head}${type === 'none' ? '' : adder(type, place && id)}${filterBar(inside, on, url('decisions', type, id))}
    ${shown.length ? groups : empty('noDecisions')}${loose.length ? `${type === 'none' ? '' : `<h2>${esc(w('noKind'))}</h2>`}${decisionList(loose, when)}` : ''}${place && place.notes ? `<h2>${esc(L('notes'))}</h2>${notesHtml(place.notes)}` : ''}`;
  return { title: place ? nameOf(place) : L('decisions'), html, index: decisionsIndex(type, id), indexTitle: L('decisions'), isIndex: !type, back: url('decisions') };
}

/** One decision, on its own: where a link from anywhere leads. */
function decision([id]) {
  const d = by(DECISIONS, id);
  if (!d) return { ...lostPage(), index: decisionsIndex(), back: url('decisions') };
  const near = placeOf(d) ? about(d.type, d.about).filter((x) => x !== d) : [];
  const own = `${pencil(d)}<h1>${esc(d.title || d.question)}</h1>${tagsOf(d) ? `<p class="tags">${tagsOf(d)}</p>` : ''}<div class="lead strong">${text(d.short || '')}</div>${decisionBody(d)}`;
  const html = `${editable('decision', d.id, own)}${near.length ? `<div class="folds others">${fold(`o:${d.id}`, `<span class="say"><b>${esc(w('sameSubject', { p: nameOf(placeOf(d)) }))}</b></span><em>${near.length}</em>`, decisionList(near, (x) => day(x.date, { day: 'numeric', month: 'short' })))}</div>` : ''}`;
  return { title: d.title || d.id, html, index: decisionsIndex(d.type, d.about), indexTitle: L('decisions'), back: placeOf(d) ? url('decisions', d.type, d.about) : url('decisions', 'none') };
}

/** A field at the start of a line of the register, with its value when it is a yes or a no. */
const FIELD_LINE = /^(title|short|choice|more|question|why|rejected|change_cost|facts|important|hard|type|about|name|words|elements|kind|group|state|made_with|to_choose|where|tests|unknowns|ask|messages|size|size_why|difficulty|pace|answers):(?: (true|false)$)?/gm;
/** The register: every time a choice was added, changed or taken away, newest first. */
function history() {
  // of words written again each field is told with its name, one under the other
  const isWords = (e) => ['reworded', 'edited'].includes(e.what) || (e.what === 'restored' && e.before);
  const words = (e, said) => (isWords(e) ? text(said.replace(FIELD_LINE, (_, f, is) => `\n**${fieldName(f, e.kind)}:**${is ? ` ${L(is === 'true' ? 'yes' : 'no')}` : ''}`)) : `<p>${inline(said)}</p>`);
  const nameIn = (e) => { const type = { area: 'behaviour', element: 'architecture', contract: 'contract' }[e.kind]; return e.kind === 'context' ? link(url('context'), esc(L('context'))) : type ? placeLink(type, e.id) : decisionLink(e.id); };
  const one = (e) => `<li>${putBack(e)}<small>${esc(L(e.what))}</small><b>${nameIn(e)}</b>${e.before ? `<del>${words(e, e.before)}</del>` : ''}${e.choice ? words(e, e.choice) : ''}${e.why ? `<p class="under">${inline(e.why)}</p>` : ''}</li>`;
  const gone = D.decisions.dismissed || [];
  const dayOf = (e) => String(e.at).slice(0, 10);
  const entries = [...DATA.history].reverse();
  const days = [...new Set(entries.map(dayOf))].map((date) => ({ date, own: entries.filter((e) => dayOf(e) === date) }));
  const html = `<h1>${esc(w('history'))}</h1><p class="lead">${esc(w('historyIntro'))}</p><div class="folds">${days.map(({ date, own }, i) => fold(`h:${date}`, `<span class="say"><b>${esc(day(date))}</b></span><em>${esc(many(own.length, 'nEntries'))}</em>`, `<ol class="log">${own.map(one).join('')}</ol>`, { open: !i })).join('')}</div>${gone.length ? `<h2>${esc(w('dismissed'))}</h2><ul class="plain gap">${gone.map((x) => `<li><strong>${esc(x.title || x.id)}</strong>${x.reason ? `<br>${inline(x.reason)}` : ''}<br><small>${esc(day(x.date))}</small></li>`).join('')}</ul>` : ''}`;
  return { title: w('history'), html, index: decisionsIndex('history'), indexTitle: L('decisions'), back: url('decisions') };
}

// ---------------------------------------------------------------- architecture

const talksOf = (id) => CONTRACTS.filter((c) => c.from === id || c.to === id);
const contractLine = (c, id) => `<li>${link(url('contracts', c.id), esc(c.title))}<small>${esc(c.from === id ? w('sendsTo', { e: nameOf(by(ELEMENTS, c.to)) }) : w('getsFrom', { e: nameOf(by(ELEMENTS, c.from)) }))}</small></li>`;
const areasOf = (id) => AREAS.filter((a) => (a.elements || []).includes(id));

const elementFacts = (e) => rows([
  [L('made_with'), e.to_choose ? `<span class="miss">${esc(L('to_choose'))}</span>` : e.made_with && inline(e.made_with)], [L('kind'), e.kind && esc(low(L(e.kind)))], [L('state'), e.state && esc(low(L(e.state)))],
  [L('where'), (e.where || []).map((p) => `<code>${esc(p)}</code>`).join(' ')], [L('tests'), e.tests && `<code>${esc(e.tests)}</code>`],
  [w('makes'), listOf(areasOf(e.id).map((a) => placeLink('behaviour', a.id)))], [L('unknowns'), bullets(e.unknowns)], [L('ask'), e.ask && esc(e.ask)], [L('links'), linksOf(e.links)], [L('notes'), notesHtml(e.notes)],
]);

function architectureIndex(id) {
  return `<ul>${indexRow(url('architecture', 'all'), `<span>${esc(w('allElements'))}</span>`, !id, ELEMENTS.length)}</ul>${GROUPS.map((g) => indexGroup(g.name, ELEMENTS.filter((e) => e.group === g.id).map((e) => indexRow(url('architecture', e.id), `<span>${esc(e.name)}</span>`, id === e.id)))).join('')}`;
}

function elementPage(e) {
  const talks = talksOf(e.id);
  const own = about('architecture', e.id);
  const html = `${editable('element', e.id, `${pencil()}<h1>${esc(e.name)}</h1><div class="lead">${text(e.words)}</div>${elementFacts(e)}`)}${talks.length ? `<h2>${esc(w('talksWith'))}</h2><ul class="lines">${talks.map((c) => contractLine(c, e.id)).join('')}</ul>` : ''}${own.length ? `<h2>${esc(L('decisions'))}</h2>${decisionList(own, (d) => day(d.date, { day: 'numeric', month: 'short' }))}` : ''}${adder('architecture', e.id)}`;
  return { title: e.name, html };
}

function architecture([id]) {
  const e = by(ELEMENTS, id);
  if (id && id !== 'all' && !e) return { ...lostPage(), index: architectureIndex(), back: url('architecture') };
  if (e) return { ...elementPage(e), index: architectureIndex(id), indexTitle: L('architecture'), back: url('architecture') };
  const A = D.architecture;
  const count = (x) => comma([many(about('architecture', x.id).length, 'nDecisions'), many(talksOf(x.id).length, 'nContracts')].filter((s) => !s.startsWith('0')));
  const line = (x) => `<li><a href="${url('architecture', x.id)}"><b>${esc(x.name)}</b>${x.to_choose ? `<span class="miss">${esc(L('to_choose'))}</span>` : ''}<span>${inline(x.words)}</span><em>${esc(count(x))}</em></a></li>`;
  const base = A.baseline ? comma([A.baseline.branch, A.baseline.commit, day(A.baseline.date)]) : '';
  const html = `<h1>${esc(L('architecture'))}</h1>${A.goal ? `<div class="lead">${text(A.goal)}</div>` : ''}${ELEMENTS.length ? '' : empty('noElements')}
    ${GROUPS.map((g) => { const of = ELEMENTS.filter((x) => x.group === g.id); return of.length ? `<h2>${esc(g.name)}${g.words ? `<small>${esc(g.words)}</small>` : ''}</h2><ul class="made">${of.map(line).join('')}</ul>` : ''; }).join('')}
    ${(A.defaults || []).length ? `<h2>${esc(L('defaults'))}</h2>${bullets(A.defaults)}` : ''}${rows([[L('baseline'), base && esc(base)]])}${A.notes ? `<h2>${esc(L('notes'))}</h2>${notesHtml(A.notes)}` : ''}`;
  return { title: L('architecture'), html, index: ELEMENTS.length ? architectureIndex() : '', indexTitle: L('architecture'), isIndex: !id, back: url('architecture') };
}

// ---------------------------------------------------------------- context and documents

function context() {
  const c = D.context;
  if (!c) return { title: L('context'), html: `<h1>${esc(L('context'))}</h1>${empty('noContext')}` };
  const word = (id) => (Object.hasOwn(DATA.words, `q_${id}`) ? w(`q_${id}`) : L(id));
  const answers = (c.answers || []).map((a) => [a.title || word(a.id), a.source === 'open' ? `<span class="miss">${esc(L('open'))}</span>${a.text ? ` ${inline(a.text)}` : ''}` : a.source === 'not_needed' ? `<span class="under">${esc(L('not_needed'))}: ${inline(a.text)}</span>` : `${text(upper(a.text))}${a.source === 'user' ? `<small>${esc(w('saidByUser'))}</small>` : ''}`]);
  const own = `${pencil()}<h1>${esc(L('context'))}</h1><p class="under">${c.confirmed ? esc(w('confirmedOn', { d: day(c.confirmed) })) : `<span class="miss">${esc(w('draft'))}</span>`}</p>${rows([[L('size'), c.size && `<b>${esc(L(c.size))}</b>${c.size_why ? `: ${inline(c.size_why)}` : ''}`], [L('difficulty'), c.difficulty && inline(upper(c.difficulty))], [L('pace'), c.pace && inline(upper(c.pace))]])}<h2>${esc(L('answers'))}</h2>${rows(answers)}`;
  const html = `${editable('context', undefined, own)}${c.notes ? `<h2>${esc(L('notes'))}</h2>${notesHtml(c.notes)}` : ''}`;
  return { title: L('context'), html };
}

const DOCS = Object.entries(D.documents).map(([id, d]) => ({ id, ...d }));
function documents([id]) {
  const d = by(DOCS, id) || (id ? null : DOCS[0]);
  const index = `<ul>${DOCS.map((x) => indexRow(url('documents', x.id), `<span>${esc(x.title)}${x.date ? `<small>${esc(day(x.date))}</small>` : ''}</span>`, d === x)).join('')}</ul>`;
  if (!DOCS.length) return { title: L('documents'), html: `<h1>${esc(L('documents'))}</h1>${empty('noDocuments')}` };
  if (!d) return { ...lostPage(), index, back: url('documents') };
  const parts = (d.sections || []).map((s, i) => ({ id: `s${i}`, title: s.title, html: `<section id="s${i}">${s.title ? `<h2>${inline(s.title)}</h2>` : ''}${text(s.text)}</section>` }));
  const html = `<h1>${esc(d.title)}</h1><p class="under">${[esc(day(d.date)), d.stage && stageLink(d.stage)].filter(Boolean).join(' · ')}</p>${d.words ? `<div class="lead">${text(d.words)}</div>` : ''}${parts.map((p) => p.html).join('')}`;
  return { title: d.title, html, side: parts.filter((p) => p.title).map((p) => ({ ...p, title: MD.plain(p.title) })), index, indexTitle: L('documents'), isIndex: !id, back: url('documents') };
}

// ---------------------------------------------------------------- the folder of the data

const { tree: TREE, known: KNOWN } = DATA.files;
const FITS = KNOWN.map((k) => new RegExp(`^${k.path.split('*').map((s) => s.replace(/[.]/g, '\\.')).join('[^/]+')}$`));
/** What a file or a folder is; one Blueprint does not know has no words. */
const knownOf = (rel) => KNOWN[FITS.findIndex((r) => r.test(rel))];
const UNKNOWN = D.converted ? 'oldFile' : 'notOurs';
const isFolder = (rel) => !rel || rel.endsWith('/');
const lastName = (rel) => /[^/]*\/?$/.exec(rel)[0];
const upFrom = (rel) => rel.slice(0, rel.length - /[^/]*\/?$/.exec(rel)[0].length);
/** What a folder holds, its folders first. */
function insideOf(rel) {
  const names = new Set(TREE.filter((f) => f.startsWith(rel) && f !== rel).map((f) => /^[^/]+\/?/.exec(f.slice(rel.length))[0]));
  return [...names].sort((a, b) => Number(isFolder(b)) - Number(isFolder(a)) || (a < b ? -1 : 1)).map((name) => rel + name);
}
const stageAt = (rel) => Object.keys(D.folders || {}).find((id) => rel.startsWith(`stages/${D.folders[id]}/`));
const pageName = (key) => (PLACES[key] ? w(`kind_${key}`) : { plan: w('planTitle'), tests: w('testsTitle'), review: upper(w('ph_review')), history: w('history') }[key] || L(key));
const fileUrl = (rel) => url('files', rel);

/** The tree, open along the way to the piece shown; a click on the open one shuts it. */
function filesTree(here) {
  const branch = (rel) => insideOf(rel).map((x) => {
    const isOpened = isFolder(x) && here.startsWith(x);
    return `<li><a href="${fileUrl(x === here && isFolder(x) ? upFrom(x) : x)}"${x === here ? ' aria-current="page"' : ''}${isFolder(x) ? ` aria-expanded="${isOpened}"` : ''}>${isFolder(x) ? ICON.chev : ''}<span>${esc(lastName(x))}</span></a>${isOpened && insideOf(x).length ? `<ul>${branch(x)}</ul>` : ''}</li>`;
  }).join('');
  return `<ul class="tree"><li><a href="${url('files')}"${here ? '' : ' aria-current="page"'}><span>blueprint/</span></a></li>${branch('')}</ul>`;
}

/** The files of this project's folder: what each one is, who writes it, when it appears. */
function files([at = '']) {
  // a narrow window goes up one folder at a time: its lists say what each piece is, the tree does not
  const up = upFrom(at);
  const shell = { index: filesTree(at), indexTitle: w('files'), back: at && (up ? fileUrl(up) : url('files')), backTitle: lastName(up) || 'blueprint/' };
  const inside = isFolder(at) ? insideOf(at) : [];
  const known = knownOf(at) || {};
  if (at && !inside.length && !TREE.includes(at)) return { ...lostPage(), ...shell, index: filesTree('') };
  const id = stageAt(at);
  const to = known.page && (id || !known.page.includes('{stage}')) && !(id && !by(STAGES, id)) ? url(...known.page.replace('{stage}', id).split('/')) : '';
  const line = (x) => `<li><a href="${fileUrl(x)}"><b>${esc(lastName(x))}</b><span>${esc((knownOf(x) || {}).what || w(UNKNOWN))}</span></a></li>`;
  const html = `<h1 class="path">${esc(at ? lastName(at) : 'blueprint/')}</h1><p class="under path">${esc(at ? `blueprint/${at}` : '')}</p><div class="lead">${text(at ? known.what || w(UNKNOWN) : w(D.converted ? 'filesIntroOld' : 'filesIntro'))}</div>
    ${rows([[w('fileWho'), known.who && esc(known.who)], [w('fileWhen'), known.when && esc(known.when)], ['git', known.local && esc(w('fileLocal'))], [L('stage'), id && stageLink(id)], [w('fileRead'), to && link(to, esc(pageName(known.page.split('/').pop())))]])}
    ${inside.length ? `<h2>${esc(w('fileInside'))}</h2><ul class="made files">${inside.map(line).join('')}</ul>` : ''}`;
  return { title: at ? lastName(at) : w('files'), html, ...shell };
}

const lostPage = () => ({ title: w('lost'), html: `<h1>${esc(w('lost'))}</h1><p class="lead">${esc(w('lostWords'))}</p>` });

/** With contracts the map takes this page over (drawContracts). */
const contracts = () => ({ title: L('contracts'), html: `<h1>${esc(L('contracts'))}</h1>${empty('noContracts')}` });

const VIEWS = { '': overview, stages, decisions, decision, history, architecture, contracts, paths: contracts, context, documents, files };
/** The entries of the bar at the top, and the pages that light each one. */
const MENU = [['', 'overview'], ['stages', 'stages'], ['decisions', 'decisions'], ['architecture', 'architecture'], ['contracts', 'contracts'], ['context', 'context'], ['documents', 'documents'], ['files', 'files']];
const UNDER = { decision: 'decisions', history: 'decisions', paths: 'contracts' };
