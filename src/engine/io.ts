import { CATALOG, defaultProps } from './catalog'
import type { Circuit, Component, ComponentType, Wire, WireColor } from './types'

const COLORS: WireColor[] = ['red', 'black', 'yellow', 'blue', 'green']

export const serializeCircuit = (c: Circuit): string =>
  JSON.stringify({ version: 1, components: c.components, wires: c.wires })

/** Validate an imported file. Unknown parts are an error; bad properties fall back to defaults. */
export function parseCircuit(text: string): Circuit {
  const data = JSON.parse(text)
  if (!Array.isArray(data?.components) || !Array.isArray(data?.wires)) throw new Error('Not a circuit file')

  const seen = new Set<string>()
  const components: Component[] = data.components.map((raw: any) => {
    const type = raw?.type as ComponentType
    if (typeof raw?.id !== 'string' || !Object.hasOwn(CATALOG, type)) throw new Error(`Unknown part: ${raw?.type}`)
    if (seen.has(raw.id)) throw new Error(`Duplicate part id: ${raw.id}`)
    seen.add(raw.id)
    const props = defaultProps(type)
    for (const key of Object.keys(props)) {
      const v = raw.props?.[key]
      if (typeof v === typeof props[key] && (typeof v !== 'number' || Number.isFinite(v))) props[key] = v
    }
    const rot = [0, 90, 180, 270].includes(raw.rot) ? raw.rot : 0
    return { id: raw.id, type, x: Number(raw.x) || 0, y: Number(raw.y) || 0, rot, props }
  })

  const exists = (ref: any) =>
    components.some((c) => c.id === ref?.comp && CATALOG[c.type].terminals.includes(ref.term))
  const wires: Wire[] = data.wires
    .filter((w: any) => exists(w?.from) && exists(w?.to))
    .map((w: any, i: number) => ({
      id: typeof w.id === 'string' ? w.id : `w${i}`,
      from: { comp: w.from.comp, term: w.from.term },
      to: { comp: w.to.comp, term: w.to.term },
      color: COLORS.includes(w.color) ? w.color : 'red',
    }))
  return { components, wires }
}
