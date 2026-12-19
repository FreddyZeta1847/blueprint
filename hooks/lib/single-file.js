/*
 * Blueprint hooks — the single decisions file, blueprint/decisions.md: since 3.9.0 decisions go in
 * the decisions folder from the first one, so only older projects still have it.
 *
 *   moveNote(projectDir) → []          the file holds decisions: the folder is to be proposed
 *                                      (hooks/orientation.js, hooks/file-watcher.js), unless the
 *                                      card says the user chose to keep it
 *   singleFileNotes(projectDir, filePath) → []   when it has just been written: the note above, and
 *                                      the `## ` titles that are no stage of the plan: the panel and
 *                                      the reader's page would show their decisions under no stage
 */
const path = require('path');
const { readPlan, readText, relInside, toPosix } = require('./common');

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

const isKept = (projectDir) => /^- \*\*documentation\*\*.*single file, the user's choice/m.test(readText(path.join(projectDir, 'blueprint', 'context.md')) || '');

function moveNote(projectDir) {
  const text = readText(path.join(projectDir, 'blueprint', 'decisions.md')) || '';
  if (!sectionsOf(text).some((s) => s.decisions) || isKept(projectDir)) return [];
  return [`[Blueprint] This project still keeps decisions in the single file blueprint/decisions.md. Propose to the user, once and in one line, to move them to the decisions folder (foundations/, contracts/, sections/); how: §3 of ${HOW}.`];
}

function singleFileNotes(projectDir, filePath) {
  if (relInside(projectDir, filePath) !== 'blueprint/decisions.md') return [];
  const plan = readPlan(projectDir);
  const names = new Set((plan && Array.isArray(plan.stages) ? plan.stages : []).filter(Boolean).map((s) => s.name || s.id));
  const sections = sectionsOf(readText(filePath) || '').filter((s) => s.decisions);
  const lost = names.size ? sections.filter((s) => !names.has(s.title)).map((s) => `«${s.title}»`) : [];
  return [
    ...(lost.length ? [`In blueprint/decisions.md these \`## \` titles are no stage of the plan: ${lost.slice(0, 10).join(', ')}. The panel and the reader's page show their decisions under no stage. Use the stage's name exactly as in plan.json.`] : []),
    ...moveNote(projectDir),
  ];
}

module.exports = { moveNote, singleFileNotes };
