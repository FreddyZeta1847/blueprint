# The test counts (docs-management §1)

**Each letter of the plan has its own tests**: a command that runs those alone, in no other letter, or the reason
it has none. That is how a red test says at once which piece is broken.

While a building stage is in `build`, `test` or `review`, every test command a session runs is matched
with the `Test (…)` of the plan's letters; the panel reads its output and writes the letter's count in the
stage's `tests.json` (a session that builds one part has its own file).

- **It counts only for the exact command**: the words of `Test (…)` in a row, then only flags (`-k smoke`),
  redirections and pipes. `python -m pytest tests/ml -q | tail -5` counts for `pytest tests/ml`;
  `pytest tests/ml/test_env.py` does not.
- **A file name** as key works only with runners that print one block per file (bun, `claude plugin
  test`). With jest, vitest or pytest give each letter its command (`npm test -- members`).
- **The command that runs everything** is of no letter: it is the plan's own (`- All tests (npm test)`, on top), and
  its count is kept apart.
- Read outputs: node, bun, `claude plugin test`, vitest, jest, pytest, and rtk's condensed lines.
- **Red tests count too**: never hide an exit code (`|| true`).
- A run that counts for no letter gets a `[Blueprint]` note: fix the key, or run the command as written.
- The panel keeps the newest count of each letter: in the `test` phase the main session's run takes the
  place of the ones of the parts.
- A runner it cannot read: `save tests` with `letter` (or `"all"`), `passed`, `total` and `failed`, the names of the red ones.
