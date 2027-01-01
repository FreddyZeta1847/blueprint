/*
 * The buttons of what the person does by hand, drawn with the page; edit.js, joined after everything, does
 * what they ask. Both are only in the page this computer serves: joined right after pieces.js, this one
 * fills in the four functions that give nothing in the page opened as a file.
 *
 * What a button works on is the `data-own` around it: «decision/<id>», «element/<id>», «context»,
 * «line/<n>» for the line n of the register, «new» for a decision to add.
 */
const PEN = svg('M10.8 2.8l2.4 2.4L6 12.4l-3.2.8.8-3.2zM9.2 4.4l2.4 2.4');
const UNDO = svg('M6 3.5L2.5 7 6 10.5M2.5 7h7a3.5 3.5 0 0 1 0 7H7');
const handButton = (attrs, icon, word) => `<button type="button" ${attrs}>${icon}${esc(w(word))}</button>`;
const itemOf = (kind, id) => (kind === 'context' ? D.context : by({ decision: DECISIONS, area: AREAS, element: ELEMENTS, contract: CONTRACTS }[kind] || [], id));

/** The pencil; given a decision, it can also stop holding, and hold again. */
pencil = (d) => {
  const ask = d && (d.retired ? 'revive' : 'retire');
  return `<div class="hand">${handButton('data-edit', PEN, 'edit')}${ask ? handButton(`data-ask="${ask}"`, '', ask) : ''}</div>`;
};
editable = (kind, id, html) => `<div data-own="${esc(id === undefined ? kind : `${kind}/${id}`)}">${html}</div>`;

/** A decision of one's own: `type` and `id` are where it goes, when the page is about one thing. */
adder = (type = '', id = '') => (Object.values(PLACES).some((list) => list.length) ? `<div data-own="new" class="adder">${handButton(`class="edit-add" data-add="${esc(type && id ? `${type}/${id}` : '')}"`, ICON.plus, 'addDecision')}</div>` : '');

/** Whether a line of the register says what was there, and it is not there again already. */
function canPutBack(e, line) {
  const kind = e.kind || 'decision';
  const x = itemOf(kind, e.id);
  if (x && e.what === 'retired') return Boolean(x.retired) && !DATA.history.slice(line + 1).some((later) => later.id === e.id && later.what === 'retired');
  const bare = (v) => (v === null || v === undefined || v === false || v === '' || (Array.isArray(v) && !v.length) ? '' : JSON.stringify(v));
  return Boolean(x && e.was) && Object.entries(e.was).some(([f, v]) => Object.hasOwn(DATA.edit[kind], f) && bare(v) !== bare(x[f]));
}
putBack = (e) => {
  const line = DATA.history.indexOf(e);
  return canPutBack(e, line) ? `<div class="hand" data-own="line/${line}">${handButton('data-ask="restore"', UNDO, 'putBack')}</div>` : '';
};
