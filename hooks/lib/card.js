/*
 * Blueprint hooks — reading the context card written by get-context: blueprint/project/context.json, or
 * context.md in a project not converted yet.
 *
 * The card is a draft until it holds the day of the user's yes (`confirmed`; in Markdown, the line
 * `Confirmed: <date>`). Until then, a point not yet known has the source `open`; in Markdown:
 *   - **timing** · open — no deadline mentioned yet   (Italian `aperto`)
 * readCard() reports whether the card exists, whether it is confirmed, and which points are open,
 * so the orientation hook (SessionStart) and step-close (Stop) can bring Claude back to
 * get-context after a Discovery, a long search, a compaction or a new session.
 *
 * Used by: hooks/orientation.js, hooks/step-close.js.
 */

const path = require('path');
const { readText, formatOf, blueprintDirOf } = require('./common');

const CONFIRMED = /^[ \t]*(Confirmed|Confermat[ao])[ \t]*:/im;
const POINT = /^[ \t]*-[ \t]*\*\*([a-z0-9][a-z0-9_-]*)\*\*[ \t]*·[ \t]*(open|aperto|aperta)\b/gim;

/** null without a card; otherwise { file, text, confirmed, open: [point ids still open] }. */
function readCard(projectDir) {
  return jsonCard(projectDir) || markdownCard(projectDir);
}

function jsonCard(projectDir) {
  if (formatOf(projectDir) !== 'json') return null;
  const { load, sound } = require('../../store/files');
  const { ID } = require('../../store/rules');
  const card = sound(load(projectDir)).context;
  if (!card) return null;
  const open = (card.answers || []).filter((a) => ID.test(a.id) && a.source === 'open').map((a) => a.id.slice(0, 60));
  return { file: 'project/context.json', text: JSON.stringify(card), confirmed: Boolean(card.confirmed), open };
}

function markdownCard(projectDir) {
  const text = readText(path.join(blueprintDirOf(projectDir), 'context.md'));
  if (text === null || text === undefined || !String(text).trim()) return null;
  const open = [];
  for (const m of String(text).matchAll(POINT)) open.push(m[1]);
  return { file: 'context.md', text: String(text), confirmed: CONFIRMED.test(text), open };
}

/** "timing, roles" (at most `max` ids, then "…"), or '' when nothing is open. */
function openList(card, max = 5) {
  if (!card || !card.open.length) return '';
  const shown = card.open.slice(0, max).join(', ');
  return card.open.length > max ? `${shown}, …` : shown;
}

module.exports = { readCard, openList };
