import { describe, expect, it } from 'vitest'
import { landmarks, logSpace } from '../engine/response'
import { Simulator } from '../engine/simulator'
import type { Circuit, Props } from '../engine/types'
import { EXPERIMENTS, mark } from './experiments'
import { PRESETS } from './presets'

const experiment = (id: string) => EXPERIMENTS.find((e) => e.id === id)!
/** The experiment's circuit with some settings changed, as its steps ask. */
function bench(id: string, changes: Record<string, Props> = {}, more: Partial<Circuit> = {}): Circuit {
  const c = PRESETS.find((p) => p.name === experiment(id).preset)!.circuit()
  return {
    components: [...c.components, ...(more.components ?? [])].map((o) => ({ ...o, props: { ...o.props, ...changes[o.id] } })),
    wires: [...c.wires, ...(more.wires ?? [])],
  }
}
function run(c: Circuit, seconds = 0.2) {
  const sim = new Simulator()
  sim.setCircuit(c)
  for (let t = 0; t < seconds - 1e-9; t += 0.05) sim.advance(0.05)
  return sim
}
/** What a careful student would measure has to be marked right, with room to spare. */
function accepts(id: string, k: number, measured: number) {
  const q = experiment(id).questions[k]
  expect(Math.abs(measured / q.answer - 1), `${q.ask}: measured ${measured}, expected ${q.answer}`).toBeLessThan(q.within * 0.6)
}

describe('experiment answers match the simulator', () => {
  it('voltage divider', () => {
    const first = run(bench('divider')).readings
    accepts('divider', 0, first.dmm.value)
    accepts('divider', 1, first.r1.current!)
    accepts('divider', 2, run(bench('divider', { r2: { resistance: 1000 } })).readings.dmm.value)
    const r2 = bench('divider').components.find((c) => c.id === 'r2')!
    const load = {
      components: [{ ...r2, id: 'r3' }],
      wires: ['a', 'b'].map((term) => ({ id: `x${term}`, from: { comp: 'r2', term }, to: { comp: 'r3', term }, color: 'red' as const })),
    }
    accepts('divider', 3, run(bench('divider', { r2: { resistance: 1000 }, r3: { resistance: 1000 } }, load)).readings.dmm.value)
  })

  it('charging a capacitor', () => {
    const sim = run(bench('rc'), 4.7)
    accepts('rc', 0, 10000 * 470e-6)
    accepts('rc', 1, sim.reactive('c').v)
    for (let t = 0; t < 40; t += 0.05) sim.advance(0.05)
    sim.setCircuit(bench('rc', { s: { pos: 'q' } }))
    for (let t = 0; t < 4.7 - 1e-9; t += 0.05) sim.advance(0.05)
    accepts('rc', 2, sim.reactive('c').v)
    const five = run(bench('rc', { r: { resistance: 5000 } }), 2.35)
    expect(five.reactive('c').v / 12).toBeCloseTo(0.632, 2)
    accepts('rc', 3, 5000 * 470e-6)
  })

  it('series resonance', () => {
    const read = (resistance: number) => {
      const points = run(bench('resonance', { r: { resistance } }), 0.05).response(
        { comp: 'g', channel: '' }, { comp: 'g', signal: 'ch1.v' }, { comp: 's', signal: 'ch2.v' }, logSpace(10, 1e5, 401),
      )
      const { peak, cutoffs } = landmarks(points)!
      return { f: peak.f, width: cutoffs[1] - cutoffs[0] }
    }
    const { f, width } = read(100)
    accepts('resonance', 0, f)
    accepts('resonance', 1, width)
    accepts('resonance', 2, f / width)
    accepts('resonance', 3, read(200).width)
  })

  it('half-wave rectifier', () => {
    const read = (changes: Record<string, Props>) => {
      const sim = new Simulator()
      sim.setCircuit(bench('rectifier', changes))
      sim.watch([{ comp: 'r', signal: 'v' }, { comp: 'g', signal: 'ch1.v' }], 0.1)
      for (let k = 0; k < 40; k++) sim.advance(0.05)
      const [load, gen] = ['r:v', 'g:ch1.v'].map((key) => sim.recorder.points(key).map((p) => Math.abs(p.v)))
      const g = sim.recorder.points('g:ch1.v').map((p) => p.v)
      return { peak: Math.max(...load), low: Math.min(...load), gen: Math.max(...g), n: gen.length }
    }
    const open = read({})
    accepts('rectifier', 0, open.peak)
    accepts('rectifier', 1, open.gen - open.peak)
    const closed = read({ sw: { closed: true } })
    accepts('rectifier', 2, closed.peak - closed.low)
    const large = read({ sw: { closed: true }, c: { capacitance: 1e-4 } })
    accepts('rectifier', 3, large.peak - large.low)
  })

  it('zener regulator', () => {
    const at = (voltage: number) => run(bench('zener', { v: { voltage } })).readings
    accepts('zener', 0, at(12).vm.value)
    accepts('zener', 1, at(12).r.current!)
    accepts('zener', 2, at(15).vm.value)
    accepts('zener', 3, at(4).vm.value)
  })
})

describe('marking', () => {
  const q = experiment('divider').questions[1]
  it('takes any way of writing the value', () => {
    for (const text of ['3.75m', '3.75 mA', '0.00375', '0.00375 A', '3750u']) expect(mark(q, text)).toBe('right')
    expect(mark(experiment('resonance').questions[0], '1.59 kHz')).toBe('right')
  })
  it('tells a slip of the prefix from a wrong value', () => {
    expect(mark(q, '3.75')).toBe('prefix')
    expect(mark(q, '5m')).toBe('wrong')
    expect(mark(q, 'about four')).toBe('unreadable')
    expect(mark(q, ' ')).toBe('blank')
  })
})
