/*
 * Readable copies of the data, in Markdown: for a repository's own pages, or to read it with no
 * tool. Derived and never read back: every file says so on its first line. Made by the `to-md`
 * command in blueprint/md/, which it writes again whole.
 *
 *   toMarkdown(data, lang) -> { 'context.md': text, 'plan.md': …, 'stages/x.md': …, … }
 */
const { KIND, KINDS } = require('./schema');
const { isEmpty, isRecord } = require('./rules');
const { label } = require('./labels');
const T = require('./plan-text');

const VALUES = new Set(['type', 'status', 'state', 'kind', 'by', 'source', 'outcome', 'then', 'size']);

function valueText(name, value, lang) {
  if (typeof value === 'boolean') return label(lang, value ? 'yes' : 'no', true);
  return VALUES.has(name) && /^[a-z_]+$/.test(value) ? label(lang, value, true) : String(value);
}

/** The fields of a record as `**Label:** value`; a list as bullets; records inside as a sub-list. */
function fieldsText(fields, value, lang, skip = [], by = '') {
  const L = (k) => label(lang, k);
  const names = [...Object.keys(fields), ...Object.keys(value).filter((k) => !fields[k])];
  return names.filter((n) => !skip.includes(n) && !isEmpty(value[n]) && value[n] !== false).map((n) => {
    const v = value[n];
    const inner = fields[n] && fields[n].type === 'list' ? fields[n].of.fields || {} : (fields[n] && fields[n].fields) || {};
    if (Array.isArray(v)) return `${by}- **${L(n)}:**\n${v.map((x) => (isRecord(x) ? recordText(inner, x, lang, `${by}  `) : `${by}  - ${indent(x, `${by}    `)}`)).join('\n')}`;
    if (isRecord(v)) return `${by}- **${L(n)}:**\n${fieldsText(inner, v, lang, [], `${by}  `)}`;
    return `${by}- **${L(n)}:** ${indent(valueText(n, v, lang), `${by}  `)}`;
  }).join('\n');
}

const indent = (text, pad) => String(text).split('\n').join(`\n${pad}`);

/** One record of a list: its name in bold, the rest under it. */
function recordText(fields, value, lang, by) {
  const [first, ...rest] = Object.keys(value).filter((k) => !isEmpty(value[k]) && !Array.isArray(value[k]) && !isRecord(value[k]) && value[k] !== false).filter((k) => k !== 'id' || !value.name && !value.title && !value.question);
  const texts = rest.filter((k) => value[k] !== true).map((k) => (['text', 'words', 'why'].includes(k) ? indent(value[k], `${by}  `) : `${label(lang, k).toLowerCase()}: ${indent(valueText(k, value[k], lang), `${by}  `)}`));
  const head = `${by}- **${indent(value[first] === undefined ? '' : valueText(first, value[first], lang), `${by}  `)}**${texts.length ? ` — ${texts.join(' · ')}` : ''}`;
  const lists = Object.fromEntries(Object.entries(value).filter(([, v]) => Array.isArray(v) || isRecord(v)));
  const more = fieldsText(fields, lists, lang, [], `${by}  `);
  return more ? `${head}\n${more}` : head;
}

function stageText(data, short, lang) {
  const more = data.stages[short.id] || {};
  const mine = data.decisions.decisions.filter((d) => d.stage === short.id);
  return [`# ${short.name}`, fieldsText(KIND.stages, short, lang, ['id', 'name']), fieldsText(KIND.stage, more, lang, ['topics', 'phases', 'notes']),
    ...(more.topics ? [`## ${label(lang, 'topics')}`, more.topics.map((t) => `- [${t.done ? 'x' : ' '}] **${t.title || t.name}**${t.text ? ` — ${t.text}` : ''}${t.postponed ? ` (${label(lang, 'postponed').toLowerCase()}: ${t.postponed})` : ''}`).join('\n')] : []),
    ...(mine.length ? [`## ${label(lang, 'decisions')}`, mine.map((d) => `- **${d.title}** — ${d.short || d.choice}`).join('\n')] : []),
    ...(more.notes ? [`## ${label(lang, 'notes')}`, more.notes.map((n) => recordText({}, n, lang, '')).join('\n')] : [])].filter(Boolean).join('\n\n');
}

function decisionsText(data, lang) {
  const names = { behaviour: data.decisions.areas, architecture: data.architecture.elements, contract: data.contracts.contracts };
  const nameOf = (type, id) => { const x = (names[type] || []).find((y) => y.id === id); return x ? x.name || x.title : id; };
  const out = [`# ${label(lang, 'decisions')}`];
  for (const type of [...KINDS, undefined]) {
    const of = data.decisions.decisions.filter((d) => d.type === type);
    if (!of.length) continue;
    out.push(`## ${type ? label(lang, type) : '—'}`);
    for (const about of [...new Set(of.map((d) => d.about))]) {
      out.push(`### ${nameOf(type, about)}`);
      for (const d of of.filter((x) => x.about === about)) out.push(`#### ${d.title}\n${fieldsText(KIND.decision, d, lang, ['title', 'type', 'about', 'id'])}`);
    }
  }
  return out.join('\n\n');
}

function toMarkdown(data, lang) {
  const L = (k) => label(lang, k);
  const files = {};
  if (data.context) files['context.md'] = `# ${L('context')} — ${data.context.project}\n\n${fieldsText(KIND.context, data.context, lang, ['project', 'answers'])}\n\n## ${L('answers')}\n${data.context.answers.map((a) => `- **${a.id}**${a.title ? ` (${a.title})` : ''} · ${label(lang, a.source, true)} — ${indent(a.text, '  ')}`).join('\n')}`;
  if (data.plan) {
    files['plan.md'] = `# ${L('plan')} — ${data.plan.project}\n\n${data.plan.stages.map((s, i) => `${i + 1}. [${s.name}](stages/${s.id}.md) — ${label(lang, s.type, true)}, ${label(lang, s.status, true)}`).join('\n')}`;
    for (const s of data.plan.stages) files[`stages/${s.id}.md`] = stageText(data, s, lang);
  }
  for (const [id, p] of Object.entries(data.plans)) {
    const stage = data.plan && data.plan.stages.find((s) => s.id === id);
    files[`plans/${id}.md`] = `${T.writePlain(p, { title: `${L('plan')} — ${stage ? stage.name : id}`, lang })}\n# ${L('technical')}\n\n${T.writeTechnical(p, { lang })}`;
  }
  if (data.decisions.decisions.length) files['decisions.md'] = decisionsText(data, lang);
  const { goal, defaults, groups, elements, notes } = data.architecture;
  if (elements.length || goal) files['architecture.md'] = [`# ${L('architecture')}`, fieldsText(KIND.architecture, { goal, defaults }, lang), ...groups.map((g) => `## ${g.name}\n${g.words ? `${g.words}\n\n` : ''}${elements.filter((e) => e.group === g.id).map((e) => `### ${e.name}\n${fieldsText(KIND.element, e, lang, ['id', 'name', 'group'])}`).join('\n\n')}`), ...(notes ? [fieldsText(KIND.architecture, { notes }, lang)] : [])].filter(Boolean).join('\n\n');
  const { contracts, paths } = data.contracts;
  if (contracts.length) files['contracts.md'] = [`# ${L('contracts')}`, ...contracts.map((c) => `## ${c.title}\n${fieldsText(KIND.contract, c, lang, ['id', 'title'])}`), ...paths.map((p) => `## ${p.name}\n${fieldsText(KIND.path, p, lang, ['id', 'name'])}`)].join('\n\n');
  for (const [id, d] of Object.entries(data.documents)) files[`documents/${id}.md`] = [`# ${d.title}`, d.words, ...(d.sections || []).map((s) => `${s.title ? `## ${s.title}\n\n` : ''}${s.text || ''}`)].filter(Boolean).join('\n\n');
  const first = lang === 'it' ? '<!-- Copia da leggere, fatta dai dati di blueprint/: non si modifica, si rifà con /blueprint:to-md -->' : '<!-- A copy to read, made from the data of blueprint/: do not edit it, make it again with /blueprint:to-md -->';
  return Object.fromEntries(Object.entries(files).map(([name, text]) => [name, `${first}\n${text.trim()}\n`]));
}

module.exports = { toMarkdown, indent };
