/*
 * Draws the README's «How it works» picture, twice: how-it-works.svg (wide) and how-it-works-phone.svg
 * (tall, for narrow screens). It tells what happens from a request to a plan, the loop of the stages,
 * and the loop of each type of stage, read from data/loops.json: which phases, which wait for the
 * user, and where implementation goes back; last, an implementation up close: the two plans, the
 * sessions in parallel, the merge and what follows (3.9.0). Each SVG is complete by itself (GitHub loads nothing for it): the reader's
 * fonts are inside, and the dots move with SMIL unless the person asked for less motion.
 *
 * - draw() → { wide, phone }, the two texts. Run by itself it writes them: node assets/how-it-works.js
 * hooks/tests/skills-agree.test.js fails when the files no longer say what the loops say.
 */
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const C = { bg: '#1c4fa0', grid: 'rgba(255,255,255,.12)', ink: '#f4f8ff', soft: '#cbdaf5', line: '#dce9ff', sheet: '#ffffff', navy: '#10284f', mid: '#4a5f8a', you: '#ffd479' };
const NAME = { clarify: 'context check', convergence: 'choice', first_use: 'first use', integrate: 'check & publish' };
const TYPES = [['discussion', 'Discussion', 'decide, topic by topic'], ['implementation', 'Implementation', 'build'], ['delivery', 'Delivery', 'show something'], ['quick_task', 'Quick task', 'find out, or a small fix']];
const PROBLEM = ['a problem in first use or in your check goes', 'back to build, until you say «publish»'];

// ---------------------------------------------------------------- the pieces

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');
const text = (x, y, s, o = {}) => `<text x="${x}" y="${y}" font-size="${o.size || 21}" fill="${o.fill || C.ink}" text-anchor="${o.at || 'start'}"${o.cls ? ` class="${o.cls}"` : ''}>${esc(s)}</text>`;
const line = (d, w = 2.5) => `<path d="${d}" fill="none" stroke="${C.line}" stroke-width="${w}"/>`;
const arrow = (d, o = {}) => `<path d="${d}" fill="none" stroke="${o.you ? C.you : C.line}" stroke-width="2.5"${o.dash ? ' stroke-dasharray="7 7"' : ''} marker-end="url(#${o.you ? 'y' : 'm'})"/>`;
const dashed = (d) => arrow(d, { dash: true });
const dot = (x, y, r, isYou) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${isYou ? C.you : C.sheet}" stroke="${C.bg}" stroke-width="4"/>`;

/** A dot that runs along a path; hidden until it starts, or it would wait in the corner. */
const run = (d, seconds, r, begin = 0) => `<circle class="run" r="${r}" fill="${C.you}" visibility="hidden"><set attributeName="visibility" to="visible" begin="${begin}s"/><animateMotion dur="${seconds}s" begin="${begin}s" repeatCount="indefinite" path="${d}"/></circle>`;

function badge(x, y, s) {
  const w = s.length * 9.4 + 28;
  return `<rect x="${x - w / 2}" y="${y - 16}" width="${w}" height="32" rx="16" fill="${C.you}"/>${text(x, y + 7, s, { size: 19, fill: C.navy, at: 'middle', cls: 'b' })}`;
}

/** A white sheet: a title, its small lines, and what it waits for on its lower edge. */
function sheet(x, y, w, h, title, subs, you) {
  const lines = [].concat(subs);
  const top = y + h / 2 - lines.length * 12 + (you ? -2 : 6);
  const corner = `<path d="M${x + 10} ${y + 26}V${y + 10}H${x + 26}" fill="none" stroke="${C.bg}" stroke-width="2"/>`;
  const small = lines.map((s, i) => text(x + w / 2, top + 27 + i * 23, s, { size: 19, fill: C.mid, at: 'middle' })).join('');
  return `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${C.sheet}"/>${corner}${text(x + w / 2, top, title, { size: 26, fill: C.navy, at: 'middle', cls: 't' })}${small}${you ? badge(x + w / 2, y + h, you) : ''}`;
}
const ghost = (x, y, w, h, title, sub) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="none" stroke="${C.line}" stroke-width="2.5" stroke-dasharray="7 7"/>${text(x + w / 2, y + h / 2 - 2, title, { size: 24, at: 'middle', cls: 't' })}${text(x + w / 2, y + h / 2 + 24, sub, { size: 19, at: 'middle', fill: C.soft })}`;
const diamond = (x, y, w, h, s) => `<path d="M${x} ${y - h}L${x + w} ${y}L${x} ${y + h}L${x - w} ${y}Z" fill="${C.sheet}"/>${text(x, y + 9, s, { size: 27, fill: C.navy, at: 'middle', cls: 't' })}`;

/** A point of the loop of the stages, with its words `dy` below (or above) it. */
function station(x, y, s, dy, o = {}) {
  const tx = x + (o.dx || 0);
  const at = o.at || 'middle';
  return `${dot(x, y, 14, o.you)}${text(tx, y + dy, s, { size: 23, at, cls: 'b', fill: o.you ? C.you : C.ink })}${o.sub ? text(tx, y + dy + 24, o.sub, { size: 19, at, fill: o.you ? C.you : C.soft }) : ''}`;
}

const phasesOf = (loops, id) => loops[id].phases.map((p) => ({ ...p, name: NAME[p.id] || p.id.replace(/_/g, ' '), who: p.user ? (p.optional ? 'you, optional' : 'you') : '' }));
/** [from, to] of every phase that can send the work back. */
const backsOf = (phases) => phases.flatMap((p, i) => (p.back_to ? [[i, phases.findIndex((q) => q.id === p.back_to)]] : []));

// ---------------------------------------------------------------- the wide one

function wideStart() {
  const ways = [[184, 'tiny'], [464, 'fits the plan'], [752, 'new work']];
  return [
    text(64, 84, 'How Blueprint works', { size: 40, cls: 't' }),
    sheet(64, 124, 250, 110, 'Your request', 'in your own words'), arrow('M314 179H400'),
    sheet(410, 124, 350, 110, 'get-context', ['what does a plan need to know?', 'asks only what is missing']), arrow('M760 179H852'),
    diamond(960, 179, 102, 67, 'Size?'),
    dashed('M189 234V316'), text(205, 282, 'code Claude does not know', { size: 19, fill: C.soft }), ghost(64, 326, 250, 84, 'Discovery', 'reads it first'), dashed('M314 368H585V244'),
    line('M960 246V463M183 462H961'), ...ways.map(([x, s]) => arrow(`M${x} 462V506`) + text(x + 14, 450, s, { size: 22, cls: 'b' })),
    ghost(64, 516, 240, 100, 'One line', 'and do it: no files'),
    sheet(344, 516, 240, 100, 'Re-plan', 'before → after', 'you confirm'),
    sheet(624, 516, 256, 100, 'Context card', 'what the plan rests on', 'you confirm'), arrow('M880 566H906'),
    sheet(916, 516, 220, 100, 'create-plan', 'the stages', 'you confirm'),
  ];
}

function wideCircuit() {
  const [y, r, x0, x1] = [800, 90, 250, 950];
  const low = y + 2 * r;
  const d = `M${x1} ${y}A${r} ${r} 0 0 1 ${x1} ${low}H${x0}A${r} ${r} 0 0 1 ${x0} ${y}H${x1}`;
  return [
    line(d, 5), arrow(`M1026 632V700H972V${y - 18}`), arrow(`M464 632V700H932V${y - 18}`),
    text(600, y + 84, 'The loop of the stages', { size: 32, at: 'middle', cls: 't' }), text(600, y + 116, 'until the plan is done', { at: 'middle', fill: C.soft }),
    station(x1, y, 'Open a stage', 44, { you: true, at: 'end', sub: 'you say OK' }), station(x1, low, 'Which type?', 44), station(600, low, 'Run the loop of its type', 44),
    station(x0, low, 'Close it', 44, { sub: 'the result is written' }), station(x0 + 60, y, 'Next stage', 44, { at: 'start', dx: -14 }),
    dashed(`M${x0 - r} ${y + r}H92V${y + 42}`), text(92, y + 28, 'done', { size: 23, at: 'middle', cls: 'b' }), text(92, y + 2, 'the last one:', { size: 20, at: 'middle', fill: C.soft }),
    dashed(`M400 ${y}V640`), text(386, 742, 'something changes', { size: 20, at: 'end', fill: C.soft }),
    run(d, 12, 10), arrow(`M600 ${low + 56}V${low + 92}`),
  ];
}

function wideRail(loops, [id, title, sub], y, i) {
  const phases = phasesOf(loops, id);
  const xs = phases.map((_, k) => 372 + k * 120);
  const last = xs[xs.length - 1];
  const arc = (from, to, h, o) => arrow(`M${from} ${y - 18}C${from} ${y - h},${to} ${y - h},${to} ${y - 20}`, { dash: true, ...o });
  const stops = phases.map((p, k) => dot(xs[k], y, 13, p.user) + text(xs[k], y + 38, p.name, { size: 20, at: 'middle', fill: p.user ? C.you : C.ink }) + (p.who ? text(xs[k], y + 60, p.who, { size: 18, at: 'middle', fill: C.you }) : ''));
  const backs = id === 'implementation' ? backsOf(phases) : [];
  const back = backs.map(([from, to], k) => arc(xs[from], xs[to] + 12 - k * 20, 58 + k * 34, { you: true }));
  const why = backs.length ? text((xs[backs[0][1]] + last) / 2, y - 92, PROBLEM.join(' '), { size: 19, at: 'middle', fill: C.you }) : '';
  const each = loops[id].cycle === 'per_step' ? arc(last, xs[0], 62) + text((last + xs[0]) / 2, y - 60, 'for each topic', { size: 19, at: 'middle', fill: C.soft }) : '';
  const d = `M${xs[0]} ${y}H${last}`;
  return [text(64, y, title, { size: 27, cls: 't' }), text(64, y + 28, sub, { size: 19, fill: C.soft }), line(d, 5), ...stops, ...back, why, each, run(d, 5 + phases.length * 0.6, 6, i * 0.7)].join('');
}

const legend = (x, y) => `<circle cx="${x}" cy="${y - 8}" r="10" fill="${C.you}"/>${text(x + 20, y - 1, 'waits for you', { size: 20, fill: C.you })}`;

const INSIDE = {
  plans: ['Two plans', ['plain: A, B…', 'technical: A1, A2…'], 'you confirm'],
  merge: ['Main session', ['checks each part', 'and merges it']],
  then: [['Test', ['every group,', 'on the merged work']], ['Review', ['fixes at once,', '3 rounds at most']], ['First use', ['Claude uses it', 'like a person']], ['Check & publish', ['you try it'], 'you say «publish»']],
};

/** An implementation up close (3.9.0): one background session per independent part, then the rest by itself. */
function wideInside(y) {
  const [top, row] = [y + 92, y + 372];
  const then = INSIDE.then.map(([t, subs, you], i) => sheet(64 + i * 281, row, 229, 124, t, subs, you) + (i ? arrow(`M${64 + i * 281 - 52} ${row + 62}H${64 + i * 281 - 10}`) : ''));
  const way = (s) => `M284 ${top + 96}H330V${s}H392`;
  const on = (s) => `M692 ${s}H738V${top + 96}H790`;
  return [
    text(64, y, 'Inside an implementation', { size: 32, cls: 't' }), text(64, y + 34, 'after your OK on the plans it goes on by itself, up to your check', { fill: C.soft }),
    sheet(64, top + 36, 220, 120, ...INSIDE.plans), arrow(way(top + 42)), arrow(way(top + 150)),
    sheet(402, top, 290, 84, 'Session · part A', 'its own folder and branch'), sheet(402, top + 108, 290, 84, 'Session · part B', 'ticks, tests, report'),
    text(547, top + 220, 'one part only: one session', { size: 19, at: 'middle', fill: C.soft }),
    arrow(on(top + 42)), arrow(on(top + 150)), sheet(800, top + 36, 336, 120, ...INSIDE.merge),
    arrow(`M968 ${top + 156}V${row - 34}H178V${row - 10}`), ...then,
    ...[top + 42, top + 150].map((s) => run(`${way(s)}H692H738V${top + 96}H968V${row - 34}H178V${row + 62}H1021`, 14, 8)),
    text(64, row + 226, 'You ask for something midway', { size: 26, cls: 't' }), ghost(490, row + 176, 280, 84, 'A small request', 'done at once, the plan stays'), sheet(806, row + 176, 330, 84, 'Re-plan', 'before → after', 'you confirm'),
  ];
}

function wide(loops) {
  const rails = TYPES.map((t, i) => wideRail(loops, t, [1228, 1432, 1560, 1690][i], i));
  return svg(1200, 2530, [...wideStart(), ...wideCircuit(), text(64, 1120, 'The loop of each type', { size: 32, cls: 't' }), legend(1008, 1120), ...rails, ...wideInside(1850)]);
}

// ---------------------------------------------------------------- the tall one, for phones

function phoneStart() {
  const ways = [[580, 'tiny'], [724, 'fits the plan'], [874, 'new work']];
  return [
    text(24, 58, 'How Blueprint works', { size: 34, cls: 't' }),
    sheet(24, 86, 206, 100, 'Your request', 'in your own words'), dashed('M230 136H252'), ghost(262, 86, 194, 100, 'Discovery', 'unknown code: first'), dashed('M359 186V222'), arrow('M122 186V222'),
    sheet(24, 232, 432, 110, 'get-context', ['what does a plan need to know?', 'asks only what is missing']), arrow('M240 342V374'),
    diamond(240, 432, 92, 50, 'Size?'), line('M148 432H44V875'), ...ways.map(([y, s]) => arrow(`M44 ${y}H88`) + text(98, y - 54, s, { size: 22, cls: 'b' })),
    ghost(98, 542, 358, 76, 'One line', 'and do it: no files'),
    sheet(98, 682, 358, 84, 'Re-plan', 'before → after', 'you confirm'),
    sheet(98, 832, 358, 84, 'Context card', 'what the plan rests on', 'you confirm'), arrow('M277 932V958'),
    sheet(98, 968, 358, 84, 'create-plan', 'the stages', 'you confirm'),
  ];
}

function phoneCircuit() {
  const [x0, x1, y, low, r] = [64, 416, 1180, 1520, 70];
  const d = `M240 ${y}H${x1 - r}A${r} ${r} 0 0 1 ${x1} ${y + r}V${low - r}A${r} ${r} 0 0 1 ${x1 - r} ${low}H${x0 + r}A${r} ${r} 0 0 1 ${x0} ${low - r}V${y + r}A${r} ${r} 0 0 1 ${x0 + r} ${y}H240`;
  return [
    line(d, 5), arrow(`M277 1068V1120H228V${y - 18}`), arrow(`M456 724H468V1140H252V${y - 18}`), dashed(`M130 ${y}V1096`), text(68, 1082, 'something changes:', { size: 19, fill: C.soft }), text(142, 1112, 're-plan', { size: 19, fill: C.soft }),
    station(240, y, 'Open a stage', 42, { you: true, sub: 'you say OK' }), station(x1, y + 130, 'Which type?', 8, { at: 'end', dx: -26 }), station(x0, y + 130, 'Next stage', 8, { at: 'start', dx: 26 }),
    text(240, y + 196, 'The loop of the stages', { size: 28, at: 'middle', cls: 't' }), text(240, y + 226, 'until the plan is done', { size: 19, at: 'middle', fill: C.soft }),
    station(300, low, 'Run the loop', -46, { sub: 'of its type' }), station(x0 + r, low, 'Close it', -46, { dx: 6, sub: 'and write it' }),
    dashed(`M${x0 + 20} ${low - 18}V${low + 56}`), text(x0 + 36, low + 54, 'the last one: done', { size: 20, fill: C.soft }), arrow(`M300 ${low + 18}V${low + 92}`), run(d, 12, 9),
  ];
}

function phoneRail(loops, [id, title], x, y, i) {
  const phases = phasesOf(loops, id);
  const ys = phases.map((_, k) => y + 52 + k * 60);
  const last = ys[ys.length - 1];
  const arc = (from, to, w, o) => arrow(`M${x - 14} ${from}C${x - w} ${from},${x - w} ${to},${x - 16} ${to}`, { dash: true, ...o });
  const stops = phases.map((p, k) => dot(x, ys[k], 12, p.user) + text(x + 26, ys[k] + 7 - (p.who ? 5 : 0), p.name, { size: 20, fill: p.user ? C.you : C.ink }) + (p.who ? text(x + 26, ys[k] + 22, p.who, { size: 17, fill: C.you }) : ''));
  const backs = id === 'implementation' ? backsOf(phases) : [];
  const back = backs.map(([from, to], k) => arc(ys[from], ys[to] + 8 - k * 16, 34 + k * 22, { you: true }));
  const why = backs.length ? ['a problem in first use', 'or in your check goes', 'back to build, until', 'you say «publish»'].map((s, k) => text(x - 22, last + 54 + k * 22, s, { size: 18, fill: C.you })).join('') : '';
  const each = loops[id].cycle === 'per_step' ? arc(last, ys[0], 44) + text(x - 22, last + 54, 'for each topic', { size: 18, fill: C.soft }) : '';
  const d = `M${x} ${ys[0]}V${last}`;
  return [text(x - 22, y, title, { size: 24, cls: 't' }), line(d, 5), ...stops, ...back, why, each, run(d, 5 + phases.length * 0.6, 6, i * 0.7)].join('');
}

function phoneInside(y) {
  const top = y + 206;
  const down = (from, to) => arrow(`M240 ${from}V${to}`);
  const then = [INSIDE.merge, ...INSIDE.then].map(([t, subs, you], i) => down(top + (i ? 142 + i * 142 : 116), top + 172 + i * 142) + sheet(98, top + 182 + i * 142, 284, 100, t, subs, you));
  const low = top + 182 + 5 * 142 + 34;
  return [
    text(24, y, 'Inside an implementation', { size: 28, cls: 't' }), text(24, y + 30, 'after your OK on the plans it goes on', { size: 19, fill: C.soft }), text(24, y + 54, 'by itself, up to your check', { size: 19, fill: C.soft }),
    sheet(98, y + 68, 284, 108, ...INSIDE.plans), arrow(`M126 ${y + 176}V${top - 8}`), arrow(`M354 ${y + 176}V${top - 8}`),
    sheet(24, top, 208, 92, 'Session', ['part A, its own', 'folder and branch']), sheet(248, top, 208, 92, 'Session', ['part B: ticks,', 'tests, report']),
    line(`M126 ${top + 92}V${top + 116}H354V${top + 92}`), text(256, top + 148, 'one part: one session', { size: 18, fill: C.soft }),
    ...then, text(24, low, 'You ask for something midway', { size: 24, cls: 't' }),
    ghost(24, low + 24, 208, 96, 'Small request', 'done at once'), sheet(248, low + 24, 208, 96, 'Re-plan', 'before → after', 'you confirm'),
  ];
}

function phone(loops) {
  const at = [[48, 1740], [288, 1740], [48, 2360], [288, 2360]];
  return svg(480, 4090, [...phoneStart(), ...phoneCircuit(), text(24, 1654, 'The loop of each type', { size: 28, cls: 't' }), legend(34, 1694), ...TYPES.map((t, i) => phoneRail(loops, t, ...at[i], i)), ...phoneInside(2780)]);
}

// ---------------------------------------------------------------- the file

function style() {
  const face = (family, weight, file) => `@font-face{font-family:'${family}';font-weight:${weight};src:url(data:font/woff2;base64,${fs.readFileSync(path.join(ROOT, 'reader', 'page', 'fonts', `${file}.woff2`)).toString('base64')}) format('woff2')}`;
  return `<style>${face('B', 400, 'barlow-400')}${face('B', 600, 'barlow-600')}${face('L', '200 900', 'literata')}text{font-family:B,'Segoe UI',sans-serif}.t{font-family:L,Georgia,serif;font-weight:600}.b{font-weight:600}@media (prefers-reduced-motion:reduce){.run{display:none}}</style>`;
}

function svg(w, h, parts) {
  const head = (id, color) => `<marker id="${id}" viewBox="0 0 10 10" refX="8" refY="5" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="${color}"/></marker>`;
  const defs = `<defs>${style()}<pattern id="g" width="32" height="32" patternUnits="userSpaceOnUse"><path d="M32 0H0V32" fill="none" stroke="${C.grid}"/></pattern>${head('m', C.line)}${head('y', C.you)}</defs>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" role="img"><title>How Blueprint works: from a request to a plan, the loop of the stages, the loop of each type of stage, and an implementation up close</title>${defs}<rect width="${w}" height="${h}" fill="${C.bg}"/><rect width="${w}" height="${h}" fill="url(#g)"/>\n${parts.join('\n')}\n</svg>\n`;
}

function draw(loops = JSON.parse(fs.readFileSync(path.join(ROOT, 'data', 'loops.json'), 'utf8')).types) {
  return { wide: wide(loops), phone: phone(loops) };
}

module.exports = { draw };

if (require.main === module) {
  const { wide: w, phone: p } = draw();
  fs.writeFileSync(path.join(__dirname, 'how-it-works.svg'), w);
  fs.writeFileSync(path.join(__dirname, 'how-it-works-phone.svg'), p);
}
