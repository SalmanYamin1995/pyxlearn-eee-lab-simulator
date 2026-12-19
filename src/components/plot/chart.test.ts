import { describe, expect, it } from 'vitest'
import { prefix, range, ticks, toCsv } from './chart'

describe('chart helpers', () => {
  it('picks round ticks and readable prefixes', () => {
    expect(ticks(0, 12, 5)).toEqual([0, 5, 10])
    expect(ticks(-1, 1, 4)).toEqual([-1, -0.5, 0, 0.5, 1])
    expect(prefix(0.012)).toEqual({ scale: 1e-3, symbol: 'm' })
    expect(prefix(12)).toEqual({ scale: 1, symbol: '' })
  })

  it('keeps zero on the axis and does not magnify noise', () => {
    expect(range([[{ t: 0, v: 10 }]])).toEqual([0, 10.8])
    expect(range([[{ t: 0, v: 1e-12 }]])).toEqual([-1, 1])
  })

  it('writes CSV, splitting a trace into min and max only when it needs both', () => {
    const csv = toCsv(['R voltage (V)', 'a, b'], [{ t: 0.001, lo: [1, 2], hi: [1, 3] }, { t: 0.002, lo: [4, null], hi: [4, null] }])
    expect(csv.slice(1).split('\r\n')).toEqual(['time (s),R voltage (V),"a, b min","a, b max"', '0.001,1,2,3', '0.002,4,,', ''])
  })
})
