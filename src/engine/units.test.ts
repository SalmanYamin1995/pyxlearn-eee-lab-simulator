import { describe, expect, it } from 'vitest'
import { colorBands, formatEntry, formatSI, formatValue, meterScale, parseSI } from './units'
import { parseCircuit, serializeCircuit } from './io'
import { circuit } from './testUtils'

describe('units', () => {
  it('encodes 4-band resistor colors', () => {
    expect(colorBands(4700)).toEqual(['yellow', 'violet', 'red', 'gold'])
    expect(colorBands(1)).toEqual(['brown', 'black', 'gold', 'gold'])
    expect(colorBands(1e7)).toEqual(['brown', 'black', 'blue', 'gold'])
    expect(colorBands(0.05).every(Boolean)).toBe(true)
    expect(colorBands(0).every(Boolean)).toBe(true)
    expect(colorBands(1e12).every(Boolean)).toBe(true)
  })
  it('auto-ranges readings', () => {
    expect(formatSI(0.0047, 'A')).toBe('4.700 mA')
    expect(formatSI(-12.5, 'V')).toBe('-12.50 V')
    expect(formatSI(2.5e-6, 'A')).toBe('2.500 µA')
    expect(formatSI(0, 'V')).toBe('0.000 V')
  })
  it('formats small component values', () => {
    expect(formatValue(1e-8, 'F')).toBe('10.00 nF')
    expect(formatValue(4.7e-10, 'F')).toBe('470.0 pF')
    expect(formatValue(1e-6, 'F')).toBe('1.000 µF')
    expect(formatValue(0.01, 'H')).toBe('10.00 mH')
    expect(formatValue(0, 'F')).toBe('0.000 F')
    expect(formatValue(Infinity, 'F')).toBe('OL F')
    expect(formatValue(NaN, 'F')).toBe('OL F')
    expect(formatSI(1e-8, 'V')).toBe('0.000 V')
  })
  it('writes small entry values in a form that parses back', () => {
    expect(formatEntry(1e-10)).toBe('100p')
    expect(formatEntry(4.7e-6)).toBe('4.7µ')
    expect(formatEntry(0.005)).toBe('0.005')
    expect(formatEntry(1000)).toBe('1000')
    expect(formatEntry(0)).toBe('0')
    expect(parseSI(formatEntry(4.7e-9))).toBe(4.7e-9)
  })
  it('parses engineering notation', () => {
    expect(parseSI('4.7k')).toBe(4700)
    expect(parseSI('1M')).toBe(1e6)
    expect(parseSI('1G')).toBe(1e9)
    expect(parseSI('1E3')).toBe(1000)
    expect(parseSI('100 ohms')).toBe(100)
    expect(parseSI('5m')).toBe(0.005)
    expect(parseSI('10 \u00b5F')).toBe(1e-5)
    expect(parseSI('10 \u03bcF')).toBe(1e-5)
    expect(parseSI('1e309')).toBeNull()
    expect(parseSI('abc')).toBeNull()
  })
})

describe('needle meter ranges', () => {
  it('picks the next 1 or 3 full scale', () => {
    expect(meterScale(8.25, 1)).toBe(10)
    expect(meterScale(-12, 1)).toBe(30)
    expect(meterScale(0.27, 0.001)).toBe(0.3)
    expect(meterScale(0, 1)).toBe(1)
    expect(meterScale(Infinity, 1)).toBe(1)
    expect(meterScale(NaN, 0.001)).toBe(0.001)
  })
})

describe('capacitor and inductor files', () => {
  it('round-trips and validates capacitors and inductors', () => {
    const c = circuit({ c: ['capacitor', { capacitance: 4.7e-9 }], l: ['inductor', { resistance: 0 }] }, ['c.a-l.a'])
    expect(parseCircuit(serializeCircuit(c))).toEqual(c)
    const bad = circuit({ c: ['capacitor', { capacitance: 0 }], l: ['inductor', { inductance: -1, resistance: -5 }] }, [])
    const [cap, ind] = parseCircuit(serializeCircuit(bad)).components
    expect(cap.props.capacitance).toBe(1e-6)
    expect(ind.props).toEqual({ inductance: 0.01, resistance: 1 })
  })
})

describe('circuit files', () => {
  const c = circuit({ v: ['dcSupply'], r: ['resistor', { resistance: 220 }] }, ['v.pos-r.a'])
  it('round-trips through JSON', () => {
    expect(parseCircuit(serializeCircuit(c))).toEqual(c)
  })
  it('rejects unknown parts and drops dangling wires', () => {
    expect(() => parseCircuit('{"components":[{"id":"x","type":"nope"}],"wires":[]}')).toThrow()
    expect(() => parseCircuit('not json')).toThrow()
    const bad = { ...c, wires: [{ id: 'w', color: 'red', from: { comp: 'v', term: 'pos' }, to: { comp: 'gone', term: 'a' } }] }
    expect(parseCircuit(JSON.stringify(bad)).wires).toEqual([])
  })
  it('ignores properties of the wrong type, range, or enum value', () => {
    const raw = JSON.stringify(c).replace('"resistance":220', '"resistance":"lots"')
    expect(parseCircuit(raw).components[1].props.resistance).toBe(1000)
    const bad = JSON.stringify({
      version: 1,
      components: [
        { id: 'd', type: 'multimeter', x: 0, y: 0, rot: 0, props: { mode: 'bogus' } },
        { id: 'l', type: 'lampBoard', x: 0, y: 0, rot: 0, props: { v0: 0, w0: -5 } },
        { id: 'r', type: 'resistor', x: 0, y: 0, rot: 0, props: { resistance: 0, rating: 0 } },
        { id: 'g', type: 'funcGen', x: 0, y: 0, rot: 0, props: { freq: -50, wave: 'saw' } },
      ],
      wires: [],
    })
    const parsed = parseCircuit(bad)
    expect(parsed.components[0].props.mode).toBe('off')
    expect(parsed.components[1].props.v0).toBe(12)
    expect(parsed.components[1].props.w0).toBe(5)
    expect(parsed.components[2].props.resistance).toBe(1000)
    expect(parsed.components[2].props.rating).toBe(0.25)
    expect(parsed.components[3].props.freq).toBe(50)
    expect(parsed.components[3].props.wave).toBe('sine')
  })
  it('sanitises non-finite coordinates, self-loops, duplicate wires, and duplicate wire ids', () => {
    const raw = JSON.stringify({
      version: 1,
      components: [
        { id: 'r1', type: 'resistor', x: 'Infinity', y: '-Infinity', rot: 0, props: {} },
        { id: 'r2', type: 'resistor', x: 100, y: 0, rot: 0, props: {} },
      ],
      wires: [
        { id: 'w1', color: 'red', from: { comp: 'r1', term: 'a' }, to: { comp: 'r1', term: 'a' } },
        { id: 'w1', color: 'blue', from: { comp: 'r1', term: 'a' }, to: { comp: 'r2', term: 'a' } },
        { id: 'w2', color: 'green', from: { comp: 'r2', term: 'a' }, to: { comp: 'r1', term: 'a' } },
        { id: 'w1', color: 'yellow', from: { comp: 'r1', term: 'b' }, to: { comp: 'r2', term: 'b' } },
      ],
    })
    const parsed = parseCircuit(raw)
    expect(parsed.components[0].x).toBe(0)
    expect(parsed.components[0].y).toBe(0)
    expect(parsed.wires).toHaveLength(2)
    expect(new Set(parsed.wires.map((w) => w.id)).size).toBe(2)
  })
})
