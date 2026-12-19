import { describe, expect, it } from 'vitest'
import { Simulator } from './simulator'
import { circuit } from './testUtils'

function run(c: ReturnType<typeof circuit>, seconds = 0.5) {
  const sim = new Simulator()
  sim.setCircuit(c)
  sim.advance(seconds)
  return sim
}

describe('DC networks', () => {
  const divider = (meterWires: string[]) =>
    circuit(
      {
        v: ['dcSupply', { voltage: 10 }],
        r1: ['resistor', { resistance: 1000 }],
        r2: ['resistor', { resistance: 1000 }],
        m: ['voltmeter'],
      },
      ['v.pos-r1.a', 'r1.b-r2.a', 'r2.b-v.neg', ...meterWires],
    )

  it('solves a voltage divider', () => {
    const sim = run(divider(['m.pos-r2.a', 'm.neg-r2.b']))
    expect(sim.readings.m.value).toBeCloseTo(5, 2)
  })

  it('reads negative when the meter is reversed', () => {
    const sim = run(divider(['m.pos-r2.b', 'm.neg-r2.a']))
    expect(sim.readings.m.value).toBeCloseTo(-5, 2)
  })

  it('loads a high-impedance divider with 10 MOhm', () => {
    const c = divider(['m.pos-r2.a', 'm.neg-r2.b'])
    c.components[1].props.resistance = 1e7
    c.components[2].props.resistance = 1e7
    expect(run(c).readings.m.value).toBeCloseTo(10 / 3, 2)
  })

  it('measures series current with an ammeter', () => {
    const sim = run(circuit(
      { v: ['dcSupply', { voltage: 5 }], r: ['resistor', { resistance: 1000 }], a: ['ammeter'] },
      ['v.pos-a.pos', 'a.neg-r.a', 'r.b-v.neg'],
    ))
    expect(sim.readings.a.value).toBeCloseTo(0.005, 6)
  })

  it('current-limits and flags an ammeter wired straight across a supply', () => {
    const sim = run(circuit(
      { v: ['dcSupply', { voltage: 12, limit: 0.5 }], a: ['ammeter'] },
      ['v.pos-a.pos', 'a.neg-v.neg'],
    ))
    expect(sim.readings.a.value).toBeCloseTo(0.5, 6)
    expect(sim.readings.v.cc).toBe(true)
    expect(sim.readings.v.warning).toBe('Short circuit')
  })

  it('survives a supply shorted by a wire', () => {
    const sim = run(circuit({ v: ['dcSupply', { voltage: 12, limit: 1 }] }, ['v.pos-v.neg']))
    expect(sim.readings.v.current).toBeCloseTo(1, 6)
    expect(sim.readings.v.warning).toBe('Short circuit')
  })

  it('leaves current-limit mode once the short is removed', () => {
    const parts = { v: ['dcSupply', { voltage: 12, limit: 1 }], r: ['resistor', { resistance: 100 }] } as const
    const sim = new Simulator()
    sim.setCircuit(circuit({ ...parts } as never, ['v.pos-v.neg']))
    sim.advance(0.2)
    sim.setCircuit(circuit({ ...parts } as never, ['v.pos-r.a', 'r.b-v.neg']))
    sim.advance(0.2)
    expect(sim.readings.v.cc).toBe(false)
    expect(sim.readings.v.value).toBeCloseTo(12, 2)
  })

  it('handles floating parts without NaN', () => {
    const sim = run(circuit(
      { v: ['dcSupply'], r: ['resistor'], m: ['voltmeter'] },
      ['r.a-m.pos', 'r.b-m.neg'],
    ))
    expect(sim.readings.m.value).toBeCloseTo(0, 9)
  })

  it('splits a potentiometer by its wiper ratio', () => {
    const sim = run(circuit(
      { v: ['dcSupply', { voltage: 10 }], p: ['pot', { alpha: 0.25 }], m: ['voltmeter'] },
      ['v.pos-p.a', 'p.b-v.neg', 'm.pos-p.w', 'm.neg-v.neg'],
    ))
    expect(sim.readings.m.value).toBeCloseTo(7.5, 2)
  })

  it('reverses polarity through a DPDT switch', () => {
    const c = circuit(
      { v: ['dcSupply', { voltage: 9 }], s: ['dpdt', { pos: 'p' }], m: ['voltmeter'] },
      ['v.pos-s.p1', 'v.neg-s.p2', 'v.neg-s.q1', 'v.pos-s.q2', 's.c1-m.pos', 's.c2-m.neg'],
    )
    const sim = run(c)
    expect(sim.readings.m.value).toBeCloseTo(9, 2)
    c.components[1].props.pos = 'q'
    sim.setCircuit(c)
    sim.advance(0.5)
    expect(sim.readings.m.value).toBeCloseTo(-9, 2)
  })

  it('opens a normally closed button when pressed', () => {
    const c = circuit(
      { v: ['dcSupply', { voltage: 5 }], s: ['pushNC'], r: ['resistor'], a: ['ammeter'] },
      ['v.pos-s.a', 's.b-r.a', 'r.b-a.pos', 'a.neg-v.neg'],
    )
    expect(run(c).readings.a.value).toBeCloseTo(0.005, 5)
    c.components[1].props.pressed = true
    expect(run(c).readings.a.value).toBeCloseTo(0, 8)
  })
})

describe('thermal behaviour', () => {
  const lamp = (volts: number) =>
    circuit(
      { v: ['dcSupply', { voltage: volts, limit: 5 }], l: ['lampBoard', { v0: 12, w0: 5 }] },
      ['v.pos-l.a0', 'l.b0-v.neg'],
    )

  it('runs a lamp at its rated power on its rated voltage', () => {
    const sim = run(lamp(12), 1.5)
    expect(sim.readings.l.lamps![0].power).toBeCloseTo(5, 1)
    expect(sim.readings.l.lamps![0].blown).toBe(false)
  })

  it('blows a badly overvolted lamp and lets it be replaced', () => {
    const sim = run(lamp(30), 1.5)
    expect(sim.readings.l.lamps![0].blown).toBe(true)
    expect(sim.readings.v.current).toBeCloseTo(0, 6)
    sim.setCircuit(lamp(12))
    sim.repair('l', 0)
    sim.advance(1.5)
    expect(sim.readings.l.lamps![0].blown).toBe(false)
    expect(sim.readings.v.current).toBeGreaterThan(0.3)
  })

  it('overheats then burns out an overloaded resistor', () => {
    const c = circuit(
      { v: ['dcSupply', { voltage: 30 }], r: ['resistor', { resistance: 100, rating: 0.25 }] },
      ['v.pos-r.a', 'r.b-v.neg'],
    )
    const sim = run(c, 3)
    expect(sim.readings.r.burnt).toBe(true)
    expect(sim.readings.v.current).toBeCloseTo(0, 6)
  })
})

describe('AC', () => {
  const gen = (props = {}, mode = 'acv') =>
    circuit(
      { g: ['funcGen', { vpp: 10, freq: 100, ...props }], d: ['multimeter', { mode }] },
      ['g.out-d.v', 'g.gnd-d.com'],
    )

  it('reads true RMS of sine, square and triangle', () => {
    expect(run(gen(), 1).readings.d.value).toBeCloseTo(3.536, 2)
    expect(run(gen({ wave: 'square' }), 1).readings.d.value).toBeCloseTo(5, 1)
    expect(run(gen({ wave: 'triangle' }), 1).readings.d.value).toBeCloseTo(2.887, 2)
  })

  it('reads DC offset on the DC range', () => {
    expect(run(gen({ offset: 2 }, 'dcv'), 1).readings.d.value).toBeCloseTo(2, 2)
  })

  it('reports peak-to-peak, RMS and frequency on the scope', () => {
    const sim = run(circuit(
      { g: ['funcGen', { vpp: 8, freq: 1000 }], s: ['scope', { tdiv: 0.0005 }] },
      ['g.out-s.ch1', 'g.gnd-s.gnd'],
    ), 0.05)
    const m = sim.scopeView('s')!.stats.ch1
    expect(m.vpp).toBeCloseTo(8, 1)
    expect(m.vrms).toBeCloseTo(2.828, 1)
    expect(m.freq! / 1000).toBeCloseTo(1, 2)
  })

  it('starts the scope trace at a rising trigger crossing', () => {
    const sim = run(circuit(
      { g: ['funcGen', { vpp: 8, freq: 1000 }], s: ['scope', { tdiv: 0.0005 }] },
      ['g.out-s.ch1', 'g.gnd-s.gnd'],
    ), 0.0537)
    const v = sim.scopeView('s')!
    expect(Math.abs(v.ch1[0])).toBeLessThan(0.3)
    expect(v.ch1[5]).toBeGreaterThan(v.ch1[0])
  })
})

describe('multimeter resistance', () => {
  const ohm = (resistance: number, mode = 'ohm') =>
    circuit(
      { r: ['resistor', { resistance }], d: ['multimeter', { mode }] },
      ['d.v-r.a', 'd.com-r.b'],
    )

  it('measures an unpowered resistor', () => {
    expect(run(ohm(4700)).readings.d.value).toBeCloseTo(4700, 1)
  })

  it('shows open-loop for nothing connected', () => {
    const sim = run(circuit({ d: ['multimeter', { mode: 'ohm' }] }, []))
    expect(sim.readings.d.value).toBe(Infinity)
  })

  it('signals continuity below 50 Ohm only', () => {
    expect(run(ohm(10, 'cont')).readings.d.beep).toBe(true)
    expect(run(ohm(100, 'cont')).readings.d.beep).toBe(false)
  })

  it('warns when the circuit is live', () => {
    const sim = run(circuit(
      { v: ['dcSupply'], r: ['resistor'], d: ['multimeter', { mode: 'ohm' }] },
      ['v.pos-r.a', 'r.b-v.neg', 'd.v-r.a', 'd.com-r.b'],
    ))
    expect(sim.readings.d.warning).toBe('Live circuit')
  })

  it('blows the 10 A fuse on the A jack and repairs it', () => {
    const c = circuit(
      { v: ['dcSupply', { voltage: 12, limit: 20 }], d: ['multimeter', { mode: 'dca' }] },
      ['v.pos-d.a', 'd.com-v.neg'],
    )
    const sim = run(c)
    expect(sim.readings.d.warning).toBe('Fuse blown')
    expect(sim.readings.v.current).toBeCloseTo(0, 6)
  })
})

describe('single step', () => {
  it('keeps readings when refreshed just as an averaging window closes', () => {
    const sim = new Simulator()
    sim.setCircuit(circuit({ v: ['dcSupply', { voltage: 5 }], m: ['voltmeter'] }, ['v.pos-m.pos', 'v.neg-m.neg']))
    sim.advance(0.05) // exactly one window
    sim.refresh()
    expect(sim.readings.m.value).toBeCloseTo(5, 3)
  })
})
