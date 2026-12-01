/*
 * Opens a local page in the person's browser, without a shell: the path stays one argument, whatever
 * spaces, accents or «&» it holds. openPage answers false when the command cannot start (the
 * caller then shows the path); it never waits for the browser.
 */
const { spawn } = require('child_process');

function openCommand(platform, file) {
  if (platform === 'win32') return ['rundll32.exe', ['url.dll,FileProtocolHandler', file]];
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
