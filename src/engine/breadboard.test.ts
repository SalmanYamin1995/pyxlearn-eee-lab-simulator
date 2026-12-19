import { describe, expect, it } from 'vitest'
import { Simulator } from './simulator'
import { circuit } from './testUtils'
import type { Circuit } from './types'

function read(c: Circuit) {
  const sim = new Simulator()
  sim.setCircuit(c)
  sim.advance(0.5)
  return sim.readings.d.value
}

const bench = (wires: string[]) => {
  const c = circuit(
    {
      bb: ['breadboard'], v: ['dcSupply', { voltage: 10 }], d: ['multimeter', { mode: 'dcv' }],
      r1: ['resistor', { resistance: 1000 }], r2: ['resistor', { resistance: 1000 }],
    },
    wires,
  )
  // Everything but the board and its resistors sits well away from the holes.
  c.components[1].x = -2000
  c.components[2].x = 2000
  c.components[3].y = 2000
  c.components[4].y = 3000
  return c
}

describe('breadboard', () => {
  it('joins the five holes of a column strip, and the whole of a rail', () => {
    const c = bench(['v.pos-bb.tp1', 'bb.tp29-bb.a5', 'bb.e5-d.v', 'v.neg-d.com'])
    expect(read(c)).toBeCloseTo(10, 2)
  })

  it('keeps the two sides of the centre channel apart', () => {
    const c = bench(['v.pos-bb.a5', 'bb.f5-d.v', 'v.neg-d.com'])
    expect(read(c)).toBeCloseTo(0, 2)
  })

  it('connects parts plugged straight into the holes, and drops them when pulled out', () => {
    const c = bench(['v.pos-bb.a4', 'v.neg-bb.a16', 'd.v-bb.b10', 'd.com-bb.b16'])
    // Columns sit at x = 20 * (column - 15); row c is at y = -60, row d at -40.
    Object.assign(c.components[3], { x: -160, y: -60 }) // columns 4 to 10
    Object.assign(c.components[4], { x: -40, y: -40 }) // columns 10 to 16
    expect(read(c)).toBeCloseTo(5, 2)
    c.components[4].y = 3000
    expect(read(c)).toBeCloseTo(10, 2)
  })

  it('does not connect a part that the board was slid under', () => {
    const c = bench(['v.pos-bb.a4', 'v.neg-bb.a16', 'd.v-bb.b10', 'd.com-bb.b16'])
    Object.assign(c.components[3], { x: -160, y: -60 })
    Object.assign(c.components[4], { x: -40, y: -40 })
    // The second resistor was on the bench before the board got there, so it lies under no legs.
    c.components.unshift(...c.components.splice(4, 1))
    expect(read(c)).toBeCloseTo(10, 2)
  })
})
