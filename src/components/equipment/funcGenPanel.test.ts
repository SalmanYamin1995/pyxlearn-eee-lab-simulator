import { describe, expect, it } from 'vitest'
import { applyKey, parseMemory, PARAMS, toMemory } from './funcGenPanel'

describe('function generator front panel', () => {
  it('builds a number from keypad presses', () => {
    const typed = ['1', '.', '.', '5', '+/-'].reduce<string | null>(applyKey, null)
    expect(typed).toBe('-1.5')
    expect(applyKey(typed, '+/-')).toBe('1.5')
  })

  it('formats kilohertz like the instrument screen', () => {
    expect(PARAMS[0].show(1000)).toBe('1.000,000 kHz')
    expect(PARAMS[0].show(50)).toBe('50.000 Hz')
  })

  it('recalls a stored setting and ignores anything out of range', () => {
    const stored = toMemory({ wave: 'ramp', freq: 200, vpp: 4, offset: 1, phase: 0, duty: 50 })
    expect(parseMemory(stored)).toEqual({ wave: 'ramp', freq: 200, vpp: 4, offset: 1, phase: 0, duty: 50 })
    expect(parseMemory('{"wave":"saw","freq":1e9}')).toEqual({})
    expect(parseMemory('not json')).toEqual({})
  })
})
