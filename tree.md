.
├── .claude-plugin/
│   ├── marketplace.json
│   └── plugin.json
├── assets/
│   ├── how-it-works-phone.svg
│   ├── how-it-works.js
│   ├── how-it-works.svg
│   └── logo.png
├── commands/
│   ├── blueprint.md
│   ├── convert.md
│   ├── deep-review.md
│   ├── to-md.md
│   └── update.md
├── data/
│   ├── context-questions.json
│   ├── files.json
│   └── loops.json
├── hooks/
│   ├── lib/
│   │   ├── build-gate.js
│   │   ├── card.js
│   │   ├── common.js
│   │   ├── decisions.js
│   │   ├── edits.js
│   │   ├── ignore.js
│   │   ├── parts.js
│   │   ├── phase-rules.js
│   │   ├── plan.js
│   │   ├── reader-refresh.js
│   │   ├── store-guard.js
│   │   └── vault.js
│   ├── panel/
│   │   ├── tests/
│   │   │   ├── activity.test.ts
│   │   │   ├── build-view.test.tsx
│   │   │   ├── checks.test.tsx
│   │   │   ├── decisions.test.tsx
│   │   │   ├── discussion-view.test.tsx
│   │   │   ├── entry.test.tsx
│   │   │   ├── harness.ts
│   │   │   ├── integration.accept.test.tsx
│   │   │   ├── phases.test.tsx
│   │   │   ├── plan-steps.test.tsx
│   │   │   ├── plan-view.accept.test.tsx
│   │   │   ├── plan-view.test.tsx
│   │   │   ├── reader-button.test.tsx
│   │   │   ├── reviews.test.tsx
│   │   │   ├── sessions.accept.test.tsx
│   │   │   ├── sessions.test.tsx
│   │   │   ├── shared.test.ts
│   │   │   ├── signals.test.tsx
│   │   │   ├── steady.test.tsx
│   │   │   ├── test-output.test.ts
│   │   │   ├── test-view.test.tsx
│   │   │   ├── tools.test.ts
│   │   │   └── tree-view.test.tsx
│   │   ├── activity.ts
│   │   ├── build-view.tsx
│   │   ├── checks.ts
│   │   ├── decision-edit.tsx
│   │   ├── decisions-view.tsx
│   │   ├── discussion-view.tsx
│   │   ├── folds.tsx
│   │   ├── header.tsx
│   │   ├── legend-view.tsx
│   │   ├── marks.ts
│   │   ├── notes.ts
│   │   ├── pieces.tsx
│   │   ├── places.ts
│   │   ├── plan-data.ts
│   │   ├── plan-steps.ts
│   │   ├── plan-view.tsx
│   │   ├── project.ts
│   │   ├── reader-button.tsx
│   │   ├── repo.ts
│   │   ├── review-view.tsx
│   │   ├── reviews.ts
│   │   ├── sessions-data.ts
│   │   ├── sessions-view.tsx
│   │   ├── signals.tsx
│   │   ├── stage-decisions.ts
│   │   ├── status-writer.ts
│   │   ├── test-output.ts
│   │   ├── test-view.tsx
│   │   ├── text.ts
│   │   ├── tools.ts
│   │   ├── tree-view.tsx
│   │   ├── types.ts
│   │   └── work-view.tsx
│   ├── tests/
│   │   ├── build-gate.test.js
│   │   ├── decisions.test.js
│   │   ├── file-watcher.test.js
│   │   ├── helpers.js
│   │   ├── hand-notes.test.js
│   │   ├── hooks-json.test.js
│   │   ├── json-format.test.js
│   │   ├── one-way-guard.test.js
│   │   ├── orientation.test.js
│   │   ├── parts.test.js
│   │   ├── phase-rules.test.js
│   │   ├── plan-guard.test.js
│   │   ├── reader-build.test.js
│   │   ├── reader-cli.test.js
│   │   ├── reader-files.test.js
│   │   ├── reader-hook.test.js
│   │   ├── reader-markdown.test.js
│   │   ├── reader-pages.test.js
│   │   ├── reader-search.test.js
│   │   ├── reader-serve.test.js
│   │   ├── reader.helpers.js
│   │   ├── skills-agree.test.js
│   │   ├── step-close.test.js
│   │   ├── store-convert.test.js
│   │   ├── store-decisions.test.js
│   │   ├── store-edit.test.js
│   │   ├── store-hand.test.js
│   │   ├── store-layout.test.js
│   │   ├── store-ops.test.js
│   │   ├── store-tests.test.js
│   │   ├── store.helpers.js
│   │   ├── subfolder.test.js
│   │   └── untrusted.test.js
│   ├── file-watcher.js
│   ├── hand-notes.js
│   ├── hooks.json
│   ├── one-way-guard.js
│   ├── orientation.js
│   ├── panel.tsx
│   ├── plan-guard.js
│   └── step-close.js
├── reader/
│   ├── page/
│   │   ├── fonts/
│   │   │   ├── barlow-400.woff2
│   │   │   ├── barlow-500.woff2
│   │   │   ├── barlow-600.woff2
│   │   │   ├── jetbrains-mono-400.woff2
│   │   │   ├── literata.woff2
│   │   │   └── OFL.txt
│   │   ├── vendor/
│   │   │   ├── elk.bundled.js
│   │   │   └── LICENSE-elkjs.md
│   │   ├── app.js
│   │   ├── core.js
│   │   ├── edit.css
│   │   ├── edit.js
│   │   ├── hand.js
│   │   ├── inline.js
│   │   ├── map.js
│   │   ├── markdown.js
│   │   ├── page.css
│   │   ├── page.html
│   │   ├── pieces.js
│   │   ├── search.js
│   │   └── views.js
│   ├── build.js
│   ├── cli.js
│   ├── open.js
│   ├── project.js
│   ├── serve.js
│   ├── state.js
│   └── words.js
├── skills/
│   ├── create-plan/
│   │   ├── phases/
│   │   │   ├── build.md
│   │   │   ├── corrections.md
│   │   │   ├── first_use.md
│   │   │   ├── integrate.md
│   │   │   ├── plan.md
│   │   │   ├── review.md
│   │   │   └── test.md
│   │   ├── planning.md
│   │   └── SKILL.md
│   ├── discovery/
│   │   └── SKILL.md
│   ├── docs-management/
│   │   ├── formats/
│   │   │   ├── old/
│   │   │   │   ├── checks.md
│   │   │   │   ├── context-and-plan.md
│   │   │   │   ├── decisions-folder.md
│   │   │   │   ├── plain-plan.md
│   │   │   │   ├── reviews.md
│   │   │   │   └── templates.md
│   │   │   ├── architecture.md
│   │   │   ├── checks.md
│   │   │   └── plan.md
│   │   └── SKILL.md
│   ├── get-context/
│   │   └── SKILL.md
│   ├── implementation-planning/
│   │   ├── child.md
│   │   ├── LICENSE-superpowers.txt
│   │   ├── parallel.md
│   │   └── SKILL.md
│   ├── topic-discussion/
│   │   └── SKILL.md
│   └── using-blueprint/
│       └── SKILL.md
├── store/
│   ├── cli.js
│   ├── convert.js
│   ├── files.js
│   ├── hand.js
│   ├── impact.js
│   ├── known.js
│   ├── labels.js
│   ├── layout.js
│   ├── letters.js
│   ├── missing.js
│   ├── ops.js
│   ├── panel.js
│   ├── plan-text.js
│   ├── proof.js
│   ├── read.js
│   ├── rules.js
│   ├── schema.js
│   └── to-md.js
├── types/
│   └── index.d.ts
├── .gitignore
├── LICENSE
├── package.json
├── PROGRESS.md
├── README.md
├── TEST-FINDINGS.md
└── tree.md
