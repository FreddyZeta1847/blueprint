/*
 * Keeps the reader's page up to date from the file-watcher hook: made again when a file of
 * blueprint/ changed, by Claude, by a command or by hand. Only for a project whose page the person
 * asked for, with the panel's button or `blueprint-reader` (reader/state.js).
 * It says nothing (not a token) and swallows every error. The page is made by another process,
 * stopped after five seconds, and the same files are tried once: no text can hold the session up.
 * Exactly the nearest folder's page: a child session, in its worktree, never reaches the main one.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const { configDir } = require('./common');

const BUILD = path.join(__dirname, '..', '..', 'reader', 'build.js');

function refreshReader(start) {
  try {
    if (!fs.existsSync(path.join(configDir(), 'blueprint', 'reader'))) return; // nobody ever asked for one
    const { nearestProject } = require('../../reader/project');
    const projectDir = nearestProject(start);
    if (!projectDir) return;
    const { isStale, saveTried } = require('../../reader/state');
    if (!isStale(projectDir)) return;
    saveTried(projectDir);
    execFileSync(process.execPath, [BUILD, projectDir], { cwd: path.dirname(BUILD), timeout: 5000, stdio: 'ignore', windowsHide: true });
  } catch { /* the page is a convenience: never a word in the session */ }
}

module.exports = { refreshReader };
