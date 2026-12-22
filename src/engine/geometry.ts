import { HOLES } from './breadboard'
import type { Component, ComponentType, TerminalRef } from './types'

export interface TermSpot {
  x: number
  y: number
  label: string
  color: string
}

export const RED = '#e5484d'
export const BLACK = '#101314'
export const GREEN = '#1f9d55'
export const NEUTRAL = '#c9a227'

const t = (x: number, y: number, label: string, color = NEUTRAL): TermSpot => ({ x, y, label, color })

export const GEOMETRY: Record<ComponentType, { w: number; h: number; terms: Record<string, TermSpot> }> = {
  breadboard: {
    w: 600,
    h: 360,
    terms: Object.fromEntries(HOLES.map((hole) => [hole.id, t(hole.x, hole.y, '')])),
  },
  dcSupply: { w: 300, h: 300, terms: { neg: t(-10, 108, '−', BLACK), gnd: t(50, 108, 'GND', GREEN), pos: t(110, 108, '+', RED) } },
  funcGen: { w: 560, h: 290, terms: { out: t(110, 69, '', RED), out2: t(160, 69, '', RED), gnd: t(196, 114, 'GND', BLACK) } },
  resistor: { w: 140, h: 60, terms: { a: t(-60, 0, ''), b: t(60, 0, '') } },
  pot: { w: 200, h: 160, terms: { a: t(-60, 60, 'A'), w: t(0, 60, 'W'), b: t(60, 60, 'B') } },
  lampBoard: {
    w: 360,
    h: 160,
    terms: Object.fromEntries(
      [0, 1, 2, 3].flatMap((k) => {
        const x = -120 + 80 * k
        return [[`a${k}`, t(x - 20, 60, '', RED)], [`b${k}`, t(x + 20, 60, '', BLACK)]]
      }),
    ),
  },
  capacitor: { w: 140, h: 80, terms: { a: t(-60, 0, ''), b: t(60, 0, '') } },
  inductor: { w: 140, h: 80, terms: { a: t(-60, 0, ''), b: t(60, 0, '') } },
  diode: { w: 140, h: 60, terms: { a: t(-60, 0, ''), k: t(60, 0, '') } },
  zener: { w: 140, h: 60, terms: { a: t(-60, 0, ''), k: t(60, 0, '') } },
  led: { w: 140, h: 80, terms: { a: t(-60, 0, ''), k: t(60, 0, '') } },
  spst: { w: 140, h: 80, terms: { a: t(-60, 0, ''), b: t(60, 0, '') } },
  spdt: { w: 140, h: 100, terms: { c: t(-60, 0, 'C'), t1: t(60, -20, '1'), t2: t(60, 20, '2') } },
  dpst: {
    w: 140,
    h: 100,
    terms: { a1: t(-60, -20, ''), b1: t(60, -20, ''), a2: t(-60, 20, ''), b2: t(60, 20, '') },
  },
  dpdt: {
    w: 140,
    h: 160,
    terms: {
      c1: t(-60, -40, 'C1'), p1: t(60, -60, '1a'), q1: t(60, -20, '1b'),
      c2: t(-60, 40, 'C2'), p2: t(60, 20, '2a'), q2: t(60, 60, '2b'),
    },
  },
  pushNO: { w: 140, h: 100, terms: { a: t(-60, 20, ''), b: t(60, 20, '') } },
  pushNC: { w: 140, h: 100, terms: { a: t(-60, 20, ''), b: t(60, 20, '') } },
  ammeter: { w: 180, h: 180, terms: { pos: t(-40, 60, '+', RED), neg: t(40, 60, '−', BLACK) } },
  voltmeter: { w: 180, h: 180, terms: { pos: t(-40, 60, '+', RED), neg: t(40, 60, '−', BLACK) } },
  multimeter: {
    w: 180,
    h: 240,
    terms: { a: t(-60, 100, '10A', RED), com: t(0, 100, 'COM', BLACK), v: t(60, 100, 'VΩ', RED) },
  },
  // Front panel of the TBS1000C; the three posts sit on the CH1, CH2 and probe-ground connectors.
  scope: { w: 836, h: 399, terms: { ch1: t(151, 138, '', '#ffd23f'), ch2: t(233, 138, '', '#3fd0ff'), gnd: t(370, 160, '', BLACK) } },
}

export function rotatePoint(x: number, y: number, rot: number): [number, number] {
  if (rot === 90) return [-y, x]
  if (rot === 180) return [-x, -y]
  if (rot === 270) return [y, -x]
  return [x, y]
}

export const MIN_SCALE = 0.5
export const MAX_SCALE = 2.5
export const clampScale = (k: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, Math.round(k * 100) / 100))

export function terminalPosition(components: Component[], ref: TerminalRef): [number, number] | null {
  const c = components.find((o) => o.id === ref.comp)
  const spot = c && GEOMETRY[c.type].terms[ref.term]
  if (!c || !spot) return null
  const [x, y] = rotatePoint(spot.x, spot.y, c.rot)
  const k = c.scale ?? 1
  return [c.x + x * k, c.y + y * k]
}

/**
 * Ids of the parts with at least one leg in this breadboard. The list is also the stacking order:
 * only a part that comes after the board, so was put on top of it, can be plugged in.
 */
export function pluggedInto(components: Component[], boardId: string): string[] {
  const holes = new Set(HOLES.map((h) => terminalPosition(components, { comp: boardId, term: h.id })?.join()))
  return components
    .slice(components.findIndex((c) => c.id === boardId) + 1)
    .filter((c) => c.type !== 'breadboard' &&
      Object.keys(GEOMETRY[c.type].terms).some((term) => holes.has(terminalPosition(components, { comp: c.id, term })!.join())))
    .map((c) => c.id)
}

/** The terminal a loose wire end should jump to: the closest one within `reach` bench units. */
export function nearestTerminal(components: Component[], [x, y]: [number, number], reach: number): TerminalRef | null {
  let best: TerminalRef | null = null
  let distance = reach
  for (const c of components) {
    for (const term of Object.keys(GEOMETRY[c.type].terms)) {
      const [tx, ty] = terminalPosition(components, { comp: c.id, term })!
      const d = Math.hypot(tx - x, ty - y)
      if (d <= distance) {
        distance = d
        best = { comp: c.id, term }
      }
    }
  }
  return best
}
