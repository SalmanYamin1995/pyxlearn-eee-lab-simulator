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
}

export const newState = (): PartState => ({ heat: [0, 0, 0, 0], blown: [false, false, false, false], cc: false })

export function waveform(c: Component, t: number): number {
  const { wave, vpp, freq, offset, phase } = c.props as Record<string, number>
  const cycle = (((freq * t + phase / 360) % 1) + 1) % 1
  const amp = vpp / 2
  let y: number
  if ((wave as unknown) === 'square') y = cycle < 0.5 ? 1 : -1
  else if ((wave as unknown) === 'triangle') y = cycle < 0.25 ? 4 * cycle : cycle < 0.75 ? 2 - 4 * cycle : 4 * cycle - 4
  else y = Math.sin(2 * Math.PI * cycle)
  return offset + amp * y
}

/** Tungsten: cold resistance is about a tenth of the hot value. Quantised so the matrix is reused. */
export function lampResistance(ratedV: number, ratedW: number, heat: number): number {
  const r = ((ratedV * ratedV) / ratedW) * (0.1 + 0.9 * Math.sqrt(heat))
  return Math.exp(Math.round(Math.log(r) * 200) / 200)
}

export function buildBranches(c: Component, node: (term: string) => number): Branch[] {
  const out: Branch[] = []
  const R = (key: string, a: string, b: string, ohms: number) =>
    out.push({ kind: 'R', comp: c.id, key, a: node(a), b: node(b), g: 1 / ohms, v: 0, i: 0 })
  const V = (a: string, b: string, r: number, limit: number) =>
    out.push({ kind: 'V', comp: c.id, key: 'src', a: node(a), b: node(b), emf: 0, r, limit, cc: false, v: 0, i: 0 })
  const p = c.props

  switch (c.type) {
    case 'dcSupply':
      if (p.on) V('pos', 'neg', SUPPLY_R, Math.max(0, p.limit as number))
      break
    case 'funcGen':
      if (p.on) V('out', 'gnd', FUNCGEN_R, Infinity)
      break
    case 'resistor':
      R('r', 'a', 'b', Math.max(1e-3, p.resistance as number))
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
