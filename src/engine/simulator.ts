import {
  FUSE_AMPS, FUNCGEN_R, buildBranches, lampResistance, newState, waveform,
  type Branch, type PartState,
} from './models'
import { LU } from './matrix'
import { UnionFind, buildNetlist, type Netlist } from './netlist'
import { ScopeBuffer, type ScopeView } from './scope'
import { Mna } from './solver'
import type { Circuit, Component } from './types'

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
  cc?: boolean
  beep?: boolean
  warning?: string
  lamps?: LampReading[]
}

const TAU_LAMP = 0.08
const TAU_RESISTOR = 0.5
const BLOW_LAMP = 1.8
const BURN_RESISTOR = 3
const MAX_STEPS = 12000
const OHMS_RANGE = 4e7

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
  private scopes = new Map<string, ScopeBuffer>()
  private acc = new Map<string, Accumulator>()
  private flags = new Set<string>()
  private windowTime = 0
  private wiring = ''

  setCircuit(circuit: Circuit): void {
    this.circuit = circuit
    this.net = buildNetlist(circuit)
    this.branches = circuit.components.flatMap((c) => buildBranches(c, (t) => this.net.node(c.id, t)))
    for (const b of this.branches) if (b.kind === 'V') b.cc = this.states.get(b.comp)?.cc ?? false
    this.mna = new Mna(this.net.nodeCount, this.branches)

    const ids = new Set(circuit.components.map((c) => c.id))
    for (const map of [this.states, this.scopes]) for (const id of map.keys()) if (!ids.has(id)) map.delete(id)

    // Rewiring or changing a meter range starts a fresh measurement window.
    const wiring = JSON.stringify([
      circuit.wires.map((w) => [w.from, w.to]),
      circuit.components.map((c) => [c.id, c.props.mode]),
    ])
    if (wiring !== this.wiring) {
      this.wiring = wiring
      this.resetWindow()
    }
  }

  reset(): void {
    this.time = 0
    this.states.clear()
    this.scopes.clear()
    this.readings = {}
    for (const b of this.branches) if (b.kind === 'V') b.cc = false
    this.resetWindow()
  }

  /** Replace a blown lamp, resistor or fuse. */
  repair(comp: string, index = 0): void {
    const s = this.states.get(comp)
    if (!s) return
    s.blown[index] = false
    s.heat[index] = 0
  }

  private state(id: string): PartState {
    let s = this.states.get(id)
    if (!s) this.states.set(id, (s = newState()))
    return s
  }

  private activeGenerators(): Component[] {
    return this.circuit.components.filter((c) => c.type === 'funcGen' && c.props.on)
  }

  timeStep(): number {
    let dt = 1e-3
    for (const g of this.activeGenerators()) dt = Math.min(dt, 1 / ((g.props.freq as number) * 100))
    for (const c of this.circuit.components) {
      if (c.type === 'scope') dt = Math.min(dt, (c.props.tdiv as number) / 50)
    }
    return Math.max(2e-6, dt)
  }

  /** Window for meter averaging: a whole number of periods of the slowest generator. */
  private windowLength(): number {
    const freqs = this.activeGenerators().map((g) => g.props.freq as number)
    if (!freqs.length) return 0.05
    const f = Math.min(...freqs)
    return Math.max(1, Math.ceil(0.2 * f)) / f
  }

  private resetWindow(): void {
    this.acc.clear()
    this.flags.clear()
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
          b.emf = c.type === 'funcGen' ? waveform(c, this.time) : (c.props.voltage as number)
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
    this.mna.solve()
    this.windowTime += dt

    bi = 0
    for (const c of parts) {
      let i = 0
      let v = 0
      for (; bi < this.branches.length && this.branches[bi].comp === c.id; bi++) {
        const b = this.branches[bi]
        if (b.kind === 'V') {
          this.state(c.id).cc = b.cc
          if (c.type === 'funcGen' && Math.abs(b.emf) > 0.2 && Math.abs(b.i) * FUNCGEN_R > 0.9 * Math.abs(b.emf)) {
            this.flags.add(c.id)
          }
          this.sample(`${c.id}/v`, b.v, dt)
          this.sample(`${c.id}/i`, b.i, dt)
          continue
        }
        i = b.i
        v = b.v
        if (c.type === 'resistor') this.heat(c.id, 0, (v * i) / (c.props.rating as number), dt, TAU_RESISTOR, BURN_RESISTOR)
        if (c.type === 'lampBoard') {
          const k = Number(b.key[4])
          this.heat(c.id, k, (v * i) / (c.props[`w${k}`] as number), dt, TAU_LAMP, BLOW_LAMP)
          this.sample(`${c.id}/p${k}`, v * i, dt)
        }
        if (b.key === 'fuse' && Math.abs(i) > FUSE_AMPS) this.state(c.id).blown[0] = true
      }
      if (c.type === 'resistor' || c.type === 'ammeter') {
        this.sample(`${c.id}/v`, v, dt)
        this.sample(`${c.id}/i`, i, dt)
      } else if (c.type === 'voltmeter') {
        this.sample(`${c.id}/v`, v, dt)
      } else if (c.type === 'multimeter') {
        this.sample(`${c.id}/v`, v, dt)
        this.sample(`${c.id}/i`, i, dt)
      } else if (c.type === 'scope') {
        let buffer = this.scopes.get(c.id)
        if (!buffer) this.scopes.set(c.id, (buffer = new ScopeBuffer()))
        if (!c.props.frozen) {
          const gnd = this.mna.voltage(this.net.node(c.id, 'gnd'))
          buffer.push(
            this.time,
            this.mna.voltage(this.net.node(c.id, 'ch1')) - gnd,
            this.mna.voltage(this.net.node(c.id, 'ch2')) - gnd,
            ((c.props.tdiv as number) * 10) / 2500,
          )
        }
      }
    }

    if (this.windowTime >= this.windowLength() - dt / 2) {
      this.publish(true)
      this.resetWindow()
    }
  }

  private heat(id: string, k: number, load: number, dt: number, tau: number, limit: number): void {
    const s = this.state(id)
    s.heat[k] += (load - s.heat[k]) * (1 - Math.exp(-dt / tau))
    if (s.heat[k] > limit) s.blown[k] = true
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
        case 'dcSupply':
        case 'funcGen': {
          r.cc = s.cc && !!c.props.on
          if (fresh) {
            const ac = c.type === 'funcGen'
            r.value = ac ? v.rms : v.mean
            r.current = ac ? i.rms : i.mean
            const short = ac ? this.flags.has(c.id) : r.cc && Math.abs(v.mean) < 0.5 && (c.props.voltage as number) > 0.5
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
            r.power = (v.rms * v.rms) / (c.props.resistance as number)
          }
          r.warning = r.burnt ? 'Burnt out' : s.heat[0] > 1 ? 'Over rating' : undefined
          break
        case 'lampBoard':
          r.lamps = [0, 1, 2, 3].map((k) => ({
            heat: s.blown[k] ? 0 : s.heat[k],
            blown: s.blown[k],
            power: fresh ? this.stats(`${c.id}/p${k}`).mean : (previous?.lamps?.[k].power ?? 0),
          }))
          break
        case 'ammeter':
          if (fresh) r.value = c.props.ac ? i.ac : i.mean
          r.warning = Math.abs(i.rms) > FUSE_AMPS ? 'Overload' : undefined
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
    if (fresh) r.value = mode === 'dcv' ? v.mean : mode === 'acv' ? v.ac : mode === 'dca' ? i.mean : mode === 'aca' ? i.ac : 0
    if ((mode === 'dca' || mode === 'aca') && this.state(c.id).blown[0]) r.warning = 'Fuse blown'
  }

  /** Inject 1 mA between two nodes of the source-free network and read the voltage. */
  private resistance(a: number, b: number): { ohms: number; live: boolean } {
    if (a === b) return { ohms: 0, live: false }
    const ref = this.net.nodeCount // union-find slot for the reference node
    const slot = (n: number) => (n < 0 ? ref : n)
    const conducting = this.branches.filter((br) => br.kind === 'V' || br.g > 0)
    const uf = new UnionFind(this.net.nodeCount + 1)
    for (const br of conducting) uf.union(slot(br.a), slot(br.b))
    const inIsland = (n: number) => uf.find(slot(n)) === uf.find(slot(a)) || uf.find(slot(n)) === uf.find(slot(b))
    const island = conducting.filter((br) => inIsland(br.a))

    const powered = island.some((br) => br.kind === 'V' && Math.abs(br.emf) > 1e-6)
    const live = powered && (Math.abs(this.mna.voltage(a) - this.mna.voltage(b)) > 5e-3 || island.some((br) => Math.abs(br.i) > 1e-6))
    if (uf.find(slot(a)) !== uf.find(slot(b))) return { ohms: Infinity, live }

    // Ground node b and solve for the others in the island.
    const index = new Map<number, number>()
    const at = (n: number) => {
      if (n === b) return -1
      let k = index.get(n)
      if (k === undefined) index.set(n, (k = index.size))
      return k
    }
    const edges = island.map((br) => [at(br.a), at(br.b), br.kind === 'R' ? br.g : 1 / br.r] as const)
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

  scopeView(id: string): ScopeView | null {
    const c = this.circuit.components.find((x) => x.id === id)
    const buffer = this.scopes.get(id)
    if (!c || !buffer) return null
    const p = c.props
    const view = buffer.view(
      (p.tdiv as number) * 10,
      p.trigSrc as 'ch1' | 'ch2',
      p.trigLevel as number,
      p.edge === 'rising',
      [p.coup1 === 'ac', p.coup2 === 'ac'],
    )
    for (const ch of ['ch1', 'ch2'] as const) {
      if (view && p[ch === 'ch1' ? 'coup1' : 'coup2'] === 'gnd') {
        view[ch] = view[ch].map(() => 0)
        view.stats[ch] = { vpp: 0, vrms: 0, mean: 0, freq: null }
      }
    }
    return view
  }
}
