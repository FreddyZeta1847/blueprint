/*
 * Blueprint hooks — two notes about the single decisions file, blueprint/decisions.md, when it has
 * just been written (3.9.0; called by hooks/file-watcher.js):
 *
 *   singleFileNotes(projectDir, filePath) → []
 *     - a `## ` section with decisions whose title is no stage of the plan: the panel and the
 *       reader's page match them by name, so those decisions show under no stage;
 *     - many decisions in one file: the project has outgrown it, the folder is to be proposed.
 */
const path = require('path');
const { readPlan, readText, relInside, toPosix } = require('./common');

const MANY = 30; // decisions: about ten small stages, or a text too long to read at once
const HOW = toPosix(path.join(__dirname, '..', '..', 'skills', 'docs-management', 'formats', 'decisions-folder.md'));

/** [{ title, decisions }]: the `## ` sections and the bold bullets in each, code left out. */
function sectionsOf(text) {
  const sections = [];
  let code = false;
  for (const line of text.split(/\r?\n/)) {
    if (/^\s*(```|~~~)/.test(line)) code = !code;
    else if (code) continue;
    else if (/^##\s/.test(line)) sections.push({ title: line.slice(2).trim(), decisions: 0 });
    else if (/^[-*+]\s+\*\*/.test(line) && sections.length) sections[sections.length - 1].decisions++;
  }
  return sections;
}

function singleFileNotes(projectDir, filePath) {
  if (relInside(projectDir, filePath) !== 'blueprint/decisions.md') return [];
  const plan = readPlan(projectDir);
  const names = new Set((plan && Array.isArray(plan.stages) ? plan.stages : []).filter(Boolean).map((s) => s.name || s.id));
  const sections = sectionsOf(readText(filePath) || '').filter((s) => s.decisions);
  const lost = names.size ? sections.filter((s) => !names.has(s.title)).map((s) => `«${s.title}»`) : [];
  const all = sections.reduce((sum, s) => sum + s.decisions, 0);
  return [
    ...(lost.length ? [`In blueprint/decisions.md these \`## \` titles are no stage of the plan: ${lost.slice(0, 10).join(', ')}. The panel and the reader's page show their decisions under no stage. Use the stage's name exactly as in plan.json.`] : []),
    ...(all >= MANY ? [`blueprint/decisions.md holds ${all} decisions: the project has outgrown a single file. At the next opening of a stage propose the decisions folder to the user, in one line; how to move them: §3 of ${HOW}.`] : []),
  ];
}

module.exports = { singleFileNotes };
