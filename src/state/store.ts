import { create } from 'zustand'
import { CATALOG, defaultProps } from '../engine/catalog'
import { Simulator } from '../engine/simulator'
import type { Circuit, Component, ComponentType, Props, TerminalRef, Wire, WireColor } from '../engine/types'
import { PRESETS } from './presets'

export const GRID = 20
export const snap = (v: number) => Math.round(v / GRID) * GRID

export const sim = new Simulator()

export type Selection = { kind: 'comp' | 'wire'; id: string } | null
export interface View {
  x: number
  y: number
  k: number
}

interface LabState extends Circuit {
  selected: Selection
  running: boolean
  wireColor: WireColor
  ortho: boolean
  sound: boolean
  pending: TerminalRef | null
  view: View
  /** keep the whole circuit in frame until the user pans or zooms */
  autoFit: boolean
  /** counts circuit loads */
  loadId: number
  /** bumped whenever readings change */
  frame: number
  scopeId: string | null
  message: string
  add: (type: ComponentType, x: number, y: number) => void
  move: (id: string, x: number, y: number) => void
  setProps: (id: string, patch: Props) => void
  rotate: (id: string) => void
  removeSelected: () => void
  select: (s: Selection) => void
  connect: (terminal: TerminalRef) => void
  cancelWire: () => void
  setWireColor: (c: WireColor) => void
  clearWires: () => void
  load: (c: Circuit) => void
  step: () => void
  reset: () => void
  repair: (id: string, index?: number) => void
  tick: () => void
  set: (patch: Partial<Pick<LabState, 'running' | 'ortho' | 'sound' | 'view' | 'autoFit' | 'scopeId' | 'message'>>) => void
}

let serial = 0
const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(serial++).toString(36)}`

const firstScope = (components: Component[]) => components.find((c) => c.type === 'scope')?.id ?? null

export const useLab = create<LabState>((set, get) => ({
  ...PRESETS[0].circuit(),
  selected: null,
  running: true,
  wireColor: 'red',
  ortho: false,
  sound: false,
  pending: null,
  view: { x: 0, y: 0, k: 1 },
  autoFit: true,
  loadId: 0,
  frame: 0,
  scopeId: null,
  message: '',

  add: (type, x, y) => {
    const c: Component = { id: newId(type), type, x: snap(x), y: snap(y), rot: 0, props: defaultProps(type) }
    set((s) => ({
      components: [...s.components, c],
      selected: { kind: 'comp', id: c.id },
      scopeId: type === 'scope' ? c.id : s.scopeId,
    }))
  },
  move: (id, x, y) =>
    set((s) => {
      const c = s.components.find((o) => o.id === id)
      if (!c || (c.x === snap(x) && c.y === snap(y))) return s
      return { components: s.components.map((o) => (o === c ? { ...o, x: snap(x), y: snap(y) } : o)) }
    }),
  setProps: (id, patch) =>
    set((s) => ({
      components: s.components.map((c) => (c.id === id ? { ...c, props: { ...c.props, ...patch } } : c)),
    })),
  rotate: (id) =>
    set((s) => ({
      components: s.components.map((c) => (c.id === id ? { ...c, rot: ((c.rot + 90) % 360) as Component['rot'] } : c)),
    })),
  removeSelected: () =>
    set((s) => {
      const sel = s.selected
      if (!sel) return s
      if (sel.kind === 'wire') return { wires: s.wires.filter((w) => w.id !== sel.id), selected: null }
      const components = s.components.filter((c) => c.id !== sel.id)
      return {
        components,
        wires: s.wires.filter((w) => w.from.comp !== sel.id && w.to.comp !== sel.id),
        selected: null,
        pending: s.pending?.comp === sel.id ? null : s.pending,
        scopeId: s.scopeId === sel.id ? firstScope(components) : s.scopeId,
      }
    }),
  select: (selected) => set({ selected }),
  connect: (terminal) => {
    const { pending, wires, wireColor } = get()
    if (!pending) return set({ pending: terminal, selected: null })
    const same = (a: TerminalRef, b: TerminalRef) => a.comp === b.comp && a.term === b.term
    if (same(pending, terminal)) return set({ pending: null })
    const exists = wires.some(
      (w) => (same(w.from, pending) && same(w.to, terminal)) || (same(w.to, pending) && same(w.from, terminal)),
    )
    const wire: Wire = { id: newId('w'), from: pending, to: terminal, color: wireColor }
    set({ pending: null, wires: exists ? wires : [...wires, wire] })
  },
  cancelWire: () => set({ pending: null }),
  setWireColor: (wireColor) =>
    set((s) => ({
      wireColor,
      wires: s.selected?.kind === 'wire'
        ? s.wires.map((w) => (w.id === s.selected!.id ? { ...w, color: wireColor } : w))
        : s.wires,
    })),
  clearWires: () => set({ wires: [], pending: null, selected: null }),
  load: (c) => {
    sim.reset()
    set({
      components: c.components,
      wires: c.wires,
      selected: null,
      pending: null,
      scopeId: firstScope(c.components),
      message: '',
      autoFit: true,
      loadId: get().loadId + 1,
    })
    sim.advance(0.02)
    get().tick()
  },
  step: () => {
    const scope = get().components.find((c) => c.id === get().scopeId)
    sim.advance(Math.max(1e-3, scope ? (scope.props.tdiv as number) / 2 : 0))
    sim.refresh()
    get().tick()
  },
  reset: () => {
    sim.reset()
    sim.advance(0.02)
    get().tick()
  },
  repair: (id, index = 0) => {
    sim.repair(id, index)
    get().tick()
  },
  tick: () => set((s) => ({ frame: s.frame + 1 })),
  set: (patch) => set(patch),
}))

sim.setCircuit(useLab.getState())
useLab.subscribe((s, previous) => {
  if (s.components !== previous.components || s.wires !== previous.wires) sim.setCircuit(s)
})

export const componentName = (c: Component) => CATALOG[c.type].name
