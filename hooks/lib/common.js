/*
 * Blueprint hooks — shared plumbing: reading the hook payload, finding the decisions folder
 * (blueprint/decisions/ first, legacy vault-<project>/ second) and blueprint/plan.json, path helpers
 * that behave on native Windows (backslashes, any drive-letter case), JSON/text I/O, the audit
 * identity and the `_audit.md` writer.
 *
 * Every hook in hooks/ requires this file. Nothing here may throw past its caller's try/catch in
 * a way that breaks a session: helpers return null/fallbacks instead.
 */

const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');

/** Read the hook payload from stdin. Returns null on no input or unparseable JSON. */
function readStdinJson() {
  let raw;
  try {
    raw = fs.readFileSync(0, 'utf8');
  } catch {
    return null;
  }
  if (!raw || !raw.trim()) return null;
  try {
    return JSON.parse(raw.replace(/^\uFEFF/, '').trim());
  } catch {
    return null;
  }
}

// what makes a `blueprint/` folder Blueprint's: a project may just be called so
const SIGNS = ['plan.json', 'project/context.json', 'project/behaviour.json', 'project/architecture.json', 'context.md', 'decisions.md', 'decisions'];
const isProject = (dir) => SIGNS.some((sign) => fs.existsSync(path.join(dir, 'blueprint', sign)));

/**
 * The project the session works in: the nearest folder, from the session's up, that holds
 * Blueprint's files, never past a repository or a worktree; none: the session's folder itself.
 * A legacy vault counts only in the session's folder.
 */
function projectDirOf(input) {
  const start = (input && input.cwd) || process.env.CLAUDE_PROJECT_DIR || process.cwd();
  for (let at = path.resolve(start), first = true; ; at = path.dirname(at), first = false) {
    if (isProject(at)) return at;
    if ((first && findVaultRoot(at)) || fs.existsSync(path.join(at, '.git')) || path.dirname(at) === at) return start;
  }
}

/**
 * The decisions folder, or null when the project has none.
 * Blueprint 3 keeps it in `blueprint/decisions/`; a legacy v1/v2 `vault-<project>/` folder at the
 * project root is still accepted when the new one does not exist. (In the code it is still
 * called the "vault", its v1/v2 name: vaultRoot, findVaultRoot, lib/vault.js.)
 */
function findVaultRoot(projectDir) {
  if (require('../../store/files').isStore(projectDir)) return null; // its decisions are in JSON: an old folder left there counts no more
  try {
    const modern = path.join(projectDir, 'blueprint', 'decisions');
    // a link is not followed: it may lead out of the project
    if (fs.lstatSync(path.dirname(modern)).isDirectory() && fs.lstatSync(modern).isDirectory()) return modern;
  } catch { /* not there: try the legacy folder */ }
  try {
    const entry = fs
      .readdirSync(projectDir, { withFileTypes: true })
      .find((e) => e.isDirectory() && e.name.startsWith('vault-'));
    return entry ? path.join(projectDir, entry.name) : null;
  } catch {
    return null;
  }
}

/**
 * How the project keeps its data: 'json' (since 4.0.0, written only by the tools of store/),
 * 'markdown' (before it, until it is converted), or '' when there is nothing yet.
 */
function formatOf(projectDir) {
  if (require('../../store/files').isStore(projectDir)) return 'json';
  return isProject(projectDir) || findVaultRoot(projectDir) ? 'markdown' : '';
}

/** The command line of the data tools, for where the tools themselves are not there. */
const storeCommand = () => `node "${toPosix(path.join(__dirname, '..', '..', 'store', 'cli.js'))}"`;

/** Claude Code's own folder in this person's home. */
function configDir() {
  return process.env.CLAUDE_CONFIG_DIR || path.join(require('os').homedir(), '.claude');
}

/** `<project>/blueprint/` — the folder holding context.md, plan.json, notes.json and decisions/. */
function blueprintDirOf(projectDir) {
  return path.join(projectDir, 'blueprint');
}

/**
 * A child session's folder: a linked git worktree, whose `.git` is a file
 * "gitdir: <main>/.git/worktrees/<x>". Returns the main folder, the worktree's root folder and its
 * name (the folder's own name: git's entry may carry a suffix), or null for a normal checkout, no
 * `.git`, or anything unreadable. Never to another computer on the network: the `.git` file of a
 * downloaded folder may name any place. Never throws.
 */
const shareOf = (p) => (/^[\\/]{2}[^\\/]+[\\/]+[^\\/]+/.exec(p) || [''])[0].replace(/[\\/]+/g, '/').toLowerCase();
function worktreeOf(dir) {
  try {
    // the session may start in a subfolder: the nearest `.git` up the tree decides, as the panel's findRepo
    let at = path.resolve(dir);
    for (let i = 0; i < 12; i++) {
      const gitPath = path.join(at, '.git');
      let stat = null;
      if (!isNear(gitPath, dir)) return null;
      try { stat = fs.statSync(gitPath); } catch { stat = null; }
      if (stat) {
        if (!stat.isFile()) return null;
        const m = /^gitdir:\s*(.+?)[\\/]\.git[\\/]worktrees[\\/][^\\/\s]+[\\/]?$/.exec(fs.readFileSync(gitPath, 'utf8').trim());
        // a relative gitdir (git's worktree.useRelativePaths) is relative to the worktree, not to us
        const main = m && path.resolve(at, m[1]);
        return main && isNear(main, at) ? { main, name: path.basename(at), root: at } : null;
      }
      const up = path.dirname(at);
      if (up === at) return null;
      at = up;
    }
    return null;
  } catch {
    return null;
  }
}

/** A path without Windows' device prefix: `\\\\?\\C:\\x` is `C:\\x`, `\\\\?\\UNC\\pc\\x` is `\\\\pc\\x`. */
const plainPath = (p) => path.resolve(p).replace(/^[\\/]{2}[?.][\\/]UNC[\\/]/i, '\\\\').replace(/^[\\/]{2}[?.][\\/](?=[a-z]:)/i, '');

/**
 * Whether a file is on this computer, or on the share the session is on, links included. A hook runs
 * before the person is asked: only looking at a file elsewhere would send their Windows login there.
 */
function isNear(file, from, links = 20) {
  const share = shareOf(plainPath(from));
  const whole = plainPath(file);
  if (shareOf(whole) !== share || !links) return false;
  let at = path.parse(whole).root;
  for (const part of whole.slice(at.length).split(path.sep)) {
    at = path.join(at, part);
    let to = null;
    try { to = fs.readlinkSync(at); } catch { continue; } // no link, or nothing there
    if (!isNear(path.resolve(path.dirname(at), to), from, links - 1)) return false;
  }
  return true;
}

/** A file of git's own: empty when it is not there; one that cannot be read throws, and `isGitNear` says no. */
const gitText = (file) => (fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '');

/**
 * Whether a folder of git's names only places on this computer. Few are told apart, to be sure: any
 * setting that begins with two slashes, any `include`, any list of other objects is enough to say no.
 * shortcut: links deeper than the first two levels are not looked for; Claude Code runs git here by itself anyway.
 */
function namesOnlyNear(dir, from) {
  const inside = (d) => { try { return fs.readdirSync(d).map((n) => path.join(d, n)); } catch { return []; } };
  if (!isNear(dir, from) || !fs.existsSync(dir) || !inside(dir).every((f) => isNear(f, from))) return false;
  if (![...inside(path.join(dir, 'info')), path.join(dir, 'objects', 'info', 'alternates'), path.join(dir, 'objects', 'pack')].every((f) => isNear(f, from))) return false;
  if (gitText(path.join(dir, 'objects', 'info', 'alternates')).trim()) return false;
  const settings = ['config', 'config.worktree'].map((f) => gitText(path.join(dir, f))).join('\n').replace(/\\\r?\n|"/g, '');
  return !/\[\s*include|=\s*(?:[:%]\([^)]*\)\s*)*[\\/]{2}/i.test(settings);
}

/**
 * Nor is git sent elsewhere: a `.git` that is a file or a link, and what is in it, may name any place.
 * All of them up the tree count: git goes past one that is not whole.
 */
function isGitNear(cwd) {
  try { return isEveryGitNear(cwd); } catch { return false; }
}

function isEveryGitNear(cwd) {
  for (let at = path.resolve(cwd); ; at = path.dirname(at)) {
    const dot = path.join(at, '.git');
    if (!isNear(dot, cwd)) return false;
    if (fs.existsSync(dot)) {
      const isFile = fs.statSync(dot).isFile();
      const says = isFile && /^gitdir: ([^\r\n]+)[\r\n]*$/.exec(gitText(dot)); // as git reads it, to the letter
      if (isFile && !says) return false;
      const dir = says ? path.resolve(at, says[1]) : dot;
      if (!namesOnlyNear(dir, cwd) || !namesOnlyNear(path.resolve(dir, gitText(path.join(dir, 'commondir')).replace(/[\r\n]+$/, '')), cwd)) return false;
    }
    if (path.dirname(at) === at) return true;
  }
}

/** A plan part's name as a worktree name («Area admin» → area-admin), as the panel's repo.ts slug. */
function slug(name) {
  return String(name).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
    .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
}

/**
 * The plan, null when absent, or { unreadable: true } when it is not valid JSON. In the JSON format
 * each stage comes with what its own file adds (topics, parts…): the same shape in both. Its names
 * end up in messages to Claude, so every text is on one line, without the signs nobody sees.
 */
function readPlan(projectDir) {
  const text = readText(path.join(blueprintDirOf(projectDir), 'plan.json'));
  if (text === null) return null;
  try {
    const plan = JSON.parse(text);
    if (!plan || typeof plan !== 'object' || !Array.isArray(plan.stages)) return { unreadable: true };
    if (formatOf(projectDir) !== 'json') return onOneLine(plan);
    const { load, sound, fullPlan } = require('../../store/files');
    return onOneLine(fullPlan(sound(load(projectDir))));
  } catch {
    return { unreadable: true };
  }
}

function toPosix(p) {
  return String(p).split(path.sep).join('/').replace(/\\/g, '/');
}

/**
 * The POSIX path of `abs` relative to `root`, or null when it lies outside.
 * path.relative on win32 already compares case-insensitively, so `c:\x` and `C:\x` match.
 */
function relInside(root, abs) {
  if (!root || !abs) return null;
  const rel = path.relative(path.resolve(root), path.resolve(abs));
  if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return rel === '' ? '' : null;
  return toPosix(rel);
}

/** A project's data is never read through a link: a downloaded project may point one anywhere. */
const isData = (file) => toPosix(path.dirname(path.resolve(file))).split('/').some((p) => p === 'blueprint' || p.startsWith('vault-'));

function readText(file) {
  if (isData(file)) return require('../../store/files').textOf(file);
  try {
    return fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, '');
  } catch {
    return null;
  }
}

/** Nor written through one. */
const isOutside = (file) => isData(file) && !require('../../store/files').isOwn(file);

/** Text of the project as it goes in a message to Claude: one line, without the signs nobody sees. */
const asShown = (text, max = 400) => String(text === undefined || text === null ? '' : text).replace(/\s+/g, ' ').replace(UNSEEN, '').trim().slice(0, max);
const onOneLine = (value) => JSON.parse(JSON.stringify(value), (_, v) => (typeof v === 'string' ? asShown(v, Infinity) : v));
/** A whole message, its lines kept: only the signs nobody sees go. */
const visible = (text) => String(text).split('\n').map((l) => l.replace(UNSEEN, '').replace(/[\u2028\u2029]/g, ' ')).join('\n');
const UNSEEN = /[\p{Cc}\p{Cf}\p{Co}\p{Cn}\p{Cs}\p{Default_Ignorable_Code_Point}]/gu;

function readJson(file, fallback) {
  const text = readText(file);
  if (text === null) return fallback;
  try {
    return JSON.parse(text);
  } catch {
    return fallback;
  }
}

function writeJson(file, value) {
  if (isOutside(file) || require('../../store/files').isLink(file)) return;
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(value, null, 2) + '\n', 'utf8');
}

/** A small memory that may get lost, in a folder of this person's own: on Linux anyone writes in the temporary one. */
function tempFile(name) {
  const os = require('os');
  const mine = process.getuid ? process.getuid() : '';
  const dir = path.join(os.tmpdir(), `blueprint${mine && `-${mine}`}`);
  fs.mkdirSync(dir, { recursive: true, mode: 0o700 });
  const stat = fs.lstatSync(dir);
  if (!stat.isDirectory() || (process.getuid && stat.uid !== mine)) throw new Error(`${dir} belongs to someone else`);
  return path.join(dir, name);
}

/**
 * Git, only to read, and no program named by the folder's own settings or hooks runs: a downloaded
 * project may hold any. Nothing is asked of a remote either. `git status` needs `noFilters` too.
 */
function runGit(cwd, args, settings = []) {
  if (!isGitNear(cwd)) throw new Error('the project may send git to another computer');
  const safe = ['--no-optional-locks', '-c', 'safe.bareRepository=explicit', '-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=/dev/null', '-c', 'log.showSignature=false'];
  // from this folder: on Windows a git.exe left in the project's one would run instead
  const env = { ...process.env, GIT_NO_LAZY_FETCH: '1', GIT_ALLOW_PROTOCOL: 'none', GIT_TERMINAL_PROMPT: '0' };
  return execFileSync('git', [...safe, ...settings, '-C', cwd, ...args], { cwd: __dirname, env, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'], maxBuffer: 32 * 1024 * 1024 });
}

/**
 * The settings that empty every filter: each is a program `git status` runs on the files, and even the
 * person's own (git-lfs) runs others the project names. A name that cannot be written so is an error.
 */
function noFilters(cwd) {
  let keys = '';
  try { keys = runGit(cwd, ['config', '--includes', '--name-only', '-z', '--get-regexp', '^filter\\.']); } catch (e) { if (e.status !== 1) throw e; } // 1: there is none
  const names = [...new Set(keys.split('\0').filter(Boolean).map((k) => (/^filter\.([^=\n]+)\.[^.]+$/.exec(k) || [])[1]))];
  if (names.includes(undefined)) throw new Error('a filter with an odd name');
  return names.flatMap((n) => ['clean=', 'process=', 'required=false'].flatMap((v) => ['-c', `filter.${n}.${v}`]));
}

/** Git config name, then HEAD's author, then the OS user — config is empty on some real machines. */
function auditWho(projectDir) {
  const tryGit = (args) => {
    try {
      return runGit(projectDir, args).trim() || null;
    } catch {
      return null;
    }
  };
  let osUser = 'unknown';
  try { osUser = require('os').userInfo().username; } catch { /* keep 'unknown' */ }
  return tryGit(['config', 'user.name']) || tryGit(['log', '-1', '--format=%an']) || osUser;
}

function nowStamp() {
  return new Date().toISOString().replace('T', ' ').slice(0, 16);
}

/** Append lines to `_audit.md`, creating it with its header the first time. */
function appendAudit(vaultRoot, lines) {
  if (!lines.length) return;
  const auditFile = path.join(vaultRoot, '_audit.md');
  if (isOutside(auditFile)) return;
  if (!fs.existsSync(auditFile)) {
    fs.writeFileSync(
      auditFile,
      '# Decision Audit\n\nAuto-generated, append-only. Who changed which decision, when, and why.\nNever hand-edited.\n',
      'utf8'
    );
  }
  fs.appendFileSync(auditFile, lines.join('\n') + '\n', 'utf8');
}

module.exports = {
  readStdinJson,
  SIGNS,
  isProject,
  projectDirOf,
  findVaultRoot,
  formatOf,
  storeCommand,
  configDir,
  blueprintDirOf,
  worktreeOf,
  slug,
  readPlan,
  toPosix,
  relInside,
  readText,
  asShown,
  visible,
  runGit,
  noFilters,
  tempFile,
  isNear,
  readJson,
  writeJson,
  auditWho,
  nowStamp,
  appendAudit,
};
