/*
 * What binds a letter of a build plan to its own tests: which command is whose, which counts are its,
 * and what is missing. Pure: no files. The rules built on it are in store/ops.js.
 *
 *   groupOf(name)          the letter a count is of: «A», also from «A. Title», as it was before 4.0.0
 *   byLetter(groups)       counts named so; of two for the same letter the newest
 *   countsOf(data, stage)  the newest counts of each letter, whoever ran them; ALL is every test together
 *   sharedCommands(plan)   commands that two letters have, or a letter and the one that runs everything
 *   untested(plan)         letters with no command and no reason why
 *   notRun(letter, count, since)   its commands that nobody ran since then
 *   red(plan, counts)      letters with a test that fails; the ones no longer in the plan do not count
 *   builtAt(data, stage), isBefore(at, since)      when the build was last entered: what was run
 *                          before says nothing of the work of after
 */
const { isRecord } = require('./rules');

const ALL = 'all';

const groupOf = (name) => (/^([A-Z]{1,2})\.\s/.exec(name) || [])[1] || name;
const when = (r) => String((r && r.at) || '');
const newer = (a, b) => (!a || when(a) <= when(b) ? b : a);

function byLetter(groups) {
  const out = {};
  for (const [name, r] of Object.entries(isRecord(groups) ? groups : {})) out[groupOf(name)] = newer(out[groupOf(name)], r);
  return out;
}

function builtAt(data, stage) {
  const last = ((data.stages[stage] || {}).phases || []).filter((p) => p.id === 'build').pop();
  return (last && Date.parse(last.at)) || 0;
}
const isBefore = (at, since) => Date.parse(at) < since;

function countsOf(data, stage) {
  const since = builtAt(data, stage);
  const out = {};
  for (const [name, file] of Object.entries(data.checks)) {
    if (!name.startsWith(`${stage}--`)) continue;
    for (const [letter, r] of Object.entries(byLetter(file.groups))) if (isRecord(r) && r.total > 0 && !isBefore(r.at, since)) out[letter] = newer(out[letter], r);
  }
  return out;
}

const runsOf = (letter) => (letter.tests || []).map((t) => t.run).filter(Boolean);
/** As typed: without the marks of code, the launcher that shortens the output, and double spaces. */
const bare = (command) => command.replace(/`/g, '').trim().replace(/^rtk\s+(?:proxy\s+)?/, '').replace(/\s+/g, ' ');

function sharedCommands(plan) {
  const whose = new Map(plan.test_all ? [[bare(plan.test_all), new Set(['the whole plan'])]] : []);
  for (const letter of plan.letters) for (const run of runsOf(letter)) whose.set(bare(run), (whose.get(bare(run)) || new Set()).add(letter.id));
  return [...whose].filter(([, who]) => who.size > 1).map(([run, who]) => `«${run}» is the command of ${[...who].sort().join(' and ')}`);
}

const untested = (plan) => plan.letters.filter((l) => !runsOf(l).length && !l.no_tests).map((l) => l.id);
/** Of more commands the panel keeps the counts of each (`runs`); told by hand, they are of all of them. */
function notRun(letter, count, since) {
  const runs = runsOf(letter);
  if (count && count.source !== 'seen') return [];
  const each = (count && count.runs) || {};
  return runs.length < 2 && count ? [] : runs.filter((run) => !each[run] || isBefore(each[run].at, since));
}
const red = (plan, counts) => [...plan.letters.filter((l) => runsOf(l).length).map((l) => l.id), ALL].filter((l) => counts[l] && counts[l].passed < counts[l].total);

module.exports = { ALL, groupOf, byLetter, countsOf, runsOf, sharedCommands, untested, notRun, red, builtAt, isBefore };
