/*
 * What the person writes by hand where they read it. It is in the page only when this computer serves it
 * (reader/serve.js); the page opened as a file has none of this. What is done is in store/hand.js.
 *
 * The pencil of a decision, an area, an element, a contract or the context turns it into its form, with
 * the same labels in the same order; «Add a decision» opens an empty one. Saving sends only the fields
 * that say something else, and what they said when the form was opened: the words take the place of the
 * old ones. If somebody rewrote one meanwhile nothing is saved, the form says what is there now, and
 * saving again keeps the person's. Above «Save», what rests on the thing (store/impact.js).
 * While a form is open the page does not reload by itself, and what is being written is kept in the tab
 * until it is saved or thrown away.
 * Two things are asked in a small box of their own, and not in a form: a decision that no longer holds,
 * and a line of the register put back when what it says was rewritten again after it.
 */
const ownOf = (el) => { const [kind, ...id] = el.closest('[data-own]').dataset.own.split('/'); return { kind, id: id.join('/') }; };

/** What is open now, one at a time: { kind, id, key, host, old: what it stands in place of, was }. */
let form = null;
/** The small box that asks, or nothing. */
let asked = null;
const isOpen = () => Boolean(form && form.host.isConnected);
isHeld = () => isOpen() || Boolean(asked && asked.isConnected);

// ---------------------------------------------------------------- the fields, one way of writing for each

const clean = (o) => Object.fromEntries(Object.entries(o).filter(([, v]) => !(v === '' || v === undefined || v === null || (Array.isArray(v) && !v.length))));
const area = (attrs, value = '', label = '', place = '') => `<textarea rows="1" ${attrs} aria-label="${esc(label)}"${place ? ` placeholder="${esc(place)}"` : ''}>${esc(value)}</textarea>`;
const outButton = (word) => `<button type="button" class="close" data-row-out aria-label="${esc(w(word))}" title="${esc(w(word))}">${ICON.x}</button>`;
const addButton = (what, word) => `<button type="button" class="edit-add" data-row-add="${what}">${ICON.plus}${esc(w(word))}</button>`;
const partsIn = (row) => clean(Object.fromEntries($$('[data-part]', row).filter((t) => t.closest('[data-row]') === row).map((t) => [t.dataset.part, t.value.trim()])));
const rowsIn = (box, what) => $$(`[data-row="${what}"]`, box);

/** An example is any value: what was no text stays what it was, until other words are written. */
const shownExample = (v) => (v === undefined || v === null ? '' : typeof v === 'string' ? v : JSON.stringify(v));
function exampleOf(t) {
  const raw = t.dataset.raw ? JSON.parse(t.dataset.raw) : undefined;
  const value = t.value.trim();
  if (value === shownExample(raw).trim()) return raw;
  if (!/^(?:-?\d+(?:\.\d+)?|true|false)$/.test(value) && typeof raw !== 'object') return value;
  try { return JSON.parse(value); } catch { return value; }
}

const ROW = {
  rejected: (r = {}) => `<li data-row="rejected" class="edit-two">${area('data-part="what"', r.what, w('leftWhat'), w('leftWhat'))}${area('data-part="why"', r.why, w('leftWhy'), w('leftWhy'))}${outButton('leftRemove')}</li>`,
  field: (f = {}) => `<li data-row="field" class="edit-two">${area('data-part="name"', f.name, w('fieldName'), w('fieldName'))}${area(`data-example${f.example === undefined ? '' : ` data-raw="${esc(JSON.stringify(f.example))}"`}`, shownExample(f.example), w('fieldExample'), w('fieldExample'))}${outButton('fieldRemove')}${area('data-part="words"', f.words, w('fieldWords'), w('fieldWords'))}</li>`,
  message: (m = {}) => `<li data-row="message" class="edit-message"><div class="edit-two one">${area('data-part="name"', m.name, w('messageName'), w('messageName'))}${outButton('messageRemove')}</div>
    ${['when', 'channel', 'format', 'if_lost', 'shape'].map((k) => `<label class="edit-part"><span>${esc(L(k))}</span>${area(`data-part="${k}"`, m[k], L(k))}</label>`).join('')}
    <div class="edit-part"><span>${esc(L('fields'))}</span><div><ul class="edit-rows">${(m.fields || []).map(ROW.field).join('')}</ul>${addButton('field', 'fieldAdd')}</div></div></li>`,
  answer: (a) => `<li data-row="answer" data-was="${esc(JSON.stringify(a))}"><label class="edit-part"><span>${esc(a.title || (Object.hasOwn(DATA.words, `q_${a.id}`) ? w(`q_${a.id}`) : L(a.id)))}</span>${area('data-part="text"', a.text, a.title || a.id)}</label></li>`,
};

const rowsBox = (what, list, word) => `<ul class="edit-rows">${list.map(ROW[what]).join('')}</ul>${word ? addButton(what, word) : ''}`;
const trimmed = (v) => String(v || '').trim();
/**
 * For each way of writing: `of` the value as the form holds it, `html` its fields, `read` the value back,
 * `wrong` what stops it. A value read with nothing changed is the same as `of` gave.
 */
const WAYS = {
  text: {
    of: trimmed,
    html: (v, { name, kind, spec }, id) => `<textarea id="${id}" data-field="${name}" rows="${['choice', 'more', 'why', 'pace', 'difficulty'].includes(name) ? 2 : 1}"${spec.need ? ' aria-required="true"' : ''} aria-describedby="${hintOf(kind, name) ? `${id}-hint ` : ''}${id}-wrong">${esc(v)}</textarea>`,
    read: (box, { spec }) => { const v = $('textarea', box).value; return spec.type === 'line' ? v.replace(/\s+/g, ' ').trim() : v.trim(); },
  },
  lines: {
    of: (v) => (v || []).map(trimmed).filter(Boolean),
    html: (v, field, id) => WAYS.text.html(v.join('\n'), field, id),
    read: (box) => $('textarea', box).value.split('\n').map((l) => l.replace(/^\s*[-*]\s+/, '').trim()).filter(Boolean),
  },
  choose: {
    of: (v) => v || '',
    html: (v, { name, spec }, id) => {
      const options = spec.values ? spec.values.map((x) => [x, L(x)]) : GROUPS.filter((g) => g.id !== '?').map((g) => [g.id, g.name]);
      const isThere = options.some(([x]) => x === v);
      return `<select id="${id}" data-field="${name}">${spec.need && isThere ? '' : `<option value="${esc(v && !isThere ? v : '')}">${esc(v && !isThere ? v : w('notSaid'))}</option>`}${options.map(([x, word]) => `<option value="${esc(x)}"${x === v ? ' selected' : ''}>${esc(word)}</option>`).join('')}</select>`;
    },
    read: (box) => $('select', box).value,
  },
  ticks: {
    of: (v) => ELEMENTS.map((e) => e.id).filter((id) => (v || []).includes(id)),
    html: (v) => `<div class="edit-flags">${ELEMENTS.length ? ELEMENTS.map((e) => `<label class="edit-flag"><input type="checkbox" value="${esc(e.id)}"${v.includes(e.id) ? ' checked' : ''}>${esc(e.name)}</label>`).join('') : esc(w('noElements'))}</div>`,
    read: (box) => $$('input:checked', box).map((i) => i.value),
  },
  rejected: {
    of: (v) => (v || []).map((r) => clean({ what: trimmed(r.what), why: trimmed(r.why) })),
    html: (v) => rowsBox('rejected', v, 'leftAdd'),
    read: (box) => rowsIn(box, 'rejected').map(partsIn).filter((r) => r.what || r.why),
    wrong: (v) => (v.some((r) => !r.what) ? w('wrongLeft') : ''),
  },
  messages: {
    of: (v) => (v || []).map((m) => clean({ name: trimmed(m.name), when: trimmed(m.when), channel: trimmed(m.channel), format: trimmed(m.format), if_lost: trimmed(m.if_lost), shape: trimmed(m.shape), fields: (m.fields || []).map((f) => clean({ name: trimmed(f.name), words: trimmed(f.words), example: f.example })) })),
    html: (v) => rowsBox('message', v, 'messageAdd'),
    read: (box) => rowsIn(box, 'message').map((row) => clean({ ...partsIn(row), fields: rowsIn(row, 'field').map((f) => clean({ ...partsIn(f), example: exampleOf($('[data-example]', f)) })).filter((f) => Object.keys(f).length) })).filter((m) => Object.keys(m).length),
    wrong: (v) => (v.some((m) => !m.name || (m.fields || []).some((f) => !f.name)) ? w('wrongName') : new Set(v.map((m) => m.name)).size < v.length ? w('wrongTwice') : ''),
  },
  answers: {
    of: (v) => (v || []).map((a) => ({ ...a, text: trimmed(a.text) })),
    html: (v) => rowsBox('answer', v),
    // an answer the person writes is theirs, whoever had given it
    read: (box) => rowsIn(box, 'answer').map((row) => { const was = JSON.parse(row.dataset.was); const said = $('textarea', row).value.trim(); return said === was.text ? was : { ...was, text: said, source: 'user' }; }),
    wrong: (v, was) => (v.some((a, i) => !a.text && was[i] && was[i].text) ? w('wrongAnswer') : ''),
  },
  flag: { of: Boolean, read: (box) => $('input', box).checked },
};
const wayOf = (name, spec) => (WAYS[name] ? name : spec.type === 'bool' ? 'flag' : spec.type === 'enum' || spec.type === 'ref' ? 'choose' : spec.type === 'list' ? (spec.of === 'ref' ? 'ticks' : 'lines') : 'text');
const hintOf = (kind, name) => { const key = { decision: `hint_${name}`, new: `hint_${name}` }[kind]; return key && Object.hasOwn(DATA.words, key) ? w(key) : ['where', 'unknowns'].includes(name) ? w('hintLines') : ''; };
const fieldsOf = (kind) => Object.entries(DATA.edit[kind]).map(([name, spec]) => ({ kind, name, spec, way: WAYS[wayOf(name, spec)] }));
const held = (kind, item) => Object.fromEntries(fieldsOf(kind).map(({ name, way }) => [name, way.of(item[name])]));

// ---------------------------------------------------------------- drawing the form

const kindOfWords = (kind) => (kind === 'new' ? 'decision' : kind);
const isFlag = (f) => f.spec.type === 'bool';
function fieldBox(field, value) {
  const { name, spec, way, kind } = field;
  const id = `edit-${name}`;
  const label = esc(fieldName(name, kindOfWords(kind)));
  const isOne = ['text', 'lines', 'choose'].some((k) => WAYS[k] === way);
  const hint = hintOf(kind, name);
  return `<div class="edit-field"${isOne ? '' : ` role="group" aria-label="${label}"`}>${isOne ? `<label for="${id}">${label}</label>` : `<span>${label}</span>`}<div data-box="${name}">
    ${way.html(value, field, id)}
    <p class="edit-foot">${hint ? `<span id="${id}-hint">${esc(hint)}</span>` : ''}${spec.max ? `<output data-count="${name}"></output>` : ''}</p>
    <p class="edit-wrong" id="${id}-wrong" data-wrong="${name}" hidden></p></div></div>`;
}
const flagBox = ({ name, kind }, isOn) => `<label class="edit-flag" data-box="${name}"><input type="checkbox" data-field="${name}"${isOn ? ' checked' : ''}>${esc(fieldName(name, kindOfWords(kind)))}</label>`;

/** What a new decision is about: everything there is, by kind. */
const aboutBox = (chosen) => `<div class="edit-field"><label for="edit-about">${esc(L('about'))}</label><div><select id="edit-about" data-about>${chosen ? '' : `<option value="">${esc(w('chooseAbout'))}</option>`}${Object.entries(PLACES).filter(([, list]) => list.length).map(([type, list]) => `<optgroup label="${esc(w(`kind_${type}`))}">${list.map((x) => `<option value="${esc(`${type}/${x.id}`)}"${chosen === `${type}/${x.id}` ? ' selected' : ''}>${esc(nameOf(x))}</option>`).join('')}</optgroup>`).join('')}</select><p class="edit-wrong" data-wrong="about" hidden></p></div></div>`;

const LINK_TO = { decision: decisionLink, stage: stageLink, area: (id) => placeLink('behaviour', id), element: (id) => placeLink('architecture', id), contract: (id) => placeLink('contract', id), path: (id) => link(url('paths', id), esc(nameOf(by(PATHS, id)) || id)) };
/** «Resting on it: …»: what to look at again once the words are others. */
function impactHtml(kind, id) {
  const on = (DATA.impact || {})[`${kind}/${id}`] || [];
  if (!on.length) return '';
  const MOST = 5;
  return `<p class="edit-rests"><b>${esc(w('usedBy'))}:</b> ${on.slice(0, MOST).map((x) => `${LINK_TO[x.kind](x.id)}${x.kind === 'decision' ? '' : ` <small>${esc(w(`one_${x.kind}`))}</small>`}`).join(', ')}${on.length > MOST ? ` ${esc(w('andMore', { n: on.length - MOST }))}` : ''}</p>`;
}

/** Of a new decision, what is asked at once; the rest waits folded. */
const FIRST = ['title', 'short', 'choice', 'why'];
function formHtml(kind, id, values, isResumed) {
  const fields = fieldsOf(kind);
  const flags = fields.filter(isFlag);
  const boxes = (list) => list.map((f) => fieldBox(f, values[f.name])).join('');
  const later = fields.filter((f) => kind === 'new' && !isFlag(f) && !FIRST.includes(f.name));
  const shown = fields.filter((f) => !isFlag(f) && !later.includes(f));
  return `<form class="edit" novalidate aria-label="${esc(w(kind === 'new' ? 'addDecision' : 'editing'))}">
    ${isResumed ? `<p class="edit-note">${esc(w('editResumed'))}</p>` : ''}${kind === 'new' ? aboutBox(values.about) : ''}
    ${boxes(shown)}${later.length ? `<details class="edit-more"${later.some((f) => plainOf(values[f.name]) !== plainOf(f.way.of())) ? ' open' : ''}><summary>${ICON.chev}${esc(w('addMore'))}</summary>${boxes(later)}</details>` : ''}
    ${flags.length ? `<div class="edit-field"><span></span><div class="edit-flags">${flags.map((f) => flagBox(f, values[f.name])).join('')}</div></div>` : ''}
    <div class="edit-bar"><div class="edit-said" role="alert" hidden></div>${impactHtml(kind, id)}<button type="submit" class="edit-save">${esc(w('editSave'))}</button><button type="button" class="edit-cancel" data-edit-cancel>${esc(w('editCancel'))}</button><small>${esc(w(kind === 'new' ? 'addHow' : 'editHow'))}</small></div>
  </form>`;
}

const inForm = (selector) => $(selector, form.host);
const boxAt = (name) => inForm(`[data-box="${name}"]`);

/** As tall as what it holds. */
function fit(t) { t.style.height = 'auto'; t.style.height = `${t.scrollHeight + 2}px`; }

const valuesNow = () => ({ ...(form.kind === 'new' && { about: inForm('[data-about]').value }), ...Object.fromEntries(fieldsOf(form.kind).map((f) => [f.name, f.way.read(boxAt(f.name), f)])) });
/** The same value whatever the order its parts were written in. */
const plainOf = (v) => JSON.stringify(v, (_, x) => (x && typeof x === 'object' && !Array.isArray(x) ? Object.fromEntries(Object.entries(x).sort(([a], [b]) => (a < b ? -1 : 1))) : x));
const changedNow = (values) => fieldsOf(form.kind).map((f) => f.name).filter((f) => plainOf(values[f]) !== plainOf(form.was[f]));

function count() {
  $$('[data-count]', form.host).forEach((o) => {
    const { max } = DATA.edit[form.kind][o.dataset.count];
    const n = $('textarea', boxAt(o.dataset.count)).value.trim().length;
    o.textContent = `${n} / ${max}`;
    o.classList.toggle('over', n > max);
  });
}

// ---------------------------------------------------------------- opening and shutting it

function openForm(button) {
  const { kind, id } = ownOf(button);
  const host = button.closest('[data-own]');
  shutAsk();
  if (isOpen()) shutForm();
  const key = `draft:${kind}/${id}`;
  const draft = store.get(key);
  const was = held(kind, kind === 'new' ? {} : itemOf(kind, id));
  form = { kind, id, key, host, old: [...host.childNodes], was: draft ? draft.was : was };
  // a new one begun elsewhere goes where the person is now
  const values = { ...(draft ? draft.values : form.was), ...(kind === 'new' && { about: button.dataset.add || (draft && draft.values.about) || '' }) };
  host.innerHTML = formHtml(kind, id, values, Boolean(draft));
  $$('textarea', host).forEach(fit);
  count();
  $(values.about ? 'textarea' : 'textarea,select', host).focus({ preventScroll: true });
  (kind === 'new' ? host : host.closest('.fold, .doc, .sheet')).scrollIntoView({ block: 'nearest' });
}

/** What was there comes back; the draft stays unless the person threw it away. */
function shutForm(isThrown = false) {
  const { key, host, old } = form;
  if (isThrown) store.set(key, null);
  form = null;
  host.replaceChildren(...old);
  const button = $('[data-edit],[data-add]', host);
  if (button) button.focus({ preventScroll: true });
}

// ---------------------------------------------------------------- sending

const send = (input) => fetch('edit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(input) }).then((r) => (r.ok ? r.json() : null)).catch(() => null);
/** Written: the page is drawn again from the data, and says so. */
function done(word, to = location.hash) {
  store.set('said', w(word));
  if (to !== location.hash) window.history.pushState(null, '', to); // the page drawn again is the one of the new thing
  reloadHere();
}
const whyNot = (answer) => (answer ? `<strong>${esc(w('editRefused'))}</strong><p>${esc(answer.text)}</p>` : `<strong>${esc(w('editLost'))}</strong><p>${esc(w('editLostHow'))}</p>`);

function wrongIn(values, names) {
  const wrong = {};
  for (const { name, spec, way } of fieldsOf(form.kind).filter((f) => names.includes(f.name))) {
    const v = values[name];
    if (spec.need && v === '') wrong[name] = w('wrongEmpty');
    else if (spec.max && v.length > spec.max) wrong[name] = w('wrongLong', { n: v.length - spec.max });
    else if (way.wrong && way.wrong(v, form.was[name])) wrong[name] = way.wrong(v, form.was[name]);
  }
  if (form.kind === 'new' && !values.about) wrong.about = w('chooseAbout');
  return wrong;
}

function showWrong(wrong) {
  const own = (p) => $('textarea[id],select', p.parentNode);
  const shown = $$('[data-wrong]', form.host).filter((p) => { const said = wrong[p.dataset.wrong]; p.hidden = !said; p.textContent = said || ''; if (own(p)) own(p).toggleAttribute('aria-invalid', Boolean(said)); return said; });
  if (!shown.length) return;
  const box = shown[0].parentNode;
  const fold = box.closest('details');
  if (fold) fold.open = true;
  (own(shown[0]) || $$('[data-part="what"],[data-part="name"],[data-part="text"]', box).find((t) => !t.value.trim()) || $('textarea', box) || box).focus();
}

function say(html) {
  const box = inForm('.edit-said');
  box.hidden = !html;
  box.innerHTML = html;
}

/** A value as it is read on the page, in a few words. */
function shownValue(v) {
  if (typeof v === 'boolean') return esc(L(v ? 'yes' : 'no'));
  if (Array.isArray(v) && v.length) return bullets(v.map((x) => (typeof x === 'string' ? x : comma([x.title, x.name, x.what, x.why, x.text, x.when]))));
  return v && v.length ? text(v) : `<span class="under">${esc(w('nothingThere'))}</span>`;
}

/** Somebody rewrote it meanwhile: both are in sight, and saving again keeps this one. */
function showMeanwhile(now) {
  const values = held(form.kind, now);
  const names = Object.keys(now);
  form.was = { ...form.was, ...Object.fromEntries(names.map((f) => [f, values[f]])) };
  keepDraft();
  say(`<strong>${esc(w('editMeanwhile'))}</strong>${rows(names.map((f) => [fieldName(f, form.kind), shownValue(values[f])]), 'small')}<p>${esc(w('editMeanwhileHow'))}</p>`);
  inForm('.edit-save').textContent = w('editKeepMine');
}

async function saveForm() {
  const own = form;
  const isNew = own.kind === 'new';
  const values = valuesNow();
  const names = changedNow(values);
  if (!names.length && !isNew) { shutForm(true); return; }
  const wrong = wrongIn(values, isNew ? Object.keys(DATA.edit.new) : names);
  showWrong(wrong);
  if (Object.keys(wrong).length) return;
  const button = inForm('.edit-save');
  if (button.disabled) return;
  button.disabled = true;
  say('');
  const only = (o) => Object.fromEntries(names.map((f) => [f, o[f]]));
  const [type, ...about] = (values.about || '').split('/');
  const answer = await send(isNew ? { do: 'add', type, about: about.join('/'), fields: only(values) } : { kind: own.kind, id: own.id, fields: only(values), was: only(own.was) });
  if (answer && answer.ok) {
    store.set(own.key, null);
    if (form === own) form = null;
    done(isNew ? 'addSaved' : own.kind === 'decision' ? 'editSaved' : 'editSavedOther', isNew ? url('decision', answer.id) : undefined);
    return;
  }
  if (form !== own) return; // they went elsewhere: the draft is kept
  button.disabled = false;
  if (answer && answer.now) showMeanwhile(answer.now);
  else say(whyNot(answer));
}

// ---------------------------------------------------------------- asking one thing

function shutAsk() {
  if (!asked) return;
  const host = asked.parentNode;
  asked.remove();
  asked = null;
  const button = host && $('[data-ask]', host);
  if (button) button.focus({ preventScroll: true });
}

/** A small box at the top of the thing: what would happen, a word if they want, yes or no. */
function ask(host, { html, field = '', yes, work }) {
  host.insertAdjacentHTML('afterbegin', `<form class="ask" novalidate>${html}${field}<div class="edit-said" role="alert" hidden></div><div class="ask-foot"><button type="submit" class="edit-save">${esc(w(yes))}</button><button type="button" class="edit-cancel" data-ask-no>${esc(w('editCancel'))}</button></div></form>`);
  asked = host.firstElementChild;
  asked.work = work;
  $$('textarea', asked).forEach(fit);
  $('textarea,.edit-save', asked).focus({ preventScroll: true });
  asked.scrollIntoView({ block: 'nearest' });
}

/** Sends what one press asks for; what stops it is said in the box, opened for it if there was none. */
async function press(host, input, word) {
  const own = asked;
  const answer = await send(input);
  if (answer && answer.ok) { asked = null; done(word); return; }
  if (own !== asked) return;
  if (!asked) ask(host, { html: '', yes: 'tryAgain', work: () => press(host, input, word) });
  const box = $('.edit-said', asked);
  box.hidden = false;
  box.innerHTML = answer && answer.now ? `<strong>${esc(w('putMeanwhile'))}</strong>` : whyNot(answer);
}

/** A decision that no longer holds: it stays where it is, struck out, and the reason may be left out. */
function askRetire(host, id) {
  ask(host, {
    html: `<strong>${esc(w('retireAsk'))}</strong><p>${esc(w('retireHow'))}</p>${impactHtml('decision', id)}`,
    field: `<label class="edit-part"><span>${esc(w('retireWhy'))}</span><textarea rows="1"></textarea></label>`,
    yes: 'retireYes', work: (box) => press(host, { do: 'retire', id, why: $('textarea', box).value.trim() }, 'retireDone'),
  });
}

/** A line of the register put back. When what it changed was rewritten again after it, what would go is said first. */
function askRestore(host, line) {
  const e = DATA.history[line];
  const kind = e.kind || 'decision';
  if (e.what === 'retired') { press(host, { do: 'revive', id: e.id }, 'reviveDone'); return; }
  const x = itemOf(kind, e.id);
  const names = Object.keys(e.was).filter((f) => Object.hasOwn(DATA.edit[kind], f));
  const input = { do: 'restore', line, at: e.at, was: Object.fromEntries(names.map((f) => [f, x[f] === undefined ? null : x[f]])) };
  const isLast = !DATA.history.slice(line + 1).some((later) => later.id === e.id && (later.kind || 'decision') === kind && names.some((f) => Object.hasOwn(later.was || {}, f)));
  if (isLast) { press(host, input, 'putDone'); return; }
  const [now, then] = [held(kind, x), held(kind, e.was)];
  ask(host, {
    html: `<strong>${esc(w('putAsk'))}</strong>${rows(names.filter((f) => plainOf(now[f]) !== plainOf(then[f])).map((f) => [fieldName(f, kind), `<del>${shownValue(now[f])}</del>${shownValue(then[f])}`]), 'small')}${impactHtml(kind, e.id)}`,
    yes: 'putBack', work: () => press(host, input, 'putDone'),
  });
}

function onAsk(button) {
  const { id } = ownOf(button);
  const host = button.dataset.ask === 'restore' ? button.closest('li') : button.closest('[data-own]');
  if (isOpen()) shutForm();
  shutAsk();
  if (button.dataset.ask === 'retire') askRetire(host, id);
  else if (button.dataset.ask === 'revive') press(host, { do: 'revive', id }, 'reviveDone');
  else askRestore(host, Number(id));
}

// ---------------------------------------------------------------- what the person does

function keepDraft() {
  const values = valuesNow();
  store.set(form.key, changedNow(values).length ? { values, was: form.was } : null);
}
const isIn = (e) => isOpen() && form.host.contains(e.target);

document.addEventListener('click', (e) => {
  const open = e.target.closest('[data-edit],[data-add]');
  if (open) { openForm(open); return; }
  const question = e.target.closest('[data-ask]');
  if (question) { onAsk(question); return; }
  if (e.target.closest('[data-ask-no]')) { shutAsk(); return; }
  if (!isIn(e)) return;
  if (e.target.closest('[data-edit-cancel]')) { shutForm(true); return; }
  const add = e.target.closest('[data-row-add]');
  if (add) {
    const list = add.previousElementSibling;
    list.insertAdjacentHTML('beforeend', ROW[add.dataset.rowAdd]());
    $$('textarea', list.lastElementChild).forEach(fit);
    $('textarea', list.lastElementChild).focus();
  }
  const out = e.target.closest('[data-row-out]');
  if (out) { const list = out.closest('.edit-rows'); out.closest('[data-row]').remove(); list.nextElementSibling.focus(); keepDraft(); }
});
// what was folded had no height to be measured
document.addEventListener('toggle', (e) => { if (isIn(e) && e.target.open) $$('textarea', e.target).forEach(fit); }, true);
document.addEventListener('input', (e) => {
  if (e.target.matches('.ask textarea')) fit(e.target);
  if (!isIn(e)) return;
  if (e.target.matches('textarea')) fit(e.target);
  count();
  keepDraft();
});
document.addEventListener('submit', (e) => { e.preventDefault(); if (e.target === asked) asked.work(asked); else if (isIn(e)) saveForm(); });
// before the page's own keys: Esc must not shut the sheet under a form
document.addEventListener('keydown', (e) => {
  const isAsked = asked && asked.contains(e.target);
  if (!isAsked && !isIn(e)) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (isAsked) shutAsk(); else if (!changedNow(valuesNow()).length) shutForm(true); }
  if (e.key !== 'Enter') return;
  if (e.ctrlKey || e.metaKey) { e.preventDefault(); if (isAsked) asked.work(asked); else saveForm(); return; }
  // a line has no second line
  const spec = !isAsked && e.target.matches('textarea[data-field]') && DATA.edit[form.kind][e.target.dataset.field];
  if (spec && spec.type === 'line' && !e.isComposing) e.preventDefault();
}, true);

// ---------------------------------------------------------------- after saving, the page having been drawn again

const said = store.get('said');
if (said) {
  store.set('said', null);
  document.body.insertAdjacentHTML('beforeend', '<p class="said" role="status"></p>');
  setTimeout(() => { $('.said').textContent = said; }, 50); // written after it is there: a screen reader says it
  setTimeout(() => $('.said').remove(), 4000);
}
