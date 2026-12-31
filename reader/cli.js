#!/usr/bin/env node
/*
 * The `blueprint-reader` command: makes the page that reads a project's blueprint/ folder and opens
 * it in the browser. No Claude, no tokens, no dependencies. The browser gets it from this computer
 * (reader/serve.js), so that decisions can be corrected on it; when that cannot start, or the project
 * is still in Markdown, it opens the file, to read only.
 *
 *   blueprint-reader [folder] [--at=<page>] [--no-open] [--help]
 *
 * `--at` opens it at one of its pages: stages/<id>, decision/<id>, contracts/<id>…
 * Without a folder it starts where you are and climbs to the project. It prints the page's path on
 * stdout and ends with 0; 1 when there is no project or the page cannot be made or opened; 2 for a
 * wrong folder or option. The panel's button runs this same file.
 * Installed with npm (`npm install -g FreddyZeta1847/blueprint`) it prefers the copy of the
 * installed plugin, so that updating Blueprint updates the command too.
 */
const fs = require('fs');
const path = require('path');
const { configDir } = require('../hooks/lib/common');
const { findProject, langOf } = require('./project');
const { buildPage, writeJump } = require('./build');
const { openPage } = require('./open');
const { serveProject } = require('./serve');
const { word } = require('./words');

const oneLine = (e) => String((e && e.message) || e).split('\n')[0];
const isFolder = (p) => { try { return fs.statSync(p).isDirectory(); } catch { return false; } };

/** { folder, noOpen, help, at } or { wrong: [words key, vars] }. */
function readArgs(argv, cwd) {
  const options = argv.filter((a) => a.startsWith('-'));
  const folders = argv.filter((a) => !a.startsWith('-'));
  const unknown = options.find((o) => !['--no-open', '--help', '-h'].includes(o) && !/^--at=[^]/.test(o)) || folders[1];
  if (unknown) return { wrong: ['badOption', { option: unknown }] };
  const folder = path.resolve(cwd, folders[0] || '.');
  const help = options.includes('--help') || options.includes('-h');
  if (!help && !isFolder(folder)) return { wrong: ['noFolder', { dir: folder }] };
  return { folder, help, noOpen: options.includes('--no-open'), at: (options.find((o) => o.startsWith('--at=')) || '').slice(5) };
}

async function main(argv, { cwd = process.cwd(), open = openPage, serve = serveProject, out = console.log, err = console.error } = {}) {
  const args = readArgs(argv, cwd);
  const projectDir = findProject(args.folder || cwd);
  const lang = langOf(projectDir || cwd);
  const say = (key, vars) => word(lang, key, vars);
  if (args.wrong) { err(say(...args.wrong)); return 2; }
  if (args.help) { out(say('help')); return 0; }
  if (!projectDir) { err(say('noProject', { dir: args.folder })); return 1; }
  let file;
  try {
    ({ file } = buildPage(projectDir, { lang }));
    const live = args.noOpen ? '' : await serve(projectDir);
    if (live && await open(`${live}#/${args.at.split('/').map(encodeURIComponent).join('/')}`)) { out(file); return 0; }
    if (args.at) file = writeJump(projectDir, args.at);
  } catch (e) { err(say('failed', { why: oneLine(e) })); return 1; }
  out(file);
  if (args.noOpen || await open(file)) return 0;
  err(say('notOpened'));
  return 1;
}

// ---------------------------------------------------------------- which copy runs

/** The reader of the installed plugin (Claude Code's own list of plugins), or null. */
function pluginCli(config = configDir()) {
  try {
    const list = JSON.parse(fs.readFileSync(path.join(config, 'plugins', 'installed_plugins.json'), 'utf8')).plugins['blueprint@blueprint'];
    const places = list.filter((p) => p && typeof p.installPath === 'string').map((p) => path.join(p.installPath, 'reader', 'cli.js'));
    return places.find((cli) => fs.existsSync(cli)) || null;
  } catch {
    return null;
  }
}

/** Only a copy installed with npm looks for the plugin's: the plugin's own never leaves itself. */
function chooseMain() {
  const other = __dirname.split(path.sep).includes('node_modules') ? pluginCli() : null;
  try { return other ? require(other).main : main; } catch { return main; }
}

module.exports = { main, pluginCli };

if (require.main === module) chooseMain()(process.argv.slice(2)).then((code) => { process.exitCode = code; });
