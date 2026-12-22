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

  it('diode: rectified peak of about 9.4 V', () => {
    const sim = new Simulator()
    sim.setCircuit(circuit(
      { g: ['funcGen', { vpp: 20, freq: 50 }], d: ['diode'], r: ['resistor', { resistance: 10000 }] },
      ['g.out-d.a', 'd.k-r.a', 'r.b-g.gnd'],
    ))
    sim.watch([{ comp: 'r', signal: 'v' }], 0.05)
    for (let k = 0; k < 4; k++) sim.advance(0.05)
    expect(Math.max(...sim.recorder.points('r:v').map((p) => p.v))).toBeCloseTo(9.4, 1)
  })

  it('zener: close to 5.1 V from 9 to 15 V', () => {
    const at = (voltage: number) => run(
      { v: ['dcSupply', { voltage }], r: ['resistor', { resistance: 470, rating: 1 }], z: ['zener'], m: ['voltmeter'] },
      ['v.pos-r.a', 'r.b-z.k', 'z.a-v.neg', 'm.pos-z.k', 'm.neg-z.a'],
    ).m.value
    expect(at(12)).toBeCloseTo(5.1, 0)
    expect(at(15) - at(9)).toBeGreaterThan(0.05)
    expect(at(15) - at(9)).toBeLessThan(0.15)
  })

  it('LED: 20 mA through 150 Ω from 5 V', () => {
    const r = run(
      { v: ['dcSupply', { voltage: 5 }], r: ['resistor', { resistance: 150 }], l: ['led'], m: ['ammeter'] },
      ['v.pos-r.a', 'r.b-l.a', 'l.k-m.pos', 'm.neg-v.neg'],
    )
    expect(r.m.value).toBeCloseTo(0.02, 3)
  })

  it('RC: about 7.6 V after one time constant', () => {
    const sim = new Simulator()
    sim.setCircuit(PRESETS.find((p) => p.name === 'RC charge and discharge')!.circuit())
    for (let t = 0; t < 4.7 - 1e-9; t += 0.05) sim.advance(0.05)
    expect(sim.reactive('c').v).toBeCloseTo(7.6, 1)
  })
})
