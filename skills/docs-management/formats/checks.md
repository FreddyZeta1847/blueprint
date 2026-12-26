# The test counts (docs-management §1)

While a building stage is in `build`, `test` or `review`, every test command a session runs is matched
with the `Test (…)` of the plan's letters; the panel reads its output and writes the letter's count in
`blueprint/checks/`, one file per session.

- **It counts only for the exact command**: the words of `Test (…)` in a row, then only flags (`-k smoke`),
  redirections and pipes. `python -m pytest tests/ml -q | tail -5` counts for `pytest tests/ml`;
  `pytest tests/ml/test_env.py` does not.
- **A file name** as key works only with runners that print one block per file (bun, `claude plugin
  test`). With jest, vitest or pytest give each letter its command (`npm test -- members`).
- Read outputs: node, bun, `claude plugin test`, vitest, jest, pytest, and rtk's condensed lines.
- **Red tests count too**: never hide an exit code (`|| true`).
- A run that counts for no letter gets a `[Blueprint]` note: fix the key, or run the command as written.
- The panel keeps the newest count of each letter: in the `test` phase the main session's run takes the
  place of the ones of the parts.
- A runner it cannot read: write the counts yourself in `blueprint/checks/<stage id>--claude.json`:
  `{ "v": 1, "groups": { "A. Calendar": { "passed": 14, "total": 14, "failed": [], "source": "told", "at": "<ISO time>" } } }`.
