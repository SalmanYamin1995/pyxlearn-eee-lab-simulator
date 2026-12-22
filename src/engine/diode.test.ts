import { describe, expect, it } from 'vitest'
import { junctionCurrent, junctionOf, LED_VOLTS } from './diode'
import { parseCircuit, serializeCircuit } from './io'
import { Simulator } from './simulator'
import { circuit } from './testUtils'
import type { Circuit, Props } from './types'

const run = (c: Circuit, seconds = 0.2) => {
  const sim = new Simulator()
  sim.setCircuit(c)
  for (let t = 0; t < seconds; t += 0.05) sim.advance(0.05)
  return sim
}
const series = (type: 'diode' | 'zener' | 'led', props: Props, volts: number, ohms: number, reversed = false) =>
  circuit(
    { v: ['dcSupply', { voltage: volts }], r: ['resistor', { resistance: ohms, rating: 100 }], d: [type, props] },
    reversed ? ['v.pos-r.a', 'r.b-d.k', 'd.a-v.neg'] : ['v.pos-r.a', 'r.b-d.a', 'd.k-v.neg'],
  )

describe('diode', () => {
  it('drops about 0.6 to 0.7 V and passes what the resistor allows', () => {
    const { d, r } = run(series('diode', {}, 12, 1000)).readings
    expect(d.value).toBeGreaterThan(0.55)
    expect(d.value).toBeLessThan(0.75)
    expect(d.current).toBeCloseTo((12 - d.value) / 1000, 5)
    expect(r.current).toBeCloseTo(d.current!, 7)
  })

  it('sits exactly on its own curve', () => {
    const c = series('diode', {}, 5, 100)
    const { d } = run(c).readings
    const j = junctionOf(c.components[2])
    expect(junctionCurrent(j, d.value - d.current! * j.rs).i / d.current!).toBeCloseTo(1, 3)
  })

  it('blocks in reverse, with the whole supply across it', () => {
    const { d } = run(series('diode', {}, 12, 1000, true)).readings
    expect(d.value).toBeCloseTo(-12, 3)
    expect(Math.abs(d.current!)).toBeLessThan(1e-6)
  })

  it('survives being put straight across a supply, which goes into current limit', () => {
    const { d, v } = run(series('diode', {}, 12, 1e-3), 0.1).readings
    expect(v.cc).toBe(true)
    expect(d.current).toBeCloseTo(1, 2)
    expect(d.value).toBeLessThan(1.2)
  })

  it('burns out far over its rating, opens, and can be replaced', () => {
    const c = series('diode', { model: '1N4148' }, 12, 5)
    const sim = run(c, 4)
    expect(sim.readings.d.burnt).toBe(true)
    expect(sim.readings.d.warning).toBe('Burnt out')
    expect(sim.readings.r.current).toBeCloseTo(0, 6)
    sim.repair('d')
    expect(sim.readings.d.burnt).toBe(false)
    sim.advance(0.1)
    expect(sim.readings.d.current).toBeGreaterThan(0.5)
  })

  it('solves two back to back, and nothing connected at all', () => {
    const sim = run(circuit(
      { v: ['dcSupply'], a: ['diode'], b: ['diode'], loose: ['diode'] },
      ['v.pos-a.a', 'a.k-b.k', 'b.a-v.neg'],
    ))
    expect(sim.readings.a.value - sim.readings.b.value).toBeCloseTo(12, 3)
    expect(sim.readings.loose.value).toBeCloseTo(0, 6)
  })

  it('conducts either way through a bridge, losing two drops', () => {
    const bridge = (swap: boolean) => run(circuit(
      { v: ['dcSupply', { voltage: 10 }], d1: ['diode'], d2: ['diode'], d3: ['diode'], d4: ['diode'], r: ['resistor'] },
      [
        swap ? 'v.neg-d1.a' : 'v.pos-d1.a', swap ? 'v.pos-d2.a' : 'v.neg-d2.a',
        'd1.k-r.a', 'd2.k-r.a', 'd3.a-r.b', 'd4.a-r.b', 'd3.k-d1.a', 'd4.k-d2.a',
      ],
    )).readings.r.value
    expect(bridge(false)).toBeGreaterThan(8.5)
    expect(bridge(false)).toBeLessThan(9)
    expect(bridge(true)).toBeCloseTo(bridge(false), 4)
  })
})

describe('rectifier', () => {
  const rectifier = (cap: boolean) => circuit(
    {
      g: ['funcGen', { vpp: 20, freq: 50 }], d: ['diode'], r: ['resistor', { resistance: 10000 }], m: ['voltmeter'],
      ...(cap ? { c: ['capacitor', { capacitance: 1e-5 }] as ['capacitor', Props] } : {}),
    },
    ['g.out-d.a', 'd.k-r.a', 'r.b-g.gnd', 'm.pos-r.a', 'm.neg-r.b', ...(cap ? ['c.a-r.a', 'c.b-r.b'] : [])],
  )

  it('passes only the positive halves', () => {
    const sim = new Simulator()
    sim.setCircuit(rectifier(false))
    sim.watch([{ comp: 'r', signal: 'v' }], 0.1)
    for (let k = 0; k < 6; k++) sim.advance(0.05)
    const v = sim.recorder.points('r:v').map((p) => p.v)
    expect(Math.max(...v)).toBeGreaterThan(9.2)
    expect(Math.max(...v)).toBeLessThan(9.6)
    expect(Math.min(...v)).toBeGreaterThan(-0.01)
    // Mean of a half sine less the drop: a little under 10/π.
    expect(sim.readings.m.value).toBeGreaterThan(2.7)
    expect(sim.readings.m.value).toBeLessThan(10 / Math.PI)
  })

  it('is smoothed by a capacitor, with the ripple the textbook gives', () => {
    const sim = new Simulator()
    sim.setCircuit(rectifier(true))
    sim.watch([{ comp: 'r', signal: 'v' }], 0.1)
    for (let k = 0; k < 20; k++) sim.advance(0.05)
    const v = sim.recorder.points('r:v').map((p) => p.v)
    const peak = Math.max(...v)
    const ripple = peak - Math.min(...v)
    // V/(fRC) = 9.3/5 = 1.9 V as an upper bound; the diode conducts for part of the cycle.
    expect(ripple).toBeGreaterThan(1.2)
    expect(ripple).toBeLessThan(1.9)
    expect(sim.readings.m.value).toBeGreaterThan(peak - ripple)
  })
})

describe('zener', () => {
  it('holds its voltage as the supply changes', () => {
    const at = (volts: number) => run(series('zener', { vz: 5.1 }, volts, 470, true)).readings.d.value
    expect(-at(9)).toBeGreaterThan(5)
    expect(-at(9)).toBeLessThan(5.25)
    expect(at(9) - at(15)).toBeLessThan(0.15)
    expect(-at(3)).toBeCloseTo(3, 1)
  })

  it('conducts forward like an ordinary diode', () => {
    expect(run(series('zener', {}, 9, 1000)).readings.d.value).toBeLessThan(0.85)
  })

  it('burns out over its power rating', () => {
    expect(run(series('zener', { vz: 5.1, rating: 0.5 }, 30, 47, true), 3).readings.d.burnt).toBe(true)
  })
})

describe('LED', () => {
  it('has the forward voltage of its colour at 20 mA', () => {
    for (const [color, vf] of Object.entries(LED_VOLTS)) {
      const { d } = run(series('led', { color }, 9, (9 - vf) / 0.02)).readings
      expect(d.value).toBeCloseTo(vf, 2)
      expect(d.current).toBeCloseTo(0.02, 4)
    }
  })

  it('lights with current, and stays dark in reverse', () => {
    const lit = run(series('led', {}, 5, 150), 0.5).readings.d
    expect(lit.glow).toBeGreaterThan(0.9)
    expect(lit.warning).toBeUndefined()
    expect(run(series('led', {}, 5, 150, true), 0.5).readings.d.glow).toBeLessThan(1e-3)
  })

  it('burns out without a resistor', () => {
    const { d } = run(series('led', {}, 12, 1), 1).readings
    expect(d.burnt).toBe(true)
    expect(d.glow).toBe(0)
  })
})

describe('diodes elsewhere', () => {
  it('read open on the resistance range, and pass on that a circuit is live', () => {
    const ohms = (c: Circuit) => run(c).readings.m
    expect(ohms(circuit({ d: ['diode'], m: ['multimeter', { mode: 'ohm' }] }, ['m.v-d.a', 'm.com-d.k'])).value).toBe(Infinity)
    const live = circuit(
      { v: ['dcSupply'], d: ['diode'], r: ['resistor'], m: ['multimeter', { mode: 'ohm' }] },
      ['v.pos-d.a', 'd.k-r.a', 'r.b-v.neg', 'm.v-r.a', 'm.com-r.b'],
    )
    expect(ohms(live).warning).toBe('Live circuit')
  })

  it('save and load, falling back when a setting is not valid', () => {
    const c = circuit({ d: ['diode', { model: '1N4148' }], z: ['zener', { vz: 12 }], l: ['led', { color: 'blue' }] }, ['d.k-z.k'])
    expect(parseCircuit(serializeCircuit(c))).toEqual(c)
    const bad = circuit({ l: ['led', { color: 'plaid' }], z: ['zener', { vz: -3 }] }, [])
    const [l, z] = parseCircuit(serializeCircuit(bad)).components
    expect([l.props.color, z.props.vz]).toEqual(['red', 5.1])
  })

  it('clamp the kick of a switched-off inductor', () => {
    const coil = (closed: boolean) => circuit(
      { v: ['dcSupply'], s: ['spst', { closed }], l: ['inductor', { inductance: 0.1, resistance: 100 }], d: ['diode'] },
      ['v.pos-s.a', 's.b-l.a', 'l.b-v.neg', 'd.k-l.a', 'd.a-l.b'],
    )
    const sim = run(coil(true))
    sim.watch([{ comp: 'l', signal: 'v' }], 0.05)
    sim.setCircuit(coil(false))
    sim.advance(0.02)
    expect(Math.min(...sim.recorder.points('l:v').map((p) => p.v))).toBeGreaterThan(-1.5)
  })
})
