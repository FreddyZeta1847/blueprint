/*
 * The skills and the README agree with the implementation loop (data/loops.json), 3.6.0, with the
 * short opening of a stage (3.6.1), with the short answers and one recap per topic (3.6.2) and with
 * a recap that names only the closest rejected option (3.6.3). It also pins the reader's words
 * (3.7.0), one version number everywhere, and the README's picture: it is the one the loops draw,
 * and the README says the same phases in words.
 *
 * The loop's last phases are data; the skills explain them in words. When the loop changes and a
 * skill is not updated, Claude reads two different rules. This test pins the key sentences of
 * 3.6.0 (Claude's simulated first use, the user's «check and publish», corrections in the same
 * stage) and refuses the old ones that would bring the old behaviour back.
 *
 * Since 4.0.0 the data is written with tools: the skills' examples are really saved here, and no skill
 * tells Claude to write a file of blueprint/ by hand (but in formats/old, for a project not converted).
 *
 * Run: node --test hooks/tests/skills-agree.test.js   (from the repository root)
 */
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');

const { draw } = require('../../assets/how-it-works');
const { makeProject, cleanup } = require('./helpers');
const { ANSWERS } = require('./store.helpers');
const { save, homeOf } = require('../../store/ops');
const { FILES, KIND } = require('../../store/schema');

test.after(cleanup);

const ROOT = path.join(__dirname, '..', '..');
const LOOPS = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'loops.json'), 'utf8')).types;
const read = (rel) => fs.readFileSync(path.join(ROOT, rel), 'utf8').replace(/\s+/g, ' ');

/** A skill's pieces: every Markdown file of its folder (3.7.1: the two long skills are split). */
function piecesOf(skill, dir = '') {
  return fs.readdirSync(path.join(ROOT, 'skills', skill, dir), { withFileTypes: true }).flatMap((e) => {
    const rel = dir ? `${dir}/${e.name}` : e.name;
    return e.isDirectory() ? piecesOf(skill, rel) : rel.endsWith('.md') ? [rel] : [];
  });
}
const readAll = (skill) => piecesOf(skill).map((f) => read(`skills/${skill}/${f}`)).join(' ');
const sizeOf = (skill, f) => fs.readFileSync(path.join(ROOT, 'skills', skill, f), 'utf8').replace(/\r\n/g, '\n').length;

const TEXTS = {
  createPlan: readAll('create-plan'),
  getContext: read('skills/get-context/SKILL.md'),
  docs: readAll('docs-management'),
  readme: read('README.md'),
  panel: read('hooks/panel/text.ts'),
  using: read('skills/using-blueprint/SKILL.md'),
  discussion: read('skills/topic-discussion/SKILL.md'),
  planning: readAll('implementation-planning'),
};

/** Sentences that described the loop before 3.6.0: none may come back. */
const OLD = [
  ['readme', 'first use (you'],
  ['readme', '*integrate* (you)'],
  ['docs', "as the user's checklist"],
  ['createPlan', 'at most 3 rounds, then the user'],
  ['createPlan', 'on round 3 with findings still open, stop and ask the user'],
  ['createPlan', 'first use (started with your own instructions'],
  ['createPlan', 'with sub-tasks such as understand, fix, test'],
  ['createPlan', 'only when the correction came from the check'],
  ['readme', 'At most 3 rounds.'],
  ['readme', 'a stop after 3 rounds'],
  ['readme', 'Until you say publish, a<br/>problem goes back to build'],
  ['panel', "phd_test: 'test verdi; se no si torna a costruire.'"],
  ['panel', "phd_review: 'revisione del lavoro; se no si torna a costruire.'"],
  ['panel', "phd_test: 'green tests; if not, back to build.'"],
  ['createPlan', 'anything that is not right — a red test, a review'],
  ['createPlan', 'test phase goes back to `build`'],
  // before 3.6.1 the opening explained the machinery: phases, the "how", a context check said aloud
  ['createPlan', 'and answer it out loud'],
  ['createPlan', 'say in one line why, and the phase is done'],
  ['createPlan', 'and **how you would do it**'],
  ['using', 'the topics, the phases and how it would do it'],
  ['using', 'you tell the user how you would do it'],
  ['using', '(topics if any, phases, how)'],
  ['discussion', 'so say so in one line and move on'],
  ['panel', 'dicendoti argomenti, fasi e come lavorerà'],
  ['panel', 'telling you topics, phases and how it will work'],
  // before 3.6.2 a discussion topic sent a summary before writing and a recap after: the same twice
  ['discussion', '### 4. Plain summary'],
  ['discussion', 'Shall I lock these?'],
  ['discussion', 'Length: about 20 lines'],
  ['discussion', '"✓ Locked." plus one line on what was saved'],
  ['using', 'At the end of every discussion, one plain summary for the user to confirm'],
  ['docs', 'tell the user it is locked ("✓ Locked.")'],
  // before 3.6.3 the recap read back every rejected option
  ['discussion', 'Every decision of the topic in one line (question, choice, why, rejected)'],
  ['readme', 'the choice and the rejected options from what was written'],
  ['panel', 'scelta e opzioni scartate da ciò che ha scritto'],
  ['panel', 'the choice and the rejected options from what it wrote'],
  // before 3.7.1 the formats were further down in the same file
  // before 3.9.0 the review waited for a press or 30 seconds, and every change made the same round
  ['createPlan', 'the panel sends them by itself'],
  ['createPlan', 'The round is always the same'],
  ['docs', '30 seconds later'],
  ['readme', 'Three rounds in a row with problems still open'],
  ['createPlan', 'whatever tool the user uses'],
  ['using', 'is decided at the opening. ##'],
  ['docs', 'format below)'],
  ['docs', 'Format below'],
  ['createPlan', '(implementation) Then work by sub-tasks'],
  // before 3.10.0 every recap waited for a yes before the next topic
  ['discussion', 'All right? Then «Hosting»'],
  ['discussion', "Never tick a topic before the user's yes"],
  ['discussion', 'the user confirmed the recap'],
  ['discussion', 'confirmed by the user before the next topic'],
  ['using', 'for the user to confirm: every decision in one line'],
  ['readme', 'recap (you)'],
  // before 3.10.0 every stage waited for an OK to open
  ['createPlan', 'Then "Shall I start?"'],
  ['createPlan', 'Shall I start?'],
  ['createPlan', "Don't start a stage without the opening and the user's OK"],
  ['createPlan', "The user's yes opens that stage"],
  ['using', 'no stage starts before its opening is confirmed'],
  ['using', 'and wait for the OK'],
  ['panel', 'Apre una tappa solo dopo il tuo OK'],
  ['panel', 'It opens a stage only after your OK'],
  ['readme', 'report (you)'],
  // before 3.10.0 the card, the plan, the first stage and both build plans each waited for a yes
  ['createPlan', 'ask whether to open the first stage'],
  ['createPlan', "The skeleton's OK alone never starts the build"],
  ['createPlan', 'Approval of both plans'],
  ['createPlan', "From the plan's OK to the user's check"],
  ['planning', 'show both complete plans and wait for the OK'],
  ['docs', 'Then both complete plans go to the user'],
  ['getContext', 'No plan before the confirmation'],
  ['readme', 'You approve both'],
  ['readme', 'to the two plans, and at the end'],
  // before 3.7.1 the page was in the person's folder
  ['docs', 'kept in `~/.claude/blueprint/reader/`'],
  ['readme', 'The page is in `~/.claude/blueprint/reader/`'],
];

/** Where an old sentence is still written, as «file: sentence» lines. */
function oldLeft(texts) {
  return OLD.filter(([file, sentence]) => texts[file].includes(sentence)).map(([file, sentence]) => `${file}: ${sentence}`);
}

test('the implementation loop ends with the user\'s check and publish; the first use is Claude\'s', () => {
  const phases = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'loops.json'), 'utf8')).types.implementation.phases;
  const last = phases[phases.length - 1];
  assert.equal(last.id, 'integrate');
  assert.equal(last.user, true);
  assert.notEqual(last.optional, true);
  assert.equal(last.back_to, 'build');
  // test and review fix in place: no going back from them (3.6.0)
  assert.equal(phases.find((p) => p.id === 'test').back_to, undefined);
  assert.equal(phases.find((p) => p.id === 'review').back_to, undefined);
  assert.equal(phases.find((p) => p.id === 'first_use').back_to, 'build');
  assert.notEqual(phases.find((p) => p.id === 'first_use').user, true);
});

test('the skills and the README say what the loop says (3.6.0)', () => {
  assert.ok(TEXTS.createPlan.includes('**Corrections.**'), 'create-plan: the Corrections bullet');
  assert.ok(TEXTS.createPlan.includes('**Publishing: the user\'s check, and the last phase.**'), 'create-plan: publishing');
  assert.ok(TEXTS.getContext.includes('is no re-planning'), 'get-context: a correction is no re-planning');
  assert.ok(TEXTS.docs.includes('its checklist in the first use'), "docs-management: the first-use lines are Claude's checklist");
  assert.ok(TEXTS.readme.includes('publishing (you)'), 'README: the loop ends with publishing (you)');
  assert.ok(TEXTS.createPlan.includes('then sample data, the real clock'), 'create-plan: an app is tried empty, then with data, with the real clock');
  assert.ok(TEXTS.readme.includes('when the project has versions'), 'README: a release only when the project has versions');
  assert.ok(TEXTS.getContext.includes('**Not for corrections.**'), 'get-context: corrections skip it');
  assert.ok(TEXTS.createPlan.includes('Three rounds in a row with the problem still there'), 'create-plan: one stop rule');
  assert.ok(TEXTS.createPlan.includes('A red test or a review finding is fixed inside its own phase'), 'create-plan: tests and reviews keep their own loop');
  assert.ok(TEXTS.createPlan.includes('A stage in `test` or `review` does not go back'), 'create-plan: re-planning from test or review is built in place');
  assert.ok(TEXTS.docs.includes('`build`, `test` or `review`, every test command'), 'docs-management: test runs count in review too');
  assert.ok(TEXTS.readme.includes('red tests and review findings are fixed inside their own phase'), 'README: the same');
});

test('from the approved plan to the first use Claude goes on by itself; a small change makes no new round (3.9.0)', () => {
  assert.ok(TEXTS.createPlan.includes('the work goes on by itself'), 'create-plan: no stop between the phases');
  assert.ok(TEXTS.createPlan.includes('**Three rounds at most**'), 'create-plan: the review ends at the third round');
  assert.ok(TEXTS.readme.includes('three rounds at most'), 'README: the same');
  assert.ok(TEXTS.createPlan.includes('**Small: just do it, in the phase you are in.**'), 'create-plan: a small change');
  assert.ok(TEXTS.using.includes('**Small things asked while a stage is open**'), 'using-blueprint: in every type of stage');
  assert.ok(TEXTS.createPlan.includes('**Under git, commit often**'), 'create-plan: no work left uncommitted');
  const { optional, when } = LOOPS.implementation.phases.find((p) => p.id === 'first_use');
  assert.ok(optional && when.includes('nothing a person could use'), 'loops.json: the first use is skipped only with nothing to use');
});

test('Blueprint plans and builds in parallel with no other plugin (3.9.0)', () => {
  const { planning, createPlan, using, readme } = TEXTS;
  assert.ok(!/superpowers:/.test(planning + createPlan + using), 'no skill of another plugin is needed');
  const licence = read('skills/implementation-planning/LICENSE-superpowers.txt');
  assert.ok(licence.includes('Copyright (c) 2025 Jesse Vincent') && licence.includes('shall be included'), 'the MIT notice travels with the skill');
  assert.ok(readme.includes('LICENSE-superpowers.txt'), 'README: the credit');
  for (const [name, text] of [['create-plan', createPlan], ['using-blueprint', using]]) assert.ok(text.includes('blueprint:implementation-planning'), name);
  assert.ok(planning.includes('`save plan`') && createPlan.includes('`save plan`'), 'one place for both sides of the plan');
  for (const words of ['claude --bg -w <part>', 'worktree-<part>', 'report-$p.md', 'Never widen the permissions']) assert.ok(planning.includes(words), words);
  for (const tool of ['`/code-review`', '`differential-review`', '`ponytail-review`', 'is not installed', 'with the Skill tool']) assert.ok(createPlan.includes(tool), `review: ${tool}`);
});

test('the opening of a stage is short and never explains the machinery (3.6.1)', () => {
  assert.ok(TEXTS.createPlan.includes('**The opening message is short.**'), 'create-plan: the short opening');
  assert.ok(TEXTS.createPlan.includes('the phase is done and you say nothing about it'), 'create-plan: a context check that passes is silent');
  assert.ok(TEXTS.using.includes('Never explain how Blueprint works either'), 'using-blueprint: hard rule 1 covers the machinery');
  assert.ok(TEXTS.discussion.includes('so move on without saying it'), 'topic-discussion: a context check that passes is silent');
});

test('answers are short: one rule for all of Blueprint, one recap per topic (3.6.2)', () => {
  assert.ok(TEXTS.using.includes('8. **Answer short.**'), 'using-blueprint: hard rule 8');
  assert.ok(TEXTS.using.includes('no second summary before it'), 'using-blueprint: one recap per topic');
  assert.ok(TEXTS.discussion.includes('### 4. Agreement — no separate summary'), 'topic-discussion: no summary before writing');
  assert.ok(TEXTS.discussion.includes('Length: about 10 lines.'), 'topic-discussion: a shorter proposal');
});

test('the recap names only the closest rejected option; doubts and risks stay in the file (3.6.3)', () => {
  assert.ok(TEXTS.discussion.includes('**only the closest rejected option** with its why'), 'topic-discussion: one rejected option');
  assert.ok(TEXTS.discussion.includes('the doubts and the accepted risks stay in the data'), 'topic-discussion: doubts stay in the data');
  const recap = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'loops.json'), 'utf8')).types.discussion.phases.find((p) => p.id === 'recap');
  assert.ok(recap.produces.includes('the closest rejected option'), 'loops.json: the recap phase says the same');
});

test('a discussion goes on from topic to topic: only the choice waits (3.10.0)', () => {
  const phase = (id) => LOOPS.discussion.phases.find((p) => p.id === id);
  assert.equal(phase('convergence').user, true);
  assert.equal(phase('recap').user, undefined);
  assert.ok(phase('recap').produces.includes('the next topic starts in the same turn'), 'loops.json');
  assert.ok(TEXTS.discussion.includes('start the next topic in the same turn'), 'topic-discussion');
  assert.ok(TEXTS.discussion.includes('Every one-way decision needs an explicit answer from the user.'), 'topic-discussion: the hard choices still wait');
  assert.ok(TEXTS.createPlan.includes('A discussion topic takes two moves'), 'create-plan: fewer moves');
  assert.ok(TEXTS.using.includes('It does not wait for a yes'), 'using-blueprint');
});

test('a stage opens by itself and stops at the first real question; a delivery closes when the user moves on (3.10.0)', () => {
  const phase = (type, id) => LOOPS[type].phases.find((p) => p.id === id);
  assert.equal(phase('quick_task', 'report').user, undefined);
  assert.equal(phase('delivery', 'deliver').user, true);
  assert.ok(phase('delivery', 'feedback').produces.includes('moves on'), 'loops.json: a delivery with no comments');
  for (const words of ['**A stage opens by itself.**', '«that\'s enough for today»', '**a delivery closes when the user moves on.**', 'still needs their explicit choice']) assert.ok(TEXTS.createPlan.includes(words), words);
  assert.ok(TEXTS.using.includes('A stage opens by itself'), 'using-blueprint');
});

test('one yes confirms the card and the plan and opens the first stage; a project shows its card first (3.10.0)', () => {
  for (const words of ['one yes confirms both', '**A project**: only the card', 'Write nothing of the plan before that yes']) assert.ok(TEXTS.getContext.includes(words), `get-context: ${words}`);
  assert.ok(TEXTS.createPlan.includes('The yes opens the first stage too'), 'create-plan');
  assert.ok(TEXTS.using.includes('one yes for both'), 'using-blueprint');
  assert.ok(TEXTS.readme.includes('one yes for both'), 'README');
});

test('the user approves the skeleton; the technical plan stops only when it changes what they approved (3.10.0)', () => {
  const plan = LOOPS.implementation.phases.find((p) => p.id === 'plan');
  assert.equal(plan.user, true);
  for (const [name, text] of [['create-plan', TEXTS.createPlan], ['implementation-planning', TEXTS.planning], ['README', TEXTS.readme], ['loops.json', plan.produces]]) assert.ok(text.includes('changes what'), name);
  assert.ok(TEXTS.planning.includes('No second OK'), 'implementation-planning: the build starts in the same turn');
});

test('what the user judges by looking always waits, and nothing stops halfway (3.10.0, review round 1)', () => {
  const report = LOOPS.quick_task.phases.find((p) => p.id === 'report');
  assert.ok(report.produces.includes('a mockup'), 'loops.json: a mockup made as a quick task');
  assert.ok(TEXTS.createPlan.includes('something to judge by looking (a mockup)'), 'create-plan: a quick task');
  assert.ok(read('skills/create-plan/phases/plan.md').includes('show real mockups with it'), 'plan.md');
  assert.ok(read('skills/create-plan/phases/build.md').includes('something to judge by looking'), 'build.md');
  assert.ok(TEXTS.createPlan.includes('Never end a turn on «now I open…»'), 'create-plan: announced is not opened');
  assert.ok(TEXTS.createPlan.includes('a new request (not a question or a small change)'), 'create-plan: a delivery');
  assert.ok(TEXTS.discussion.includes('Moving its topic opens it again'), 'topic-discussion: the last recap refused');
  for (const words of ['add it there?', 'a short confirmation (or']) assert.ok(!TEXTS.discussion.includes(words), words);
  assert.ok(!TEXTS.using.includes('one session or several in parallel'), 'using-blueprint: parallel sessions come with the skeleton');
  for (const words of ['una alla volta: un controllo', 'one at a time: a Blueprint']) assert.ok(!TEXTS.panel.includes(words), words);
});

test('the reader is explained: its folder, its command and how it is installed and removed (3.7.0)', () => {
  assert.ok(TEXTS.docs.includes('are copies: never read them as a source'), 'docs-management: no source');
  assert.ok(TEXTS.readme.includes('The page is `blueprint/reader/index.html`, in the project'), 'README: where the page is (3.7.1)');
  for (const words of ['npm install -g FreddyZeta1847/blueprint', 'npm uninstall -g blueprint-reader', '--no-open', '«Read the files»', '~/.claude/blueprint/reader/']) assert.ok(TEXTS.readme.includes(words), `README: ${words}`);
});

test('the version is the same everywhere', () => {
  const json = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
  const { version } = json('.claude-plugin/plugin.json');
  assert.equal(json('.claude-plugin/marketplace.json').plugins[0].version, version);
  assert.equal(json('package.json').version, version);
  assert.ok(TEXTS.readme.includes(`badge/version-${version}-`), 'README: the badge');
  // the README keeps no changelog (best practice): each version is in PROGRESS.md and the Releases
  assert.ok(fs.readFileSync(path.join(ROOT, 'PROGRESS.md'), 'utf8').includes(`BLUEPRINT ${version}:`), 'PROGRESS: the version');
});

test('the picture of the README is the one the loops draw, and loads nothing (3.7.0)', () => {
  const { wide, phone } = draw();
  for (const [name, drawn] of [['how-it-works.svg', wide], ['how-it-works-phone.svg', phone]]) {
    assert.ok(fs.readFileSync(path.join(ROOT, 'assets', name), 'utf8').replace(/\r\n/g, '\n') === drawn, `${name}: run node assets/how-it-works.js`);
    assert.ok(TEXTS.readme.includes(`assets/${name}"`), `README: ${name}`);
    const urls = drawn.match(/(?:href|src|url)\s*[=(]\s*["']?[^"')]{0,40}/g);
    assert.deepEqual(urls.filter((u) => !/^(?:src:)?url\((?:data:font|#)/.test(u)), [], name);
    assert.ok(!/<script|undefined|NaN/.test(drawn), name);
  }
});

test('a phase added, renamed or given to the user changes the picture', () => {
  const now = draw();
  const changes = [(l) => l.delivery.phases.push({ id: 'archive' }), (l) => { l.quick_task.phases[1].id = 'act'; }, (l) => { l.implementation.phases[3].user = true; }, (l) => { delete l.implementation.phases[5].back_to; }];
  for (const change of changes) {
    const loops = structuredClone(LOOPS);
    change(loops);
    const then = draw(loops);
    assert.ok(then.wide !== now.wide && then.phone !== now.phone, String(change));
  }
});

test('the README says every phase of every loop in words, with «(you)» where it waits', () => {
  const name = { clarify: 'context check', convergence: 'choice', first_use: 'trial run', integrate: 'publishing' };
  for (const [id, title] of [['discussion', 'Discussion**, for each topic'], ['implementation', 'Implementation**'], ['delivery', 'Delivery**'], ['quick_task', 'Quick task**']]) {
    const words = LOOPS[id].phases.map((p) => (name[p.id] || p.id) + (p.user ? (p.optional ? ' (you, optional)' : ' (you)') : '')).join(', ');
    assert.ok(TEXTS.readme.includes(`**${title}: ${words}.`), `README: ${title}: ${words}`);
  }
});

test('no sentence of the loop before 3.6.0 is left', () => {
  assert.deepEqual(oldLeft(TEXTS), []);
});

// ---------------------------------------------------------------- the pieces (3.7.1)

test('the two long skills are short maps; no piece is cut after a compaction (20,000 characters)', () => {
  assert.ok(sizeOf('create-plan', 'SKILL.md') < 10000, 'create-plan');
  assert.ok(sizeOf('docs-management', 'SKILL.md') < 8000, 'docs-management');
  for (const skill of fs.readdirSync(path.join(ROOT, 'skills'))) {
    for (const f of piecesOf(skill)) assert.ok(sizeOf(skill, f) < 20000, `${skill}/${f}`);
  }
});

test('the pieces a skill names exist, and every piece is named', () => {
  for (const skill of ['create-plan', 'docs-management']) {
    const map = read(`skills/${skill}/SKILL.md`);
    const pieces = piecesOf(skill).filter((f) => f !== 'SKILL.md');
    const named = [...`${map} ${read(`skills/${skill}/${skill === 'docs-management' ? 'formats/plan.md' : 'SKILL.md'}`)}`.matchAll(/`((?:phases|formats)\/(?:old\/)?[\w-]+\.md|planning\.md)`/g)].map((m) => m[1]);
    for (const f of named) assert.ok(pieces.includes(f), `${skill}: ${f} does not exist`);
    const inFamily = (f) => f.startsWith('phases/') && map.includes('`phases/<phase>.md`') && map.includes(`\`${path.posix.basename(f, '.md')}\``);
    for (const f of pieces) assert.ok(named.includes(f) || inFamily(f), `${skill}: nobody is told of ${f}`);
  }
});

test('every phase of an implementation after the context check has its rules, short enough to be delivered', () => {
  for (const { id } of LOOPS.implementation.phases.filter((p) => p.id !== 'clarify')) {
    // with the corrections and where the work is, they fit whole in the message of the start
    assert.ok(sizeOf('create-plan', `phases/${id}.md`) + sizeOf('create-plan', 'phases/corrections.md') <= 2400, id);
  }
});

test('a «docs-management §N» of another skill leads to a section that is there or in the map', () => {
  const map = read('skills/docs-management/SKILL.md');
  const others = ['create-plan', 'topic-discussion', 'get-context', 'using-blueprint', 'discovery'].map(readAll).join(' ') + read('commands/blueprint.md');
  const numbers = [...others.matchAll(/docs-management`? §(\d+)/g)].map((m) => m[1]);
  assert.ok(numbers.length > 2);
  for (const n of numbers) assert.ok(map.includes(`## ${n}. `), `§${n}`);
});

test('the words for people: one rule for decisions and topics, asked for wherever they are written (3.11.0)', () => {
  for (const key of ['Title', 'In short', 'More', 'Important']) assert.ok(read('skills/topic-discussion/SKILL.md').includes(`- **${key}:**`), `topic-discussion: ${key}`);
  const { fields } = KIND.decision ? { fields: KIND.decision } : {};
  assert.ok(TEXTS.discussion.includes(`at most ${fields.title.max} characters`) && TEXTS.discussion.includes(`at most ${fields.short.max} characters`), 'the lengths are the tools\' own');
  assert.match(TEXTS.docs, /at most three per stage/i);
  for (const f of ['docs-management/SKILL.md', 'topic-discussion/SKILL.md', 'create-plan/planning.md']) assert.match(read(`skills/${f}`), /someone who did not follow the work/, f);
  assert.match(read('skills/create-plan/SKILL.md'), /rewrite each topic's `text` so it says how it ended/);
});

// ---------------------------------------------------------------- the tools (4.0.0)

const jsonIn = (rel) => [...fs.readFileSync(path.join(ROOT, rel), 'utf8').matchAll(/```json\r?\n([^]*?)```/g)].map((m) => JSON.parse(m[1]));

test('the examples of the skills are saved by the tools just as they are written', () => {
  const home = homeOf(makeProject({ vault: null }).dir);
  save(home, 'context', jsonIn('skills/get-context/SKILL.md')[0]);
  save(home, 'context', { confirmed: '2026-01-02', answers: ANSWERS });
  const plan = jsonIn('skills/create-plan/planning.md')[0];
  save(home, 'stages', plan);
  assert.ok(plan.stages[0].topics.every((t) => t.text) && plan.stages.every((s) => s.goal), 'the example of a plan has its sentences');
  save(home, 'group', { id: 'gym', name: 'The gym' });
  save(home, 'element', ['app', 'server', 'database'].map((id) => ({ id, name: id, group: 'gym', kind: 'ours', words: 'It does something.' })));
  const contract = jsonIn('skills/docs-management/formats/architecture.md')[0];
  save(home, contract.kind, contract.data);
  const decision = jsonIn('skills/topic-discussion/SKILL.md')[0];
  save(home, 'decision', { ...decision.data[0], id: 'cloud-provider', depends_on: undefined });
  save(home, decision.kind, decision.data);
  const text = /```markdown\r?\n([^]*?)```/.exec(fs.readFileSync(path.join(ROOT, 'skills/docs-management/formats/plan.md'), 'utf8'))[1];
  assert.match(save(home, 'plan', { stage: 'frontend-demo', text }).text, /frontend-demo/);
  const technical = /````markdown\r?\n([^]*?)````/.exec(fs.readFileSync(path.join(ROOT, 'skills/implementation-planning/SKILL.md'), 'utf8'))[1];
  assert.match(save(home, 'plan', { stage: 'frontend-demo', text: technical.replace(/<the ids[^>]*>/, '`db-engine`') }).text, /frontend-demo/);
});

test('every kind the skills save is one the tools know, and every file has its line in the table', () => {
  const all = [...['create-plan', 'topic-discussion', 'get-context', 'using-blueprint', 'discovery', 'implementation-planning', 'docs-management'].map(readAll), read('commands/convert.md')].join(' ');
  for (const [, kind] of all.matchAll(/`save ([a-z]+)[` ]/g)) assert.ok(kind in KIND || ['stages', 'plan', 'note', 'context', 'architecture', 'review', 'change'].includes(kind), `save ${kind}`);
  const table = read('skills/docs-management/SKILL.md');
  // a stage's files go by their name, under the line of its folder
  for (const file of Object.keys(FILES)) assert.ok(table.includes(file.replace('stages/*/', '')) || /^stages\/\*\/(?:behaviour|architecture|contracts)\.json$/.test(file), file);
});

test('the panel is tried with the real loops', () => {
  const [, literal] = /LOOP_TYPES: [^=]+= (\{[^]*?\n\})/.exec(fs.readFileSync(path.join(ROOT, 'hooks', 'panel', 'tests', 'harness.ts'), 'utf8'));
  const tried = new Function(`return ${literal}`)();
  const real = Object.fromEntries(Object.entries(LOOPS).map(([type, l]) => [type, { cycle: l.cycle, phases: l.phases.map(({ id, user, optional }) => ({ id, ...(user && { user }), ...(optional && { optional }) })) }]));
  assert.deepEqual(tried, real);
});

test('nobody is told to write the data by hand, except in a project not converted yet', () => {
  const pieces = fs.readdirSync(path.join(ROOT, 'skills')).flatMap((skill) => piecesOf(skill).filter((f) => !f.startsWith('formats/old/')).map((f) => `skills/${skill}/${f}`));
  for (const f of pieces) {
    const text = read(f);
    for (const words of ['blueprint/decisions', 'context.md', 'plan.json`:', '_architecture.md', '_current-task', 'registry.json', 'Decided by:', '--details', 'foundations/']) {
      const isAllowed = f.endsWith('docs-management/SKILL.md') || f.endsWith('get-context/SKILL.md') && words === 'context.md';
      assert.ok(isAllowed || !text.includes(words), `${f}: ${words}`);
    }
  }
});

test('the check catches an old sentence put back', () => {
  const back = { ...TEXTS, readme: `${TEXTS.readme} review, first use (you see it working)` };
  assert.deepEqual(oldLeft(back), ['readme: first use (you']);
});
