import type { Component } from './types'

/** Thermal voltage at room temperature. */
const VT = 0.02585
/** Keeps a blocking junction from vanishing out of the matrix altogether. */
const LEAK = 1e-12
/** Current at which a Zener shows its rated voltage. */
export const ZENER_TEST_AMPS = 0.005

export interface Junction {
  /** saturation current, and emission coefficient times thermal voltage */
  is: number
  nvt: number
  /** series resistance */
  rs: number
  /** reverse breakdown voltage; Infinity when it never breaks down here */
  vz: number
  /** how sharply breakdown sets in */
  zvt: number
}

/** Manufacturers' SPICE figures, and the average current each stands. */
const RECTIFIERS: Record<string, { is: number; n: number; rs: number; amps: number }> = {
  '1N4007': { is: 7.02767e-9, n: 1.80803, rs: 0.0341512, amps: 1 },
  '1N4148': { is: 2.52e-9, n: 1.752, rs: 0.568, amps: 0.2 },
}
export const DIODE_MODELS = Object.keys(RECTIFIERS)

export const LED_AMPS = 0.02
/** Forward voltage of each colour at 20 mA. */
export const LED_VOLTS: Record<string, number> = { red: 2, yellow: 2.1, green: 2.2, blue: 3.2, white: 3.2 }
export const LED_COLORS = Object.keys(LED_VOLTS)

export function junctionOf(c: Component): Junction {
  if (c.type === 'led') {
    const nvt = 2 * VT
    const rs = 5
    const vj = (LED_VOLTS[c.props.color as string] ?? 2) - LED_AMPS * rs
    return { is: LED_AMPS / Math.expm1(vj / nvt), nvt, rs, vz: Infinity, zvt: nvt }
  }
  const m = RECTIFIERS[c.type === 'diode' ? (c.props.model as string) : '1N4148'] ?? RECTIFIERS['1N4007']
  return { is: m.is, nvt: m.n * VT, rs: m.rs, vz: c.type === 'zener' ? (c.props.vz as number) : Infinity, zvt: 2 * VT }
}

/** Load on the part, 1 being all it is rated for. */
export function diodeLoad(c: Component, v: number, i: number): number {
  if (c.type === 'zener') return (v * i) / Math.max(1e-3, c.props.rating as number)
  return Math.abs(i) / (c.type === 'led' ? LED_AMPS : (RECTIFIERS[c.props.model as string] ?? RECTIFIERS['1N4007']).amps)
}

/** Current through the junction at this voltage, and its slope. */
export function junctionCurrent(j: Junction, vj: number): { i: number; g: number } {
  const e = Math.exp(Math.min(200, vj / j.nvt))
  let i = j.is * (e - 1) + LEAK * vj
  let g = (j.is * e) / j.nvt + LEAK
  if (j.vz < Infinity) {
    const z = ZENER_TEST_AMPS * Math.exp(Math.min(200, (-vj - j.vz) / j.zvt))
    i -= z
    g += z / j.zvt
  }
  return { i, g }
}

/** SPICE's junction limiting: an exponential must be approached in small steps or it overflows. */
function limit(next: number, last: number, nvt: number, is: number): number {
  const knee = nvt * Math.log(nvt / (Math.SQRT2 * is))
  if (next <= knee || Math.abs(next - last) <= 2 * nvt) return next
  if (last <= 0) return nvt * Math.log(next / nvt)
  const arg = 1 + (next - last) / nvt
  return arg > 0 ? last + nvt * Math.log(arg) : knee
}

export function limitJunction(j: Junction, next: number, last: number): number {
  if (j.vz < Infinity && next < -j.vz / 2) {
    return -(limit(-next - j.vz, -last - j.vz, j.zvt, ZENER_TEST_AMPS) + j.vz)
  }
  return limit(next, last, j.nvt, j.is)
}
