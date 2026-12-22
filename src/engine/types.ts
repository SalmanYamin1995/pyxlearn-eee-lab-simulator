export type ComponentType =
  | 'breadboard' | 'dcSupply' | 'funcGen' | 'resistor' | 'pot' | 'lampBoard' | 'capacitor' | 'inductor'
  | 'diode' | 'zener' | 'led'
  | 'spst' | 'spdt' | 'dpst' | 'dpdt' | 'pushNO' | 'pushNC'
  | 'ammeter' | 'voltmeter' | 'multimeter' | 'scope'

export type PropValue = number | string | boolean
export type Props = Record<string, PropValue>

export interface Component {
  id: string
  type: ComponentType
  x: number
  y: number
  rot: 0 | 90 | 180 | 270
  /** size on the bench, 1 when absent */
  scale?: number
  props: Props
}

export interface TerminalRef {
  comp: string
  term: string
}

export type WireColor = 'red' | 'black' | 'yellow' | 'blue' | 'green'

export interface Wire {
  id: string
  from: TerminalRef
  to: TerminalRef
  color: WireColor
}

export interface Circuit {
  components: Component[]
  wires: Wire[]
}
