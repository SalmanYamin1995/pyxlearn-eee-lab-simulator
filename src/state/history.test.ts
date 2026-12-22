import { beforeEach, describe, expect, it, vi } from 'vitest'
import { circuit } from '../engine/testUtils'
import { sim, useLab } from './store'

const lab = () => useLab.getState()
const props = (id: string) => lab().components.find((c) => c.id === id)!.props

beforeEach(() => {
  vi.useFakeTimers()
  lab().load(circuit({ r: ['resistor'], v: ['dcSupply'], b: ['pushNO'] }, ['v.pos-r.a']))
  useLab.setState({ past: [], future: [] })
  vi.advanceTimersByTime(5000)
})

describe('undoing changed values', () => {
  it('takes back a value, and leaves it alone when undoing something else', () => {
    lab().setProps('r', { resistance: 500 })
    lab().rotate('v')
    lab().undo()
    expect(props('r').resistance).toBe(500)
    lab().undo()
    expect(props('r').resistance).toBe(1000)
  })

  it('treats one turn of a knob as one step', () => {
    for (let k = 1; k <= 20; k++) {
      lab().setProps('v', { voltage: k })
      vi.advanceTimersByTime(50)
    }
    expect(lab().past).toHaveLength(1)
    lab().undo()
    expect(props('v').voltage).toBe(12)
  })

  it('keeps separate edits apart', () => {
    lab().setProps('v', { voltage: 5 })
    vi.advanceTimersByTime(2000)
    lab().setProps('v', { voltage: 6 })
    lab().setProps('v', { limit: 2 })
    expect(lab().past).toHaveLength(3)
  })

  it('starts a new step for an edit made after an undo', () => {
    lab().setProps('v', { voltage: 5 })
    lab().undo()
    lab().setProps('v', { voltage: 6 })
    lab().undo()
    expect(props('v').voltage).toBe(12)
  })

  it('ignores a value that did not change, and a held push button', () => {
    lab().setProps('r', { resistance: 1000 })
    lab().setProps('b', { pressed: true, latched: false })
    lab().setProps('b', { pressed: false })
    expect(lab().past).toHaveLength(0)
  })

  it('never brings a push button back held down', () => {
    lab().setProps('b', { pressed: true })
    lab().rotate('r')
    lab().setProps('b', { pressed: false })
    lab().undo()
    expect(props('b').pressed).toBe(false)
  })

  it('takes back a recoloured wire', () => {
    lab().select({ kind: 'wire', id: 'w0' })
    lab().setWireColor('blue')
    lab().undo()
    expect(lab().wires[0].color).toBe('red')
  })
})

describe('redo', () => {
  it('steps forward again through several changes', () => {
    lab().setProps('r', { resistance: 500 })
    lab().rotate('r')
    lab().undo()
    lab().undo()
    lab().redo()
    expect(props('r').resistance).toBe(500)
    expect(lab().components.find((c) => c.id === 'r')!.rot).toBe(0)
    lab().redo()
    expect(lab().components.find((c) => c.id === 'r')!.rot).toBe(90)
    lab().redo()
    expect(lab().future).toHaveLength(0)
  })

  it('is dropped by a new change', () => {
    lab().rotate('r')
    lab().undo()
    lab().setProps('r', { resistance: 500 })
    expect(lab().future).toHaveLength(0)
  })

  it('goes back and forth across a loaded circuit, starting its time again', () => {
    lab().load(circuit({ x: ['resistor'] }, []))
    sim.advance(1)
    lab().undo()
    expect(lab().components.map((c) => c.id)).toEqual(['r', 'v', 'b'])
    expect(sim.time).toBeLessThan(0.1)
    sim.advance(1)
    lab().redo()
    expect(lab().components.map((c) => c.id)).toEqual(['x'])
    expect(sim.time).toBeLessThan(0.1)
    lab().undo()
    expect(lab().components).toHaveLength(3)
  })
})
