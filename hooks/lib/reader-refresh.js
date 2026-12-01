/*
 * Keeps the reader's page (blueprint/reader/index.html) up to date from the file-watcher hook: made
 * again when a file of blueprint/ is newer than it, by Claude, by a command or by hand. It never
 * makes a page nobody asked for (the panel's button and `blueprint-reader` make the first one), says
 * nothing (not a token) and swallows every error. A child session, whose folder has no page, never
 * reaches the main one. The reader is loaded only when there is a page to keep.
 */
const fs = require('fs');
const path = require('path');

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
    const { buildPage, isStale } = require('../../reader/build');
    if (isStale(projectDir)) buildPage(projectDir);
  } catch { /* the page is a convenience: never a word in the session */ }
}

module.exports = { refreshReader };
