# Building the parts in parallel (for the main session)

<!--
Header comment: how the main session starts, follows, checks, merges and closes one background
session per independent part (3.9.0). Read only when the build of such a stage starts: the hook says
so. The names, the copy of the plan, the ticks and the report are an interface with the panel, the
orientation hook and the plan-guard: change them only together with hooks/.
-->

One session per part, each in its own folder and branch (a git worktree). You stay the **main
session**: the only one that talks to the user, writes `plan.json` and the decisions, and merges.

If the user has their own way to run sessions (a skill, a rule: plugins, models, limits), **add it**
to this. The names, the copy of the plan, the ticks and the report stay as written here: the panel
reads them.

**Use one session instead** when the project is not under git, a contract between the parts is not
written, or the parts touch the same files. Say it in one line and build the parts one after the other.

## 1. Prepare

1. From the updated base: `git switch -c int/<stage id>`.
2. Put `.claude/worktrees/` and `.claude/coordination/` in `.gitignore` if they are missing.
3. Build your own letters that the parts need (contracts, shared files, setup), run their tests and
   commit everything (the plans too, when `blueprint/` is in git).
4. For each part, a folder from that branch. `<part>` is its name in `plan.json` in lowercase, no
   accents, dashes for spaces and signs («Area admin» → `area-admin`): with any other name the panel
   cannot tie the session to its part.
   ```
   git worktree add .claude/worktrees/<part> -b worktree-<part> int/<stage id>
   ```
5. When `blueprint/` is **not** in git, copy both plans, `blueprint/plans/<stage id>.md` and
   `<stage id>--technical.md`, into `.claude/worktrees/<part>/blueprint/plans/`: the session reads
   them there and ticks its copy.

## 2. Start

One command per part, from the project's folder, the message on **one line** (Windows cuts it at the
first line break):
```
claude --bg -w <part> -n <part> --permission-mode auto --model <your model> "You build the part <part> of the stage <stage name>. Follow the [Blueprint] messages you got at the start: they say which letters are yours, where the technical plan is and the rules. Finish with your report."
```
- `-w` finds the folder you made. At its start the hook gives the session its letters, the technical
  plan and the rules of `child.md`: don't repeat them.
- Never widen the permissions on your own (no bypass, no extra allowed tools): that is the user's
  choice. If the automatic mode is not available to them, ask how they want the sessions to run.
- «Workspace not trusted»: the user must open `claude` once in the project's folder and accept.
- Two parts that start a server or use a database need different ports and databases: add them to the message.

## 3. While they work

- **Wait with one background command**, at most 10 minutes; then look, and start it again if needed.
  Don't poll in the chat. With the Bash tool, the parts' names first:
  ```
  parts="one two"; for i in $(seq 30); do left=; for p in $parts; do grep -qE '^STATUS: (done|blocked)' .claude/worktrees/$p/.claude/coordination/report-$p.md 2>/dev/null || left=1; done; [ -z "$left" ] && break; sleep 20; done
  ```
- After each wait run `claude agents --json`: a session `blocked` with no report is waiting for a
  permission. Tell the user in one line, with the command to open it: `claude attach <id>`.
- `STATUS: blocked` → read what it needs. A shared file or an easy choice: do it on `int/<stage id>`
  and answer the session. A hard-to-change choice: ask the user first.
- Before you answer a session or send it something to fix, delete its
  `.claude/worktrees/<part>/.claude/coordination/report-<part>.md`: the old one would end the next wait at once.
- To answer: `SendMessage` to its name; if it has ended, `claude --bg --resume <session id> "<answer>"`
  from its folder.

## 4. Check, then merge, one part at a time

1. Don't trust the report: in its folder, run the part's tests yourself.
2. `git diff --name-only int/<stage id>...worktree-<part>`: only the files of its letters, nothing in
   `blueprint/`. Read the changes.
3. Something wrong → tell the session what to fix, and check again.
4. `git merge --no-ff worktree-<part>` on `int/<stage id>`, then the tests again.
5. Carry its ticks from its copy into the main plain plan (the plan-guard refuses to leave `build`
   otherwise).

Then go on as always: the `test`, `review` and `first_use` phases are yours, on the merged work.

## 5. Close

When `blueprint/` is in git, a part's ticks are an unsaved change that stops the closing: once they are in
the main plan, `git -C .claude/worktrees/<part> checkout -- blueprint/`, right before closing it (the
panel reads them until then).

For each part: first check that its work is in, `git branch --merged int/<stage id>` lists
`worktree-<part>`, and that `git status` in its folder shows nothing to keep. Then `claude stop <id>` and
`claude rm <id>` (session, folder and branch). It refuses when the commits are not on a remote, even if
merged: only after that check, run the command it prints to discard them. Not listed as merged, or a
file you don't recognise → look at what it is, never force it.
Delete `blueprint/sessions/<part>.json`. The pull request starts from `int/<stage id>`.
