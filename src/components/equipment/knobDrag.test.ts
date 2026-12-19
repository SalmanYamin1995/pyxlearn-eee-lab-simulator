import { describe, expect, it } from 'vitest'
import { turnTracker } from './knobDrag'

/** Screen position `deg` clockwise from 12 o'clock, `radius` pixels from a knob at (100, 100). */
const at = (deg: number, radius = 40): [number, number] => [
  100 + radius * Math.sin((deg * Math.PI) / 180),
  100 - radius * Math.cos((deg * Math.PI) / 180),
]

/** Total rotation reported for a drag through `points`, starting at the first. */
const drag = (...points: [number, number][]) => {
  const turn = turnTracker(100, 100, ...points[0])
  return points.slice(1).reduce((sum, p) => sum + turn(...p), 0)
}

describe('turnTracker', () => {
  it('counts clockwise movement as positive and anticlockwise as negative', () => {
    expect(drag(at(0), at(30), at(90))).toBeCloseTo(90)
    expect(drag(at(0), at(-30), at(-90))).toBeCloseTo(-90)
  })

  it('does not jump where the angle wraps round at the bottom', () => {
    expect(drag(at(170), at(-170))).toBeCloseTo(20)
    expect(drag(at(-170), at(170))).toBeCloseTo(-20)
  })

  it('keeps counting over more than one revolution', () => {
    expect(drag(at(0), at(120), at(240), at(360), at(480))).toBeCloseTo(480)
  })

  it('ignores how far the pointer is from the knob', () => {
    expect(drag(at(0, 10), at(45, 200))).toBeCloseTo(45)
  })

  it('ignores movement through the centre, where the angle is meaningless', () => {
    expect(drag(at(0), at(0, 1), at(180, 1), at(180))).toBe(0)
  })

  it('starts turning once a drag that began at the centre moves out', () => {
    expect(drag(at(0, 0), at(90), at(120))).toBeCloseTo(30)
  })
})
