import { describe, expect, it } from 'vitest'
import { waveform } from './models'
import { parseCircuit, serializeCircuit } from './io'
import { autoset, cursorReadout, mathTrace, measure, singleShot } from './scope'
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
    expect(sim.readings.r.power).toBe(0)
  })

  it('does not falsely report a short circuit for an open-circuit supply at 0 A limit', () => {
    const sim = run(circuit({ v: ['dcSupply', { voltage: 12, limit: 0 }] }, []))
    expect(sim.readings.v.cc).toBe(false)
    expect(sim.readings.v.warning).toBeUndefined()
  })

  it('clears stale readings when a supply is turned off mid-window', () => {
    const c = circuit(
      { v: ['dcSupply', { voltage: 12, on: true }], r: ['resistor', { resistance: 1000 }] },
      ['v.pos-r.a', 'r.b-v.neg'],
    )
    const sim = new Simulator()
    sim.setCircuit(c)
    sim.advance(0.02)
    c.components[0].props.on = false
    sim.setCircuit(c)
    sim.advance(0.03)
    expect(sim.readings.v.value).toBe(0)
    expect(sim.readings.v.current).toBe(0)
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

  it('drives CH2 independently of CH1, sharing the ground', () => {
    const two = (props = {}) => run(circuit(
      {
        g: ['funcGen', { vpp: 10, freq: 100, on2: true, wave2: 'square', vpp2: 4, freq2: 200, ...props }],
        a: ['multimeter', { mode: 'acv' }], b: ['multimeter', { mode: 'acv' }],
      },
      ['g.out-a.v', 'g.gnd-a.com', 'g.out2-b.v', 'g.gnd-b.com'],
    ), 1)
    expect(two().readings.a.value).toBeCloseTo(3.536, 2)
    expect(two().readings.b.value).toBeCloseTo(2, 1)
    expect(two({ on: false }).readings.b.value).toBeCloseTo(2, 1)
    expect(two({ on2: false }).readings.b.value).toBeCloseTo(0, 3)
  })

  it('flags an overload when CH2 alone is shorted', () => {
    const sim = run(circuit({ g: ['funcGen', { on: false, on2: true }] }, ['g.out2-g.gnd']), 1)
    expect(sim.readings.g.warning).toBe('Short circuit')
  })

  it('generates ramp, pulse, DC and noise', () => {
    const at = (props: Record<string, string | number>, t: number) =>
      waveform(circuit({ g: ['funcGen', { vpp: 2, freq: 1, ...props }] }, []).components[0], t)
    expect(at({ wave: 'ramp' }, 0.25)).toBeCloseTo(0.5)
    expect(at({ wave: 'ramp' }, 0.75)).toBeCloseTo(-0.5)
    expect(at({ wave: 'pulse', duty: 20 }, 0.1)).toBe(1)
    expect(at({ wave: 'pulse', duty: 20 }, 0.3)).toBe(-1)
    expect(at({ wave: 'dc', offset: 3 }, 0.4)).toBe(3)
    const noise = Array.from({ length: 500 }, (_, k) => at({ wave: 'noise' }, k / 500))
    expect(Math.max(...noise)).toBeLessThanOrEqual(1)
    expect(Math.min(...noise)).toBeGreaterThanOrEqual(-1)
    expect(new Set(noise).size).toBeGreaterThan(20)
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

  it('puts a rising trigger crossing at the middle of the 15-division screen', () => {
    const sim = run(circuit(
      { g: ['funcGen', { vpp: 8, freq: 1000 }], s: ['scope', { tdiv: 0.0005 }] },
      ['g.out-s.ch1', 'g.gnd-s.gnd'],
    ), 0.0537)
    const v = sim.scopeView('s')!
    expect(v.span.ch1).toBeCloseTo(0.0075, 6)
    const mid = v.t.ch1.findIndex((t) => t >= v.span.ch1 / 2)
    expect(Math.abs(v.ch1[mid])).toBeLessThan(0.3)
    expect(v.ch1[mid + 5]).toBeGreaterThan(v.ch1[mid])
    expect(v.t.ch1[0]).toBeLessThan(v.span.ch1 / 100)
    expect(v.t.ch1[v.t.ch1.length - 1]).toBeGreaterThan(v.span.ch1 * 0.99)
  })

  it('moves the trigger point with the horizontal position', () => {
    const sim = run(circuit(
      { g: ['funcGen', { vpp: 8, freq: 1000 }], s: ['scope', { tdiv: 0.0005, hpos: -5 }] },
      ['g.out-s.ch1', 'g.gnd-s.gnd'],
    ), 0.0537)
    const v = sim.scopeView('s')!
    const at = v.t.ch1.findIndex((t) => t >= v.span.ch1 / 2 - 5 * 0.0005)
    expect(Math.abs(v.ch1[at])).toBeLessThan(0.3)
    expect(v.ch1[at + 5]).toBeGreaterThan(v.ch1[at])
  })

  it('autosets the scale, timebase and trigger level to the signal', () => {
    const sim = run(circuit(
      { g: ['funcGen', { vpp: 8, freq: 1000, offset: 1 }], s: ['scope', { tdiv: 0.05, vdiv1: 0.1 }] },
      ['g.out-s.ch1', 'g.gnd-s.gnd'],
    ), 2)
    const set = autoset(sim.scopeView('s')!.stats)
    expect(set.vdiv1).toBe(2)
    expect(set.tdiv).toBe(2e-4)
    expect(set.trigSrc).toBe('ch1')
    expect(set.trigLevel).toBeCloseTo(1, 1)
  })

  it('reports AC-coupled Vrms and zero mean when scope AC coupling is active', () => {
    const sim = run(circuit(
      { g: ['funcGen', { vpp: 4, freq: 100, offset: 5 }], s: ['scope', { tdiv: 0.002, coup1: 'ac' }] },
      ['g.out-s.ch1', 'g.gnd-s.gnd'],
    ), 0.1)
    const m = sim.scopeView('s')!.stats.ch1
    expect(m.mean).toBe(0)
    expect(m.vrms).toBeCloseTo(Math.SQRT2, 1)
  })

  it('does not trigger on a grounded scope channel', () => {
    const sim = run(circuit(
      { g: ['funcGen', { vpp: 10, freq: 100 }], s: ['scope', { tdiv: 0.002, coup1: 'gnd', trigSrc: 'ch1', trigLevel: 2 }] },
      ['g.out-s.ch1', 'g.gnd-s.gnd'],
    ), 0.1)
    const v = sim.scopeView('s')!
    expect(v.triggered).toBe(false)
    expect(v.ch1.every((x) => x === 0)).toBe(true)
  })
})

describe('scope with a timebase for each channel', () => {
  const both = (props = {}) => run(circuit(
    { g: ['funcGen', { vpp: 8, freq: 1000 }], s: ['scope', { tdiv: 0.0005, tdiv2: 0.002, ...props }] },
    ['g.out-s.ch1', 'g.out-s.ch2', 'g.gnd-s.gnd'],
  ), 0.1537)
  const at = (t: number[], time: number) => t.findIndex((x) => x >= time)

  it('spans each channel by its own time per division, triggered at the same crossing', () => {
    const v = both().scopeView('s')!
    expect(v.span.ch1).toBeCloseTo(0.0075, 6)
    expect(v.span.ch2).toBeCloseTo(0.03, 6)
    for (const ch of ['ch1', 'ch2'] as const) {
      const mid = at(v.t[ch], v.span[ch] / 2)
      expect(Math.abs(v[ch][mid])).toBeLessThan(0.6)
      expect(v[ch][mid + 2]).toBeGreaterThan(v[ch][mid])
      expect(v.t[ch][v.t[ch].length - 1]).toBeGreaterThan(v.span[ch] * 0.99)
    }
  })

  it('moves each channel sideways on its own', () => {
    const v = both({ hpos2: -5 }).scopeView('s')!
    expect(Math.abs(v.ch1[at(v.t.ch1, v.span.ch1 / 2)])).toBeLessThan(0.3)
    const moved = at(v.t.ch2, v.span.ch2 / 2 - 5 * 0.002)
    expect(Math.abs(v.ch2[moved])).toBeLessThan(0.6)
    expect(v.ch2[moved + 2]).toBeGreaterThan(v.ch2[moved])
  })

  it('adds the channels at equal times, not at equal places on the screen', () => {
    const p = { tdiv: 0.0005, tdiv2: 0.002, mathOp: '-' }
    const v = both(p).scopeView('s')!
    const math = mathTrace(v, p)
    expect(math.v.length).toBe(v.t.ch1.length)
    // The same signal on both inputs, so the difference is nothing but sampling error.
    expect(Math.max(...math.v.map(Math.abs))).toBeLessThan(0.6)
  })

  it('autosets each channel to its own signal', () => {
    const stats = (freq: number) => ({ vpp: 4, vrms: 1.4, mean: 0, freq })
    const set = autoset({ ch1: stats(1000), ch2: stats(100) })
    expect([set.tdiv, set.tdiv2, set.hpos, set.hpos2]).toEqual([2e-4, 2e-3, 0, 0])
  })

  it('reads time cursors on the timebase of the cursor source', () => {
    const r = cursorReadout({ tdiv: 0.001, hpos: 0, tdiv2: 0.01, hpos2: 0, curSrc: 'ch2', curType: 'time', cur1: 7.5, cur2: 12.5 })!
    expect(r.delta).toBeCloseTo(0.05, 9)
  })

  it('gives CH2 the CH1 timebase when a saved circuit has none of its own', () => {
    const old = circuit({ s: ['scope', { tdiv: 0.0005, hpos: 2 }] }, [])
    delete old.components[0].props.tdiv2
    delete old.components[0].props.hpos2
    const p = parseCircuit(serializeCircuit(old)).components[0].props
    expect([p.tdiv2, p.hpos2]).toEqual([0.0005, 2])
  })
})

describe('scope single shot', () => {
  const step = (props = {}) => circuit(
    {
      v: ['dcSupply', { voltage: 10, on: false }], r: ['resistor', { resistance: 1000 }],
      s: ['scope', { tdiv: 0.001, trigLevel: 5, ...props }],
    },
    ['v.pos-r.a', 'r.b-v.neg', 's.ch1-r.a', 's.gnd-r.b'],
  )
  const set = (sim: Simulator, c: ReturnType<typeof circuit>, id: string, patch: Record<string, number | boolean>) => {
    const next = { ...c, components: c.components.map((p) => (p.id === id ? { ...p, props: { ...p.props, ...patch } } : p)) }
    sim.setCircuit(next)
    return next
  }

  it('waits for the trigger, captures the step once and holds it', () => {
    let c = step({ single: 1 })
    const sim = run(c, 0.05)
    expect(sim.scopeView('s')!.single).toBe('ready')
    c = set(sim, c, 'v', { on: true })
    sim.advance(0.05)
    c = set(sim, c, 'v', { on: false })
    sim.advance(0.2)
    const v = sim.scopeView('s')!
    expect(v.single).toBe('done')
    const mid = v.t.ch1.findIndex((t) => t >= v.span.ch1 / 2)
    expect(v.ch1[mid - 5]).toBeCloseTo(0, 1)
    expect(v.ch1[mid + 5]).toBeCloseTo(10, 1)
    expect(v.ch1[v.ch1.length - 1]).toBeCloseTo(10, 1)
  })

  it('holds a single shot once both timebases have filled their screens', () => {
    let c = step({ single: 1, tdiv2: 0.004 })
    const sim = run(c, 0.05)
    c = set(sim, c, 'v', { on: true })
    sim.advance(0.02)
    // CH1 has its 7.5 ms after the trigger, CH2 still wants 30 ms.
    expect(sim.scopeView('s')!.single).toBe('ready')
    sim.advance(0.05)
    expect(sim.scopeView('s')!.single).toBe('done')
  })

  it('arms again on the next press, and runs freely once released', () => {
    let c = step({ single: 1 })
    const sim = run(c, 0.05)
    c = set(sim, c, 'v', { on: true })
    sim.advance(0.05)
    c = set(sim, c, 's', { single: 2 })
    sim.advance(0.05)
    expect(sim.scopeView('s')!.single).toBe('ready')
    c = set(sim, c, 's', { single: 0 })
    c = set(sim, c, 'v', { on: false })
    sim.advance(0.2)
    const v = sim.scopeView('s')!
    expect(v.single).toBeUndefined()
    expect(v.ch1[v.ch1.length - 1]).toBeCloseTo(0, 1)
  })
})

describe('scope cursors', () => {
  const p = { tdiv: 0.001, hpos: 0, vdiv1: 2, pos1: 1, vdiv2: 5, pos2: 0, curSrc: 'ch1' }

  it('reads time from the trigger point, with the gap and its frequency', () => {
    const r = cursorReadout({ ...p, curType: 'time', cur1: 7.5, cur2: 12.5 })!
    expect(r.a).toBeCloseTo(0, 9)
    expect(r.b).toBeCloseTo(0.005, 9)
    expect(r.delta).toBeCloseTo(0.005, 9)
    expect(r.freq).toBeCloseTo(200, 6)
  })

  it('reads volts on the chosen channel, allowing for its position', () => {
    const r = cursorReadout({ ...p, curType: 'amp', cur1: 3, cur2: -1 })!
    expect([r.a, r.b, r.delta]).toEqual([4, -4, 8])
  })

  it('has nothing to read when the cursors are off', () => {
    expect(cursorReadout({ ...p, curType: 'off', cur1: 0, cur2: 0 })).toBeNull()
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

  it('warns when measuring resistance on a live 50 Hz AC circuit at a zero crossing', () => {
    const sim = run(circuit(
      { g: ['funcGen', { vpp: 10, freq: 50, offset: 0 }], r: ['resistor', { resistance: 1000 }], d: ['multimeter', { mode: 'cont' }] },
      ['g.out-r.a', 'r.b-g.gnd', 'd.v-r.a', 'd.com-r.b'],
    ), 0.2)
    expect(sim.readings.d.warning).toBe('Live circuit')
    expect(sim.readings.d.beep).toBe(false)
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

describe('time step', () => {
  it('shortens the time step for fast parts', () => {
    const step = (parts: Parameters<typeof circuit>[0]) => {
      const sim = new Simulator()
      sim.setCircuit(circuit(parts, []))
      return sim.timeStep()
    }
    expect(step({ r: ['resistor', { resistance: 1000 }], c: ['capacitor', { capacitance: 1e-6 }] })).toBeCloseTo(2e-5, 9)
    expect(step({ r: ['resistor', { resistance: 100 }], l: ['inductor', { inductance: 0.1 }] })).toBeCloseTo(2e-5, 9)
    expect(step({ l: ['inductor', { inductance: 0.1 }], c: ['capacitor', { capacitance: 1e-3 }] })).toBeCloseTo(4e-5, 9)
    expect(step({ c: ['capacitor', { capacitance: 1e-10 }] })).toBe(2e-6)
  })

  it('counts winding and generator resistance', () => {
    const step = (parts: Parameters<typeof circuit>[0]) => {
      const sim = new Simulator()
      sim.setCircuit(circuit(parts, []))
      return sim.timeStep()
    }
    expect(step({ l: ['inductor', { inductance: 1, resistance: 1000 }] })).toBeCloseTo(2e-5, 9)
    expect(step({ g: ['funcGen', { freq: 1 }], r: ['resistor', { resistance: 10000 }], c: ['capacitor'] })).toBeCloseTo(1e-6 * 2, 9)
  })
})

describe('capacitors and inductors', () => {
  type Parts = Parameters<typeof circuit>[0]

  /** One advance() call is capped, so go in slices. */
  const advance = (sim: Simulator, seconds: number) => {
    for (let left = seconds; left > 1e-12; left -= 0.01) sim.advance(Math.min(0.01, left))
  }
  const start = (parts: Parts, wires: string[], seconds: number) => {
    const sim = new Simulator()
    sim.setCircuit(circuit(parts, wires))
    advance(sim, seconds)
    return sim
  }
  const within = (actual: number, expected: number, tolerance: number) =>
    expect(Math.abs(actual - expected)).toBeLessThanOrEqual(Math.abs(expected) * tolerance)

  it('charges through a resistor', () => {
    const sim = start(
      { v: ['dcSupply', { voltage: 5 }], r: ['resistor', { resistance: 1000 }], c: ['capacitor'] },
      ['v.pos-r.a', 'r.b-c.a', 'c.b-v.neg'], 1e-3)
    within(sim.reactive('c').v, 3.161, 0.01)
  })

  it('builds current through a resistor', () => {
    const sim = start(
      { v: ['dcSupply', { voltage: 5 }], r: ['resistor', { resistance: 100 }], l: ['inductor', { inductance: 0.1, resistance: 0 }] },
      ['v.pos-r.a', 'r.b-l.a', 'l.b-v.neg'], 1e-3)
    within(sim.reactive('l').i, 0.03161, 0.01)
  })

  it('keeps LC amplitude', () => {
    const tank = (pos: string) =>
      circuit(
        {
          v: ['dcSupply', { voltage: 5 }], s: ['spdt', { pos }], c: ['capacitor'],
          l: ['inductor', { resistance: 0 }], o: ['scope', { tdiv: 1e-4 }],
        },
        ['v.pos-s.t1', 's.c-c.a', 's.t2-l.a', 'l.b-v.neg', 'c.b-v.neg', 'o.ch1-c.a', 'o.gnd-v.neg'],
      )
    const sim = new Simulator()
    sim.setCircuit(tank('p'))
    advance(sim, 0.01)
    sim.setCircuit(tank('q'))
    advance(sim, 0.01)
    const { vpp } = sim.scopeView('o')!.stats.ch1
    expect(vpp).toBeGreaterThan(9.8)
    expect(vpp).toBeLessThan(10.1)
  })

  it('peaks at resonance', () => {
    const across = (freq: number) =>
      start(
        {
          g: ['funcGen', { vpp: 10, freq }], r: ['resistor', { resistance: 100 }],
          l: ['inductor', { resistance: 0 }], c: ['capacitor'], m: ['voltmeter', { ac: true }],
        },
        ['g.out-l.a', 'l.b-c.a', 'c.b-r.a', 'r.b-g.gnd', 'm.pos-r.a', 'm.neg-r.b'], 0.5,
      ).readings.m.value
    const peak = across(1591.5)
    within(peak, 2.357, 0.02)
    expect(peak).toBeGreaterThan(across(1273))
    expect(peak).toBeGreaterThan(across(1989))
  })

  it('opens an inductive circuit without zig-zag', () => {
    const loop = (closed: boolean) =>
      circuit(
        { v: ['dcSupply', { voltage: 5 }], s: ['spst', { closed }], r: ['resistor', { resistance: 100 }], l: ['inductor'] },
        ['v.pos-s.a', 's.b-r.a', 'r.b-l.a', 'l.b-v.neg'],
      )
    const sim = new Simulator()
    sim.setCircuit(loop(true))
    advance(sim, 5e-3)
    sim.setCircuit(loop(false))
    advance(sim, 1e-4)
    expect(Math.abs(sim.reactive('l').i)).toBeLessThan(1e-6)
    expect(Math.abs(sim.reactive('l').v)).toBeLessThan(0.01)
  })

  it('charges at the supply current limit', () => {
    const sim = start(
      { v: ['dcSupply', { voltage: 5, limit: 0.1 }], c: ['capacitor', { capacitance: 1e-3 }] },
      ['v.pos-c.a', 'c.b-v.neg'], 0.025)
    within(sim.reactive('c').v, 2.5, 0.05)
    expect(sim.readings.v.cc).toBe(true)
    advance(sim, 0.225)
    within(sim.reactive('c').v, 5, 0.01)
    expect(sim.readings.v.cc).toBe(false)
  })

  it('keeps charge across rewiring until reset', () => {
    const parts: Parts = { v: ['dcSupply', { voltage: 5 }], c: ['capacitor'] }
    const sim = start(parts, ['v.pos-c.a', 'c.b-v.neg'], 0.01)
    sim.setCircuit(circuit({ ...parts, r: ['resistor'] }, []))
    advance(sim, 0.05)
    within(sim.reactive('c').v, 5, 0.01)
    sim.reset()
    expect(sim.reactive('c').v).toBe(0)
  })

  it('discharges through a closed switch', () => {
    const parts: Parts = { v: ['dcSupply', { voltage: 5 }], c: ['capacitor'], s: ['spst'] }
    const sim = start(parts, ['v.pos-c.a', 'c.b-v.neg'], 0.01)
    sim.setCircuit(circuit({ ...parts, s: ['spst', { closed: true }] }, ['c.a-s.a', 's.b-c.b']))
    advance(sim, 0.01)
    expect(Math.abs(sim.reactive('c').v)).toBeLessThan(0.01)
  })

  it('takes the supply into current limit when an inductor is across it', () => {
    const sim = start(
      { v: ['dcSupply', { voltage: 5, limit: 1 }], l: ['inductor', { resistance: 0 }] },
      ['v.pos-l.a', 'l.b-v.neg'], 0.1)
    expect(sim.readings.v.cc).toBe(true)
    within(sim.reactive('l').i, 1, 0.01)
    expect(Number.isFinite(sim.reactive('l').v)).toBe(true)
  })

  it('stays finite at extreme values', () => {
    const sim = start(
      {
        v: ['dcSupply', { voltage: 5 }],
        r1: ['resistor'], r2: ['resistor'], r3: ['resistor'],
        small: ['capacitor', { capacitance: 1e-10 }],
        big: ['capacitor', { capacitance: 1 }],
        coil: ['inductor', { inductance: 1000 }],
      },
      ['v.pos-r1.a', 'v.pos-r2.a', 'v.pos-r3.a', 'r1.b-small.a', 'r2.b-big.a', 'r3.b-coil.a',
        'small.b-v.neg', 'big.b-v.neg', 'coil.b-v.neg'],
      0.02,
    )
    for (const id of ['small', 'big', 'coil']) {
      const { v, i } = sim.reactive(id)
      expect(Number.isFinite(v) && Number.isFinite(i)).toBe(true)
    }
  })

  it('divides voltage between series capacitors', () => {
    const sim = start(
      { v: ['dcSupply', { voltage: 10 }], a: ['capacitor'], b: ['capacitor'] },
      ['v.pos-a.a', 'a.b-b.a', 'b.b-v.neg'], 0.01)
    within(sim.reactive('a').v, 5, 0.02)
    within(sim.reactive('b').v, 5, 0.02)
  })

  it('enters the current limit without a voltage glitch', () => {
    const sim = start(
      { v: ['dcSupply', { voltage: 5, limit: 1 }], l: ['inductor', { inductance: 0.1, resistance: 3 }] },
      ['v.pos-l.a', 'l.b-v.neg'], 4e-5)
    let lowest = Infinity
    for (let k = 0; k < 2000; k++) {
      sim.advance(4e-5)
      lowest = Math.min(lowest, sim.reactive('l').v)
    }
    expect(sim.readings.v.cc).toBe(true)
    expect(lowest).toBeGreaterThan(2.9)
  })

  it('leaves no alternating current after shorting a capacitor', () => {
    const parts: Parts = { v: ['dcSupply', { voltage: 5 }], c: ['capacitor'], s: ['spst'], a: ['ammeter'], r: ['resistor', { resistance: 10000 }] }
    const sim = start(parts, ['v.pos-c.a', 'c.b-v.neg'], 0.01)
    sim.setCircuit(circuit({ ...parts, s: ['spst', { closed: true }] }, ['c.a-s.a', 's.b-a.pos', 'a.neg-c.b']))
    advance(sim, 0.02)
    let worst = 0
    for (let k = 0; k < 20; k++) {
      sim.advance(2e-4)
      worst = Math.max(worst, Math.abs(sim.reactive('c').i))
    }
    expect(worst).toBeLessThan(1e-8)
  })

  it('holds the split between two very small series capacitors', () => {
    const sim = start(
      { v: ['dcSupply', { voltage: 10 }], a: ['capacitor', { capacitance: 1e-10 }], b: ['capacitor', { capacitance: 1e-10 }] },
      ['v.pos-a.a', 'a.b-b.a', 'b.b-v.neg'], 5)
    within(sim.reactive('a').v, 5, 0.02)
    within(sim.reactive('b').v, 5, 0.02)
  })

  it('is not disturbed by moving a part', () => {
    const parts = circuit(
      { v: ['dcSupply', { voltage: 5 }], s: ['spdt'], c: ['capacitor'], l: ['inductor', { resistance: 0 }] },
      ['v.pos-s.t1', 's.c-c.a', 's.t2-l.a', 'l.b-v.neg', 'c.b-v.neg'],
    )
    const flipped = { ...parts, components: parts.components.map((c) => (c.id === 's' ? { ...c, props: { pos: 'q' } } : c)) }
    const ring = (move: boolean) => {
      const sim = new Simulator()
      sim.setCircuit(parts)
      advance(sim, 0.01)
      sim.setCircuit(flipped)
      for (let k = 0; k < 100; k++) {
        if (move) sim.setCircuit({ ...flipped, components: flipped.components.map((c) => ({ ...c, x: k })) })
        sim.advance(1e-4)
      }
      return sim.reactive('c').v
    }
    expect(ring(true)).toBeCloseTo(ring(false), 9)
  })

  it('brings a deleted capacitor back with its charge', () => {
    const full = circuit({ v: ['dcSupply', { voltage: 5 }], c: ['capacitor'] }, ['v.pos-c.a', 'c.b-v.neg'])
    const sim = new Simulator()
    sim.setCircuit(full)
    advance(sim, 0.01)
    sim.setCircuit({ components: full.components.slice(0, 1), wires: [] })
    advance(sim, 0.01)
    sim.setCircuit({ ...full, wires: [] })
    advance(sim, 0.01)
    within(sim.reactive('c').v, 5, 0.01)
  })

  it('does not call a charging capacitor a short circuit', () => {
    const sim = start(
      { v: ['dcSupply', { voltage: 5, limit: 1 }], c: ['capacitor', { capacitance: 1 }] },
      ['v.pos-c.a', 'c.b-v.neg'], 0.2)
    expect(sim.readings.v.warning).toBe('Current limit')
  })

  it('does not call a reactive load a short circuit', () => {
    const sim = start(
      {
        g: ['funcGen', { vpp: 10, freq: 1591.5 }], r: ['resistor', { resistance: 100 }],
        l: ['inductor'], c: ['capacitor'],
      },
      ['g.out-l.a', 'l.b-c.a', 'c.b-r.a', 'r.b-g.gnd'], 0.5)
    expect(sim.readings.g.warning).toBeUndefined()
  })

  it('does not zig-zag on a square wave', () => {
    const sim = start(
      { g: ['funcGen', { wave: 'square', vpp: 10, freq: 100 }], r: ['resistor', { resistance: 1000 }], c: ['capacitor'] },
      ['g.out-r.a', 'r.b-c.a', 'c.b-g.gnd'], 0.0525)
    let previous = Math.sign(sim.reactive('c').i)
    let flips = 0
    for (let k = 0; k < 1000; k++) {
      sim.advance(2e-5)
      const sign = Math.sign(sim.reactive('c').i)
      if (sign !== previous) flips++
      previous = sign
    }
    expect(flips).toBe(4)
  })
})

describe('ohm range on capacitors and inductors', () => {
  const meter = ['d.v-x.a', 'd.com-x.b']
  const read = (type: 'capacitor' | 'inductor', props = {}) => {
    const sim = new Simulator()
    sim.setCircuit(circuit({ x: [type, props], d: ['multimeter', { mode: 'ohm' }] }, meter))
    sim.advance(0.2)
    return sim.readings.d
  }

  it('reads a discharged capacitor as open', () => {
    expect(read('capacitor').value).toBe(Infinity)
    expect(read('capacitor').warning).toBeUndefined()
  })

  it('reads the winding resistance of an inductor', () => {
    expect(read('inductor', { resistance: 10 }).value).toBeCloseTo(10, 3)
    expect(read('inductor', { resistance: 10 }).warning).toBeUndefined()
  })

  it('warns that a charged capacitor is live', () => {
    const parts = { v: ['dcSupply'], x: ['capacitor'], d: ['multimeter', { mode: 'ohm' }] } as const
    const sim = new Simulator()
    sim.setCircuit(circuit(parts as never, ['v.pos-x.a', 'x.b-v.neg']))
    sim.advance(0.01)
    sim.setCircuit(circuit(parts as never, meter))
    sim.advance(0.01)
    expect(sim.readings.d.warning).toBe('Live circuit')
  })

  it('warns that an energised inductor is live', () => {
    const sim = new Simulator()
    sim.setCircuit(circuit(
      { v: ['dcSupply'], r: ['resistor', { resistance: 100 }], x: ['inductor'], d: ['multimeter', { mode: 'ohm' }] },
      ['v.pos-r.a', 'r.b-x.a', 'x.b-v.neg', ...meter]))
    sim.advance(0.01)
    expect(sim.readings.d.warning).toBe('Live circuit')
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

  it('keeps ammeter overload warning when advance ends on a window boundary', () => {
    const sim = new Simulator()
    sim.setCircuit(
      circuit(
        { v: ['dcSupply', { voltage: 20, limit: 20 }], r: ['resistor', { resistance: 1, rating: 1000 }], a: ['ammeter'] },
        ['v.pos-a.pos', 'a.neg-r.a', 'r.b-v.neg'],
      ),
    )
    sim.advance(0.05) // exact 50 ms window boundary
    expect(sim.readings.a.value).toBeGreaterThan(10)
    expect(sim.readings.a.warning).toBe('Overload')
  })
})

describe('regression fixes', () => {
  it('removes deleted component readings so a removed beeping multimeter stops beeping', () => {
    const sim = new Simulator()
    sim.setCircuit(circuit({ d: ['multimeter', { mode: 'cont' }] }, ['d.v-d.com']))
    sim.advance(0.05)
    expect(sim.readings.d?.beep).toBe(true)
    sim.setCircuit(circuit({}, []))
    expect(sim.readings.d).toBeUndefined()
  })

  it('rebuilds breadboard netlist when a component scale changes', () => {
    const sim = new Simulator()
    const base = circuit(
      {
        b: ['breadboard', {}],
        v: ['dcSupply', { voltage: 10 }],
        r: ['resistor', { resistance: 100 }],
      },
      ['v.pos-b.a12', 'v.neg-b.a18'],
    )
    const r = base.components.find((c) => c.id === 'r')!
    r.x = 0
    r.y = -60 // terminals at (-60, -60)=c12 and (60, -60)=c18
    sim.setCircuit(base)
    sim.advance(0.06)
    expect(sim.readings.v.current).toBeCloseTo(0.1, 3)

    const scaled = {
      ...base,
      components: base.components.map((c) => (c.id === 'r' ? { ...c, scale: 1.5 } : c)),
    }
    sim.setCircuit(scaled)
    sim.advance(0.06)
    expect(sim.readings.v.current).toBeCloseTo(0, 4)
  })

  it('keeps Live circuit warning on funcGen CH2 at exact window boundaries', () => {
    const sim = new Simulator()
    sim.setCircuit(
      circuit(
        {
          g: ['funcGen', { on: false, on2: true, wave2: 'sine', vpp2: 10, freq2: 50, offset2: 0, phase2: 0 }],
          r: ['resistor', { resistance: 100 }],
          m: ['multimeter', { mode: 'cont' }],
        },
        ['g.out2-r.a', 'r.b-g.gnd', 'm.v-g.out2', 'm.com-g.gnd'],
      ),
    )
    sim.advance(0.2)
    expect(sim.readings.m.warning).toBe('Live circuit')
    expect(sim.readings.m.beep).toBe(false)
  })

  it('restores repaired resistor conductance immediately for ohmmeter while paused', () => {
    const sim = new Simulator()
    sim.setCircuit(
      circuit(
        { v: ['dcSupply', { voltage: 30 }], r: ['resistor', { resistance: 100, rating: 0.25 }] },
        ['v.pos-r.a', 'r.b-v.neg'],
      ),
    )
    sim.advance(3)
    expect(sim.readings.r.burnt).toBe(true)
    sim.setCircuit(
      circuit(
        { r: ['resistor', { resistance: 100, rating: 0.25 }], m: ['multimeter', { mode: 'ohm' }] },
        ['m.v-r.a', 'm.com-r.b'],
      ),
    )
    sim.advance(0.05)
    expect(sim.readings.m.value).toBe(Infinity)
    sim.repair('r')
    expect(sim.readings.m.value).toBeCloseTo(100, 1)
  })

  it('clears stale readings when funcGen CH1 or multimeter is turned off', () => {
    const sim = new Simulator()
    sim.setCircuit(
      circuit(
        {
          v: ['dcSupply', { voltage: 12 }],
          m: ['multimeter', { mode: 'dcv' }],
          g: ['funcGen', { on: true, on2: true, freq: 1, freq2: 0.1, vpp: 10 }],
        },
        ['v.pos-m.v', 'v.neg-m.com'],
      ),
    )
    sim.advance(10)
    expect(sim.readings.m.value).toBeCloseTo(12, 2)
    expect(sim.readings.g.value).toBeGreaterThan(1)

    sim.setCircuit(
      circuit(
        {
          v: ['dcSupply', { voltage: 12 }],
          m: ['multimeter', { mode: 'off' }],
          g: ['funcGen', { on: false, on2: true, freq: 1, freq2: 0.1, vpp: 10 }],
        },
        ['v.pos-m.v', 'v.neg-m.com'],
      ),
    )
    sim.advance(0.05)
    expect(sim.readings.m.value).toBe(0)
    expect(sim.readings.g.value).toBe(0)
    expect(sim.readings.g.current).toBe(0)
  })

  it('handles 1-sample mathTrace, empty measure(), and monotonic singleShot() IDs', () => {
    const view = {
      span: { ch1: 1, ch2: 1 },
      t: { ch1: [0], ch2: [0] },
      ch1: [3],
      ch2: [1],
      stats: {
        ch1: { vpp: 0, vrms: 0, mean: 0, freq: null },
        ch2: { vpp: 0, vrms: 0, mean: 0, freq: null },
      },
      triggered: true,
    }
    const out = mathTrace(view, { mathOp: '-', hpos: 0, hpos2: 0, tdiv: 0.1, tdiv2: 0.1 })
    expect(out.v).toEqual([2])
    expect(measure([], [])).toEqual({ vpp: 0, vrms: 0, mean: 0, freq: null })
    expect(singleShot().single).toBeLessThan(singleShot().single)
  })

  it('validates component IDs, curSel, and funcGen power in parseCircuit()', () => {
    expect(() => parseCircuit(JSON.stringify({ components: [{ id: '', type: 'resistor' }], wires: [] }))).toThrow()
    expect(() => parseCircuit(JSON.stringify({ components: [{ id: 'a.b', type: 'resistor' }], wires: [] }))).toThrow()
    const parsed = parseCircuit(
      JSON.stringify({
        components: [
          { id: 's', type: 'scope', props: { curSel: 1.5 } },
          { id: 'g', type: 'funcGen', props: { power: false, on: true, on2: true } },
        ],
        wires: [],
      }),
    )
    expect(parsed.components[0].props.curSel).toBe(1)
    expect(parsed.components[1].props.on).toBe(false)
    expect(parsed.components[1].props.on2).toBe(false)
  })

  it('exits CC mode on a 0 A limit supply once unloaded', () => {
    const sim = new Simulator()
    sim.setCircuit(circuit({ v: ['dcSupply', { voltage: 12, limit: 0 }], r: ['resistor', { resistance: 100 }] }, ['v.pos-r.a', 'r.b-v.neg']))
    sim.advance(0.06)
    expect(sim.readings.v.cc).toBe(true)
    sim.setCircuit(circuit({ v: ['dcSupply', { voltage: 12, limit: 0 }] }, []))
    sim.advance(0.06)
    expect(sim.readings.v.cc).toBe(false)
    expect(sim.readings.v.value).toBeCloseTo(12, 2)
  })
})
