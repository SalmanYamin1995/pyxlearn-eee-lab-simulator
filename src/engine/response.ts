import { LU } from './matrix'
import type { Branch } from './models'

/** Complex value as [real, imaginary]. */
type Complex = [number, number]

export interface ResponsePoint {
  /** hertz */
  f: number
  gainDb: number
  /** degrees, unwrapped so that the curve has no jumps */
  phase: number
}

export interface NodePair {
  plus: number
  minus: number
}

/** Too little to matter in any circuit, but keeps an unconnected node from dividing by zero. */
const TINY = 1e-15

/**
 * Small-signal response of a circuit from one voltage to another, at each frequency. `driven` is the branch
 * whose source is swept. The other sources are quiet, and diodes and lamps count as the resistance they have now.
 */
export function frequencyResponse(
  branches: Branch[], nodeCount: number, driven: Branch, input: NodePair, output: NodePair, frequencies: number[],
): ResponsePoint[] {
  const sources = branches.filter((b) => b.kind === 'V')
  const n = nodeCount + sources.length
  const size = 2 * n
  const out: ResponsePoint[] = []
  let turns = 0
  let last: number | null = null

  for (const f of frequencies) {
    const w = 2 * Math.PI * f
    // Solved as real equations of twice the size: [G −B; B G] [Re; Im].
    const m = new Float64Array(size * size)
    const add = (r: number, c: number, [re, im]: Complex) => {
      if (r < 0 || c < 0) return
      m[r * size + c] += re
      m[(r + n) * size + c + n] += re
      m[r * size + c + n] -= im
      m[(r + n) * size + c] += im
    }
    const rhs = new Float64Array(size)
    for (let k = 0; k < nodeCount; k++) add(k, k, [TINY, 0])
    let row = nodeCount
    for (const b of branches) {
      if (b.kind === 'V') {
        add(b.a, row, [-1, 0])
        add(b.b, row, [1, 0])
        if (b.cc) add(row, row, [1, 0]) // a constant current does not vary at all
        else {
          add(row, b.a, [1, 0])
          add(row, b.b, [-1, 0])
          add(row, row, [b.r, 0])
          if (b === driven) rhs[row] = 1
        }
        row++
        continue
      }
      const y = admittance(b, w)
      add(b.a, b.a, y)
      add(b.b, b.b, y)
      add(b.a, b.b, [-y[0], -y[1]])
      add(b.b, b.a, [-y[0], -y[1]])
    }
    const x = new Float64Array(size)
    new LU(m, size).solve(rhs, x)
    const across = ({ plus, minus }: NodePair): Complex => {
      const at = (k: number, node: number) => (node < 0 ? 0 : x[node + k])
      return [at(0, plus) - at(0, minus), at(n, plus) - at(n, minus)]
    }
    const [a, b] = across(output)
    const [c, d] = across(input)
    const scale = c * c + d * d
    const gain = Math.sqrt((a * a + b * b) / scale)
    // Nothing there to compare: an open circuit, or a point tied to the reference.
    if (!(scale > 1e-24) || !(gain > 1e-9)) continue
    const angle = (Math.atan2((b * c - a * d) / scale, (a * c + b * d) / scale) * 180) / Math.PI
    if (last !== null) turns -= Math.round((angle + turns - last) / 360) * 360
    last = angle + turns
    out.push({ f, gainDb: 20 * Math.log10(gain), phase: last })
  }
  return out
}

function admittance(b: Exclude<Branch, { kind: 'V' }>, w: number): Complex {
  if (b.kind === 'C') return [0, w * b.value]
  if (b.kind === 'L') {
    const x = w * b.value
    const z = b.rs * b.rs + x * x
    return [b.rs / z, -x / z]
  }
  return [b.g, 0]
}

/** Evenly spaced on a logarithmic axis, ends included. */
export const logSpace = (from: number, to: number, count: number): number[] =>
  Array.from({ length: count }, (_, k) => from * (to / from) ** (k / (count - 1)))

export interface Landmarks {
  peak: ResponsePoint
  /** where the gain crosses 3 dB below its peak, lowest frequency first */
  cutoffs: number[]
}

export function landmarks(points: ResponsePoint[]): Landmarks | null {
  if (!points.length) return null
  let top = 0
  for (const [k, p] of points.entries()) if (p.gainDb > points[top].gainDb) top = k
  let peak = points[top]
  if (top > 0 && top < points.length - 1) {
    // The true top lies between samples: fit a parabola through the three highest, on the logarithmic axis.
    const [a, b, c] = [points[top - 1], peak, points[top + 1]]
    const bend = a.gainDb - 2 * b.gainDb + c.gainDb
    const shift = bend < 0 ? (a.gainDb - c.gainDb) / (2 * bend) : 0
    peak = { ...b, f: b.f * (c.f / b.f) ** shift, gainDb: b.gainDb - ((a.gainDb - c.gainDb) * shift) / 4 }
  }
  const level = peak.gainDb - 10 * Math.log10(2)
  const cutoffs: number[] = []
  for (let k = 1; k < points.length; k++) {
    const a = points[k - 1]
    const b = points[k]
    if (a.gainDb >= level === b.gainDb >= level) continue
    cutoffs.push(a.f * (b.f / a.f) ** ((level - a.gainDb) / (b.gainDb - a.gainDb)))
  }
  return { peak, cutoffs }
}
