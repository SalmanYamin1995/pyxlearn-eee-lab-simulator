/** Closer to the centre than this (screen pixels), the pointer's angle is too jumpy to use. */
const DEAD_ZONE = 4

/**
 * Follows a drag round a knob centred at (cx, cy). Each call takes the new pointer position and returns
 * the degrees turned since the previous one, clockwise positive.
 */
export function turnTracker(cx: number, cy: number, x: number, y: number) {
  const angleAt = (px: number, py: number) =>
    Math.hypot(px - cx, py - cy) < DEAD_ZONE ? null : (Math.atan2(py - cy, px - cx) * 180) / Math.PI
  let last = angleAt(x, y)
  return (px: number, py: number) => {
    const next = angleAt(px, py)
    // The short way round, so crossing from 180° to -180° is a small step.
    const turned = last === null || next === null ? 0 : ((next - last + 540) % 360) - 180
    last = next
    return turned
  }
}
