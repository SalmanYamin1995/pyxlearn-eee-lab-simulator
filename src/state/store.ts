import { create } from 'zustand'
import { clampScale, pluggedInto } from '../components/workbench/geometry'
import { CATALOG, defaultProps } from '../engine/catalog'
import { signalsFor } from '../engine/signals'
import { Simulator, type Trace } from '../engine/simulator'
import type { Circuit, Component, ComponentType, Props, TerminalRef, Wire, WireColor } from '../engine/types'
import { PRESETS } from './presets'

export const GRID = 20
export const snap = (v: number) => Math.round(v / GRID) * GRID

export const sim = new Simulator()

/** `id` is the part last clicked; `others` are any more parts selected along with it. */
export type Selection = { kind: 'comp' | 'wire'; id: string; others?: string[] } | null
export const selectedIds = (s: Selection): string[] => (s?.kind === 'comp' ? [s.id, ...(s.others ?? [])] : [])
const partsSelection = ([id, ...others]: string[]): Selection =>
  id === undefined ? null : others.length ? { kind: 'comp', id, others } : { kind: 'comp', id }
export interface View {
  x: number
  y: number
  k: number
}

/** Seconds of history the graph can show. */
export const GRAPH_WINDOWS = [0.01, 0.02, 0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10, 30, 60]
/** One per trace colour. */
export const MAX_TRACES = 8

export interface Graph {
  open: boolean
  /** signals over time, or gain and phase over frequency */
  mode: 'time' | 'frequency'
  window: number
  /** `slot` picks the colour and stays with the trace while others come and go */
  traces: (Trace & { slot: number })[]
}

const NO_GRAPH: Graph = { open: false, mode: 'time', window: 5, traces: [] }

/** A few periods of the slowest generator, or a few seconds of a steady circuit. */
function fittingWindow(components: Component[]): number {
  const freqs = components
    .filter((c) => c.type === 'funcGen')
    .flatMap((c) => (['', '2'] as const).filter((ch) => c.props[`on${ch}`]).map((ch) => c.props[`freq${ch}`] as number))
  if (!freqs.length) return 5
  return GRAPH_WINDOWS.find((w) => w >= 4 / Math.min(...freqs)) ?? GRAPH_WINDOWS[GRAPH_WINDOWS.length - 1]
}

/** The graph with one more trace, dropping any left over from deleted parts. */
function withTrace(graph: Graph, components: Component[], comp: string, signal: string): Graph {
  const traces = graph.traces.filter((t) => components.some((c) => c.id === t.comp))
  if (traces.some((t) => t.comp === comp && t.signal === signal) || traces.length >= MAX_TRACES) return graph
  let slot = 0
  while (traces.some((t) => t.slot === slot)) slot++
  return {
    ...graph,
    window: traces.length ? graph.window : fittingWindow(components),
    traces: [...traces, { comp, signal, slot }],
  }
}

type Past = Circuit & { loaded?: boolean }

interface LabState extends Circuit {
  selected: Selection
  /** parts last copied, with the wires that ran between them */
  clipboard: Circuit | null
  /** times the clipboard has been pasted, so each copy lands clear of the last */
  pastes: number
  copy: () => void
  /** paste the clipboard, centred on `at` or else a step away from where it was copied */
  paste: (at?: [number, number]) => void
  duplicate: () => void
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
  /** something worth knowing that is not a problem */
  notice: string
  /** guided experiment that is open */
  experiment: string | null
  /** what has been typed into each experiment, by its id */
  answers: Record<string, string[]>
  answer: (experiment: string, question: number, text: string) => void
  /** earlier circuits, newest last; `loaded` when a whole circuit was opened after it */
  past: Past[]
  /** circuits taken back by undo, next one last */
  future: Past[]
  /** remember the circuit before a change so it can be undone */
  record: () => void
  undo: () => void
  redo: () => void
  add: (type: ComponentType, x: number, y: number) => void
  move: (id: string, x: number, y: number) => void
  setProps: (id: string, patch: Props) => void
  rotate: (id: string) => void
  /** set a part's size on the bench; a breadboard keeps the size its holes need */
  resize: (id: string, scale: number) => void
  removeSelected: () => void
  select: (s: Selection) => void
  graph: Graph
  /** open the graph panel, plotting this part if it is not on it yet */
  showGraph: (comp?: string) => void
  closeGraph: () => void
  setGraphMode: (mode: Graph['mode']) => void
  addTrace: (comp: string, signal: string) => void
  removeTrace: (comp: string, signal: string) => void
  setGraphWindow: (window: number) => void
  /** select a part and bring it to the middle of the bench */
  focus: (id: string) => void
  /** Ctrl+A: select every part */
  selectAll: () => void
  /** Shift+click on the bench: add a part to the selection */
  include: (id: string) => void
  /** Ctrl+click: add a part to the selection, or take it out */
  toggle: (id: string) => void
  /** Shift+click: select everything in `order` from the last clicked part to this one */
  selectRange: (id: string, order: string[]) => void
  connect: (terminal: TerminalRef) => void
  cancelWire: () => void
  setWireColor: (c: WireColor) => void
  clearWires: () => void
  load: (c: Circuit) => void
  step: () => void
  reset: () => void
  repair: (id: string, index?: number) => void
  tick: () => void
  set: (patch: Partial<Pick<LabState, 'running' | 'ortho' | 'sound' | 'view' | 'autoFit' | 'scopeId' | 'message' | 'notice' | 'experiment' | 'answers'>>) => void
}

let serial = 0
const newId = (prefix: string) => `${prefix}-${Date.now().toString(36)}-${(serial++).toString(36)}`

/** Changes to the same setting closer together than this are one step to undo, such as a turn of a knob. */
const SAME_EDIT_MS = 800

/** Push buttons let go of: being held is the pointer's doing, not part of the circuit. */
export const released = (components: Component[]): Component[] =>
  components.some((c) => c.props.pressed)
    ? components.map((c) => (c.props.pressed ? { ...c, props: { ...c.props, pressed: false } } : c))
    : components

/** How far a pasted copy lands from its original. */
const PASTE_STEP = 2 * GRID

/** The selected parts, bottom first, and the wires with both ends on them. */
function cut(s: Circuit & { selected: Selection }): Circuit | null {
  const ids = new Set(selectedIds(s.selected))
  if (!ids.size) return null
  return {
    components: s.components.filter((c) => ids.has(c.id)),
    wires: s.wires.filter((w) => ids.has(w.from.comp) && ids.has(w.to.comp)),
  }
}

/** New parts and wires like those in `from`, moved by (dx, dy). */
function clone(from: Circuit, dx: number, dy: number): Circuit {
  const ids = new Map(from.components.map((c) => [c.id, newId(c.type)]))
  const end = (t: TerminalRef) => ({ comp: ids.get(t.comp)!, term: t.term })
  return {
    components: from.components.map((c) => ({ ...c, id: ids.get(c.id)!, x: c.x + dx, y: c.y + dy, props: { ...c.props } })),
    wires: from.wires.map((w) => ({ ...w, id: newId('w'), from: end(w.from), to: end(w.to) })),
  }
}

const firstScope = (components: Component[]) => components.find((c) => c.type === 'scope')?.id ?? null

export const useLab = create<LabState>((set, get) => {
  /** Put copied parts on the bench, selected, as one step to undo. */
  const add = (more: Circuit) => {
    get().record()
    set((s) => ({
      components: [...s.components, ...more.components],
      wires: [...s.wires, ...more.wires],
      selected: partsSelection(more.components.map((c) => c.id)),
      pending: null,
      autoFit: false,
      scopeId: s.scopeId ?? firstScope(more.components),
    }))
  }
  /** The setting last changed, and when, so that a run of changes to it is undone as one. */
  let lastEdit = { what: '', at: 0 }

  /** Take the newest circuit off one side of the history, putting the present one on the other. */
  const travel = (from: 'past' | 'future', to: 'past' | 'future') => {
    const next = get()[from].at(-1)
    if (!next) return
    lastEdit = { what: '', at: 0 }
    const { loaded, wires } = next
    const components = released(next.components)
    if (loaded) sim.reset()
    set((s) => {
      const kept = components.some((c) => c.id === s.scopeId)
      const traces = s.graph.traces.filter((t) => components.some((c) => c.id === t.comp))
      const graph = traces.length === s.graph.traces.length ? s.graph : { ...s.graph, traces }
      return {
        components,
        wires,
        [from]: s[from].slice(0, -1),
        [to]: [...s[to], { components: s.components, wires: s.wires, loaded }],
        selected: null,
        pending: null,
        notice: '',
        graph,
        scopeId: kept ? s.scopeId : firstScope(components),
        ...(loaded ? { autoFit: true, loadId: s.loadId + 1 } : {}),
      }
    })
    if (loaded) {
      sim.advance(0.02)
      get().tick()
    }
  }

  return {
  ...PRESETS[0].circuit(),
  selected: null,
  clipboard: null,
  pastes: 0,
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
  notice: '',
  experiment: null,
  answers: {},
  answer: (experiment, question, text) =>
    set((s) => {
      const typed = [...(s.answers[experiment] ?? [])]
      typed[question] = text
      return { answers: { ...s.answers, [experiment]: Array.from(typed, (t) => t ?? '') } }
    }),

  graph: NO_GRAPH,
  showGraph: (comp) =>
    set((s) => {
      const graph = { ...s.graph, open: true, ...(comp ? { mode: 'time' as const } : {}) }
      const c = s.components.find((o) => o.id === comp)
      const first = c && signalsFor(c)[0]
      if (!c || !first || graph.traces.some((t) => t.comp === c.id)) return { graph }
      return { graph: withTrace(graph, s.components, c.id, first.id) }
    }),
  setGraphMode: (mode) => set((s) => ({ graph: { ...s.graph, mode } })),
  closeGraph: () => set((s) => ({ graph: { ...s.graph, open: false } })),
  addTrace: (comp, signal) => set((s) => ({ graph: withTrace(s.graph, s.components, comp, signal) })),
  removeTrace: (comp, signal) =>
    set((s) => ({ graph: { ...s.graph, traces: s.graph.traces.filter((t) => t.comp !== comp || t.signal !== signal) } })),
  setGraphWindow: (window) => set((s) => ({ graph: { ...s.graph, window } })),

  past: [],
  future: [],
  record: () => {
    lastEdit = { what: '', at: 0 }
    set((s) => ({ past: [...s.past.slice(-49), { components: s.components, wires: s.wires }], future: [], notice: '' }))
  },
  undo: () => travel('past', 'future'),
  redo: () => travel('future', 'past'),

  add: (type, x, y) => {
    get().record()
    const c: Component = { id: newId(type), type, x: snap(x), y: snap(y), rot: 0, props: defaultProps(type) }
    set((s) => ({
      components: [...s.components, c],
      selected: { kind: 'comp', id: c.id },
      pending: null,
      autoFit: false,
      scopeId: type === 'scope' ? c.id : s.scopeId,
    }))
  },
  move: (id, x, y) =>
    set((s) => {
      const c = s.components.find((o) => o.id === id)
      if (!c || (c.x === snap(x) && c.y === snap(y))) return s
      // Dragging one of several selected parts takes them all. A breadboard is picked up with everything
      // plugged into it.
      const selection = selectedIds(s.selected)
      const picked = new Set(selection.includes(id) ? selection : [id])
      for (const board of s.components.filter((o) => picked.has(o.id) && o.type === 'breadboard')) {
        for (const plugged of pluggedInto(s.components, board.id)) picked.add(plugged)
      }
      const dx = snap(x) - c.x
      const dy = snap(y) - c.y
      const shift = (o: Component) => ({ ...o, x: o.x + dx, y: o.y + dy })
      const rest = s.components.filter((o) => !picked.has(o.id))
      // What moves goes on top. A board takes only what it carries with it, so parts it slides
      // under stay beneath it and are neither picked up nor connected.
      return { components: [...rest, ...s.components.filter((o) => picked.has(o.id)).map(shift)] }
    }),
  setProps: (id, patch) => {
    const part = get().components.find((c) => c.id === id)
    const changed = part ? Object.keys(patch).filter((k) => part.props[k] !== patch[k]) : []
    if (!changed.length) return
    if (changed.some((k) => k !== 'pressed')) {
      const what = [id, ...changed].join()
      const at = Date.now()
      if (what !== lastEdit.what || at - lastEdit.at > SAME_EDIT_MS) get().record()
      lastEdit = { what, at }
    }
    set((s) => ({
      components: s.components.map((c) => (c.id === id ? { ...c, props: { ...c.props, ...patch } } : c)),
    }))
  },
  rotate: (id) => {
    get().record()
    set((s) => {
      const target = s.components.find((c) => c.id === id)
      if (!target) return s
      const plugged = target.type === 'breadboard' ? new Set(pluggedInto(s.components, target.id)) : null
      return {
        components: s.components.map((c) => {
          if (c.id === id) return { ...c, rot: ((c.rot + 90) % 360) as Component['rot'] }
          if (plugged?.has(c.id)) {
            return {
              ...c,
              x: target.x - (c.y - target.y),
              y: target.y + (c.x - target.x),
              rot: ((c.rot + 90) % 360) as Component['rot'],
            }
          }
          return c
        }),
      }
    })
  },
  resize: (id, scale) =>
    set((s) => {
      const c = s.components.find((o) => o.id === id)
      const next = clampScale(scale)
      if (!c || c.type === 'breadboard' || next === (c.scale ?? 1)) return s
      return { components: s.components.map((o) => (o === c ? { ...o, scale: next } : o)) }
    }),
  copy: () => {
    const copied = cut(get())
    if (copied) set({ clipboard: copied, pastes: 0 })
  },
  paste: (at) => {
    const { clipboard, pastes } = get()
    if (!clipboard) return
    let dx = PASTE_STEP * (pastes + 1)
    let dy = dx
    if (at) {
      const xs = clipboard.components.map((c) => c.x)
      const ys = clipboard.components.map((c) => c.y)
      dx = snap(at[0] - (Math.min(...xs) + Math.max(...xs)) / 2)
      dy = snap(at[1] - (Math.min(...ys) + Math.max(...ys)) / 2)
    } else set({ pastes: pastes + 1 })
    add(clone(clipboard, dx, dy))
  },
  duplicate: () => {
    const copied = cut(get())
    if (copied) add(clone(copied, PASTE_STEP, PASTE_STEP))
  },
  removeSelected: () => {
    if (get().selected) get().record()
    set((s) => {
      const sel = s.selected
      if (!sel) return s
      if (sel.kind === 'wire') return { wires: s.wires.filter((w) => w.id !== sel.id), selected: null }
      const gone = new Set(selectedIds(sel))
      const components = s.components.filter((c) => !gone.has(c.id))
      const traces = s.graph.traces.filter((t) => !gone.has(t.comp))
      const graph = traces.length === s.graph.traces.length ? s.graph : { ...s.graph, traces }
      return {
        components,
        wires: s.wires.filter((w) => !gone.has(w.from.comp) && !gone.has(w.to.comp)),
        selected: null,
        pending: s.pending && gone.has(s.pending.comp) ? null : s.pending,
        graph,
        scopeId: s.scopeId && gone.has(s.scopeId) ? firstScope(components) : s.scopeId,
      }
    })
  },
  select: (selected) => set({ selected }),
  focus: (id) => {
    const { components, view } = get()
    const c = components.find((o) => o.id === id)
    if (!c) return
    const k = Math.max(0.8, view.k)
    set({ selected: { kind: 'comp', id }, pending: null, autoFit: false, view: { k, x: -c.x * k, y: -c.y * k } })
  },
  selectAll: () => set((s) => ({ selected: partsSelection(s.components.map((c) => c.id)), pending: null })),
  include: (id) => {
    const ids = selectedIds(get().selected)
    if (!ids.includes(id)) set({ selected: partsSelection([...ids, id]), pending: null })
  },
  toggle: (id) => {
    const ids = selectedIds(get().selected)
    set({ selected: partsSelection(ids.includes(id) ? ids.filter((o) => o !== id) : [id, ...ids]), pending: null })
  },
  selectRange: (id, order) => {
    const anchor = selectedIds(get().selected)[0] ?? id
    const [from, to] = [order.indexOf(anchor), order.indexOf(id)].sort((a, b) => a - b)
    set({ selected: partsSelection([anchor, ...order.slice(from, to + 1).filter((o) => o !== anchor)]), pending: null })
  },
  connect: (terminal) => {
    const { pending, wires, wireColor } = get()
    if (!pending) return set({ pending: terminal, selected: null })
    const same = (a: TerminalRef, b: TerminalRef) => a.comp === b.comp && a.term === b.term
    if (same(pending, terminal)) return set({ pending: null })
    const exists = wires.some(
      (w) => (same(w.from, pending) && same(w.to, terminal)) || (same(w.to, pending) && same(w.from, terminal)),
    )
    const wire: Wire = { id: newId('w'), from: pending, to: terminal, color: wireColor }
    if (!exists) get().record()
    set({ pending: null, wires: exists ? wires : [...wires, wire] })
  },
  cancelWire: () => set({ pending: null }),
  setWireColor: (wireColor) => {
    const { selected, wires } = get()
    if (selected?.kind === 'wire' && wires.some((w) => w.id === selected.id && w.color !== wireColor)) get().record()
    set((s) => ({
      wireColor,
      wires: s.selected?.kind === 'wire'
        ? s.wires.map((w) => (w.id === s.selected!.id ? { ...w, color: wireColor } : w))
        : s.wires,
    }))
  },
  clearWires: () => {
    if (get().wires.length) get().record()
    set({ wires: [], pending: null, selected: null })
  },
  load: (c) => {
    get().record()
    set((s) => ({ past: [...s.past.slice(0, -1), { ...s.past.at(-1)!, loaded: true }] }))
    sim.reset()
    set({
      components: c.components,
      wires: c.wires,
      selected: null,
      pending: null,
      scopeId: firstScope(c.components),
      message: '',
      graph: { ...get().graph, traces: [] },
      autoFit: true,
      loadId: get().loadId + 1,
    })
    sim.advance(0.02)
    get().tick()
  },
  step: () => {
    const scope = get().components.find((c) => c.id === get().scopeId)
    const tdiv = scope ? Math.min(scope.props.tdiv as number, scope.props.tdiv2 as number) : 0
    sim.advance(Math.max(1e-3, tdiv / 2))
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
  }
})

sim.setCircuit(useLab.getState())
useLab.subscribe((s, previous) => {
  if (s.components !== previous.components || s.wires !== previous.wires) sim.setCircuit(s)
  if (s.graph !== previous.graph) sim.watch(s.graph.open && s.graph.mode === 'time' ? s.graph.traces : [], s.graph.window)
})

export const componentName = (c: Component) => CATALOG[c.type].name
