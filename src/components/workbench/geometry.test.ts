import { describe, expect, it } from 'vitest'
import { circuit } from '../../engine/testUtils'
import { nearestTerminal } from './geometry'

describe('wire snapping', () => {
  // resistor terminals sit at x = -60 and x = +60
  const parts = circuit({ r: ['resistor'] }, []).components

  it('picks the closest terminal within reach', () => {
    expect(nearestTerminal(parts, [45, 12], 30)).toEqual({ comp: 'r', term: 'b' })
  })

  it('returns nothing when every terminal is out of reach', () => {
    expect(nearestTerminal(parts, [0, 0], 30)).toBeNull()
  })

  it('follows a rotated part', () => {
    const turned = [{ ...parts[0], rot: 90 as const }]
    expect(nearestTerminal(turned, [3, -55], 30)).toEqual({ comp: 'r', term: 'a' })
  })
})
