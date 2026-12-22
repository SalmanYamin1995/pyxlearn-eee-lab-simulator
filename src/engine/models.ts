import { junctionOf, type Junction } from './diode'
import type { Component } from './types'

export const METER_R_VOLTS = 1e7
export const METER_R_AMPS = 0.01
export const SCOPE_R = 1e6
export const SWITCH_R = 0.005
export const SUPPLY_R = 0.01
export const FUNCGEN_R = 50
export const FUSE_AMPS = 10

/** A two-node element. Voltage sources carry their current as an extra MNA unknown. */
export type Branch =
  | { kind: 'R'; comp: string; key: string; a: number; b: number; g: number; v: number; i: number }
  | {
      /** capacitor or inductor, as a conductance g with a history current j: i = g·v + j */
      kind: 'C' | 'L'; comp: string; key: string; a: number; b: number
      /** farads or henries */
      value: number
      /** series winding resistance */
      rs: number
      g: number; j: number; v: number; i: number
    }
  | {
      /** diode, as the conductance g and offset current j of its curve at the present voltage: i = g·v + j */
      kind: 'D'; comp: string; key: string; a: number; b: number
      junction: Junction
      /** voltage across the junction itself at the last pass, without its series resistance */
      vj: number
      /** burnt open */
      off: boolean
      g: number; j: number; v: number; i: number
    }
  | {
      kind: 'V'; comp: string; key: string; a: number; b: number
      /** open-circuit voltage and series resistance */
      emf: number; r: number
      /** current limit; Infinity when the source has none */
      limit: number; cc: boolean
      /** current delivered out of terminal a */
      v: number; i: number
    }

/** Per-component state that survives circuit edits. */
export interface PartState {
  heat: number[]
  blown: boolean[]
  cc: boolean
  /** capacitor or inductor voltage and current at the last step */
  vPrev: number
  iPrev: number
  /** last ringing-prone quantity and how many steps in a row it has changed sign */
  swing: number
  flips: number
}

export const newState = (): PartState => ({ heat: [0, 0, 0, 0], blown: [false, false, false, false], cc: false, vPrev: 0, iPrev: 0, swing: 0, flips: 0 })

/** Repeatable pseudo-random level in -1..1, so a run always reads the same. */
function noise(n: number): number {
  const x = Math.sin(n * 12.9898) * 43758.5453
  return 2 * (x - Math.floor(x)) - 1
}

/** Which function generator output: '' reads the CH1 properties, '2' the CH2 ones. */
export type Channel = '' | '2'

export const channelOf = (b: { key: string }): Channel => (b.key === 'src2' ? '2' : '')

export function waveform(c: Component, t: number, ch: Channel = ''): number {
  const p = c.props as Record<string, number>
  const [wave, vpp, freq, offset, phase, duty] = ['wave', 'vpp', 'freq', 'offset', 'phase', 'duty'].map((k) => p[k + ch])
  const cycle = (((freq * t + phase / 360) % 1) + 1) % 1
  const amp = vpp / 2
  let y: number
  if ((wave as unknown) === 'square') y = cycle < 0.5 ? 1 : -1
  else if ((wave as unknown) === 'triangle') y = cycle < 0.25 ? 4 * cycle : cycle < 0.75 ? 2 - 4 * cycle : 4 * cycle - 4
  else if ((wave as unknown) === 'ramp') y = cycle < 0.5 ? 2 * cycle : 2 * cycle - 2
  else if ((wave as unknown) === 'pulse') y = cycle < duty / 100 ? 1 : -1
  else if ((wave as unknown) === 'noise') y = noise(Math.floor(t * freq * 50))
  else if ((wave as unknown) === 'dc') y = 0
  else y = Math.sin(2 * Math.PI * cycle)
  return offset + amp * y
}

/** Tungsten: cold resistance is about a tenth of the hot value. Quantised so the matrix is reused. */
export function lampResistance(ratedV: number, ratedW: number, heat: number): number {
  const v = Math.max(1e-3, ratedV)
  const w = Math.max(1e-3, ratedW)
  const r = ((v * v) / w) * (0.1 + 0.9 * Math.sqrt(Math.max(0, heat)))
  return Math.exp(Math.round(Math.log(r) * 200) / 200)
}

export function buildBranches(c: Component, node: (term: string) => number): Branch[] {
  const out: Branch[] = []
  const R = (key: string, a: string, b: string, ohms: number) =>
    out.push({ kind: 'R', comp: c.id, key, a: node(a), b: node(b), g: 1 / ohms, v: 0, i: 0 })
  const V = (a: string, b: string, r: number, limit: number, key = 'src') =>
    out.push({ kind: 'V', comp: c.id, key, a: node(a), b: node(b), emf: 0, r, limit, cc: false, v: 0, i: 0 })
  const X = (kind: 'C' | 'L', value: number, rs: number) =>
    out.push({ kind, comp: c.id, key: 'x', a: node('a'), b: node('b'), value, rs, g: 0, j: 0, v: 0, i: 0 })
  const p = c.props

  switch (c.type) {
    case 'dcSupply':
      if (p.on) V('pos', 'neg', SUPPLY_R, Math.max(0, p.limit as number))
      break
    case 'funcGen':
      if (p.power !== false) {
        if (p.on) V('out', 'gnd', FUNCGEN_R, Infinity)
        if (p.on2) V('out2', 'gnd', FUNCGEN_R, Infinity, 'src2')
      }
      break
    case 'resistor':
      R('r', 'a', 'b', Math.max(1e-3, p.resistance as number))
      break
    case 'capacitor':
      X('C', p.capacitance as number, 0)
      break
    case 'inductor':
      X('L', p.inductance as number, p.resistance as number)
      break
    case 'diode':
    case 'zener':
    case 'led':
      out.push({ kind: 'D', comp: c.id, key: 'd', a: node('a'), b: node('k'), junction: junctionOf(c), vj: 0, off: false, g: 0, j: 0, v: 0, i: 0 })
      break
    case 'pot': {
      const total = p.resistance as number
      const alpha = Math.min(1, Math.max(0, p.alpha as number))
      R('aw', 'a', 'w', Math.max(0.01, alpha * total))
      R('wb', 'w', 'b', Math.max(0.01, (1 - alpha) * total))
      break
    }
    case 'lampBoard':
      for (let k = 0; k < 4; k++) R(`lamp${k}`, `a${k}`, `b${k}`, 1) // resistance set each step
      break
    case 'spst':
      if (p.closed) R('s', 'a', 'b', SWITCH_R)
      break
    case 'spdt':
      R('s', 'c', p.pos === 'p' ? 't1' : 't2', SWITCH_R)
      break
    case 'dpst':
      if (p.closed) {
        R('s1', 'a1', 'b1', SWITCH_R)
        R('s2', 'a2', 'b2', SWITCH_R)
      }
      break
    case 'dpdt':
      R('s1', 'c1', p.pos === 'p' ? 'p1' : 'q1', SWITCH_R)
      R('s2', 'c2', p.pos === 'p' ? 'p2' : 'q2', SWITCH_R)
      break
    case 'pushNO':
      if (p.pressed || p.latched) R('s', 'a', 'b', SWITCH_R)
      break
    case 'pushNC':
      if (!(p.pressed || p.latched)) R('s', 'a', 'b', SWITCH_R)
      break
    case 'ammeter':
      R('m', 'pos', 'neg', METER_R_AMPS)
      break
    case 'voltmeter':
      R('m', 'pos', 'neg', METER_R_VOLTS)
      break
    case 'multimeter':
      if (p.mode === 'dcv' || p.mode === 'acv') R('m', 'v', 'com', METER_R_VOLTS)
      if (p.mode === 'dca' || p.mode === 'aca') R('fuse', 'a', 'com', METER_R_AMPS)
      break
    case 'scope':
      R('ch1', 'ch1', 'gnd', SCOPE_R)
      R('ch2', 'ch2', 'gnd', SCOPE_R)
      break
  }
  return out
}
