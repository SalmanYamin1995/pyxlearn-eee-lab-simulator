import { describe, expect, it } from 'vitest'
import { landmarks, logSpace, type ResponsePoint } from './response'
import { Simulator } from './simulator'
import { circuit } from './testUtils'
import type { Circuit } from './types'

const sweep = (c: Circuit, output: string, input = 'g:ch1.v', from = 1, to = 1e5) => {
  const sim = new Simulator()
  sim.setCircuit(c)
  sim.advance(0.01)
  const trace = (s: string) => ({ comp: s.split(':')[0], signal: s.split(':')[1] })
  return sim.response({ comp: 'g', channel: '' }, trace(input), trace(output), logSpace(from, to, 401))
}
const near = (points: ResponsePoint[], f: number) =>
  points.reduce((best, p) => (Math.abs(Math.log(p.f / f)) < Math.abs(Math.log(best.f / f)) ? p : best))

const rc = circuit(
  { g: ['funcGen'], r: ['resistor', { resistance: 1000 }], c: ['capacitor', { capacitance: 1e-6 }] },
  ['g.out-r.a', 'r.b-c.a', 'c.b-g.gnd'],
)

describe('frequency response', () => {
  it('of an RC low-pass: cut-off at 1/(2πRC), −45° there, −20 dB a decade above', () => {
    const points = sweep(rc, 'c:v')
    const { cutoffs, peak } = landmarks(points)!
    const fc = 1 / (2 * Math.PI * 1e-3)
    expect(peak.gainDb).toBeCloseTo(0, 3)
    expect(cutoffs).toHaveLength(1)
    expect(cutoffs[0] / fc).toBeCloseTo(1, 2)
    expect(sweep(rc, 'c:v', 'g:ch1.v', fc, fc * 2)[0].phase).toBeCloseTo(-45, 3)
    expect(near(points, 1e5).gainDb - near(points, 1e4).gainDb).toBeCloseTo(-20, 1)
  })

  it('of the same circuit as a high-pass, across the resistor', () => {
    const points = sweep(rc, 'r:v')
    expect(points[0].phase).toBeGreaterThan(89)
    expect(landmarks(points)!.cutoffs[0]).toBeCloseTo(159.15, 0)
  })

  it('of a series RLC: peak at resonance, bandwidth R/(2πL)', () => {
    const points = sweep(circuit(
      {
        g: ['funcGen'], l: ['inductor', { inductance: 0.01, resistance: 1 }],
        c: ['capacitor', { capacitance: 1e-6 }], r: ['resistor', { resistance: 100 }],
      },
      ['g.out-l.a', 'l.b-c.a', 'c.b-r.a', 'r.b-g.gnd'],
    ), 'r:v')
    const { peak, cutoffs } = landmarks(points)!
    expect(peak.f / 1591.5).toBeCloseTo(1, 2)
    expect(peak.gainDb).toBeCloseTo(20 * Math.log10(100 / 101), 2)
    expect((cutoffs[1] - cutoffs[0]) / (101 / (2 * Math.PI * 0.01))).toBeCloseTo(1, 2)
  })

  it('agrees with what the running simulation measures', () => {
    const c = circuit(
      {
        g: ['funcGen', { freq: 200, vpp: 10 }], r: ['resistor', { resistance: 1000 }],
        c: ['capacitor', { capacitance: 1e-6 }], a: ['voltmeter', { ac: true }], b: ['voltmeter', { ac: true }],
      },
      ['g.out-r.a', 'r.b-c.a', 'c.b-g.gnd', 'a.pos-g.out', 'a.neg-g.gnd', 'b.pos-c.a', 'b.neg-c.b'],
    )
    const sim = new Simulator()
    sim.setCircuit(c)
    for (let k = 0; k < 12; k++) sim.advance(0.05)
    const measured = 20 * Math.log10(sim.readings.b.value / sim.readings.a.value)
    expect(sweep(c, 'c:v', 'g:ch1.v', 200, 400)[0].gainDb).toBeCloseTo(measured, 1)
  })

  it('takes a diode at its bias point, whatever the generator is doing now', () => {
    // 5 V of offset through 1 kΩ biases the diode at about 4.2 mA, where its slope is nVT/I ≈ 11 Ω.
    const c = circuit(
      { g: ['funcGen', { offset: 5, vpp: 10 }], r: ['resistor', { resistance: 1000 }], d: ['diode'] },
      ['g.out-r.a', 'r.b-d.a', 'd.k-g.gnd'],
    )
    const ratio = 10 ** (sweep(c, 'd:v')[0].gainDb / 20)
    expect(ratio).toBeCloseTo(11 / 1011, 3)
  })

  it('has nothing to show for an unconnected output or a generator that is off', () => {
    expect(sweep(circuit({ g: ['funcGen'], r: ['resistor'] }, []), 'r:v')).toEqual([])
    expect(sweep(circuit({ g: ['funcGen', { on: false }], r: ['resistor'] }, ['g.out-r.a', 'g.gnd-r.b']), 'r:v')).toEqual([])
  })

  it('leaves the running circuit undisturbed', () => {
    const sim = new Simulator()
    sim.setCircuit(rc)
    sim.advance(0.05)
    const before = [sim.time, sim.reactive('c').v]
    sim.response({ comp: 'g', channel: '' }, { comp: 'g', signal: 'ch1.v' }, { comp: 'c', signal: 'v' }, [100])
    expect([sim.time, sim.reactive('c').v]).toEqual(before)
  })
})
