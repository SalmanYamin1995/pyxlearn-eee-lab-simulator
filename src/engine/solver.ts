import { junctionCurrent, limitJunction } from './diode'
import { LU } from './matrix'
import { UnionFind } from './netlist'
import type { Branch } from './models'

/** Weak bleed to the reference for floating nodes only, so it never drains a capacitor that has a path. */
const GMIN = 1e-10
/** Passes allowed for the diodes to settle on their curves; a handful is usual. */
const MAX_PASSES = 100

type Diode = Extract<Branch, { kind: 'D' }>

/** Replace a diode by the tangent to its curve, taking its series resistance into the slope. */
function linearise(d: Diode): void {
  if (d.off) {
    d.g = d.j = 0
    return
  }
  const { i, g } = junctionCurrent(d.junction, d.vj)
  const k = 1 + g * d.junction.rs
  d.g = g / k
  d.j = (i - g * d.vj) / k
}

/**
 * Modified Nodal Analysis: unknowns are node voltages followed by one current per voltage source.
 * The factorisation is cached until a conductance or source mode changes.
 */
export class Mna {
  private lu: LU | null = null
  private signature: number[] = []
  private open: boolean[] = []
  private readonly diodes: Diode[]
  private readonly sources: Extract<Branch, { kind: 'V' }>[]
  private readonly size: number
  private readonly rhs: Float64Array
  private readonly x: Float64Array
  private readonly nodeCount: number
  private readonly branches: Branch[]

  constructor(nodeCount: number, branches: Branch[]) {
    this.nodeCount = nodeCount
    this.branches = branches
    this.sources = branches.filter((b) => b.kind === 'V')
    this.diodes = branches.filter((b) => b.kind === 'D')
    this.size = nodeCount + this.sources.length
    this.rhs = new Float64Array(this.size)
    this.x = new Float64Array(this.size)
  }

  voltage(node: number): number {
    return node < 0 ? 0 : this.x[node]
  }

  private factorise(): void {
    let k = 0
    let changed = this.lu === null
    for (const b of this.branches) {
      const s = b.kind !== 'V' ? b.g : b.cc ? -1 : b.r
      if (this.signature[k] !== s) {
        this.signature[k] = s
        changed = true
      }
      k++
    }
    if (!changed) return

    const n = this.size
    const m = new Float64Array(n * n)
    const add = (r: number, c: number, v: number) => {
      if (r >= 0 && c >= 0) m[r * n + c] += v
    }
    const reference = this.nodeCount
    const slot = (node: number) => (node < 0 ? reference : node)
    const paths = new UnionFind(this.nodeCount + 1)
    for (const b of this.branches) {
      // A source holding its current limit fixes no voltage, so it is not a path.
      if (b.kind === 'V' ? !b.cc : b.g > 0) paths.union(slot(b.a), slot(b.b))
    }
    for (let i = 0; i < this.nodeCount; i++) if (paths.find(i) !== paths.find(reference)) m[i * n + i] = GMIN
    this.open = this.sources.map((s) => s.cc && paths.find(slot(s.a)) !== paths.find(slot(s.b)))
    let row = this.nodeCount
    for (const b of this.branches) {
      if (b.kind !== 'V') {
        add(b.a, b.a, b.g)
        add(b.b, b.b, b.g)
        add(b.a, b.b, -b.g)
        add(b.b, b.a, -b.g)
      } else {
        add(b.a, row, -1)
        add(b.b, row, 1)
        if (b.cc) add(row, row, 1) // i = limit
        else {
          add(row, b.a, 1) // va - vb + r·i = emf
          add(row, b.b, -1)
          add(row, row, b.r)
        }
        row++
      }
    }
    this.lu = new LU(m, n)
  }

  /** One linear solution with every diode on its present tangent. */
  private pass(): void {
    this.factorise()
    this.rhs.fill(0)
    for (const b of this.branches) {
      if (b.kind === 'R' || b.kind === 'V') continue
      if (b.a >= 0) this.rhs[b.a] -= b.j
      if (b.b >= 0) this.rhs[b.b] += b.j
    }
    let row = this.nodeCount
    for (const s of this.sources) this.rhs[row++] = s.cc ? s.limit : s.emf
    this.lu!.solve(this.rhs, this.x)
  }

  /** Newton's method: solve, move each diode along its curve to the new voltage, and repeat until none moves. */
  private settle(): void {
    for (const d of this.diodes) linearise(d)
    for (let k = 0; k < MAX_PASSES; k++) {
      this.pass()
      let moved = false
      for (const d of this.diodes) {
        if (d.off) continue
        const v = this.voltage(d.a) - this.voltage(d.b)
        const i = d.g * v + d.j
        const wanted = v - i * d.junction.rs
        d.vj = limitJunction(d.junction, wanted, d.vj)
        const actual = junctionCurrent(d.junction, d.vj).i
        if (d.vj !== wanted || Math.abs(actual - i) > 1e-10 + 1e-5 * Math.abs(actual)) moved = true
      }
      if (!moved) return
      for (const d of this.diodes) linearise(d)
    }
  }

  solve(): void {
    // Each pass may move sources between constant-voltage and constant-current operation.
    for (let pass = 0; pass < 8; pass++) {
      this.settle()
      let switched = false
      let row = this.nodeCount
      for (let idx = 0; idx < this.sources.length; idx++) {
        const s = this.sources[idx]
        s.i = this.x[row++]
        s.v = this.voltage(s.a) - this.voltage(s.b)
        if (!s.cc && s.i > s.limit * (1 + 1e-9) + 1e-8) {
          s.cc = true
          switched = true
        } else if (s.cc && (s.v > s.emf - s.r * s.limit + 1e-9 || (s.limit === 0 && this.open[idx]))) {
          s.cc = false
          switched = true
        }
      }
      if (!switched) break
    }
    for (const b of this.branches) {
      if (b.kind !== 'V') {
        b.v = this.voltage(b.a) - this.voltage(b.b)
        b.i = b.v * b.g + (b.kind === 'R' ? 0 : b.j)
      }
    }
  }
}
