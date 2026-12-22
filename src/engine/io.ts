import { CATALOG, defaultProps } from './catalog'
import { DIODE_MODELS, LED_COLORS } from './diode'
import { clampScale } from './geometry'
import type { Circuit, Component, ComponentType, Wire, WireColor } from './types'

export const WAVE_IDS = ['sine', 'square', 'triangle', 'ramp', 'pulse', 'noise', 'dc'] as const

const COLORS: WireColor[] = ['red', 'black', 'yellow', 'blue', 'green']

type Rule = [min: number, max: number] | readonly string[]
const RULES: Partial<Record<ComponentType, Record<string, Rule>>> = {
  dcSupply: { voltage: [0, 30], limit: [0, 20] },
  funcGen: { wave: WAVE_IDS, duty: [1, 99], vpp: [0, 20], freq: [0.1, 1e5], offset: [-10, 10], phase: [-360, 360],
    wave2: WAVE_IDS, duty2: [1, 99], vpp2: [0, 20], freq2: [0.1, 1e5], offset2: [-10, 10], phase2: [-360, 360] },
  resistor: { resistance: [1e-3, 1e10], rating: [1e-3, 1e4] },
  pot: { resistance: [1e-3, 1e10], alpha: [0, 1] },
  capacitor: { capacitance: [1e-10, 1] },
  inductor: { inductance: [1e-6, 1000], resistance: [0, 1e4] },
  diode: { model: DIODE_MODELS },
  zener: { vz: [1.8, 30], rating: [1e-3, 1e4] },
  led: { color: LED_COLORS },
  lampBoard: {
    v0: [0.1, 1000], w0: [0.01, 1e4], v1: [0.1, 1000], w1: [0.01, 1e4],
    v2: [0.1, 1000], w2: [0.01, 1e4], v3: [0.1, 1000], w3: [0.01, 1e4],
  },
  spdt: { pos: ['p', 'q'] },
  dpdt: { pos: ['p', 'q'] },
  multimeter: { mode: ['off', 'dcv', 'acv', 'dca', 'aca', 'ohm', 'cont'] },
  scope: {
    tdiv: [1e-6, 10], tdiv2: [1e-6, 10], vdiv1: [1e-3, 100], vdiv2: [1e-3, 100], pos1: [-10, 10], pos2: [-10, 10],
    coup1: ['dc', 'ac', 'gnd'], coup2: ['dc', 'ac', 'gnd'], trigSrc: ['ch1', 'ch2'],
    trigLevel: [-100, 100], edge: ['rising', 'falling'], hpos: [-7.5, 7.5], hpos2: [-7.5, 7.5], mathOp: ['-', '+'],
    curType: ['off', 'time', 'amp'], curSrc: ['ch1', 'ch2'], cur1: [-4, 15], cur2: [-4, 15], curSel: [1, 2],
  },
}

function validProp(type: ComponentType, key: string, v: unknown, fallback: unknown): boolean {
  if (typeof v !== typeof fallback) return false
  if (typeof v === 'number' && !Number.isFinite(v)) return false
  if (type === 'scope' && key === 'curSel') return v === 1 || v === 2
  const rule = RULES[type]?.[key]
  if (!rule) return true
  if (typeof rule[0] === 'number') {
    const [min, max] = rule as [number, number]
    return (v as number) >= min && (v as number) <= max
  }
  return (rule as readonly string[]).includes(v as string)
}

export const serializeCircuit = (c: Circuit): string =>
  JSON.stringify({ version: 1, components: c.components, wires: c.wires })

/** Validate an imported file. Unknown parts are an error; bad properties fall back to defaults. */
export function parseCircuit(text: string): Circuit {
  const data = JSON.parse(text)
  if (!Array.isArray(data?.components) || !Array.isArray(data?.wires)) throw new Error('Not a circuit file')

  const seen = new Set<string>()
  const components: Component[] = data.components.map((raw: any) => {
    const type = raw?.type as ComponentType
    if (typeof raw?.id !== 'string' || !raw.id || raw.id.includes('.') || !Object.hasOwn(CATALOG, type)) throw new Error(`Unknown part: ${raw?.type}`)
    if (seen.has(raw.id)) throw new Error(`Duplicate part id: ${raw.id}`)
    seen.add(raw.id)
    const props = defaultProps(type)
    // Scopes saved when both channels shared one timebase: CH2 takes CH1's.
    const saved = type === 'scope' ? { tdiv2: raw.props?.tdiv, hpos2: raw.props?.hpos, ...raw.props } : raw.props
    for (const key of Object.keys(props)) {
      const v = saved?.[key]
      if (validProp(type, key, v, props[key])) props[key] = v
    }
    if (type === 'funcGen' && !props.power) {
      props.on = false
      props.on2 = false
    }
    const rot = [0, 90, 180, 270].includes(raw.rot) ? raw.rot : 0
    const coord = (v: unknown) => {
      const n = Number(v)
      return Number.isFinite(n) ? n : 0
    }
    const part: Component = { id: raw.id, type, x: coord(raw.x), y: coord(raw.y), rot, props }
    if (type !== 'breadboard' && Number.isFinite(raw.scale)) part.scale = clampScale(raw.scale)
    return part
  })

  const exists = (ref: any) =>
    components.some((c) => c.id === ref?.comp && CATALOG[c.type].terminals.includes(ref.term))
  const seenWireIds = new Set<string>()
  const seenPairs = new Set<string>()
  const wires: Wire[] = []
  let nextWire = 0
  for (const w of data.wires) {
    if (!exists(w?.from) || !exists(w?.to)) continue
    if (w.from.comp === w.to.comp && w.from.term === w.to.term) continue
    const a = `${w.from.comp}.${w.from.term}`
    const b = `${w.to.comp}.${w.to.term}`
    const pair = a < b ? `${a}|${b}` : `${b}|${a}`
    if (seenPairs.has(pair)) continue
    seenPairs.add(pair)
    let id = typeof w.id === 'string' && w.id && !seenWireIds.has(w.id) ? w.id : ''
    while (!id || seenWireIds.has(id)) id = `w${nextWire++}`
    seenWireIds.add(id)
    wires.push({
      id,
      from: { comp: w.from.comp, term: w.from.term },
      to: { comp: w.to.comp, term: w.to.term },
      color: COLORS.includes(w.color) ? w.color : 'red',
    })
  }
  return { components, wires }
}
