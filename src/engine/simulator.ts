import { diodeLoad, LED_AMPS } from './diode'
import {
  FUSE_AMPS, FUNCGEN_R, buildBranches, channelOf, lampResistance, newState, waveform,
  type Branch, type Channel, type PartState,
} from './models'
import { LU } from './matrix'
import { UnionFind, buildNetlist, type Netlist } from './netlist'
import { HDIVS, horizontal, ScopeBuffer, type ScopeChannel, type Coupling, type Shot, type ScopeView } from './scope'
import { Recorder } from './recorder'
import { frequencyResponse, type NodePair, type ResponsePoint } from './response'
import { probe, voltageTerminals } from './signals'
import { Mna } from './solver'
import type { Circuit, Component, Props } from './types'

export interface LampReading {
  power: number
  /** filament heat relative to rated, drives the glow */
  heat: number
  blown: boolean
}

export interface Reading {
  /** headline value: meter reading, or source output voltage */
  value: number
  current?: number
  power?: number
  heat?: number
  burnt?: boolean
  /** light from an LED, 1 at its rated current */
  glow?: number
  cc?: boolean
  beep?: boolean
  warning?: string
  lamps?: LampReading[]
}

const SETTLE_STEPS = 2
const TAU_LAMP = 0.08
const TAU_RESISTOR = 0.5
const BLOW_LAMP = 1.8
const BURN_RESISTOR = 3
const TAU_DIODE = 0.2
const BURN_DIODE = 3
/** The eye's blending of a flickering LED. */
const TAU_GLOW = 0.03
const MAX_STEPS = 12000
const OHMS_RANGE = 4e7

export interface Trace {
  comp: string
  signal: string
}

export const traceKey = (t: Trace) => `${t.comp}:${t.signal}`

interface Accumulator {
  time: number
  sum: number
  sq: number
}

export class Simulator {
  time = 0
  readings: Record<string, Reading> = {}

  private circuit: Circuit = { components: [], wires: [] }
  private net: Netlist = buildNetlist(this.circuit)
  private branches: Branch[] = []
  private mna = new Mna(0, [])
  private states = new Map<string, PartState>()
  /** one record per channel, each sampled to suit that channel's timebase */
  private scopes = new Map<string, [ScopeBuffer, ScopeBuffer]>()
  private acc = new Map<string, Accumulator>()
  private prevRms = new Map<string, number>()
  private windowTime = 0
  private wiring = ''
  private electrical = ''
  /** backward Euler steps still to take after a sudden change, before going back to trapezoidal */
  private settle = 0
  /** history of the watched signals, for the graphs */
  readonly recorder = new Recorder()
  private traces: Trace[] = []
  private probes: (() => number)[] = []

  /** Record these signals, keeping the last `window` seconds. */
  watch(traces: Trace[], window: number): void {
    this.traces = traces
    this.recorder.configure(traces.map(traceKey), window)
    this.compileProbes()
  }

  private compileProbes(): void {
    this.probes = this.traces.map(({ comp, signal }) => {
      const c = this.circuit.components.find((x) => x.id === comp)
      const read = c && probe(
        c,
        signal,
        (term) => {
          const node = this.net.node(comp, term)
          return () => this.mna.voltage(node)
        },
        (key) => {
          const branch = this.branches.find((b) => b.comp === comp && b.key === key)
          return () => branch?.i ?? 0
        },
      )
      return read ?? (() => NaN)
    })
  }

  setCircuit(circuit: Circuit): void {
    const prev = this.circuit
    this.circuit = circuit
    // Moving a part or turning a scope knob changes nothing electrical, so leave the solver alone.
    // On a breadboard, where a part sits (and its scale) decides what it is connected to.
    const placement = circuit.components.some((c) => c.type === 'breadboard')
      ? circuit.components.map((c) => [c.x, c.y, c.rot, c.scale ?? 1])
      : null
    const electrical = JSON.stringify([
      placement,
      circuit.wires.map((w) => [w.from, w.to]),
      circuit.components.map((c) => [c.id, c.type, c.type === 'scope' ? null : c.props]),
    ])
    if (electrical === this.electrical) return
    this.electrical = electrical
    this.net = buildNetlist(circuit)
    this.branches = circuit.components.flatMap((c) => buildBranches(c, (t) => this.net.node(c.id, t)))
    for (const b of this.branches) {
      const s = this.states.get(b.comp)
      if (b.kind === 'V') b.cc = s?.cc ?? false
      if (b.kind === 'D') b.off = s?.blown[0] ?? false
    }
    this.mna = new Mna(this.net.nodeCount, this.branches)
    this.settle = SETTLE_STEPS
    this.compileProbes()

    const ids = new Set(circuit.components.map((c) => c.id))
    // Part states are kept until reset, so undoing a delete brings back its charge.
    for (const id of this.scopes.keys()) if (!ids.has(id)) this.scopes.delete(id)
    for (const id of Object.keys(this.readings)) if (!ids.has(id)) delete this.readings[id]
    // Clear stale meter readings immediately when a multimeter switches ranges.
    const prevById = new Map(prev.components.map((c) => [c.id, c]))
    for (const c of circuit.components) {
      if (c.type === 'multimeter' && prevById.get(c.id)?.props.mode !== c.props.mode) {
        delete this.readings[c.id]
      }
    }

    // Rewiring, changing a meter range, or toggling a source starts a fresh measurement window.
    const wiring = JSON.stringify([
      placement,
      circuit.wires.map((w) => [w.from, w.to]),
      circuit.components.map((c) => [c.id, c.props.mode, c.props.on, c.props.on2]),
    ])
    if (wiring !== this.wiring) {
      this.wiring = wiring
      this.prevRms.clear()
      this.resetWindow()
    }
  }

  reset(): void {
    this.time = 0
    this.states.clear()
    this.scopes.clear()
    this.readings = {}
    this.recorder.clear()
    this.settle = SETTLE_STEPS
    for (const b of this.branches) {
      if (b.kind === 'V') b.cc = false
      if (b.kind === 'D') b.off = false
    }
    this.prevRms.clear()
    this.resetWindow()
  }

  /** Replace a blown lamp, resistor or fuse. */
  repair(comp: string, index = 0): void {
    const s = this.states.get(comp)
    if (!s) return
    s.blown[index] = false
    s.heat[index] = 0
    const c = this.circuit.components.find((x) => x.id === comp)
    if (c) {
      for (const b of this.branches) {
        if (b.comp === comp && b.kind === 'D') b.off = false
        if (b.comp !== comp || b.kind !== 'R') continue
        if (c.type === 'lampBoard' && b.key === `lamp${index}`) {
          b.g = 1 / lampResistance(c.props[`v${index}`] as number, c.props[`w${index}`] as number, 0)
        } else if (c.type === 'resistor') {
          b.g = 1 / Math.max(1e-3, c.props.resistance as number)
        } else if (b.key === 'fuse') {
          b.g = 100
        }
      }
    }
    this.settle = SETTLE_STEPS
    this.publish(false)
  }

  private state(id: string): PartState {
    let s = this.states.get(id)
    if (!s) this.states.set(id, (s = newState()))
    return s
  }

/** Voltage across and current through a capacitor or inductor at the last step. */
  reactive(id: string): { v: number; i: number } {
    const s = this.states.get(id)
    return { v: s?.vPrev ?? 0, i: s?.iPrev ?? 0 }
  }

  /** Frequency of every generator channel that is switched on. */
  private activeFrequencies(): number[] {
    return this.circuit.components
      .filter((c) => c.type === 'funcGen')
      .flatMap((c) => (['', '2'] as const).filter((ch) => c.props[`on${ch}`]).map((ch) => c.props[`freq${ch}`] as number))
  }

  timeStep(): number {
    let dt = 1e-3
    for (const f of this.activeFrequencies()) dt = Math.min(dt, 1 / (f * 100))
    for (const c of this.circuit.components) {
      if (c.type === 'scope') dt = Math.min(dt, horizontal(c.props, 'ch1').tdiv / 50, horizontal(c.props, 'ch2').tdiv / 50)
    }
    dt = Math.min(dt, this.reactiveStep())
    // A short graph window needs a sample for every point it draws.
    if (this.traces.length) dt = Math.min(dt, this.recorder.window / 1000)
    return Math.max(2e-6, dt)
  }

  /** A deliberately cautious step for the capacitors and inductors present: not a circuit analysis. */
  private reactiveStep(): number {
    const values = (type: Component['type'], key: string) =>
      this.circuit.components.filter((c) => c.type === type).map((c) => c.props[key] as number)
    // Switch and meter resistances are left out: milliohms or megohms would pin the step at its floor.
    const ohms = [...values('resistor', 'resistance'), ...values('pot', 'resistance')]
    if (values('funcGen', 'freq').length) ohms.push(FUNCGEN_R)
    const rMin = ohms.length ? Math.min(...ohms) : 50
    const rMax = ohms.length ? Math.max(...ohms) : 50
    const capacitances = values('capacitor', 'capacitance')
    const inductances = values('inductor', 'inductance')
    let dt = Infinity
    for (const c of capacitances) dt = Math.min(dt, (rMin * c) / 50)
    const windings = values('inductor', 'resistance')
    for (const [k, l] of inductances.entries()) {
      dt = Math.min(dt, l / Math.max(rMax, windings[k]) / 50)
      for (const c of capacitances) dt = Math.min(dt, (2 * Math.PI * Math.sqrt(l * c)) / 100)
    }
    return dt
  }

  /** Window for meter averaging: a whole number of periods of the slowest generator. */
  private windowLength(): number {
    const freqs = this.activeFrequencies()
    if (!freqs.length) return 0.05
    const f = Math.min(...freqs)
    return Math.max(1, Math.ceil(0.2 * f)) / f
  }

  private resetWindow(): void {
    this.acc.clear()
    this.windowTime = 0
  }

  /** Advance simulated time; returns how far it actually got (heavy AC may run slower than real time). */
  advance(seconds: number): number {
    const dt = this.timeStep()
    const steps = Math.min(MAX_STEPS, Math.max(1, Math.round(seconds / dt)))
    for (let k = 0; k < steps; k++) this.step(dt)
    this.publish(false)
    return steps * dt
  }

  private step(dt: number): void {
    this.time += dt
    const parts = this.circuit.components
    let bi = 0
    // Branches are grouped by component in component order.
    for (const c of parts) {
      for (; bi < this.branches.length && this.branches[bi].comp === c.id; bi++) {
        const b = this.branches[bi]
        if (b.kind === 'V') {
          const ch = channelOf(b)
          const emf = c.type === 'funcGen' ? waveform(c, this.time, ch) : (c.props.voltage as number)
          const wave = c.props[`wave${ch}`]
          if ((wave === 'square' || wave === 'pulse') && emf !== b.emf) this.settle = SETTLE_STEPS
          b.emf = emf
        } else if (b.kind === 'D') {
          b.off = this.state(c.id).blown[0]
        } else if (c.type === 'lampBoard') {
          const k = Number(b.key[4])
          const s = this.state(c.id)
          b.g = s.blown[k] ? 0 : 1 / lampResistance(c.props[`v${k}`] as number, c.props[`w${k}`] as number, s.heat[k])
        } else if (c.type === 'resistor') {
          b.g = this.state(c.id).blown[0] ? 0 : 1 / Math.max(1e-3, c.props.resistance as number)
        } else if (b.key === 'fuse') {
          b.g = this.state(c.id).blown[0] ? 0 : 100
        }
      }
    }
    // Trapezoidal rings after a jump, so take backward Euler until it has passed.
    const euler = this.settle > 0
    if (euler) this.settle--
    this.companions(dt, euler)
    this.mna.solve()
    // A source entering or leaving its current limit is itself a jump, so redo this step.
    if (!euler && this.branches.some((b) => b.kind === 'V' && b.cc !== this.state(b.comp).cc)) {
      this.companions(dt, true)
      this.mna.solve()
    }
    this.windowTime += dt

    bi = 0
    for (const c of parts) {
      let i = 0
      let v = 0
      for (; bi < this.branches.length && this.branches[bi].comp === c.id; bi++) {
        const b = this.branches[bi]
        if (b.kind === 'V') {
          if (this.state(c.id).cc !== b.cc) this.settle = SETTLE_STEPS
          this.state(c.id).cc = b.cc
          const n = channelOf(b)
          this.sample(`${c.id}/e${n}`, b.emf, dt)
          this.sample(`${c.id}/v${n}`, b.v, dt)
          this.sample(`${c.id}/i${n}`, b.i, dt)
          continue
        }
        i = b.i
        v = b.v
        if (b.kind === 'C' || b.kind === 'L') {
          const s = this.state(c.id)
          s.vPrev = v
          s.iPrev = i
          // Sign flips on consecutive steps are trapezoidal ringing, not signal: damp it with backward Euler.
          const x = b.kind === 'C' ? i : v
          s.flips = x * s.swing < 0 && Math.abs(x) > (b.kind === 'C' ? 1e-9 : 1e-6) ? s.flips + 1 : 0
          s.swing = x
          if (s.flips >= 2) {
            this.settle = SETTLE_STEPS
            s.flips = 0
          }
        }
        if (b.kind === 'D') {
          this.heat(c.id, 0, diodeLoad(c, v, i), dt, TAU_DIODE, BURN_DIODE)
          if (c.type === 'led') this.heat(c.id, 1, Math.max(0, i) / LED_AMPS, dt, TAU_GLOW, Infinity)
        }
        if (c.type === 'resistor') this.heat(c.id, 0, (v * i) / Math.max(1e-3, c.props.rating as number), dt, TAU_RESISTOR, BURN_RESISTOR)
        if (c.type === 'lampBoard') {
          const k = Number(b.key[4])
          this.heat(c.id, k, (v * i) / Math.max(1e-3, c.props[`w${k}`] as number), dt, TAU_LAMP, BLOW_LAMP)
          this.sample(`${c.id}/p${k}`, v * i, dt)
        }
        if (b.key === 'fuse' && Math.abs(i) > FUSE_AMPS && !this.state(c.id).blown[0]) {
          this.state(c.id).blown[0] = true
          this.settle = SETTLE_STEPS
        }
      }
      if (c.type === 'resistor' || c.type === 'ammeter' || c.type === 'diode' || c.type === 'zener' || c.type === 'led') {
        this.sample(`${c.id}/v`, v, dt)
        this.sample(`${c.id}/i`, i, dt)
      } else if (c.type === 'voltmeter') {
        this.sample(`${c.id}/v`, v, dt)
      } else if (c.type === 'multimeter') {
        this.sample(`${c.id}/v`, v, dt)
        this.sample(`${c.id}/i`, i, dt)
      } else if (c.type === 'scope') {
        let buffers = this.scopes.get(c.id)
        if (!buffers) this.scopes.set(c.id, (buffers = [new ScopeBuffer(), new ScopeBuffer()]))
        if (!c.props.frozen) {
          const gnd = this.mna.voltage(this.net.node(c.id, 'gnd'))
          const ch1 = this.mna.voltage(this.net.node(c.id, 'ch1')) - gnd
          const ch2 = this.mna.voltage(this.net.node(c.id, 'ch2')) - gnd
          for (const [k, channel] of (['ch1', 'ch2'] as const).entries()) {
            const interval = (horizontal(c.props, channel).tdiv * HDIVS) / 2500
            buffers[k].push(this.time, ch1, ch2, interval, shotOf(c.props, channel))
          }
        }
      }
    }

    if (this.probes.length) this.recorder.push(this.time, this.probes.map((read) => read()))

    if (this.windowTime >= this.windowLength() - dt / 2) {
      this.publish(true)
      this.prevRms.clear()
      for (const key of this.acc.keys()) this.prevRms.set(key, this.stats(key).rms)
      this.resetWindow()
    }
  }

/** Set each capacitor's and inductor's conductance and history current for the coming step. */
  private companions(dt: number, euler: boolean): void {
    for (const b of this.branches) {
      if (b.kind !== 'C' && b.kind !== 'L') continue
      const { vPrev, iPrev } = this.state(b.comp)
      const z = ((euler ? 1 : 2) * b.value) / dt
      if (b.kind === 'C') {
        b.g = z
        b.j = euler ? -z * vPrev : -(z * vPrev + iPrev)
      } else {
        b.g = 1 / (b.rs + z)
        b.j = euler ? b.g * z * iPrev : b.g * (vPrev + (z - b.rs) * iPrev)
      }
    }
  }

  private heat(id: string, k: number, load: number, dt: number, tau: number, limit: number): void {
    const s = this.state(id)
    s.heat[k] += (load - s.heat[k]) * (1 - Math.exp(-dt / tau))
    if (s.heat[k] > limit && !s.blown[k]) {
      s.blown[k] = true
      this.settle = SETTLE_STEPS
    }
  }

  private sample(key: string, value: number, dt: number): void {
    let a = this.acc.get(key)
    if (!a) this.acc.set(key, (a = { time: 0, sum: 0, sq: 0 }))
    a.time += dt
    a.sum += value * dt
    a.sq += value * value * dt
  }

  private stats(key: string): { mean: number; rms: number; ac: number } {
    const a = this.acc.get(key)
    if (!a) return { mean: 0, rms: 0, ac: 0 }
    const mean = a.sum / a.time
    const ms = a.sq / a.time
    return { mean, rms: Math.sqrt(ms), ac: Math.sqrt(Math.max(0, ms - mean * mean)) }
  }

  /** Meters update once per window; a full publish replaces them, otherwise only live state is refreshed. */
  private publish(windowDone: boolean): void {
    for (const c of this.circuit.components) {
      const previous = this.readings[c.id]
      const s = this.state(c.id)
      const fresh = windowDone || !previous || previous.value === undefined
      const r: Reading = fresh ? { value: 0 } : { ...previous }
      const v = this.stats(`${c.id}/v`)
      const i = this.stats(`${c.id}/i`)

      switch (c.type) {
        case 'funcGen':
          r.value = 0
          r.current = 0
          r.warning = undefined
          if (!fresh) {
            if (c.props.on) {
              r.value = previous.value
              r.current = previous.current
            }
            r.warning = c.props.on || c.props.on2 ? previous.warning : undefined
            break
          }
          // The headline reading is CH1; a short on either output raises the warning.
          if (c.props.on) {
            r.value = v.rms
            r.current = i.rms
          }
          for (const ch of ['', '2'] as const) if (c.props[`on${ch}`] && this.shorted(c.id, ch)) r.warning = 'Short circuit'
          break
        case 'dcSupply': {
          r.cc = s.cc && !!c.props.on
          if (!c.props.on) {
            r.value = 0
            r.current = 0
            r.warning = undefined
          } else if (fresh) {
            r.value = v.mean
            r.current = i.mean
            // Compared over the whole window: a reactive load shifts current against voltage.
            const short = r.cc && Math.abs(v.mean) < 0.5 && v.mean - (previous?.value ?? 0) <= 1e-6 && (c.props.voltage as number) > 0.5 && (c.props.limit as number) > 0
            r.warning = short ? 'Short circuit' : r.cc ? 'Current limit' : undefined
          }
          break
        }
        case 'resistor':
          r.heat = s.heat[0]
          r.burnt = s.blown[0]
          if (fresh) {
            r.value = v.mean
            r.current = i.mean
            r.power = r.burnt ? 0 : (v.rms * v.rms) / Math.max(1e-3, c.props.resistance as number)
          }
          r.warning = r.burnt ? 'Burnt out' : s.heat[0] > 1 ? 'Over rating' : undefined
          break
        case 'diode':
        case 'zener':
        case 'led':
          r.heat = s.heat[0]
          r.burnt = s.blown[0]
          if (fresh) {
            r.value = v.mean
            r.current = i.mean
          }
          if (c.type === 'led') r.glow = r.burnt ? 0 : s.heat[1]
          // A little over rating is what "20 mA" circuits really run at; warn when it matters.
          r.warning = r.burnt ? 'Burnt out' : s.heat[0] > 1.2 ? 'Over rating' : undefined
          break
        case 'lampBoard':
          r.lamps = [0, 1, 2, 3].map((k) => ({
            heat: s.blown[k] ? 0 : s.heat[k],
            blown: s.blown[k],
            power: fresh ? this.stats(`${c.id}/p${k}`).mean : (previous?.lamps?.[k].power ?? 0),
          }))
          break
        case 'ammeter':
          if (fresh) {
            r.value = c.props.ac ? i.ac : i.mean
            r.warning = Math.abs(i.rms) > FUSE_AMPS ? 'Overload' : undefined
          }
          break
        case 'voltmeter':
          if (fresh) r.value = c.props.ac ? v.ac : v.mean
          break
        case 'multimeter':
          this.publishMultimeter(c, r, fresh, v, i)
          break
      }
      this.readings[c.id] = r
    }
  }

  private shorted(id: string, ch: Channel): boolean {
    const emf = this.stats(`${id}/e${ch}`).rms
    return emf > 0.2 && this.stats(`${id}/i${ch}`).rms * FUNCGEN_R > 0.9 * emf
  }

  private publishMultimeter(
    c: Component, r: Reading, fresh: boolean,
    v: { mean: number; ac: number }, i: { mean: number; ac: number },
  ): void {
    const mode = c.props.mode
    r.beep = false
    r.warning = undefined
    if (mode === 'ohm' || mode === 'cont') {
      const { ohms, live } = this.resistance(this.net.node(c.id, 'v'), this.net.node(c.id, 'com'))
      r.value = ohms
      if (live) r.warning = 'Live circuit'
      r.beep = mode === 'cont' && !live && ohms < 50
      return
    }
    if (mode === 'off') {
      r.value = 0
      return
    }
    if (fresh) r.value = mode === 'dcv' ? v.mean : mode === 'acv' ? v.ac : mode === 'dca' ? i.mean : mode === 'aca' ? i.ac : 0
    if ((mode === 'dca' || mode === 'aca') && this.state(c.id).blown[0]) r.warning = 'Fuse blown'
  }

  /** Inject 1 mA between two nodes of the source-free network and read the voltage. */
  private resistance(a: number, b: number): { ohms: number; live: boolean } {
    if (a === b) return { ohms: 0, live: false }
    const ref = this.net.nodeCount // union-find slot for the reference node
    const slot = (n: number) => (n < 0 ? ref : n)
    // On this range a capacitor or a diode is open and an inductor is just its winding.
    const siemens = (br: Branch) =>
      br.kind === 'V' ? 1 / br.r : br.kind === 'R' ? br.g : br.kind === 'L' ? 1 / Math.max(1e-3, br.rs) : 0
    const conducting = this.branches.filter((br) => siemens(br) > 0)
    const uf = new UnionFind(this.net.nodeCount + 1)
    for (const br of conducting) uf.union(slot(br.a), slot(br.b))
    const island = conducting.filter((br) => [a, b].some((n) => uf.find(slot(n)) === uf.find(slot(br.a))))
    // Power still reaches the probes through a diode, so look past those when asking whether anything is live.
    const reach = new UnionFind(this.net.nodeCount + 1)
    const linked = this.branches.filter((br) => siemens(br) > 0 || (br.kind === 'D' && !br.off))
    for (const br of linked) reach.union(slot(br.a), slot(br.b))
    const inReach = (n: number) => [a, b].some((m) => reach.find(slot(n)) === reach.find(slot(m)))
    const around = linked.filter((br) => inReach(br.a))

    const powered = around.some((br) => {
      if (br.kind !== 'V') return false
      if (Math.abs(br.emf) > 1e-6) return true
      const comp = this.circuit.components.find((x) => x.id === br.comp)
      const set = (key: string) => Math.abs(comp!.props[key + channelOf(br)] as number) > 1e-6
      return comp?.type === 'funcGen' && (set('vpp') || set('offset'))
    })
    const acDriven = around.some((br) => {
      if (br.kind !== 'V') return false
      const ch = channelOf(br)
      const irms = Math.max(this.stats(`${br.comp}/i${ch}`).rms, this.prevRms.get(`${br.comp}/i${ch}`) ?? 0)
      const vrms = Math.max(this.stats(`${br.comp}/v${ch}`).rms, this.prevRms.get(`${br.comp}/v${ch}`) ?? 0)
      return irms > 1e-6 || (vrms > 5e-3 && ((br.a === a && br.b === b) || (br.a === b && br.b === a)))
    })
    const stored = this.branches.some((br) => {
      if ((br.kind !== 'C' && br.kind !== 'L') || !(inReach(br.a) || inReach(br.b))) return false
      const { v, i } = this.reactive(br.comp)
      return br.kind === 'C' ? Math.abs(v) > 5e-3 : Math.abs(i) > 1e-6
    })
    const live =
      stored ||
      (powered &&
        (Math.abs(this.mna.voltage(a) - this.mna.voltage(b)) > 5e-3 ||
          around.some((br) => Math.abs(br.i) > 1e-6) ||
          acDriven))
    if (uf.find(slot(a)) !== uf.find(slot(b))) return { ohms: Infinity, live }

    // Ground node b and solve for the others in the island.
    const index = new Map<number, number>()
    const at = (n: number) => {
      if (n === b) return -1
      let k = index.get(n)
      if (k === undefined) index.set(n, (k = index.size))
      return k
    }
    const edges = island.map((br) => [at(br.a), at(br.b), siemens(br)] as const)
    const ia = at(a)
    const n = index.size
    const m = new Float64Array(n * n)
    for (let k = 0; k < n; k++) m[k * n + k] = 1e-12
    for (const [p, q, g] of edges) {
      if (p >= 0) m[p * n + p] += g
      if (q >= 0) m[q * n + q] += g
      if (p >= 0 && q >= 0) {
        m[p * n + q] -= g
        m[q * n + p] -= g
      }
    }
    const rhs = new Float64Array(n)
    rhs[ia] = 1e-3
    const x = new Float64Array(n)
    new LU(m, n).solve(rhs, x)
    const ohms = x[ia] / 1e-3
    return { ohms: ohms > OHMS_RANGE ? Infinity : ohms, live }
  }

  /** Publish readings now, without waiting for the averaging window (single-step). */
  refresh(): void {
    // Right after a window closes there is nothing new, and the readings are already current.
    if (this.windowTime > 0) this.publish(true)
  }

  /**
   * Gain and phase from one voltage to another as a generator channel is swept. The circuit is taken as it
   * stands, biased by its DC sources and offsets, and the running simulation is left alone.
   */
  response(source: { comp: string; channel: Channel }, input: Trace, output: Trace, frequencies: number[]): ResponsePoint[] {
    const pair = ({ comp, signal }: Trace): NodePair | null => {
      const c = this.circuit.components.find((x) => x.id === comp)
      const ends = c && voltageTerminals(c, signal)
      return ends ? { plus: this.net.node(comp, ends.plus), minus: this.net.node(comp, ends.minus) } : null
    }
    const from = pair(input)
    const to = pair(output)
    // Copies, so that finding the bias point does not disturb the live solution.
    const branches = this.branches.map((b): Branch => ({ ...b }))
    const driven = branches.find((b) => b.comp === source.comp && b.kind === 'V' && channelOf(b) === source.channel)
    if (!from || !to || !driven) return []
    for (const b of branches) {
      if (b.kind === 'V') {
        const p = this.circuit.components.find((x) => x.id === b.comp)!.props
        b.emf = (b.key === 'src' && p.voltage !== undefined ? p.voltage : p[`offset${channelOf(b)}`]) as number
      } else if (b.kind === 'C') b.g = b.j = 0
      else if (b.kind === 'L') {
        b.g = 1 / Math.max(1e-3, b.rs)
        b.j = 0
      }
    }
    new Mna(this.net.nodeCount, branches).solve()
    return frequencyResponse(branches, this.net.nodeCount, driven, from, to, frequencies)
  }

  scopeView(id: string): ScopeView | null {
    const c = this.circuit.components.find((x) => x.id === id)
    const buffers = this.scopes.get(id)
    if (!c || !buffers) return null
    const p = c.props
    const cut = (k: 0 | 1, ch: ScopeChannel) => {
      const { tdiv, hpos } = horizontal(p, ch)
      return buffers[k].view(
        tdiv * HDIVS,
        p.trigSrc as ScopeChannel,
        p.trigLevel as number,
        p.edge === 'rising',
        [(p.coup1 as Coupling) || 'dc', (p.coup2 as Coupling) || 'dc'],
        0.5 + hpos / HDIVS,
      )
    }
    const a = cut(0, 'ch1')
    const b = cut(1, 'ch2')
    if (!a || !b) return null
    const view: ScopeView = {
      span: { ch1: a.span, ch2: b.span },
      t: { ch1: a.t, ch2: b.t },
      ch1: a.ch1,
      ch2: b.ch2,
      stats: { ch1: a.stats.ch1, ch2: b.stats.ch2 },
      triggered: (p.trigSrc === 'ch2' ? b : a).triggered,
    }
    if (p.single) view.single = buffers.every((x) => x.done(p.single as number)) ? 'done' : 'ready'
    return view
  }
}

/** The SINGLE acquisition a scope's settings ask for, if any. */
function shotOf(p: Props, channel: ScopeChannel): Shot | undefined {
  if (!p.single) return undefined
  const source = p.trigSrc === 'ch2' ? 'ch2' : 'ch1'
  return {
    id: p.single as number,
    source,
    level: p.trigLevel as number,
    rising: p.edge === 'rising',
    coupling: (p[source === 'ch1' ? 'coup1' : 'coup2'] as Coupling) || 'dc',
    after: horizontal(p, channel).tdiv * (HDIVS / 2 - horizontal(p, channel).hpos),
  }
}
