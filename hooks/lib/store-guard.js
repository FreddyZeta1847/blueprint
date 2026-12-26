/*
 * Blueprint hooks — since 4.0.0 a project's data is JSON in blueprint/, and only Blueprint's tools
 * write it (store/): they check the fields, keep the old choice of a decision, and never leave half a
 * file. A Write or an Edit on it is refused, with the tool to use instead.
 *
 *   storeGuard(filePath, sessionDir) → ''      nothing to say: another file, or a broken one, to be
 *                                              mended by hand
 *                                    → text    why it is refused (hooks/plan-guard.js says it)
 *
 * A project still in Markdown keeps its old files, checked by the old rules, until it is converted.
 * One that has no data yet starts with JSON.
 */
const path = require('path');
const { toPosix, relInside, formatOf, storeCommand } = require('./common');

// the kinds of `save`, by file; an old Markdown file written by habit names what took its place
const HOW = [
  [/^plan\.json$/, 'save stage (or stages), and move for where they are'],
  [/^stages\/[^/]+\.json$/, 'save stage, and tick or move for what is done'],
  [/^plans\/[^/]+\.(json|md)$/, 'save plan, and tick for the sub-tasks done'],
  [/^(context\.json|context\.md)$/, 'save context'],
  [/^(decisions\.json|decisions\.md|decisions\/.*)$/, 'save decision (or area)'],
  [/^architecture\.json$/, 'save element (or group, architecture)'],
  [/^contracts\.json$/, 'save contract (or path)'],
  [/^documents\/[^/]+\.json$/, 'save document'],
  [/^reviews\/[^/]+\.json$/, 'save review'],
  [/^(notes\.json|history\.jsonl)$/, 'nothing: the panel and the tools write it by themselves'],
];

/** The project and the file's place in its blueprint/ (the last one: a project may be called so too). */
function inBlueprint(filePath) {
  const parts = toPosix(path.resolve(filePath)).split('/');
  const at = parts.slice(0, -1).map((p) => p.toLowerCase()).lastIndexOf('blueprint');
  return at < 1 ? null : { projectDir: path.resolve(parts.slice(0, at).join('/') + '/'), rel: parts.slice(at + 1).join('/') };
}

/** Windows opens `Plan.JSON`, `plan.json.` and `plan.json::$DATA` as the same file. */
const sameFile = (rel) => rel.toLowerCase().replace(/::\$data$/, '').replace(/[. ]+(?=\/|$)/g, '');

function isBroken(projectDir, rel) {
  return require('../../store/files').load(projectDir).broken.some((b) => b.file === rel);
}

/** A folder that only happens to be called blueprint, with no data in it, is not the session's. */
function isOurs(projectDir, sessionDir) {
  const format = formatOf(projectDir);
  return format === 'json' || (!format && relInside(sessionDir, projectDir) === '');
}

function storeGuard(filePath, sessionDir) {
  const place = inBlueprint(filePath);
  const rel = place && sameFile(place.rel);
  const how = place && HOW.find(([file]) => file.test(rel));
  if (!how || !isOurs(place.projectDir, sessionDir) || isBroken(place.projectDir, rel)) return '';
  return `[Blueprint] blueprint/${place.rel} is not written by hand: Blueprint's data is JSON, and only its tools write it. Use ${how[1]} — the tools \`read\`, \`save\`, \`move\`, \`tick\` of the server blueprint, or from the shell: ${storeCommand()} help. The fields of a kind: read fields <kind>.`;
}

module.exports = { storeGuard };
