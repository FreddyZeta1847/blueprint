/*
 * Keeps the reader's page (blueprint/reader/index.html) up to date from the file-watcher hook: made
 * again when a file of blueprint/ changed, by Claude, by a command or by hand. Only where the person
 * asked for a page (reader/state.js: the panel's button and `blueprint-reader` note it, outside the
 * project): a page that came with a cloned project is no consent.
 * It says nothing (not a token) and swallows every error. The page is made by another process,
 * stopped after five seconds, and the same files are tried once: no text can hold the session up.
 * A child session, whose folder has no page, never reaches the main one.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

const CLI = path.join(__dirname, '..', '..', 'reader', 'cli.js');

/** The nearest folder with a page, up to the repository's root: cheap, it runs after every command. */
function projectWithPage(start) {
  for (let at = path.resolve(start); ; at = path.dirname(at)) {
    if (fs.existsSync(path.join(at, 'blueprint', 'reader', 'index.html'))) return at;
    if (fs.existsSync(path.join(at, '.git')) || path.dirname(at) === at) return null;
  }
}

function refreshReader(start) {
  try {
    const projectDir = projectWithPage(start);
    if (!projectDir) return;
    const { isStale, saveTried } = require('../../reader/state');
    if (!isStale(projectDir)) return;
    saveTried(projectDir);
    execFileSync(process.execPath, [CLI, '--no-open', projectDir], { cwd: path.dirname(CLI), timeout: 5000, stdio: 'ignore', windowsHide: true });
  } catch { /* the page is a convenience: never a word in the session */ }
}

module.exports = { refreshReader };
