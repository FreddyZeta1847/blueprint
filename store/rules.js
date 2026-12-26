/*
 * Checks a value against store/schema.js and says, in words Claude can act on, what is wrong: an
 * unknown field (with the list of the right ones), a wrong value, something needed that is missing,
 * a text too long. Pure: no files, no project.
 *
 *   problems(fields, value, { fresh, type, outside }) -> string[]
 *     fresh    a new item: what is needed must be there. A change gives only some fields
 *     type     the stage's type, for the fields that only some types have
 *     outside  the value comes from Claude: fields the tool writes by itself are refused
 *   ordered(fields, value) -> the same value with its fields in the schema's order, empty ones out
 *   fitting(fields, value) -> { value, wrong }   for who only shows it: the same value without what is
 *                                                not of its type, and a line for each thing left out
 *   oneLine(fields, value) -> the same value; only a `text` may have more than one line
 *   describe(fields, { type }) -> string   the fields of a kind, one line each
 */

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{4}-\d{2}-\d{2}(?:T\d{2}:\d{2}(?::\d{2}(?:\.\d+)?)?(?:Z|[+-]\d{2}:\d{2})?)?$/;
const SHAPES = { letter: /^[A-Z]{1,2}$/, task: /^[A-Z]{1,2}\d+$/, step: /^[A-Z]{1,2}\d+\.\d+$/ };
// one spelling in the files, both accepted from outside
const SPELLINGS = { behavior: 'behaviour' };
const spelled = (value) => SPELLINGS[value] || value;

const isRecord = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isEmpty = (v) => v === undefined || v === null || v === '' || (Array.isArray(v) && !v.length) || (isRecord(v) && !Object.keys(v).length);
const available = (spec, type) => !spec.only || !type || spec.only.includes(type);

function wrongValue(spec, value) {
  const isText = typeof value === 'string';
  switch (spec.type) {
    case 'line': return !isText ? 'must be text' : /[\r\n]/.test(value.trim()) ? 'must be on one line' : '';
    case 'text': return isText ? '' : 'must be text';
    case 'bool': return typeof value === 'boolean' ? '' : 'must be true or false';
    case 'date': return isText && DATE.test(value) ? '' : 'must be a date, YYYY-MM-DD';
    case 'time': return isText && TIME.test(value) ? '' : 'must be a time, like 2026-12-26T21:30:00Z';
    case 'id': return isText && ID.test(value) ? '' : 'must be lowercase words with dashes, like db-engine';
    case 'ref': return isText && value.trim() ? '' : `must be the id of a ${spec.to}`;
    case 'enum': return spec.values.includes(spelled(value)) ? '' : `must be one of ${spec.values.join(', ')}`;
    case 'count': return Number.isInteger(value) && value >= 0 ? '' : 'must be a whole number';
    case 'letter': case 'task': case 'step': return isText && SHAPES[spec.type].test(value) ? '' : `must be like ${{ letter: 'A', task: 'A1', step: 'A1.1' }[spec.type]}`;
    default: return '';
  }
}

function checkField(name, spec, value, opts, out) {
  if (opts.outside && spec.auto && value !== undefined) { out.push(`"${name}" is written by the tool: leave it out`); return; }
  if (isEmpty(value)) return;
  if (spec.type === 'record') {
    if (!isRecord(value)) out.push(`"${name}" must hold the fields ${Object.keys(spec.fields).join(', ')}`);
    else out.push(...problems(spec.fields, value, opts).map((p) => `${name}: ${p}`));
    return;
  }
  if (spec.type === 'list') {
    if (!Array.isArray(value)) { out.push(`"${name}" must be a list`); return; }
    value.forEach((item, i) => {
      const at = `${name}[${(spec.key && isRecord(item) && item[spec.key]) || i + 1}]`;
      if (spec.of.type !== 'record') { checkField(at, spec.of, item, opts, out); return; }
      if (!isRecord(item)) out.push(`${at} must hold the fields ${Object.keys(spec.of.fields).join(', ')}`);
      else out.push(...problems(spec.of.fields, item, opts).map((p) => `${at}: ${p}`));
    });
    return;
  }
  const wrong = wrongValue(spec, value);
  if (wrong) out.push(`"${name}" ${wrong}`);
  else if (spec.max && opts.outside && value.length > spec.max) out.push(`"${name}" has ${value.length} characters, at most ${spec.max}`);
}

function problems(fields, value, opts = {}) {
  const out = [];
  const names = Object.keys(fields).filter((n) => available(fields[n], opts.type));
  const unknown = Object.keys(value).filter((n) => !names.includes(n));
  if (unknown.length) {
    const usable = names.filter((n) => !(opts.outside && fields[n].auto));
    out.push(`no field called ${unknown.map((n) => `"${n}"`).join(', ')}; the fields are ${usable.join(', ')}`);
  }
  for (const name of names) {
    if (opts.fresh && fields[name].need && isEmpty(value[name])) out.push(`"${name}" is missing: ${fields[name].words}`);
    else checkField(name, fields[name], value[name], opts, out);
  }
  return out;
}

function orderedValue(spec, value) {
  if (spec.type === 'record') return ordered(spec.fields, value);
  if (spec.type === 'list' && Array.isArray(value)) return value.map((item) => orderedValue(spec.of, item));
  if (spec.type === 'enum') return spelled(value);
  return typeof value === 'string' ? value.replace(/\r\n?/g, '\n').trim() : value;
}

function ordered(fields, value) {
  if (!isRecord(value)) return value;
  const out = {};
  const says = (spec, v) => (spec.type === 'any' ? v !== undefined && v !== null : !isEmpty(v) && v !== false);
  for (const name of Object.keys(fields)) if (says(fields[name], value[name])) out[name] = orderedValue(fields[name], value[name]);
  for (const name of Object.keys(fields)) if (value[name] === false && fields[name].need) out[name] = false;
  // what the schema does not know is never thrown away: a newer Blueprint may have written it
  for (const name of Object.keys(value)) if (!fields[name]) out[name] = value[name];
  return out;
}

/** The tools never write a name of two lines; a file changed by hand may hold one, and names end in messages. */
function oneLine(fields, value) {
  const flat = (spec, v) => {
    if (isRecord(v)) return spec.type === 'record' ? oneLine(spec.fields, v) : v;
    if (Array.isArray(v)) return spec.type === 'list' ? v.map((x) => flat(spec.of, x)) : v;
    return typeof v === 'string' && spec.type !== 'text' && /[\r\n\v\f\u2028\u2029]/.test(v) ? v.replace(/\s+/g, ' ').trim() : v;
  };
  const out = { ...value };
  for (const name of Object.keys(fields)) if (Object.hasOwn(value, name)) out[name] = flat(fields[name], value[name]);
  return out;
}

/** One value for who shows it, or undefined when it is not of its type. */
function fitted(name, spec, value, wrong) {
  const no = (why) => { wrong.push(`"${name}" ${why}`); return undefined; };
  if (isEmpty(value)) return undefined;
  if (spec.type === 'record') { if (!isRecord(value)) return no('must hold fields'); const inner = fitting(spec.fields, value); wrong.push(...inner.wrong.map((x) => `${name}: ${x}`)); return inner.value; }
  if (spec.type === 'list') return Array.isArray(value) ? value.map((item, i) => fitted(`${name}[${i + 1}]`, spec.of, item, wrong)).filter((x) => x !== undefined) : no('must be a list');
  if (spec.type === 'bool') return typeof value === 'boolean' ? value : no('must be true or false');
  if (spec.type === 'version' || spec.type === 'any') return value;
  if (typeof value !== 'string' && typeof value !== 'number') return no('must be text');
  if (spec.type === 'date' || spec.type === 'time') return wrongValue(spec, value) ? no(wrongValue(spec, value)) : value;
  const text = String(spelled(value));
  if (spec.type === 'enum' && !spec.values.includes(text)) return no(`must be one of ${spec.values.join(', ')}`);
  return spec.type === 'text' ? text : text.replace(/\s+/g, ' '); // only a text has more than one line
}

function fitting(fields, value) {
  const wrong = [];
  const out = {};
  for (const [name, spec] of Object.entries(fields)) {
    const good = fitted(name, spec, value[name], wrong);
    if (good !== undefined) out[name] = good;
  }
  // what has an id is always linked by it, and shown with a name
  if (out.id) for (const name of ['name', 'title']) if (fields[name] && fields[name].need && !out[name]) out[name] = out.id;
  return { value: out, wrong };
}

function kindOf(spec) {
  if (spec.type === 'enum') return spec.values.join(' | ');
  if (spec.type === 'ref') return `id of a ${spec.to === 'about' ? 'area, element or contract' : spec.to}`;
  if (spec.type === 'record') return 'record';
  if (spec.type === 'list') return spec.of.type === 'record' ? 'list of records' : 'list';
  return spec.type === 'bool' ? 'true/false' : spec.type;
}

function describe(fields, { type, depth = 0 } = {}) {
  const pad = '  '.repeat(depth);
  return Object.entries(fields).filter(([, s]) => available(s, type)).map(([name, s]) => {
    const isMany = s.type === 'list' && s.of.type === 'record' && !s.auto;
    const marks = [s.need && 'needed', s.auto && 'by the tool', s.max && `at most ${s.max} characters`, isMany && (s.key ? `matched by ${s.key}` : 'given whole'), s.only && !type && `only ${s.only.join(', ')}`].filter(Boolean);
    const head = `${pad}${name} (${[kindOf(s), ...marks].join('; ')}): ${s.words}`;
    const inner = s.type === 'record' ? s.fields : s.type === 'list' && s.of.type === 'record' ? s.of.fields : null;
    return inner && depth < 3 ? `${head}\n${describe(inner, { type, depth: depth + 1 })}` : head;
  }).join('\n');
}

module.exports = { spelled, problems, ordered, fitting, oneLine, describe, isEmpty, isRecord, ID };
