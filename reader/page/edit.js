/*
 * Correcting a decision where it is read. It is in the page only when this computer serves it
 * (reader/serve.js); the page opened as a file has none of this.
 *
 * The pencil of a decision turns it into its form, with the same labels in the same order. Saving sends
 * only the fields that say something else, and what they said when the form was opened: the words take
 * the place of the old ones. If somebody rewrote one meanwhile nothing is saved, the form says what is
 * there now, and saving again keeps the person's. While a form is open the page does not reload by
 * itself, and what is being written is kept in the tab until it is saved or thrown away.
 */
const FIELDS = Object.keys(DATA.edit);
const isFlag = (name) => DATA.edit[name].type === 'bool';
const draftOf = (id) => store.get(`draft:${id}`);
const wasOf = (d) => Object.fromEntries(FIELDS.map((f) => [f, f === 'rejected' ? (d.rejected || []).map((r) => ({ what: r.what || '', why: r.why || '' })) : isFlag(f) ? Boolean(d[f]) : d[f] || '']));

/** The form open now, one at a time: { id, host, old: what it stands in place of, was }. */
let form = null;
isHeld = () => Boolean(form);

// ---------------------------------------------------------------- drawing it

const HINTS = ['title', 'short', 'choice'];
const fieldBox = (name, value, id) => {
  const { max, need } = DATA.edit[name];
  const about = [HINTS.includes(name) && `${id}-hint`, `${id}-wrong`].filter(Boolean).join(' ');
  return `<div class="edit-field"><label for="${id}">${esc(fieldName(name))}</label><div>
    <textarea id="${id}" data-field="${name}" rows="${['choice', 'more', 'why'].includes(name) ? 2 : 1}"${need ? ' aria-required="true"' : ''} aria-describedby="${about}">${esc(value)}</textarea>
    <p class="edit-foot">${HINTS.includes(name) ? `<span id="${id}-hint">${esc(w(`hint_${name}`))}</span>` : ''}${max ? `<output data-count="${name}"></output>` : ''}</p>
    <p class="edit-wrong" id="${id}-wrong" data-wrong="${name}" hidden></p></div></div>`;
};
const leftOut = (r = {}) => `<li><textarea rows="1" data-left="what" aria-label="${esc(w('leftWhat'))}" placeholder="${esc(w('leftWhat'))}">${esc(r.what)}</textarea><textarea rows="1" data-left="why" aria-label="${esc(w('leftWhy'))}" placeholder="${esc(w('leftWhy'))}">${esc(r.why)}</textarea><button type="button" class="close" data-left-out aria-label="${esc(w('leftRemove'))}" title="${esc(w('leftRemove'))}">${ICON.x}</button></li>`;
const flag = (name, isOn) => `<label class="edit-flag"><input type="checkbox" data-field="${name}"${isOn ? ' checked' : ''}>${esc(L(name))}</label>`;

function formHtml(id, values, isResumed) {
  const box = (name) => fieldBox(name, values[name], `edit-${name}`);
  return `<form class="edit" novalidate aria-label="${esc(w('editing'))}">
    ${isResumed ? `<p class="edit-note">${esc(w('editResumed'))}</p>` : ''}
    ${['title', 'short', 'choice', 'more', 'question', 'why'].map(box).join('')}
    <div class="edit-field" role="group" aria-label="${esc(L('rejected'))}"><span>${esc(L('rejected'))}</span><div><ul class="edit-left">${values.rejected.map(leftOut).join('')}</ul><button type="button" class="edit-add" data-left-add>${ICON.plus}${esc(w('leftAdd'))}</button><p class="edit-wrong" data-wrong="rejected" hidden></p></div></div>
    ${['change_cost', 'facts'].map(box).join('')}
    <div class="edit-field"><span></span><div class="edit-flags">${flag('important', values.important)}${flag('hard', values.hard)}</div></div>
    <div class="edit-bar"><div class="edit-said" role="alert" hidden></div><button type="submit" class="edit-save">${esc(w('editSave'))}</button><button type="button" class="edit-cancel" data-edit-cancel>${esc(w('editCancel'))}</button><small>${esc(w('editHow'))}</small></div>
  </form>`;
}

const inForm = (selector) => $(selector, form.host);
const boxOf = (name) => inForm(`[data-field="${name}"]`);

/** As tall as what it holds. */
function fit(area) { area.style.height = 'auto'; area.style.height = `${area.scrollHeight + 2}px`; }

function valuesNow() {
  const left = $$('.edit-left li', form.host).map((li) => Object.fromEntries($$('[data-left]', li).map((t) => [t.dataset.left, t.value.trim()])));
  return Object.fromEntries(FIELDS.map((f) => [f, f === 'rejected' ? left.filter((r) => r.what || r.why) : isFlag(f) ? boxOf(f).checked : DATA.edit[f].type === 'line' ? boxOf(f).value.replace(/\s+/g, ' ').trim() : boxOf(f).value.trim()]));
}
const changedNow = (values) => FIELDS.filter((f) => JSON.stringify(values[f]) !== JSON.stringify(typeof form.was[f] === 'string' ? form.was[f].trim() : form.was[f]));

function count() {
  $$('[data-count]', form.host).forEach((o) => {
    const { max } = DATA.edit[o.dataset.count];
    const n = boxOf(o.dataset.count).value.trim().length;
    o.textContent = `${n} / ${max}`;
    o.classList.toggle('over', n > max);
  });
}

// ---------------------------------------------------------------- opening and shutting it

function openForm(button) {
  const id = button.dataset.edit;
  const d = by(DECISIONS, id);
  const host = button.closest('[data-dec]');
  if (form) shutForm();
  const draft = draftOf(id);
  form = { id, host, old: [...host.childNodes], was: draft ? draft.was : wasOf(d) };
  host.innerHTML = formHtml(id, draft ? draft.values : form.was, Boolean(draft));
  $$('textarea', host).forEach(fit);
  count();
  boxOf('title').focus({ preventScroll: true });
  host.closest('.fold, .doc, .sheet').scrollIntoView({ block: 'nearest' });
}

/** What was there comes back; the draft stays unless the person threw it away. */
function shutForm(isThrown = false) {
  const { id, host, old } = form;
  if (isThrown) store.set(`draft:${id}`, null);
  form = null;
  host.replaceChildren(...old);
  const pencil = $('[data-edit]', host);
  if (pencil) pencil.focus({ preventScroll: true });
}

// ---------------------------------------------------------------- saving

function wrongIn(values, names) {
  const wrong = {};
  for (const f of names) {
    const { max, need } = DATA.edit[f];
    if (need && values[f] === '') wrong[f] = w('wrongEmpty');
    else if (max && values[f].length > max) wrong[f] = w('wrongLong', { n: values[f].length - max });
  }
  if (names.includes('rejected') && values.rejected.some((r) => !r.what)) wrong.rejected = w('wrongLeft');
  return wrong;
}

function showWrong(wrong) {
  $$('[data-wrong]', form.host).forEach((p) => { const said = wrong[p.dataset.wrong]; p.hidden = !said; p.textContent = said || ''; });
  FIELDS.filter((f) => f !== 'rejected' && !isFlag(f)).forEach((f) => (wrong[f] ? boxOf(f).setAttribute('aria-invalid', 'true') : boxOf(f).removeAttribute('aria-invalid')));
  const first = FIELDS.find((f) => wrong[f]);
  if (first) (first === 'rejected' ? $$('.edit-left li', form.host).map((li) => $('[data-left="what"]', li)).find((t) => !t.value.trim()) : boxOf(first)).focus();
}

function say(html) {
  const box = inForm('.edit-said');
  box.hidden = !html;
  box.innerHTML = html;
}

const shownValue = (f, v) => (f === 'rejected' ? bullets((v || []).map((r) => comma([r.what, r.why]))) : isFlag(f) ? esc(L(v ? 'yes' : 'no')) : v ? text(v) : `<span class="under">${esc(w('nothingThere'))}</span>`);

/** Somebody rewrote it meanwhile: both are in sight, and saving again keeps this one. */
function showMeanwhile(now) {
  form.was = { ...form.was, ...Object.fromEntries(Object.entries(now).map(([f, v]) => [f, wasOf({ [f]: v })[f]])) };
  keepDraft();
  say(`<strong>${esc(w('editMeanwhile'))}</strong>${rows(Object.entries(now).map(([f, v]) => [fieldName(f), shownValue(f, v)]), 'small')}<p>${esc(w('editMeanwhileHow'))}</p>`);
  inForm('.edit-save').textContent = w('editKeepMine');
}

async function saveForm() {
  const own = form;
  const values = valuesNow();
  const names = changedNow(values);
  if (!names.length) { shutForm(true); return; }
  const wrong = wrongIn(values, names);
  showWrong(wrong);
  if (Object.keys(wrong).length) return;
  const button = inForm('.edit-save');
  if (button.disabled) return;
  button.disabled = true;
  say('');
  const only = (o) => Object.fromEntries(names.map((f) => [f, o[f]]));
  const answer = await fetch('edit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ id: own.id, fields: only(values), was: only(own.was) }) })
    .then((r) => (r.ok ? r.json() : null), () => null).catch(() => null);
  if (answer && answer.ok) {
    store.set(`draft:${own.id}`, null);
    if (form === own) form = null;
    store.set('said', w('editSaved'));
    reloadHere();
    return;
  }
  if (form !== own) return; // they went elsewhere: the draft is kept
  button.disabled = false;
  if (!answer) say(`<strong>${esc(w('editLost'))}</strong><p>${esc(w('editLostHow'))}</p>`);
  else if (answer.now) showMeanwhile(answer.now);
  else say(`<strong>${esc(w('editRefused'))}</strong><p>${esc(answer.text)}</p>`);
}

// ---------------------------------------------------------------- what the person does

function keepDraft() {
  const values = valuesNow();
  store.set(`draft:${form.id}`, changedNow(values).length ? { values, was: form.was } : null);
}
const isIn = (e) => form && form.host.contains(e.target);

document.addEventListener('click', (e) => {
  const pencil = e.target.closest('[data-edit]');
  if (pencil) { openForm(pencil); return; }
  if (!isIn(e)) return;
  if (e.target.closest('[data-edit-cancel]')) { shutForm(true); return; }
  if (e.target.closest('[data-left-add]')) {
    inForm('.edit-left').insertAdjacentHTML('beforeend', leftOut());
    const added = inForm('.edit-left li:last-child [data-left="what"]');
    $$('textarea', added.parentNode).forEach(fit);
    added.focus();
  }
  const out = e.target.closest('[data-left-out]');
  if (out) { out.closest('li').remove(); inForm('[data-left-add]').focus(); keepDraft(); }
});
document.addEventListener('input', (e) => {
  if (!isIn(e)) return;
  if (e.target.matches('textarea')) fit(e.target);
  count();
  keepDraft();
});
document.addEventListener('submit', (e) => { e.preventDefault(); if (isIn(e)) saveForm(); });
// before the page's own keys: Esc must not shut the sheet under a form
document.addEventListener('keydown', (e) => {
  if (!isIn(e)) return;
  if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); if (!changedNow(valuesNow()).length) shutForm(true); }
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) { e.preventDefault(); saveForm(); }
  // a line has no second line
  if (e.key === 'Enter' && !e.ctrlKey && !e.metaKey && !e.isComposing && e.target.matches('[data-field]') && DATA.edit[e.target.dataset.field].type === 'line') e.preventDefault();
}, true);
// another page is drawn in its place: the draft waits for the next time
addEventListener('hashchange', () => { if (form && !form.host.isConnected) form = null; });

// ---------------------------------------------------------------- after saving, the page having been drawn again

const said = store.get('said');
if (said) {
  store.set('said', null);
  document.body.insertAdjacentHTML('beforeend', '<p class="said" role="status"></p>');
  setTimeout(() => { $('.said').textContent = said; }, 50); // written after it is there: a screen reader says it
  setTimeout(() => $('.said').remove(), 4000);
}
