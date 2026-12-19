const PREFIXES: [number, string][] = [[1e6, 'M'], [1e3, 'k'], [1, ''], [1e-3, 'm'], [1e-6, 'µ']]

/** Four significant digits with an auto-ranged prefix. */
export function formatSI(value: number, unit: string): string {
  if (!Number.isFinite(value)) return `OL ${unit}`
  const abs = Math.abs(value)
  if (abs < 5e-8) return `0.000 ${unit}`
  const [scale, prefix] = PREFIXES.find(([s]) => abs >= s * 0.99995) ?? PREFIXES[PREFIXES.length - 1]
  return `${(value / scale).toPrecision(4)} ${prefix}${unit}`
}

export function parseSI(text: string): number | null {
  const m = /^\s*([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)\s*([pnuµmkKM]?)\s*[a-zA-ZΩ]{0,3}\s*$/.exec(text)
  if (!m) return null
  const scale: Record<string, number> = { p: 1e-12, n: 1e-9, u: 1e-6, µ: 1e-6, m: 1e-3, '': 1, k: 1e3, K: 1e3, M: 1e6 }
  const digits = Number(m[1])
  const s = scale[m[2]]
  return s < 1 ? digits / Math.round(1 / s) : digits * s
}

const DIGITS = ['black', 'brown', 'red', 'orange', 'yellow', 'green', 'blue', 'violet', 'grey', 'white']

export function colorBands(ohms: number): string[] {
  let exponent = Math.floor(Math.log10(ohms)) - 1
  let value = Math.round(ohms / 10 ** exponent)
  if (value >= 100) {
    value /= 10
    exponent++
  }
  const multiplier = exponent === -1 ? 'gold' : exponent === -2 ? 'silver' : DIGITS[exponent]
  return [DIGITS[Math.floor(value / 10)], DIGITS[value % 10], multiplier, 'gold']
}
