import type { Point, Row } from '../../engine/recorder'
import type { ResponsePoint } from '../../engine/response'

/** Round tick positions covering [min, max], about `count` of them. */
export function ticks(min: number, max: number, count: number): number[] {
  const raw = (max - min) / Math.max(1, count)
  const decade = 10 ** Math.floor(Math.log10(raw))
  const step = decade * [1, 2, 5, 10].find((m) => m * decade >= raw * 0.999)!
  const out: number[] = []
  for (let k = Math.ceil(min / step - 1e-6); k * step <= max + step * 1e-6; k++) out.push(k * step || 0)
  return out
}

/** The prefix that keeps a quantity of this size readable. */
export function prefix(size: number): { scale: number; symbol: string } {
  const [scale, symbol] = ([[1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ']] as const).find(([s]) => size >= s * 0.99995)
    ?? (size > 0 ? [1e-9, 'n'] as const : [1, ''] as const)
  return { scale, symbol }
}

/** A y range that includes zero, with a little headroom. */
export function range(lines: Point[][]): [number, number] {
  let min = 0
  let max = 0
  for (const line of lines) {
    for (const { v } of line) {
      if (v < min) min = v
      if (v > max) max = v
    }
  }
  // Below this the signal is solver noise, not something to magnify.
  if (max - min < 1e-9) return [-1, 1]
  const pad = (max - min) * 0.08
  return [min < 0 ? min - pad : 0, max > 0 ? max + pad : 0]
}

/** Lines for a logarithmic axis: every 1 to 9 of each decade, with the decades themselves major. */
export function logTicks(from: number, to: number): { f: number; major: boolean }[] {
  const out: { f: number; major: boolean }[] = []
  for (let e = Math.floor(Math.log10(from) + 1e-9); 10 ** e <= to * 1.0001; e++) {
    for (let m = 1; m < 10; m++) {
      const f = Number(`${m}e${e}`)
      if (f >= from * 0.9999 && f <= to * 1.0001) out.push({ f, major: m === 1 })
    }
  }
  return out
}

/** A y range fitted to the values, never narrower than `least` so that a flat line looks flat. */
export function spread(values: number[], least: number): [number, number] {
  const min = Math.min(...values)
  const max = Math.max(...values)
  const pad = Math.max((max - min) * 0.08, (least - (max - min)) / 2)
  return [min - pad, max + pad]
}

export const responseCsv = (points: ResponsePoint[]): string =>
  '\ufeff' + ['frequency (Hz),gain (dB),phase (degrees)',
    ...points.map((p) => [p.f, p.gainDb, p.phase].map((v) => Number(v.toPrecision(7))).join(','))].join('\r\n') + '\r\n'

const quote = (text: string) => (/[",\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text)

/** Spreadsheet text. A trace that moved within a time bucket gets min and max columns. */
export function toCsv(names: string[], rows: Row[]): string {
  const split = names.map((_, k) => rows.some((r) => r.lo[k] !== r.hi[k]))
  const cell = (v: number | null) => (v === null ? '' : String(Number(v.toPrecision(7))))
  const head = ['time (s)', ...names.flatMap((n, k) => (split[k] ? [`${n} min`, `${n} max`] : [n]))]
  const body = rows.map((r) => [
    String(Number(r.t.toFixed(7))),
    ...names.flatMap((_, k) => (split[k] ? [cell(r.lo[k]), cell(r.hi[k])] : [cell(r.hi[k])])),
  ])
  // The byte-order mark makes spreadsheets read the µ and dashes as UTF-8.
  return '\ufeff' + [head.map(quote), ...body].map((line) => line.join(',')).join('\r\n') + '\r\n'
}
