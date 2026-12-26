/*
 * What is not written yet, and what points at nothing. Only facts the data shows by itself: nobody
 * is asked, and none of these stops the work.
 *
 *   missing(data) -> [{ kind, on, id, text }]   kind groups them on the pages; on + id say where
 *
 * It looks for: decisions with no kind, about something that is not there, or not told in plain words;
 * stages that do not say what they leave, or how they ended; behaviour nobody makes real; elements that
 * talk with no contract, or stand alone; contracts with a field still empty; paths with no end;
 * references to what no longer exists.
 */
const { refsIn, lostMessages, idsOf, TARGET } = require('./ops');
const { KIND } = require('./schema');

function lostRefs(data) {
  const out = [];
  const look = (kind, items) => items.forEach((x) => refsIn(KIND[kind], x).forEach((r) => {
    // a stage taken out of the plan keeps its file: what was born in it still says so
    if (idsOf[r.to](data).includes(r.id) || (r.to === 'stage' && (data.stages[r.id] || {}).removed)) return;
    out.push({ kind: 'lost', on: kind, id: x.id, text: `${kind} ${x.id}: ${r.at} names «${r.id}», which is not there` });
  }));
  look('decision', data.decisions.decisions);
  look('area', data.decisions.areas);
  look('element', data.architecture.elements);
  look('contract', data.contracts.contracts);
  look('path', data.contracts.paths);
  for (const p of data.contracts.paths) for (const text of lostMessages(data, p)) out.push({ kind: 'lost', on: 'path', id: p.id, text: `path ${p.id}: ${text}` });
  return out;
}

/** What people read first: with none of it a page has only a name. */
function wordHoles(data) {
  const untold = data.decisions.decisions.filter((d) => !d.retired && (!d.short || !d.more))
    .map((d) => ({ kind: 'words', on: 'decision', id: d.id, text: `decision ${d.id}: not told in plain words (${['short', 'more'].filter((k) => !d[k]).join(', ')})` }));
  const stages = (data.plan ? data.plan.stages : []).flatMap((s) => {
    const { goal, outcome } = data.stages[s.id] || {};
    const text = s.status === 'done' ? !outcome && 'it is done and does not say how it ended (outcome)' : !goal && 'it does not say what it must leave (goal)';
    return text ? [{ kind: 'words', on: 'stage', id: s.id, text: `stage ${s.id}: ${text}` }] : [];
  });
  return [...stages, ...untold];
}

function decisionHoles(data) {
  return data.decisions.decisions.filter((d) => !d.retired).flatMap((d) => {
    const say = (kind, text) => [{ kind, on: 'decision', id: d.id, text: `decision ${d.id}: ${text}` }];
    if (!d.type) return say('type', 'it has no type (behaviour, architecture or contract)');
    if (!d.question) return say('question', 'it does not say which question it answers');
    const target = TARGET[d.type];
    if (d.about && !idsOf[target](data).includes(d.about) && idsOf.about(data).includes(d.about)) return say('about', `type ${d.type}, but «${d.about}» is no ${target}`);
    return d.hard && !(d.rejected || []).length ? say('rejected', 'it is hard to change and says no option it beat') : [];
  });
}

/** An area is real when an element makes it; it says nothing until the architecture is written. */
function areaHoles(data) {
  if (!data.architecture.elements.length) return [];
  return data.decisions.areas.filter((a) => !(a.elements || []).length && data.decisions.decisions.some((d) => d.about === a.id && !d.retired))
    .map((a) => ({ kind: 'nobody', on: 'area', id: a.id, text: `area ${a.id}: no element makes it real` }));
}

function contractHoles(data) {
  return data.contracts.contracts.flatMap((c) => {
    const say = (text) => ({ kind: 'contract', on: 'contract', id: c.id, text: `contract ${c.id}: ${text}` });
    const ends = [!c.from && 'who sends', !c.to && 'who receives'].filter(Boolean);
    const out = ends.length ? [say(`not said ${ends.join(' and ')}`)] : [];
    if (!(c.messages || []).length) return [...out, say('no message yet')];
    for (const m of c.messages) {
      const empty = [!m.when && 'when', !m.channel && 'channel', !m.format && 'format', !(m.fields || []).length && !m.shape && 'what is inside'].filter(Boolean);
      if (empty.length) out.push(say(`message «${m.name}»: to be decided ${empty.join(', ')}`));
    }
    return out;
  });
}

function mapHoles(data) {
  const { elements } = data.architecture;
  const talking = new Set(data.contracts.contracts.flatMap((c) => [c.from, c.to]));
  const out = elements.filter((e) => e.to_choose).map((e) => ({ kind: 'choose', on: 'element', id: e.id, text: `element ${e.id}: still to be chosen` }));
  if (data.contracts.contracts.length) out.push(...elements.filter((e) => e.kind !== 'person' && !talking.has(e.id)).map((e) => ({ kind: 'alone', on: 'element', id: e.id, text: `element ${e.id}: it talks with nobody` })));
  for (const p of data.contracts.paths) {
    const last = (p.steps || []).slice(-1)[0];
    if (!last || last.kind !== 'end') out.push({ kind: 'path', on: 'path', id: p.id, text: `path ${p.id}: it does not say how it ends` });
  }
  return out;
}

const missing = (data) => [...decisionHoles(data), ...areaHoles(data), ...mapHoles(data), ...contractHoles(data), ...wordHoles(data), ...lostRefs(data)];

module.exports = { missing };
