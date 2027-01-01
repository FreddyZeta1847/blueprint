/*
 * What rests on a thing, for who is about to rewrite it: the page and the panel say it before «Save»,
 * and Claude is told it after (hooks/hand-notes.js).
 *
 *   impactOf(data, kind, id) -> [{ kind, id }]   decisions first, then the stages still to finish, then the rest
 *   impacts(data)            -> { "<kind>/<id>": that list }   for everything that has one
 *
 * On a decision rest the ones that say so (`depends_on`) and the stages not finished whose plan is built
 * on it. On an area, an element or a contract, what names it, and the stages whose plan is built on
 * a decision about it. What is retired, and what is finished, rests on nothing any more.
 */
const { usesOf, idsOf, TARGET } = require('./ops');

const isOpen = (stage) => stage.status !== 'done';
const holds = (d) => !d.retired;

/** The stages still to finish whose plan relies on one of these decisions. */
function stagesOn(data, ids) {
  return ((data.plan && data.plan.stages) || []).filter((s) => isOpen(s) && ((data.plans[s.id] || {}).decisions || []).some((d) => ids.includes(d))).map((s) => ({ kind: 'stage', id: s.id }));
}

function impactOf(data, kind, id) {
  const all = data.decisions.decisions.filter(holds);
  if (kind === 'decision') return [...all.filter((d) => d.id !== id && (d.depends_on || []).includes(id)).map((d) => ({ kind: 'decision', id: d.id })), ...stagesOn(data, [id])];
  if (!idsOf[kind]) return []; // the context: everything does
  const about = all.filter((d) => TARGET[d.type] === kind && d.about === id).map((d) => d.id);
  const others = usesOf(data, kind, id).map((u) => u.split(' ')).filter(([k]) => k !== 'decision').map(([k, one]) => ({ kind: k, id: one }));
  return [...about.map((one) => ({ kind: 'decision', id: one })), ...stagesOn(data, about), ...others];
}

function impacts(data) {
  const all = { decision: data.decisions.decisions, area: data.decisions.areas, element: data.architecture.elements, contract: data.contracts.contracts };
  return Object.fromEntries(Object.entries(all).flatMap(([kind, list]) => list.map((x) => [`${kind}/${x.id}`, impactOf(data, kind, x.id)])).filter(([, on]) => on.length));
}

module.exports = { impactOf, impacts };
