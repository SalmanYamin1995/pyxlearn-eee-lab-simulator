import { beforeEach, describe, expect, it } from 'vitest'
import { pluggedInto, terminalPosition } from '../engine/geometry'
import { parseCircuit, serializeCircuit } from '../engine/io'
import { circuit } from '../engine/testUtils'
import { Simulator } from '../engine/simulator'
import { PRESETS } from './presets'
import { selectedIds, sim, useLab } from './store'

const lab = () => useLab.getState()

describe('undo', () => {
  beforeEach(() => useLab.setState({ components: [], wires: [], past: [], selected: null, pending: null }))

  it('takes back an added part', () => {
    lab().add('resistor', 0, 0)
    lab().undo()
    expect(lab().components).toEqual([])
  })

  it('restores a deleted part with its wires', () => {
    lab().add('dcSupply', 0, 0)
    lab().add('resistor', 200, 0)
    const [v, r] = lab().components
    lab().connect({ comp: v.id, term: 'pos' })
    lab().connect({ comp: r.id, term: 'a' })
    lab().select({ kind: 'comp', id: r.id })
    lab().removeSelected()
    lab().undo()
    expect(lab().components).toHaveLength(2)
    expect(lab().wires).toHaveLength(1)
  })

  it('does nothing when there is no history', () => {
    lab().undo()
    expect(lab().components).toEqual([])
  })
})

describe('jumping to a part', () => {
  beforeEach(() => useLab.setState({ components: [], wires: [], past: [], selected: null, pending: null }))

  it('selects it and puts it in the middle of the bench', () => {
    lab().add('resistor', 300, -200)
    const [r] = lab().components
    lab().select(null)
    lab().set({ view: { x: 0, y: 0, k: 1 }, autoFit: true })
    lab().focus(r.id)
    expect(lab().selected).toEqual({ kind: 'comp', id: r.id })
    expect(lab().view).toEqual({ x: -300, y: 200, k: 1 })
    expect(lab().autoFit).toBe(false)
  })

  it('zooms in far enough to read the part when the bench is zoomed out', () => {
    lab().add('resistor', 100, 0)
    lab().set({ view: { x: 0, y: 0, k: 0.3 } })
    lab().focus(lab().components[0].id)
    expect(lab().view).toEqual({ x: -80, y: -0, k: 0.8 })
  })
})

describe('dragging a breadboard', () => {
  beforeEach(() => useLab.setState({ components: [], wires: [], past: [], selected: null, pending: null }))

  const at = (type: string) => lab().components.find((c) => c.type === type)!
  /** Slide the board from far away to the origin in small steps, as a pointer drag does. */
  const slide = () => {
    for (let x = -1000; x <= 0; x += 20) lab().move(at('breadboard').id, x, 0)
  }

  it('leaves loose parts alone when it slides under them', () => {
    for (const boardFirst of [false, true]) {
      useLab.setState({ components: [] })
      if (boardFirst) lab().add('breadboard', -1000, 0)
      lab().add('resistor', -160, -60)
      if (!boardFirst) lab().add('breadboard', -1000, 0)
      slide()
      expect(at('resistor')).toMatchObject({ x: -160, y: -60 })
      expect(pluggedInto(lab().components, at('breadboard').id)).toEqual([])
    }
  })

  it('carries the parts that were placed onto it', () => {
    lab().add('resistor', 2000, 0)
    lab().add('breadboard', 0, 0)
    lab().move(at('resistor').id, -160, -60)
    lab().move(at('breadboard').id, 100, 0)
    expect(at('resistor')).toMatchObject({ x: -60, y: -60 })
    expect(pluggedInto(lab().components, at('breadboard').id)).toEqual([at('resistor').id])
  })
})

describe('resizing a part', () => {
  beforeEach(() => useLab.setState({ components: [], wires: [], past: [], selected: null, pending: null }))
  const only = () => lab().components[0]

  it('moves its terminals out with it', () => {
    lab().add('resistor', 100, 40)
    lab().resize(only().id, 1.5)
    expect(terminalPosition(lab().components, { comp: only().id, term: 'b' })).toEqual([190, 40])
  })

  it('keeps the size within limits', () => {
    lab().add('resistor', 0, 0)
    lab().resize(only().id, 10)
    expect(only().scale).toBe(2.5)
    lab().resize(only().id, 0.01)
    expect(only().scale).toBe(0.5)
  })

  it('leaves a breadboard alone, whose holes must stay on the pitch', () => {
    lab().add('breadboard', 0, 0)
    lab().resize(only().id, 2)
    expect(only().scale).toBeUndefined()
  })

  it('is kept when the circuit is saved and opened again', () => {
    lab().add('resistor', 0, 0)
    lab().resize(only().id, 1.5)
    expect(parseCircuit(serializeCircuit(lab())).components[0].scale).toBe(1.5)
  })
})

describe('selecting on the bench', () => {
  beforeEach(() => useLab.setState({ components: [], wires: [], past: [], selected: null, pending: null }))
  const place = () => {
    for (let i = 0; i < 3; i++) lab().add('resistor', i * 200, 0)
    lab().select(null)
    return lab().components.map((c) => c.id)
  }

  it('selects everything with Ctrl+A', () => {
    const ids = place()
    lab().selectAll()
    expect(selectedIds(lab().selected).sort()).toEqual([...ids].sort())
  })

  it('adds with Shift without taking anything out', () => {
    const [a, b] = place()
    lab().include(a)
    lab().include(b)
    lab().include(a)
    expect(selectedIds(lab().selected).sort()).toEqual([a, b].sort())
  })

  it('moves the selected parts together', () => {
    const [a, b, c] = place()
    lab().include(a)
    lab().include(b)
    lab().move(a, 0, 100)
    const at = (id: string) => lab().components.find((o) => o.id === id)!
    expect([at(a).y, at(b).y, at(c).y]).toEqual([100, 100, 0])
    expect(at(b).x).toBe(200)
  })
})

describe('copy, paste and duplicate', () => {
  beforeEach(() => useLab.setState({ components: [], wires: [], past: [], selected: null, pending: null, clipboard: null }))
  /** A supply wired to a resistor, both selected. */
  const pair = () => {
    lab().add('dcSupply', 0, 0)
    lab().add('resistor', 200, 0)
    const [v, r] = lab().components
    lab().connect({ comp: v.id, term: 'pos' })
    lab().connect({ comp: r.id, term: 'a' })
    lab().selectAll()
  }

  it('pastes new parts, wired to each other the same way, and selects them', () => {
    pair()
    lab().copy()
    lab().paste()
    const { components, wires } = lab()
    expect(components).toHaveLength(4)
    expect(new Set(components.map((c) => c.id)).size).toBe(4)
    expect(wires).toHaveLength(2)
    const copies = components.slice(2)
    expect([wires[1].from.comp, wires[1].to.comp]).toEqual(copies.map((c) => c.id))
    expect(selectedIds(lab().selected).sort()).toEqual(copies.map((c) => c.id).sort())
    expect(copies.map((c) => [c.x, c.y])).toEqual([[40, 40], [240, 40]])
  })

  it('steps further along each time it pastes', () => {
    pair()
    lab().copy()
    lab().paste()
    lab().paste()
    expect(lab().components[4]).toMatchObject({ x: 80, y: 80 })
  })

  it('pastes centred on a chosen point', () => {
    pair()
    lab().copy()
    lab().paste([500, 300])
    expect(lab().components.slice(2).map((c) => [c.x, c.y])).toEqual([[400, 300], [600, 300]])
  })

  it('duplicates the selection without touching the clipboard', () => {
    lab().add('capacitor', 0, 0)
    lab().copy()
    lab().add('resistor', 100, 0)
    lab().duplicate()
    expect(lab().components.map((c) => c.type)).toEqual(['capacitor', 'resistor', 'resistor'])
    expect(lab().clipboard!.components.map((c) => c.type)).toEqual(['capacitor'])
  })

  it('is one step to undo', () => {
    pair()
    lab().duplicate()
    lab().undo()
    expect(lab().components).toHaveLength(2)
    expect(lab().wires).toHaveLength(1)
  })

  it('does nothing with nothing to copy', () => {
    lab().copy()
    lab().paste()
    lab().duplicate()
    expect(lab().components).toEqual([])
    expect(lab().past).toEqual([])
  })
})

describe('selecting several parts in the list', () => {
  beforeEach(() => useLab.setState({ components: [], wires: [], past: [], selected: null, pending: null }))

  const place = (n: number) => {
    for (let i = 0; i < n; i++) lab().add('resistor', i * 200, 0)
    lab().select(null)
    return lab().components.map((c) => c.id)
  }
  const chosen = () => selectedIds(lab().selected).sort()

  it('adds and removes single parts with Ctrl', () => {
    const [a, b, c] = place(3)
    lab().focus(a)
    lab().toggle(c)
    expect(chosen()).toEqual([a, c].sort())
    lab().toggle(a)
    expect(chosen()).toEqual([c])
    lab().toggle(c)
    expect(lab().selected).toBeNull()
    expect(b).toBeDefined()
  })

  it('selects everything from the last clicked part with Shift, in either direction', () => {
    const ids = place(5)
    lab().focus(ids[3])
    lab().selectRange(ids[1], ids)
    expect(chosen()).toEqual(ids.slice(1, 4).sort())
    // The starting point stays put, so the range can be redrawn.
    lab().selectRange(ids[4], ids)
    expect(chosen()).toEqual(ids.slice(3).sort())
  })

  it('selects just the part when Shift has nothing to start from', () => {
    const ids = place(3)
    lab().selectRange(ids[2], ids)
    expect(chosen()).toEqual([ids[2]])
  })

  it('deletes all of them, and their wires, as one undo step', () => {
    const [a, b, c] = place(3)
    lab().connect({ comp: a, term: 'b' })
    lab().connect({ comp: c, term: 'a' })
    lab().focus(a)
    lab().toggle(b)
    lab().removeSelected()
    expect(lab().components.map((p) => p.id)).toEqual([c])
    expect(lab().wires).toEqual([])
    lab().undo()
    expect(lab().components).toHaveLength(3)
    expect(lab().wires).toHaveLength(1)
  })
})

describe('starter circuits', () => {
  it('offers reactive starter circuits that run', () => {
    for (const name of ['RC charge and discharge', 'RL step response', 'Series RLC resonance']) {
      const preset = PRESETS.find((p) => p.name === name)!
      const bench = new Simulator()
      bench.setCircuit(preset.circuit())
      bench.advance(0.02)
      for (const r of Object.values(bench.readings)) expect(Number.isFinite(r.value)).toBe(true)
    }
  })
})

describe('repair', () => {
  it('clears burnt reading immediately even while paused', () => {
    lab().load(circuit(
      { v: ['dcSupply', { voltage: 30 }], r: ['resistor', { resistance: 100, rating: 0.25 }] },
      ['v.pos-r.a', 'r.b-v.neg'],
    ))
    sim.advance(3)
    lab().set({ running: false })
    expect(sim.readings.r.burnt).toBe(true)
    lab().repair('r', 0)
    expect(sim.readings.r.burnt).toBe(false)
    expect(sim.readings.r.warning).toBeUndefined()
  })
})

describe('store regression fixes', () => {
  it('prunes deleted components from graph traces', () => {
    lab().load(PRESETS[0].circuit())
    lab().showGraph('r1')
    expect(lab().graph.traces.some((t) => t.comp === 'r1')).toBe(true)
    lab().select({ kind: 'comp', id: 'r1' })
    lab().removeSelected()
    expect(lab().graph.traces.some((t) => t.comp === 'r1')).toBe(false)
  })

  it('rotates plugged-in parts together with a breadboard', () => {
    lab().load(circuit({}, []))
    lab().add('breadboard', 0, 0)
    lab().add('resistor', 0, -60)
    const board = lab().components.find((c) => c.type === 'breadboard')!
    const resistor = lab().components.find((c) => c.type === 'resistor')!
    lab().rotate(board.id)
    const rotated = lab().components.find((c) => c.id === resistor.id)!
    expect(rotated.rot).toBe(90)
    expect(rotated.x).toBe(60)
    expect(rotated.y).toBe(0)
  })

  it('refreshes readings and loadId when undoing load() while paused', () => {
    lab().load(PRESETS[0].circuit())
    sim.advance(0.1)
    lab().set({ running: false })
    const beforeLoadId = lab().loadId
    lab().load(PRESETS[1].circuit())
    expect(lab().loadId).toBe(beforeLoadId + 1)
    lab().undo()
    expect(lab().loadId).toBe(beforeLoadId + 2)
    expect(sim.readings.dmm?.value).toBeCloseTo(8.25, 1)
  })

  it('places all preset components on the 20-unit grid', () => {
    for (const preset of PRESETS) {
      for (const c of preset.circuit().components) {
        expect(Math.abs(c.x % 20)).toBe(0)
        expect(Math.abs(c.y % 20)).toBe(0)
      }
    }
  })

  it('clears pending wire on add(), focus(), include(), toggle(), and selectRange()', () => {
    lab().load(PRESETS[0].circuit())
    const arm = () => lab().connect({ comp: 'r1', term: 'a' })
    arm()
    lab().add('resistor', 0, 0)
    expect(lab().pending).toBeNull()
    arm()
    lab().focus('r1')
    expect(lab().pending).toBeNull()
    arm()
    lab().include('r2')
    expect(lab().pending).toBeNull()
    arm()
    lab().toggle('r2')
    expect(lab().pending).toBeNull()
    arm()
    lab().selectRange('r2', ['r1', 'r2'])
    expect(lab().pending).toBeNull()
  })
})
