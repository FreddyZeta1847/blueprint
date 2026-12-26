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
const fs = require('fs');
const path = require('path');
const { toPosix, relInside, formatOf, worktreeOf, storeCommand } = require('./common');

// the kinds of `save`, by file; an old Markdown file written by habit names what took its place
const HOW = [
  [/^(full-)?plan\.json$/, 'save stage (or stages), and move for where they are'],
  [/^stages\/.+\/stage\.json$/, 'save stage, and tick or move for what is done'],
  [/^(stages\/.+\/(technical-)?plan\.json|plans\/[^/]+\.(json|md))$/, 'save plan, and tick for the sub-tasks done'],
  [/^(project\/context\.json|context\.(json|md))$/, 'save context'],
  [/^(project\/behaviour\.json|stages\/.+\/(behaviour|architecture|contracts)\.json|decisions\.(json|md)|decisions\/.*)$/, 'save decision for a new one, save change for one that changes (or save area)'],
  [/^(project\/)?architecture\.json$/, 'save element (or group, architecture), save decision or change for its decisions'],
  [/^(project\/)?contracts\.json$/, 'save contract (or path), save decision or change for its decisions'],
  [/^((project|stages\/.+)\/analysis\.json|documents\/[^/]+\.json)$/, 'save document'],
  [/^(stages\/.+\/review\.json|reviews\/[^/]+\.json)$/, 'save review'],
  [/^(stages\/.+\/tests(--[^/]+)?\.json|checks\/[^/]+\.json)$/, 'save tests; the counts of the commands you run are written by themselves'],
  [/^((project\/)?notes\.json|(project\/)?(decisions-)?history\.jsonl)$/, 'nothing: the panel and the tools write it by themselves'],
];

/** The project and the file's place in its blueprint/, for each folder called so: a project may be, and a stage too. */
function placesOf(filePath) {
  const parts = toPosix(path.resolve(filePath)).split('/');
  const at = parts.slice(0, -1).flatMap((p, i) => (i && p.toLowerCase() === 'blueprint' ? [i] : []));
  return at.map((i) => ({ projectDir: path.resolve(parts.slice(0, i).join('/') + '/'), rel: parts.slice(i + 1).join('/') }));
}

/** Windows opens `Plan.JSON`, `plan.json.` and `plan.json::$DATA` as the same file. */
const sameFile = (rel) => rel.toLowerCase().replace(/::\$data$/, '').replace(/[. ]+(?=\/|$)/g, '');

function isBroken(projectDir, rel) {
  return require('../../store/files').load(projectDir).broken.some((b) => b.file === rel);
}

/** A folder that only happens to be called blueprint, with no data in it, is not the session's. */
function isOurs(projectDir, sessionDir) {
  const format = formatOf(projectDir);
  const own = worktreeOf(projectDir); // its copy may be older than the conversion: the main folder's data counts
  return format === 'json' || (own && formatOf(own.main) === 'json') || (!format && relInside(sessionDir, projectDir) === '');
}

/** Where a file really is, through links and short names: the nearest folder that exists says it. */
function realOf(file) {
  for (let at = path.resolve(file), rest = ''; ; rest = path.join(path.basename(at), rest), at = path.dirname(at)) {
    try { return path.join(fs.realpathSync.native(at), rest); } catch { if (path.dirname(at) === at) return file; }
  }
}

const storeGuard = (filePath, sessionDir) => refusal(filePath, sessionDir) || refusal(realOf(filePath), realOf(sessionDir));

const refusal = (filePath, sessionDir) => placesOf(filePath).map((place) => refusalAt(place, sessionDir)).find(Boolean) || '';

function refusalAt(place, sessionDir) {
  const rel = sameFile(place.rel);
  const how = HOW.find(([file]) => file.test(rel));
  if (!how || !isOurs(place.projectDir, sessionDir) || isBroken(place.projectDir, rel)) return '';
  return `[Blueprint] blueprint/${place.rel} is not written by hand: Blueprint's data is JSON, and only its tools write it. Use ${how[1]} — the tools \`read\`, \`save\`, \`move\`, \`tick\` of the server blueprint, or from the shell: ${storeCommand()} help. The fields of a kind: read fields <kind>.`;
}

const NAMES = /^(full-plan|plan|technical-plan|stage|context|behaviour|architecture|contracts|decisions|analysis|review|tests(--.+)?|notes)\.(json|md)$/;

/** Whether a path, by its words alone, may be one of Blueprint's files (a vault of the old days, a short name of Windows). */
function mayBeData(filePath) {
  const parts = toPosix(filePath).split('/').map((p) => sameFile(p.replace(/:.*$/, '')));
  return parts.slice(0, -1).some((p) => /^(blueprint|vault-.+)$|~\d/.test(p)) || NAMES.test(parts[parts.length - 1]);
}

module.exports = { storeGuard, mayBeData };
