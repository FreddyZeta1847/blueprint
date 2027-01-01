#!/usr/bin/env node
/*
 * Blueprint's data from the command line: what the mod's tools do, for a session that has no mod
 * and for a person. The project is the one of the current folder (or --project <folder>).
 *
 *   node store/cli.js read [what] [id] [--stage x --type y …]     node store/cli.js read fields decision
 *   node store/cli.js save <kind> < fields.json                   one record, or a list of them
 *   node store/cli.js save plan <stage> < plan.txt                the plan of a stage, as text
 *   node store/cli.js save plan <stage> --remove A1.2,B           what is dropped, with the user's yes
 *   node store/cli.js move <phase|open|done|postponed> [--stage x --topic y --outcome "…" --reason "…"]
 *                     [--skip '{"id":"<phase>","reason":"…"}']    an optional phase left out
 *   node store/cli.js tick A1.1 A1.2 [--stage x] [--from <part>] [--undo]
 *   node store/cli.js convert                                     Markdown data → JSON, old files kept
 *   node store/cli.js to-md                                       readable copies in blueprint/md/
 *   node store/cli.js data                                        everything as JSON;
 *                                                                 a project in Markdown is converted in memory
 *   node store/cli.js panel                                       what the panel draws from, as JSON
 *   node store/cli.js edit < {"do","kind","id","fields","was"}   the person's own hand, from the panel: never yours
 *   node store/cli.js call < {"tool","input","cwd","session"}     the mod's way in; answers JSON
 *
 * A choice that changes is `save change`, never `save decision`; `--seen <code>` goes with a new decision
 * once the list of the known ones was read. `--ok`, for save and move, says that the user has just agreed to it: never add it by yourself. A
 * record goes in as it is, {"id": …}: the `kind` is the word after `save`. It exits with 1 and says
 * why when something was not saved.
 */
const fs = require('fs');
const path = require('path');
const files = require('./files');
const { save, move, tick, homeOf, Refusal } = require('./ops');
const { byHand } = require('./hand');
const { read } = require('./read');
const { langOf } = require('./labels');
const { asShown, visible, findVaultRoot } = require('../hooks/lib/common');

const refuse = (text) => { throw new Refusal(text); };
const stdin = () => { try { return fs.readFileSync(0, 'utf8').replace(/^\uFEFF/, ''); } catch { return ''; } };

function parse(text, what) {
  try { return JSON.parse(text); } catch (e) { return refuse(`${what} is not valid JSON: ${e.message}`); }
}

/** `--key value` pairs, and what is left. true, false, {fields} and [lists] are read as such; no value is true. */
function argsOf(argv) {
  const flags = {};
  const rest = [];
  for (let i = 0; i < argv.length; i++) {
    if (!argv[i].startsWith('--')) { rest.push(argv[i]); continue; }
    const name = argv[i];
    const isAlone = argv[i + 1] === undefined || argv[i + 1].startsWith('--');
    const value = isAlone ? 'true' : argv[++i];
    flags[name.slice(2).replace(/-/g, '_')] = /^(?:true$|false$|[{[])/.test(value) ? parse(value, name) : value;
  }
  return { flags, rest };
}

// ---------------------------------------------------------------- converting

const ARCHIVE = 'archive/before-json';

/** The old files are moved aside: nothing is deleted. One that does not move (a program keeps it open) sends them all back. */
function archive(dir, rels) {
  const moved = [];
  const putBack = () => moved.reverse().forEach(([from, to]) => fs.renameSync(to, from));
  for (const rel of rels) {
    const from = path.join(dir, rel);
    const to = path.join(dir, ARCHIVE, rel);
    if (!fs.existsSync(from)) continue;
    try {
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.renameSync(from, to);
      moved.push([from, to]);
    } catch (e) {
      putBack();
      dropArchive(dir);
      refuse(`Not converted, and nothing has changed: blueprint/${rel} cannot be moved (${e.code}). A program has it open: close it, then convert again.`);
    }
  }
  return putBack;
}

/** Takes away the folders made for the old files, when the conversion goes back. */
function dropArchive(dir) {
  dropEmpty(path.join(dir, ARCHIVE));
  try { fs.rmdirSync(path.join(dir, path.dirname(ARCHIVE))); } catch { /* it holds something */ }
}

const isFolder = (dir) => { try { return fs.lstatSync(dir).isDirectory(); } catch { return false; } };

/** The empty folders a conversion leaves, done or gone back; one that holds something stays. */
function dropEmpty(dir) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) if (e.isDirectory()) dropEmpty(path.join(dir, e.name));
  try { fs.rmdirSync(dir); } catch { /* it holds something */ }
}

const LEFTOVERS = 'conversion-leftovers';

/** The lines the program found no place for, file by file: in the data too, not only in the archive. */
function leftoversOf(gone, lang) {
  const names = [...new Set(gone.map((g) => g.file))];
  return {
    ...(lang === 'it' ? { title: 'Righe da mettere a posto', words: 'Quello che il passaggio al formato nuovo non ha saputo dove mettere, file per file.' } : { title: 'Lines to put in their place', words: 'What the move to the new format found no place for, file by file.' }),
    sections: names.map((name) => ({ title: name, text: gone.filter((g) => g.file === name).map((g) => g.text).join('\n') })),
  };
}

function convertProject(home) {
  const { convert, markdownUnder, otherFiles } = require('./convert');
  const { lost } = require('./proof');
  const { missing } = require('./missing');
  const dir = files.root(home.dir);
  if (files.isStore(home.dir)) refuse('This project already keeps its data in JSON.');
  if (fs.existsSync(path.join(dir, ARCHIVE)) || !files.isOwn(path.join(dir, ARCHIVE))) refuse(`blueprint/${ARCHIVE}/ is already there: move it away first, so that nothing is written over.`);
  const data = convert(home.dir);
  const bad = data.broken.find((b) => b.file === 'plan.json');
  if (bad) refuse(`Not converted: blueprint/plan.json cannot be read (${bad.why}), and the stages would be lost. Restore it from git, or fix it by hand.`);
  const taken = data.broken.find((b) => /^(project|stages)(\/|$)/.test(b.file));
  if (taken) refuse(`Not converted: blueprint/${asShown(taken.file, 200)}, where the new data goes, is there and cannot be used (${asShown(taken.why)}). Move it away first.`);
  if (!data.plan && !data.context && !data.decisions.decisions.length) refuse('There is nothing to convert here.');
  const gone = lost(home.dir, data);
  if (gone.length) data.documents[LEFTOVERS] = leftoversOf(gone, langOf(data));
  const old = markdownUnder(dir);
  const others = otherFiles(home.dir);
  const unread = data.broken;
  const vault = findVaultRoot(home.dir);
  return files.locked(home.dir, () => {
    const putBack = archive(dir, ['plan.json', 'notes.json', 'reviews', 'checks', 'decisions', ...old.filter((f) => !f.startsWith('decisions/'))]);
    const made = [];
    const fresh = ['project', 'stages'].map((f) => path.join(dir, f)).filter((f) => !fs.existsSync(f));
    try {
      files.save(home.dir, data, {}, made);
      data.history.forEach((e) => files.log(home.dir, e));
    } catch (e) {
      made.forEach((rel) => fs.rmSync(path.join(dir, rel), { force: true }));
      fresh.filter((f) => fs.existsSync(f)).forEach(dropEmpty);
      putBack();
      dropArchive(dir);
      throw e;
    }
    for (const f of new Set(old.map((rel) => rel.split('/')[0]))) if (isFolder(path.join(dir, f))) dropEmpty(path.join(dir, f));
    const holes = missing(data);
    return { text: [`Converted: ${data.plan ? data.plan.stages.length : 0} stages, ${Object.keys(data.plans).length} plans, ${data.decisions.decisions.length} decisions, ${Object.keys(data.documents).length} documents. The old files are in blueprint/${ARCHIVE}/.`,
      ...(vault && path.dirname(vault) === path.resolve(home.dir) ? [`${path.basename(vault)}/ stays where it is, and is read no more: propose to the user to put it away.`] : []),
      gone.length ? `Lines the program found no place for (${gone.length}): they are all in the document ${LEFTOVERS}. Save each where it belongs:\n${listed(gone.map((g) => `${g.file}:${g.line} ${asShown(g.text, 160)}`), 40)}` : 'Every line of the old files was found in the new data.',
      ...(data.renamed.length ? [`Two decisions had the same id, and the second has a new one:\n${listed(data.renamed.map(([from, to, about]) => `${from} → ${to} (${about})`), 20)}`] : []),
      ...(unread.length ? [`Not carried over, so only in the archive:\n${listed(unread.map((b) => `${asShown(b.file, 200)} (${asShown(b.why)})`), 20)}`] : []),
      ...(others.length ? [`Not text, so not carried over: look whether they hold something to save by hand (which files an element has, old decisions):\n${listed(others, 20)}`] : []),
      ...(holes.length ? [`Still to write: ${holes.length} things (read missing). First give each decision its type, dividing them into areas (behaviour), elements (architecture) and contracts.`] : [])].join('\n') };
  });
}

const listed = (lines, max) => [...lines.slice(0, max), ...(lines.length > max ? [`(+${lines.length - max} more)`] : [])].map((l) => `- ${l}`).join('\n');

function toMd(home, lang) {
  const { toMarkdown } = require('./to-md');
  if (!files.isStore(home.dir)) refuse('There is no data in JSON here to make copies of.');
  const data = files.sound(files.load(home.dir));
  // an id of a file changed by hand never becomes a path elsewhere
  const copies = Object.entries(toMarkdown(data, lang || langOf(data))).filter(([name]) => /^(?:[a-z]+\/)?[a-z0-9-]+\.md$/.test(name));
  for (const [name, text] of copies) files.writeWhole(home.dir, `md/${name}`, text);
  return { text: `Written: ${copies.length} files in blueprint/md/.` };
}

// ---------------------------------------------------------------- one door for every tool

function run(tool, input, home) {
  if (tool === 'read') return { text: read(home, input) };
  if (tool === 'save') {
    const { kind, data, ok, seen, session, ...fields } = input;
    return save(home, kind, data === undefined ? fields : typeof data === 'string' ? parse(data, 'data') : data, { ok, seen, session });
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
  if (!['data', 'panel'].includes(tool)) out.text = visible(out.text); // names and texts of the project end in it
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
  if (rest[0] === 'plan' && flags.remove) return answer('save', { kind: 'plan', ok: flags.ok, data: { stage: rest[1], remove: String(flags.remove).split(/[\s,]+/) } }, cwd);
  const text = stdin();
  const isPlanText = rest[0] === 'plan' && !text.trimStart().startsWith('{');
  const data = isPlanText ? { text } : parse(text, 'What was given');
  return answer('save', { kind: rest[0], ...flags, data: rest[0] === 'plan' && rest[1] ? { stage: rest[1], ...data } : data }, cwd);
}

/** From the panel: { ok, text, now }. `now` is there when somebody else rewrote it meanwhile. */
function editByHand(project) {
  try {
    const home = homeOf(project || process.cwd());
    const { text, now } = byHand(home, parse(stdin(), 'What was given'));
    require('../hooks/lib/reader-refresh').refreshReader(home.dir);
    return { ok: !now, text: visible(text), ...(now && { now }) };
  } catch (e) { return { ok: false, text: visible(e.message) }; }
}

function main() {
  const argv = process.argv.slice(2);
  if (argv[0] === 'edit') { process.stdout.write(JSON.stringify(editByHand(argsOf(argv).flags.project))); return; }
  if (argv[0] === 'call') {
    let out;
    try {
      const { tool, input = {}, cwd, session } = parse(stdin(), 'The call');
      out = { ok: true, text: answer(tool, { ...input, ...(session && tool !== 'read' && { session }) }, cwd).text };
    } catch (e) { out = { ok: false, text: visible(e instanceof Refusal ? e.message : `It did not work: ${e.message}`) }; }
    process.stdout.write(JSON.stringify(out));
    return;
  }
  if (!argv.length || argv[0] === 'help') { process.stdout.write(fs.readFileSync(__filename, 'utf8').split('*/')[0].replace(/^#!.*\n\/\*\n?/, '').replace(/^ \* ?/gm, '')); return; }
  try { process.stdout.write(`${fromArgs(argv).text}\n`); } catch (e) {
    process.stderr.write(`${visible(e.message)}\n`);
    process.exitCode = 1;
  }
}

main();
