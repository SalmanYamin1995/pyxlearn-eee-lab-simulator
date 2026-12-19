import { defaultProps } from './catalog'
import type { Circuit, ComponentType, Props } from './types'

/** Build a circuit from compact specs: parts {id: [type, props]} and wires "id.term-id.term". */
export function circuit(
  parts: Record<string, [ComponentType, Props?]>,
  wires: string[],
): Circuit {
  const ref = (s: string) => {
    const [comp, term] = s.split('.')
    return { comp, term }
  }
  return {
    components: Object.entries(parts).map(([id, [type, props]]) => ({
      id, type, x: 0, y: 0, rot: 0, props: { ...defaultProps(type), ...props },
    })),
    wires: wires.map((w, i) => {
      const [a, b] = w.split('-')
      return { id: `w${i}`, from: ref(a), to: ref(b), color: 'red' }
    }),
  }
}
