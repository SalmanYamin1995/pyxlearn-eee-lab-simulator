import { describe, expect, it } from 'vitest'
import { Simulator } from '../../engine/simulator'
import { circuit } from '../../engine/testUtils'
import { PRESETS } from '../../state/presets'

/** The figures quoted in the component help, checked against the simulator. */
function run(parts: Parameters<typeof circuit>[0], wires: string[], seconds = 1) {
  const sim = new Simulator()
  sim.setCircuit(circuit(parts, wires))
  for (let t = 0; t < seconds; t += 0.05) sim.advance(0.05)
  return sim.readings
}

describe('component help examples', () => {
  it('current limit: 47 Ω at 0.1 A', () => {
    const r = run({ v: ['dcSupply', { limit: 0.1 }], r: ['resistor', { resistance: 47, rating: 1 }] }, ['v.pos-r.a', 'r.b-v.neg'])
    expect(r.v.cc).toBe(true)
    expect(r.v.value).toBeCloseTo(4.7, 1)
  })

  it('voltage divider: 8.25 V', () => {
    const r = run(
      { v: ['dcSupply'], a: ['resistor'], b: ['resistor', { resistance: 2200 }], m: ['voltmeter'] },
      ['v.pos-a.a', 'a.b-b.a', 'b.b-v.neg', 'm.pos-b.a', 'm.neg-b.b'],
    )
    expect(r.m.value).toBeCloseTo(8.25, 2)
    expect(r.a.current).toBeCloseTo(0.00375, 5)
  })

  it('ammeter: 12 mA', () => {
    const r = run({ v: ['dcSupply'], m: ['ammeter'], r: ['resistor'] }, ['v.pos-m.pos', 'm.neg-r.a', 'r.b-v.neg'])
    expect(r.m.value).toBeCloseTo(0.012, 4)
  })

  it('lamps: 5 W alone, 6 V each in series', () => {
    const alone = run({ v: ['dcSupply'], l: ['lampBoard'] }, ['v.pos-l.a0', 'l.b0-v.neg'], 3)
    expect(alone.l.lamps![0].power).toBeCloseTo(5, 1)
    const series = run(
      { v: ['dcSupply'], l: ['lampBoard'], m: ['voltmeter'] },
      ['v.pos-l.a0', 'l.b0-l.a1', 'l.b1-v.neg', 'm.pos-l.a0', 'm.neg-l.b0'],
      3,
    )
    expect(series.m.value).toBeCloseTo(6, 1)
  })

  it('DPDT reverses polarity', () => {
    for (const [pos, volts] of [['p', 12], ['q', -12]] as const) {
      const r = run(
        { v: ['dcSupply'], s: ['dpdt', { pos }], m: ['voltmeter'] },
        ['v.pos-s.p1', 'v.pos-s.q2', 'v.neg-s.q1', 'v.neg-s.p2', 'm.pos-s.c1', 'm.neg-s.c2'],
      )
      expect(r.m.value).toBeCloseTo(volts, 1)
    }
  })

  it('RC: about 7.6 V after one time constant', () => {
    const sim = new Simulator()
    sim.setCircuit(PRESETS.find((p) => p.name === 'RC charge and discharge')!.circuit())
    for (let t = 0; t < 4.7 - 1e-9; t += 0.05) sim.advance(0.05)
    expect(sim.reactive('c').v).toBeCloseTo(7.6, 1)
  })
})
