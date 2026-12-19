import { defaultProps } from '../engine/catalog'
import type { Circuit, ComponentType, Props, WireColor } from '../engine/types'

type Part = [id: string, type: ComponentType, x: number, y: number, props?: Props]
type Link = [from: string, to: string, color: WireColor]

const build = (parts: Part[], links: Link[]) => (): Circuit => {
  const ref = (s: string) => {
    const [comp, term] = s.split('.')
    return { comp, term }
  }
  return {
    components: parts.map(([id, type, x, y, props]) => ({
      id, type, x, y, rot: 0, props: { ...defaultProps(type), ...props },
    })),
    wires: links.map(([from, to, color], i) => ({ id: `p${i}`, from: ref(from), to: ref(to), color })),
  }
}

export const PRESETS = [
  {
    name: 'DC voltage divider',
    circuit: build(
      [
        ['v', 'dcSupply', -300, 0, { voltage: 12 }],
        ['r1', 'resistor', -20, -100, { resistance: 1000 }],
        ['r2', 'resistor', 120, 20, { resistance: 2200 }],
        ['dmm', 'multimeter', 360, -20, { mode: 'dcv' }],
      ],
      [
        ['v.pos', 'r1.a', 'red'],
        ['r1.b', 'r2.a', 'yellow'],
        ['r2.b', 'v.neg', 'black'],
        ['dmm.v', 'r2.a', 'red'],
        ['dmm.com', 'r2.b', 'black'],
      ],
    ),
  },
  {
    name: 'Lamp dimmer',
    circuit: build(
      [
        ['v', 'dcSupply', -360, 0, { voltage: 12 }],
        ['pot', 'pot', -160, -80, { resistance: 100, alpha: 0.7 }],
        ['amm', 'ammeter', -60, 140],
        ['lamps', 'lampBoard', 240, 0],
        ['vm', 'voltmeter', 340, 200],
      ],
      [
        ['v.pos', 'pot.w', 'red'],
        ['pot.b', 'amm.pos', 'yellow'],
        ['amm.neg', 'lamps.a0', 'yellow'],
        ['lamps.b0', 'v.neg', 'black'],
        ['vm.pos', 'lamps.a0', 'blue'],
        ['vm.neg', 'lamps.b0', 'green'],
      ],
    ),
  },
  {
    name: 'AC generator and scope',
    circuit: build(
      [
        ['g', 'funcGen', -320, -40, { vpp: 10, freq: 100 }],
        ['r1', 'resistor', -60, -100, { resistance: 1000 }],
        ['r2', 'resistor', 80, -20, { resistance: 2200 }],
        ['s', 'scope', 320, -60, { tdiv: 0.002 }],
      ],
      [
        ['g.out', 'r1.a', 'red'],
        ['r1.b', 'r2.a', 'yellow'],
        ['r2.b', 'g.gnd', 'black'],
        ['s.ch1', 'g.out', 'yellow'],
        ['s.ch2', 'r2.a', 'blue'],
        ['s.gnd', 'g.gnd', 'black'],
      ],
    ),
  },
]
