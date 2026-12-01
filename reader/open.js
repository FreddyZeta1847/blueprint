/*
 * Opens a local page in the person's browser, without a shell: the path stays one argument, whatever
 * spaces, accents or «&» it holds. openPage answers false when the command cannot start (the
 * caller then shows the path); it never waits for the browser.
 */
const path = require('path');
const { spawn } = require('child_process');

// whole paths on Windows: it looks in the current folder first, and a project may hold a rundll32.exe
const SYSTEM = path.join(process.env.SystemRoot || 'C:/Windows', 'System32');

function openCommand(platform, file) {
  if (platform === 'win32') return [path.join(SYSTEM, 'rundll32.exe'), [`${path.join(SYSTEM, 'url.dll')},FileProtocolHandler`, file]];
  return [platform === 'darwin' ? 'open' : 'xdg-open', [file]];
}

function openPage(file, [command, args] = openCommand(process.platform, file)) {
  return new Promise((resolve) => {
    const child = spawn(command, args, { detached: true, stdio: 'ignore', shell: false });
    child.once('error', () => resolve(false));
    child.once('spawn', () => { child.unref(); resolve(true); });
  });
}

module.exports = { openCommand, openPage };
