import { beforeEach, describe, expect, it, vi } from 'vitest'
import { circuit } from '../engine/testUtils'
import { decodeCircuit, encodeCircuit, EXPERIMENT_KEY, openExperiment, openSaved, openShared, SAVE_KEY, startAutosave } from './persistence'
import { PRESETS } from './presets'
import { useLab } from './store'

const lab = () => useLab.getState()
const memory = () => {
  const items = new Map<string, string>()
  return { items, getItem: (k: string) => items.get(k) ?? null, setItem: (k: string, v: string) => void items.set(k, v) }
}

beforeEach(() => {
  lab().load(PRESETS[0].circuit())
  useLab.setState({ past: [], future: [] })
})

describe('autosave', () => {
  it('saves shortly after a change and brings it back, with nothing to undo', () => {
    vi.useFakeTimers()
    const store = memory()
    const stop = startAutosave(store)
    lab().setProps('r1', { resistance: 4321 })
    vi.advanceTimersByTime(1000)
    stop()
    vi.useRealTimers()
    lab().load(PRESETS[1].circuit())
    expect(openSaved(store)).toBe(true)
    expect(lab().components.find((c) => c.id === 'r1')!.props.resistance).toBe(4321)
    expect(lab().past).toEqual([])
  })

  it('saves at once when told to, as when the page closes', () => {
    const store = memory()
    const stop = startAutosave(store)
    lab().clearWires()
    stop()
    expect(JSON.parse(store.items.get(SAVE_KEY)!).wires).toEqual([])
  })

  it('does not save a push button as held down', () => {
    const store = memory()
    lab().load(circuit({ b: ['pushNO'] }, []))
    const stop = startAutosave(store)
    lab().setProps('b', { pressed: true })
    stop()
    openSaved(store)
    expect(lab().components[0].props.pressed).toBe(false)
  })

  it('brings back an experiment and its answers, ignoring ones it does not know', () => {
    const store = memory()
    const stop = startAutosave(store)
    lab().set({ experiment: 'rc' })
    lab().answer('rc', 1, '7.6')
    stop()
    lab().set({ experiment: null, answers: {} })
    openExperiment(store)
    expect(lab().experiment).toBe('rc')
    expect(lab().answers).toEqual({ rc: ['', '7.6'] })
    store.setItem(EXPERIMENT_KEY, '{"experiment":"gone","answers":{"gone":["1"],"zener":5}}')
    openExperiment(store)
    expect([lab().experiment, lab().answers]).toEqual([null, {}])
  })

  it('leaves the bench alone when the save is missing or damaged', () => {
    const store = memory()
    expect(openSaved(store)).toBe(false)
    store.setItem(SAVE_KEY, '{"components":[{"type":"nonsense"}]}')
    expect(openSaved(store)).toBe(false)
    expect(lab().components).toHaveLength(4)
  })

  it('carries on when the browser refuses to store anything', () => {
    const full = { getItem: () => { throw new Error('denied') }, setItem: () => { throw new Error('full') } }
    expect(openSaved(full)).toBe(false)
    const stop = startAutosave(full)
    lab().clearWires()
    expect(stop).not.toThrow()
  })
})

describe('share links', () => {
  it('round-trips every example, in a short URL-safe form', async () => {
    for (const p of PRESETS) {
      const code = await encodeCircuit(p.circuit())
      expect(code).toMatch(/^[\w-]+$/)
      expect(code.length).toBeLessThan(2000)
      expect(await decodeCircuit(code)).toEqual(p.circuit())
    }
  })

  it('opens on top of the current circuit, so undo brings that back', async () => {
    const code = await encodeCircuit(PRESETS[2].circuit())
    expect(await openShared(`#c=${code}`)).toBe(true)
    expect(lab().components.some((c) => c.type === 'scope')).toBe(true)
    lab().undo()
    expect(lab().components.some((c) => c.id === 'dmm')).toBe(true)
  })

  it('ignores other fragments and reports a broken link', async () => {
    expect(await openShared('#top')).toBe(false)
    expect(await openShared('#c=broken!')).toBe(false)
    expect(lab().message).toMatch(/link/)
    expect(lab().components).toHaveLength(4)
  })

  it('refuses a link that unpacks to something enormous', async () => {
    const stream = new Blob(['x'.repeat(5e6)]).stream().pipeThrough(new CompressionStream('deflate-raw'))
    const bytes = new Uint8Array(await new Response(stream).arrayBuffer())
    let text = ''
    for (const b of bytes) text += String.fromCharCode(b)
    const code = btoa(text).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
    await expect(decodeCircuit(code)).rejects.toThrow()
  })
})
