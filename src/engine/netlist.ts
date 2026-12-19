import { CATALOG } from './catalog'
import type { Circuit } from './types'

export class UnionFind {
  private parent: number[]
  constructor(n: number) {
    this.parent = Array.from({ length: n }, (_, i) => i)
  }
  find(i: number): number {
    while (this.parent[i] !== i) i = this.parent[i] = this.parent[this.parent[i]]
    return i
  }
  union(a: number, b: number): void {
    this.parent[this.find(a)] = this.find(b)
  }
}

export interface Netlist {
  /** number of non-reference nodes; node index -1 is the reference */
  nodeCount: number
  node: (comp: string, term: string) => number
}

/** Terminals joined by wires collapse into one electrical node. */
export function buildNetlist(circuit: Circuit): Netlist {
  const index = new Map<string, number>()
  for (const c of circuit.components) {
    for (const t of CATALOG[c.type].terminals) index.set(`${c.id}.${t}`, index.size)
  }
  const uf = new UnionFind(index.size)
  for (const w of circuit.wires) {
    const a = index.get(`${w.from.comp}.${w.from.term}`)
    const b = index.get(`${w.to.comp}.${w.to.term}`)
    if (a !== undefined && b !== undefined) uf.union(a, b)
  }

  // Prefer a source's return terminal as the 0 V reference.
  let reference: number | undefined
  for (const [type, term] of [['funcGen', 'gnd'], ['dcSupply', 'neg'], ['scope', 'gnd']]) {
    const c = circuit.components.find((x) => x.type === type)
    if (c) {
      reference = uf.find(index.get(`${c.id}.${term}`)!)
      break
    }
  }
  if (reference === undefined && index.size) reference = uf.find(0)

  const nodeOfRoot = new Map<number, number>()
  if (reference !== undefined) nodeOfRoot.set(reference, -1)
  let count = 0
  const ids = new Map<string, number>()
  for (const [key, i] of index) {
    const root = uf.find(i)
    let n = nodeOfRoot.get(root)
    if (n === undefined) nodeOfRoot.set(root, (n = count++))
    ids.set(key, n)
  }
  return { nodeCount: count, node: (comp, term) => ids.get(`${comp}.${term}`) ?? -1 }
}
