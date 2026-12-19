const PREFIXES: [number, string][] = [[1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ']]

/** Four significant digits with an auto-ranged prefix. */
export function formatSI(value: number, unit: string): string {
  if (!Number.isFinite(value)) return `OL ${unit}`
  const abs = Math.abs(value)
  if (abs < 5e-8) return `0.000 ${unit}`
  const [scale, prefix] = PREFIXES.find(([s]) => abs >= s * 0.99995) ?? PREFIXES[PREFIXES.length - 1]
  return `${(value / scale).toPrecision(4)} ${prefix}${unit}`
}

const SMALL: [number, string][] = [...PREFIXES, [1e-9, 'n'], [1e-12, 'p']]

/** Like formatSI, for set component values: reaches pico and never rounds a small value to zero. */
export function formatValue(value: number, unit: string): string {
  if (!Number.isFinite(value)) return `OL ${unit}`
  const abs = Math.abs(value)
  if (!abs) return `0.000 ${unit}`
  const [scale, prefix] = SMALL.find(([s]) => abs >= s * 0.99995) ?? SMALL[SMALL.length - 1]
  return `${(value / scale).toPrecision(4)} ${prefix}${unit}`
}

/** Text for an input box: small values in engineering notation that parseSI reads back. */
export function formatEntry(value: number): string {
  const abs = Math.abs(value)
  if (!abs || abs >= 1e-3) return String(value)
  const [scale, prefix] = SMALL.find(([s]) => abs >= s * 0.99995) ?? SMALL[SMALL.length - 1]
  return `${Number((value / scale).toPrecision(12))}${prefix}`
}

export function parseSI(text: string): number | null {
  const m = /^\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?)\s*([pnuµμmkKMG]?)\s*[a-zA-ZΩ]{0,4}\s*$/.exec(text)
  if (!m) return null
  const scale: Record<string, number> = { p: 1e-12, n: 1e-9, u: 1e-6, µ: 1e-6, μ: 1e-6, m: 1e-3, '': 1, k: 1e3, K: 1e3, M: 1e6, G: 1e9 }
  const digits = Number(m[1])
  const s = scale[m[2]]
  const result = s < 1 ? digits / Math.round(1 / s) : digits * s
  return Number.isFinite(result) ? result : null
}

const DIGITS = ['black', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'grey', 'white']

export function colorBands(ohms: number): string[] {
  if (!Number.isFinite(ohms) || ohms <= 0) return ['black', 'black', 'black', 'gold']
  const clamped = Math.min(9.9e10, Math.max(0.1, ohms))
  let exponent = Math.floor(Math.log10(clamped)) - 1
  let value = Math.round(clamped / 10 ** exponent)
  if (value >= 100) {
    value /= 10
    exponent++
  }
  const multiplier = exponent === -1 ? 'gold' : exponent === -2 ? 'silver' : DIGITS[Math.min(9, Math.max(0, exponent))]
  return [DIGITS[Math.floor(value / 10)], DIGITS[value % 10], multiplier, 'gold']
}

/** Full-scale value of a needle meter: the next 1 or 3 step at or above the reading. */
export function meterScale(value: number, min: number): number {
  if (!Number.isFinite(value)) return min
  const abs = Math.max(Math.abs(value), min)
  const decade = 10 ** Math.floor(Math.log10(abs))
  const step = [1, 3, 10].find((s) => abs <= s * decade * 1.0001)!
  return Number((step * decade).toPrecision(1))
}
