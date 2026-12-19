import { WAVE_IDS } from '../../engine/io'
import type { Props } from '../../engine/types'

export type Param = 'freq' | 'vpp' | 'offset' | 'phase' | 'duty'

function formatFrequency(hz: number): string {
  if (hz < 1000) return `${hz.toFixed(3)} Hz`
  // Grouped like the instrument's own screen: 1.000,000 kHz
  return `${(hz / 1000).toFixed(6).replace(/(\.\d{3})/, '$1,')} kHz`
}

export const PARAMS: { id: Param; name: string; min: number; max: number; show: (v: number) => string }[] = [
  { id: 'freq', name: 'Frequency', min: 1, max: 1e4, show: formatFrequency },
  { id: 'vpp', name: 'Amplitude', min: 0, max: 20, show: (v) => `${v.toFixed(3)} Vpp` },
  { id: 'offset', name: 'Offset', min: -10, max: 10, show: (v) => `${v.toFixed(3)} V` },
  { id: 'phase', name: 'Phase', min: -360, max: 360, show: (v) => `${v.toFixed(1)} °` },
  { id: 'duty', name: 'Duty cycle', min: 1, max: 99, show: (v) => `${v.toFixed(1)} %` },
]

export const UNITS: Record<Param, (readonly [string, number])[]> = {
  freq: [['Hz', 1], ['kHz', 1000]],
  vpp: [['Vpp', 1], ['mVpp', 0.001]],
  offset: [['V', 1], ['mV', 0.001]],
  phase: [['Degrees', 1]],
  duty: [['Percent', 1]],
}

export const WAVE_NAMES: Record<string, string> = {
  sine: 'Sine', square: 'Square', triangle: 'Triangle', ramp: 'Ramp', pulse: 'Pulse', noise: 'Noise', dc: 'DC',
}

/** The number being typed on the keypad after one more key press. */
export function applyKey(entry: string | null, key: string): string {
  const text = entry ?? ''
  if (key === '+/-') return text.startsWith('-') ? text.slice(1) : `-${text}`
  if (text.replace('-', '').length >= 8) return text
  if (key === '.') return text.includes('.') ? text : `${text}.`
  return text + key
}

export const toMemory = (p: Props): string =>
  JSON.stringify({ wave: p.wave, ...Object.fromEntries(PARAMS.map((q) => [q.id, p[q.id]])) })

/** A stored setting may come from an imported file, so only known, in-range values are applied. */
export function parseMemory(text: string): Props {
  const out: Props = {}
  let data: Record<string, unknown>
  try {
    data = JSON.parse(text) ?? {}
  } catch {
    return out
  }
  if ((WAVE_IDS as readonly unknown[]).includes(data.wave)) out.wave = data.wave as string
  for (const q of PARAMS) {
    const v = data[q.id]
    if (typeof v === 'number' && v >= q.min && v <= q.max) out[q.id] = v
  }
  return out
}
