/*
 * The panel's visual vocabulary, from the approved mockup D: colours, the status glyphs used in
 * text rows (state is never colour alone), and small SVG documents — status mark, segmented
 * phase bar, pill, phase rail, progress bar, context bar. Each function returns a whole <svg>.
 */
import type { PhaseState } from './types'

export const C = {
  ink: '#ECEBE8', muted: '#A9A7A0', faint: '#5E5C57', line: '#3A3936', surface: '#2E2D2A',
  accent: '#6AA5FA', accentSoft: '#22324A', amber: '#E5AC52', amberSoft: '#3D2F18', hole: '#1B1B1A',
  /** the line of a child session's steps (the mother's is `muted`): never a state colour */
  teal: '#4FB8A8', tealSoft: '#1D3532',
  /** a failed test or a high-severity problem: always next to words, never colour alone */
  coral: '#EE8A6E',
  /** tests all passed: always next to the fraction in words, so never colour alone */
  green: '#5DBB7A',
}
const FONT = 'font-family="system-ui, -apple-system, Segoe UI, sans-serif"'

/** The state of a phase, or how a check went: it held, it failed, nobody tried it. */
export type Mark = PhaseState | 'ok' | 'fail' | 'untried'

export const GLYPH: Record<Mark, string> = { done: '✓', running: '●', stopped: '!', todo: '○', skipped: '–', ok: '✓', fail: '✕', untried: '?' }

const doc = (w: number, h: number, body: string) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>`
/**
 * An Svg's source with its own size said to the surface. The desktop draws it as an image: without a
 * size it is 0 px high until it loads, the pane gets shorter for a moment and the view is pushed up.
 */
export function sized(source: string): { source: string; width: number; height: number } {
  const [, w, h] = /width="([\d.]+)" height="([\d.]+)"/.exec(source) ?? []
  return { source, width: Number(w), height: Number(h) }
}
export const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')

/** What is drawn inside a ring, and its colour: a tick, a dash, a cross; a dashed ring is empty. */
const RINGS: Partial<Record<Mark, [string, (cx: number, cy: number) => string]>> = {
  done: [C.muted, (cx, cy) => `M${cx - 3.2} ${cy} l2.2 2.4 l4.2 -4.6`],
  ok: [C.green, (cx, cy) => `M${cx - 3.2} ${cy} l2.2 2.4 l4.2 -4.6`],
  skipped: [C.muted, (cx, cy) => `M${cx - 3} ${cy} h6`],
  fail: [C.coral, (cx, cy) => `M${cx - 2.6} ${cy - 2.6} l5.2 5.2 m0 -5.2 l-5.2 5.2`],
  untried: [C.amber, () => ''],
}

/** The mark's shapes centred on (cx, cy): ring+tick, filled ring, amber "!", hollow ring. */
export function markShape(cx: number, cy: number, state: Mark, r = 7): string {
  const ring = RINGS[state]
  if (ring) {
    const inside = ring[1](cx, cy)
    return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${ring[0]}" stroke-width="1.5"${inside ? '' : ' stroke-dasharray="2.5 2.5"'}/>` +
      (inside ? `<path d="${inside}" fill="none" stroke="${ring[0]}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>` : '')
  }
  if (state === 'running') return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${C.accent}"/><circle cx="${cx}" cy="${cy}" r="${r - 4}" fill="${C.hole}"/>`
  if (state === 'stopped') return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${C.amber}"/><text x="${cx}" y="${cy + 4}" font-size="11" font-weight="700" fill="${C.hole}" text-anchor="middle" ${FONT}>!</text>`
  return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none" stroke="${C.faint}" stroke-width="1.5"/>`
}

const SEG_FILL: Record<PhaseState, string> = { done: C.muted, skipped: C.line, running: C.accent, stopped: C.amber, todo: C.line }

/** Segmented bar, one segment per phase or topic; a done stage gets the ticked circle after it. */
export function barSvg(segments: PhaseState[], width = 120, tick = false): string {
  const n = Math.max(segments.length, 1); const gap = 3; const seg = (width - gap * (n - 1)) / n
  const rects = segments.map((s, i) => `<rect x="${i * (seg + gap)}" y="5" width="${seg}" height="6" rx="2" fill="${SEG_FILL[s]}"/>`).join('')
  return doc(width + (tick ? 26 : 0), 16, rects + (tick ? markShape(width + 14, 8, 'done', 7) : ''))
}

export function pillSvg(label: string, tone: 'amber' | 'accent' | 'teal' | 'muted'): string {
  const w = Math.round(label.length * 6.6 + 18)
  const [fg, bg] = tone === 'amber' ? [C.amber, C.amberSoft] : tone === 'accent' ? [C.accent, C.accentSoft] : tone === 'teal' ? [C.teal, C.tealSoft] : [C.muted, C.surface]
  return doc(w, 20, `<rect x="0" y="1" width="${w}" height="18" rx="9" fill="${bg}"/><text x="${w / 2}" y="14" font-size="11" font-weight="600" fill="${fg}" text-anchor="middle" ${FONT}>${esc(label)}</text>`)
}

/**
 * Phase rail of an open stage: one mark per phase on a line. The phase the user looks at with the
 * arrows gets a dashed ring; its name is in the ◀ ▶ line under the rail, not drawn here twice.
 * The line between two done phases is muted, so the way already walked shows.
 */
export function railSvg(phases: { state: PhaseState }[], width = 300, chosen?: number): string {
  const n = Math.max(phases.length, 2); const x0 = 11; const step = (width - 22) / (n - 1)
  const walked = phases.filter(p => p.state === 'done' || p.state === 'skipped').length
  const ring = chosen === undefined ? ''
    : `<circle cx="${x0 + step * chosen}" cy="12" r="10.5" fill="none" stroke="${C.ink}" stroke-width="1.2" stroke-dasharray="2 2"/>`
  return doc(width, 24,
    `<line x1="${x0}" y1="12" x2="${x0 + step * (n - 1)}" y2="12" stroke="${C.line}" stroke-width="1.5"/>` +
    (walked > 0 ? `<line x1="${x0}" y1="12" x2="${x0 + step * Math.min(walked, n - 1)}" y2="12" stroke="${C.muted}" stroke-width="1.5"/>` : '') +
    phases.map((p, i) => markShape(x0 + step * i, 12, p.state, p.state === 'running' || p.state === 'stopped' ? 7 : 5)).join('') + ring)
}

/** The guide under a row's mark, beside its children: stretched to whatever height they take. */
export function stepLineSvg(line: string): string {
  // a plain stroke that may be stretched to any height (preserveAspectRatio none)
  return `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="20" viewBox="0 0 18 20" preserveAspectRatio="none">` +
    `<line x1="9" y1="0" x2="9" y2="20" stroke="${line}" stroke-width="2"/></svg>`
}

/** The mark of a row (18×20). */
export function signSvg(state: Mark): string {
  return doc(18, 20, markShape(9, 10, state, state === 'running' || state === 'stopped' ? 7 : 6))
}

/** A topic's own small rail: one dot per phase of the discussion, done, current or to do. */
export function topicRailSvg(states: PhaseState[]): string {
  // small dots read as shapes, not marks: no tick inside (it looked like «Ø»)
  const step = 14
  const dot = (s: PhaseState, i: number) => {
    const cx = 7 + i * step
    if (s === 'done' || s === 'skipped') return `<circle cx="${cx}" cy="7" r="4.5" fill="${C.muted}"/>`
    if (s === 'running') return `<circle cx="${cx}" cy="7" r="4.5" fill="${C.hole}" stroke="${C.accent}" stroke-width="2.2"/>`
    if (s === 'stopped') return `<circle cx="${cx}" cy="7" r="5.5" fill="${C.amber}"/><text x="${cx}" y="10.5" font-size="9" font-weight="800" fill="${C.hole}" text-anchor="middle" ${FONT}>!</text>`
    return `<circle cx="${cx}" cy="7" r="4" fill="${C.hole}" stroke="${C.faint}" stroke-width="1.5"/>`
  }
  const line = `<line x1="7" y1="7" x2="${7 + (states.length - 1) * step}" y2="7" stroke="${C.line}" stroke-width="1"/>`
  return doc(Math.max(states.length, 1) * step, 14, line + states.map(dot).join(''))
}

/**
 * One bead per Task of a letter (work tree): filled grey when done, a ring in the state's colour
 * while in progress or stopped, hollow when to do — the shapes differ, not only the colours.
 */
export function beadsSvg(states: PhaseState[]): string {
  const step = 12
  const bead = (s: PhaseState, i: number) => {
    const cx = 6 + i * step
    if (s === 'done') return `<circle cx="${cx}" cy="6" r="4" fill="${C.muted}"/>`
    if (s === 'stopped') return `<circle cx="${cx}" cy="6" r="5" fill="${C.amber}"/><text x="${cx}" y="9" font-size="8" font-weight="800" fill="${C.hole}" text-anchor="middle" ${FONT}>!</text>`
    if (s === 'running') return `<circle cx="${cx}" cy="6" r="3.5" fill="none" stroke="${C.accent}" stroke-width="2"/>`
    return `<circle cx="${cx}" cy="6" r="3.5" fill="none" stroke="${C.faint}" stroke-width="1.5"/>`
  }
  return doc(Math.max(states.length, 1) * step, 12, states.map(bead).join(''))
}

/** Header progress: done stages muted, the current one blue (amber when stopped). */
export function progressSvg(done: number, total: number, stopped: boolean, width = 320): string {
  const t = Math.max(total, 1); const unit = width / t
  return doc(width, 6, `<rect x="0" y="1" width="${width}" height="4" rx="2" fill="${C.line}"/>` +
    `<rect x="0" y="1" width="${unit * done}" height="4" rx="2" fill="${C.muted}"/>` +
    (done < t ? `<rect x="${unit * done}" y="1" width="${unit / 2}" height="4" rx="2" fill="${stopped ? C.amber : C.accent}"/>` : ''))
}

export function contextBarSvg(percent: number, width = 60): string {
  const p = Number.isFinite(percent) ? Math.min(Math.max(percent, 0), 100) : 0
  return doc(width, 6, `<rect x="0" y="1" width="${width}" height="4" rx="2" fill="${C.line}"/><rect x="0" y="1" width="${width * p / 100}" height="4" rx="2" fill="${p > 70 ? C.amber : C.muted}"/>`)
}

/** Text fallback of a bar for surfaces without Svg: ■ done, ▶ running, ! stopped, □ todo. */
export function barText(segments: PhaseState[]): string {
  return segments.map(s => (s === 'done' ? '■' : s === 'running' ? '▶' : s === 'stopped' ? '!' : s === 'skipped' ? '–' : '□')).join('')
}
