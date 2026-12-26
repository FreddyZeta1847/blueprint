#!/usr/bin/env node
/*
 * Blueprint's data from the command line: what the mod's tools do, for a session that has no mod
 * and for a person. The project is the one of the current folder (or --project <folder>).
 *
 *   node store/cli.js read [what] [id] [--stage x --type y …]     node store/cli.js read fields decision
 *   node store/cli.js save <kind> < fields.json                   one record, or a list of them
 *   node store/cli.js save plan <stage> < plan.txt                the plan of a stage, as text
 *   node store/cli.js move <phase|open|done|postponed> [--stage x --topic y --outcome "…"]
 *   node store/cli.js tick A1.1 A1.2 [--stage x] [--from <part>] [--undo true]
 *   node store/cli.js convert                                     Markdown data → JSON, old files kept
 *   node store/cli.js to-md                                       readable copies in blueprint/md/
 *   node store/cli.js data                                        everything as JSON;
 *                                                                 a project in Markdown is converted in memory
 *   node store/cli.js panel                                       what the panel draws from, as JSON
 *   node store/cli.js call < {"tool","input","cwd","session"}     the mod's way in; answers JSON
 *
 * It exits with 1 and says why when something was not saved.
 */
const fs = require('fs');
const path = require('path');
const files = require('./files');
const { save, move, tick, homeOf, Refusal } = require('./ops');
const { read } = require('./read');

const refuse = (text) => { throw new Refusal(text); };
const stdin = () => { try { return fs.readFileSync(0, 'utf8').replace(/^\uFEFF/, ''); } catch { return ''; } };

/** `--key value` pairs, and what is left; true, false and [lists] are read as such. */
function argsOf(argv) {
  const flags = {};
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) { rest.push(argv[i]); continue; }
    const value = argv[++i];
    flags[argv[i - 1].slice(2).replace(/-/g, '_')] = value === 'true' ? true : value === 'false' ? false : value;
  }
  return { flags, rest };
}

function parse(text, what) {
  try { return JSON.parse(text); } catch (e) { return refuse(`${what} is not valid JSON: ${e.message}`); }
}

// ---------------------------------------------------------------- converting

const ARCHIVE = 'archive/before-json';

/** The old Markdown, and the old plan, are moved aside: nothing is deleted. */
function archive(dir, rels) {
  for (const rel of rels) {
    const from = path.join(dir, rel);
    if (!fs.existsSync(from)) continue;
    const to = path.join(dir, ARCHIVE, rel);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.renameSync(from, to);
  }
}

function convertProject(home) {
  const { convert, markdownUnder } = require('./convert');
  const { lost } = require('./proof');
  const { missing } = require('./missing');
  const dir = files.root(home.dir);
  if (files.isStore(home.dir)) refuse('This project already keeps its data in JSON.');
  if (fs.existsSync(path.join(dir, ARCHIVE))) refuse(`blueprint/${ARCHIVE}/ is already there: move it away first, so that nothing is written over.`);
  const data = convert(home.dir);
  if (!data.plan && !data.context && !data.decisions.decisions.length) refuse('There is nothing to convert here.');
  const gone = lost(home.dir, data);
  const old = markdownUnder(dir);
  return files.locked(home.dir, () => {
    if (fs.existsSync(path.join(dir, 'plan.json'))) { fs.mkdirSync(path.join(dir, ARCHIVE), { recursive: true }); fs.copyFileSync(path.join(dir, 'plan.json'), path.join(dir, ARCHIVE, 'plan.json')); }
    writeAll(home.dir, data);
    archive(dir, ['decisions', ...old.filter((f) => !f.startsWith('decisions/'))]);
    const holes = missing(data);
    return { text: [`Converted: ${data.plan ? data.plan.stages.length : 0} stages, ${Object.keys(data.plans).length} plans, ${data.decisions.decisions.length} decisions, ${Object.keys(data.documents).length} documents. The old files are in blueprint/${ARCHIVE}/.`,
      gone.length ? `Lines of the old files not found in the new data, to be looked at one by one:\n${gone.slice(0, 40).map((g) => `- ${g.file}:${g.line} ${g.text.slice(0, 160)}`).join('\n')}` : 'Every line of the old files was found in the new data.',
      ...(holes.length ? [`Still to write: ${holes.length} things (read missing). First give each decision its type, dividing them into areas (behaviour), elements (architecture) and contracts.`] : [])].join('\n') };
  });
}

function writeAll(projectDir, data) {
  if (data.context) files.write(projectDir, 'context.json', data.context);
  for (const name of ['decisions', 'architecture', 'contracts']) files.write(projectDir, files.SINGLE[name], data[name]);
  for (const folder of ['stages', 'plans', 'documents']) for (const [id, value] of Object.entries(data[folder])) files.write(projectDir, `${folder}/${id}.json`, value);
  data.history.forEach((e) => files.log(projectDir, e));
  if (data.plan) files.write(projectDir, 'plan.json', data.plan); // last: it is what says «this is the new format»
}

function toMd(home, lang) {
  const { toMarkdown } = require('./to-md');
  const data = files.load(home.dir);
  const copies = toMarkdown(data, lang || (/[àèéìòù]/.test(JSON.stringify(data.plan || '') + JSON.stringify(data.context || '')) ? 'it' : 'en'));
  const dir = path.join(files.root(home.dir), 'md');
  for (const [name, text] of Object.entries(copies)) files.writeWhole(path.join(dir, name), text);
  return { text: `Written: ${Object.keys(copies).length} files in blueprint/md/.` };
}

// ---------------------------------------------------------------- one door for every tool

function run(tool, input, home) {
  if (tool === 'read') return { text: read(home, input) };
  if (tool === 'save') {
    const { kind, data, ok, session, order, ...fields } = input;
    return save(home, kind, data === undefined ? fields : typeof data === 'string' ? parse(data, 'data') : data, { ok, session, order });
  }
  if (tool === 'move') return move(home, input);
  if (tool === 'tick') return tick(home, input);
  if (tool === 'data') return { text: JSON.stringify(require('./convert').loadAny(home.dir)) };
  if (tool === 'panel') return { text: JSON.stringify(require('./panel').panelData(home.dir)) };
  if (tool === 'convert') return convertProject(home);
  return tool === 'to-md' ? toMd(home, input.lang) : refuse('Use read, save, move, tick, convert or to-md.');
}

const ROOM = 20000; // a tool's answer has more room than a hook's

/** The rules of the phase a building stage has just entered, once per session. */
const rulesOf = (stage, home, session) => require('../hooks/lib/phase-rules').deliver([stage], { session, dir: home.dir, room: ROOM });

/** The answer, with a new phase's rules, and the reader's page made again when something changed. */
function answer(tool, input, cwd) {
  const home = homeOf(cwd);
  const out = run(tool, input, home);
  if (tool === 'move') out.text = [out.text, ...rulesOf(out.stage, home, input.session)].join('\n\n');
  if (!['read', 'data', 'panel'].includes(tool)) require('../hooks/lib/reader-refresh').refreshReader(home.dir);
  return out;
}

function fromArgs(argv) {
  const { flags: { project, ...flags }, rest: [tool, ...rest] } = argsOf(argv);
  const cwd = project || process.cwd();
  if (tool === 'read') return answer('read', { ...(rest[0] && { what: rest[0] }), ...(rest[1] && { id: rest.slice(1).join(' ') }), ...flags }, cwd);
  if (tool === 'move') return answer('move', { ...(rest[0] && { to: rest[0] }), ...flags }, cwd);
  if (tool === 'tick') return answer('tick', { steps: rest, ...flags }, cwd);
  if (tool !== 'save') return answer(tool, flags, cwd);
  const text = stdin();
  const isPlanText = rest[0] === 'plan' && !text.trimStart().startsWith('{');
  return answer('save', { kind: rest[0], ...flags, data: isPlanText ? { stage: rest[1], text } : parse(text, 'What was given') }, cwd);
}

function main() {
  const argv = process.argv.slice(2);
  if (argv[0] === 'call') {
    let out;
    try {
      const { tool, input = {}, cwd, session } = parse(stdin(), 'The call');
      out = { ok: true, text: answer(tool, { ...input, ...(session && tool !== 'read' && { session }) }, cwd).text };
    } catch (e) { out = { ok: false, text: e instanceof Refusal ? e.message : `It did not work: ${e.message}` }; }
    process.stdout.write(JSON.stringify(out));
    return;
  }
  if (!argv.length || argv[0] === 'help') { process.stdout.write(fs.readFileSync(__filename, 'utf8').split('*/')[0].replace(/^#!.*\n\/\*\n?/, '').replace(/^ \* ?/gm, '')); return; }
  try { process.stdout.write(`${fromArgs(argv).text}\n`); } catch (e) {
    process.stderr.write(`${e.message}\n`);
    process.exitCode = 1;
  }
}

main();
