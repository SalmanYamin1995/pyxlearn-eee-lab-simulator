import { describe, expect, it } from 'vitest'
import { colorBands, formatSI, parseSI } from './units'
import { parseCircuit, serializeCircuit } from './io'
import { circuit } from './testUtils'

describe('units', () => {
  it('encodes 4-band resistor colors', () => {
    expect(colorBands(4700)).toEqual(['yellow', 'violet', 'red', 'gold'])
    expect(colorBands(1)).toEqual(['brown', 'black', 'gold', 'gold'])
    expect(colorBands(1e7)).toEqual(['brown', 'black', 'blue', 'gold'])
  })
  it('auto-ranges readings', () => {
    expect(formatSI(0.0047, 'A')).toBe('4.700 mA')
    expect(formatSI(-12.5, 'V')).toBe('-12.50 V')
    expect(formatSI(2.5e-6, 'A')).toBe('2.500 µA')
    expect(formatSI(0, 'V')).toBe('0.000 V')
  })
  it('parses engineering notation', () => {
    expect(parseSI('4.7k')).toBe(4700)
    expect(parseSI('1M')).toBe(1e6)
    expect(parseSI('5m')).toBe(0.005)
    expect(parseSI('abc')).toBeNull()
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
  it('ignores properties of the wrong type', () => {
    const raw = JSON.stringify(c).replace('"resistance":220', '"resistance":"lots"')
    expect(parseCircuit(raw).components[1].props.resistance).toBe(1000)
  })
})
