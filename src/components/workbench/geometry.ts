import type { Component, ComponentType, TerminalRef } from '../../engine/types'

export interface TermSpot {
  x: number
  y: number
  label: string
  color: string
}

export const RED = '#e5484d'
export const BLACK = '#101314'
export const NEUTRAL = '#c9a227'

const t = (x: number, y: number, label: string, color = NEUTRAL): TermSpot => ({ x, y, label, color })

export const GEOMETRY: Record<ComponentType, { w: number; h: number; terms: Record<string, TermSpot> }> = {
  dcSupply: { w: 200, h: 160, terms: { pos: t(-40, 60, '+', RED), neg: t(40, 60, '−', BLACK) } },
  funcGen: { w: 220, h: 160, terms: { out: t(-40, 60, 'OUT', RED), gnd: t(40, 60, 'GND', BLACK) } },
  resistor: { w: 140, h: 60, terms: { a: t(-60, 0, ''), b: t(60, 0, '') } },
  pot: { w: 140, h: 160, terms: { a: t(-40, 60, 'A'), w: t(0, 60, 'W'), b: t(40, 60, 'B') } },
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
  ammeter: { w: 160, h: 140, terms: { pos: t(-40, 40, '+', RED), neg: t(40, 40, '−', BLACK) } },
  voltmeter: { w: 160, h: 140, terms: { pos: t(-40, 40, '+', RED), neg: t(40, 40, '−', BLACK) } },
  multimeter: {
    w: 180,
    h: 240,
    terms: { a: t(-60, 100, '10A', RED), com: t(0, 100, 'COM', BLACK), v: t(60, 100, 'VΩ', RED) },
  },
  scope: {
    w: 200,
    h: 140,
    terms: { ch1: t(-60, 40, 'CH1', '#ffd23f'), ch2: t(0, 40, 'CH2', '#3fd0ff'), gnd: t(60, 40, 'GND', BLACK) },
  },
}

export function rotatePoint(x: number, y: number, rot: number): [number, number] {
  if (rot === 90) return [-y, x]
  if (rot === 180) return [-x, -y]
  if (rot === 270) return [y, -x]
  return [x, y]
}

export function terminalPosition(components: Component[], ref: TerminalRef): [number, number] | null {
  const c = components.find((o) => o.id === ref.comp)
  const spot = c && GEOMETRY[c.type].terms[ref.term]
  if (!c || !spot) return null
  const [x, y] = rotatePoint(spot.x, spot.y, c.rot)
  return [c.x + x, c.y + y]
}
