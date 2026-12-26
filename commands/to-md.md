---
description: "Write readable Markdown copies of Blueprint's data (plan, stages, decisions, architecture, contracts, documents) in blueprint/md/"
---

# /blueprint:to-md

<!--
Header comment: readable copies of the JSON data, for who wants to open them in an editor, share them or
read them on GitHub. store/to-md.js writes them; nothing reads them back.
-->

Run `node "${CLAUDE_PLUGIN_ROOT}/store/cli.js" to-md` in the project's folder (the plugin's folder is one up from this
file). It writes `blueprint/md/` again from scratch: the context, the plan, one file per stage, one per building plan, the
decisions, the architecture, the contracts and the documents.

Tell the user where they are, in one line, and that they are copies: a change made there is not read by
Blueprint, and the next run writes over it.
