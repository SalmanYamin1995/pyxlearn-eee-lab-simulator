import { describe, expect, it } from 'vitest'
import { Recorder } from './recorder'
import { signalsFor } from './signals'
import { Simulator } from './simulator'
import { circuit } from './testUtils'

function record(c: ReturnType<typeof circuit>, traces: [string, string][], window = 0.1) {
  const sim = new Simulator()
  sim.setCircuit(c)
  sim.watch(traces.map(([comp, signal]) => ({ comp, signal })), window)
  sim.advance(0.02)
  return (comp: string, signal: string) => {
    const points = sim.recorder.points(`${comp}:${signal}`)
    return points[points.length - 1]?.v
  }
}

describe('signals', () => {
  it('offers something to plot on every part but a breadboard', () => {
    const c = circuit({ r: ['resistor'], b: ['breadboard'], s: ['scope'] }, [])
    expect(signalsFor(c.components[0]).map((s) => s.unit)).toEqual(['V', 'A', 'W'])
    expect(signalsFor(c.components[1])).toEqual([])
    expect(signalsFor(c.components[2]).map((s) => s.label)).toEqual(['CH1 voltage', 'CH2 voltage'])
  })

  it('reads voltage, current and power, and the voltage across an open switch', () => {
    const c = circuit(
      { dc: ['dcSupply', { voltage: 10 }], r: ['resistor', { resistance: 1000 }], sw: ['spst'] },
      ['dc.pos-r.a', 'r.b-dc.neg', 'dc.pos-sw.a', 'sw.b-dc.neg'],
    )
    const last = record(c, [['r', 'v'], ['r', 'i'], ['r', 'p'], ['dc', 'i'], ['sw', 'v'], ['sw', 'i']])
    expect(last('r', 'v')).toBeCloseTo(10, 3)
    expect(last('r', 'i')).toBeCloseTo(0.01, 5)
    expect(last('r', 'p')).toBeCloseTo(0.1, 4)
    expect(last('dc', 'i')).toBeCloseTo(0.01, 5)
    expect(last('sw', 'v')).toBeCloseTo(10, 3)
    expect(last('sw', 'i')).toBe(0)
  })

  it('samples finely enough for the window and forgets on reset', () => {
    const sim = new Simulator()
    sim.setCircuit(circuit({ r: ['resistor'] }, []))
    sim.watch([{ comp: 'r', signal: 'v' }], 0.01)
    expect(sim.timeStep()).toBeLessThanOrEqual(1e-5)
    sim.advance(0.002)
    expect(sim.recorder.points('r:v').length).toBeGreaterThan(100)
    sim.reset()
    expect(sim.recorder.points('r:v')).toEqual([])
  })
})

describe('recorder', () => {
  it('keeps the extremes within a bucket and only the latest window', () => {
    const rec = new Recorder()
    rec.configure(['a'], 1) // buckets of 1 ms
    rec.push(0.0001, [1])
    rec.push(0.0002, [5])
    rec.push(0.0003, [3])
    expect(rec.points('a').map((p) => p.v)).toEqual([1, 5])
    for (let k = 1; k <= 3000; k++) rec.push(k / 1000 + 0.0005, [k])
    const points = rec.points('a')
    expect(points[points.length - 1].v).toBe(3000)
    expect(points[points.length - 1].t - points[0].t).toBeLessThanOrEqual(1.001)
  })

  it('lines traces up on one time column, and keeps history when a trace is added', () => {
    const rec = new Recorder()
    rec.configure(['a'], 1)
    rec.push(0.0005, [1])
    rec.configure(['a', 'b'], 1)
    rec.push(0.0015, [2, 3])
    expect(rec.table().map((r) => [r.lo, r.hi])).toEqual([
      [[1, null], [1, null]],
      [[2, 3], [2, 3]],
    ])
  })
})
