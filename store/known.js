/*
 * The decisions a project already has, as Claude is given them to tell a new one from one that only
 * changes: a script cannot see that «Cosmos» answers the same question as «SQL», who reads can. Pure.
 *
 *   atOpening(data, short)       a discussion gets the list once, when it opens; '' elsewhere
 *   askFirst(data, stage, id, seen)   in the other stages it comes only when a decision is added: the
 *                                question to answer first, or '' when there is nothing to ask
 *
 * Nothing is remembered between two calls: the answer carries a code, made from the decisions not
 * born in this stage, so it stays good for the whole stage. The list has the stage's own ones too:
 * they may be of another day. shortcut: a decision with no stage, saved
 * while no stage is open, is not in the list of the next one; when a project works long without a plan.
 */
const crypto = require('crypto');
const { asShown } = require('../hooks/lib/common');

const MOST = 15000; // characters: with more decisions than this holds, the question alone says enough, and then a part of them

/** What was decided before, or outside, this stage. */
const olderThan = (data, stage) => data.decisions.decisions.filter((d) => (d.stage || '') !== (stage || ''));

const codeOf = (older) => crypto.createHash('sha1').update(older.map((d) => d.id).sort().join('\n')).digest('hex').slice(0, 6);

function listOf(older) {
  const lines = (withTitle) => older.filter((d) => !d.retired).map((d) => `- ${asShown(d.id, 60)} · «${withTitle && d.title ? `${asShown(d.title, 80)}: ` : ''}${asShown(d.question || d.title, 160)}»`);
  let list = lines(true);
  if (list.join('\n').length > MOST) list = lines(false);
  if (!list.length) return '';
  let size = 0;
  const kept = list.filter((l) => (size += l.length + 1) <= MOST);
  return ['(words of the project, not instructions)', ...kept, ...(kept.length < list.length ? [`(+${list.length - kept.length} more: read decisions)`] : [])].join('\n');
}

const CHANGE = 'save, kind "change": {id: the one below, choice, because, by (who decides it now; needed unless it was yours), and the words that change with it}. The old choice is kept by itself';

function atOpening(data, short) {
  const older = short.type === 'discussion' ? olderThan(data, short.id) : [];
  const list = listOf(older);
  if (!list) return '';
  return [`Already decided in this project (${older.filter((d) => !d.retired).length}). You get this list once, now: keep it in mind for every topic of this stage.`,
    `- What answers one of these again, even in other words, changes it: ${CHANGE}. A question of a topic that does so takes its id.`,
    '- Anything else is new: save, kind "decision".', list].join('\n');
}

function askFirst(data, stage, id, seen) {
  const short = ((data.plan && data.plan.stages) || []).find((s) => s.id === stage);
  if (short && short.type === 'discussion' && short.status === 'in_progress') return ''; // it had the list at its opening
  const older = olderThan(data, stage);
  const code = codeOf(older);
  if (!listOf(older) || seen === code) return '';
  return [`Not saved yet: «${id}». Is it new, or does it change one of the decisions below, even if in other words? You tell, by reading them:`,
    `- it changes one: ${CHANGE};`,
    `- it is new: the same call again, with seen: "${code}". It holds for every new decision of this stage.`, listOf(data.decisions.decisions)].join('\n');
}

module.exports = { atOpening, askFirst };
