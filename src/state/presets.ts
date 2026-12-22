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
        ['v', 'dcSupply', -440, 0, { voltage: 12 }],
        ['pot', 'pot', -160, -80, { resistance: 100, alpha: 0.7 }],
        ['amm', 'ammeter', 60, -140],
        ['lamps', 'lampBoard', 320, 80],
        ['vm', 'voltmeter', 440, 280],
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
        ['g', 'funcGen', -500, -40, { vpp: 10, freq: 100 }],
        ['r1', 'resistor', -60, -100, { resistance: 1000 }],
        ['r2', 'resistor', 80, -20, { resistance: 2200 }],
        ['s', 'scope', 660, -60, { tdiv: 0.002, tdiv2: 0.002 }],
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
  {
    name: 'RC charge and discharge',
    circuit: build(
      [
        ['v', 'dcSupply', -380, 0, { voltage: 12 }],
        ['s', 'spdt', -140, -80],
        ['r', 'resistor', 60, -80, { resistance: 10000 }],
        ['c', 'capacitor', 240, 0, { capacitance: 470e-6 }],
        ['vm', 'voltmeter', 440, -20],
      ],
      [
        ['v.pos', 's.t1', 'red'],
        ['v.neg', 's.t2', 'black'],
        ['s.c', 'r.a', 'yellow'],
        ['r.b', 'c.a', 'yellow'],
        ['c.b', 'v.neg', 'black'],
        ['vm.pos', 'c.a', 'blue'],
        ['vm.neg', 'c.b', 'green'],
      ],
    ),
  },
  {
    name: 'RL step response',
    circuit: build(
      [
        ['g', 'funcGen', -500, -40, { wave: 'square', vpp: 10, freq: 200 }],
        ['l', 'inductor', -60, -100, { inductance: 0.1 }],
        ['r', 'resistor', 80, -20, { resistance: 100 }],
        ['s', 'scope', 660, -60, { tdiv: 0.001, tdiv2: 0.001 }],
      ],
      [
        ['g.out', 'l.a', 'red'],
        ['l.b', 'r.a', 'yellow'],
        ['r.b', 'g.gnd', 'black'],
        ['s.ch1', 'g.out', 'yellow'],
        ['s.ch2', 'r.a', 'blue'],
        ['s.gnd', 'g.gnd', 'black'],
      ],
    ),
  },
  {
    name: 'Series RLC resonance',
    circuit: build(
      [
        ['g', 'funcGen', -540, -40, { vpp: 10, freq: 1591.5 }],
        ['l', 'inductor', -120, -100, { inductance: 0.01 }],
        ['c', 'capacitor', 60, -100, { capacitance: 1e-6 }],
        ['r', 'resistor', 140, 40, { resistance: 100 }],
        ['s', 'scope', 660, -60, { tdiv: 2e-4, tdiv2: 2e-4 }],
      ],
      [
        ['g.out', 'l.a', 'red'],
        ['l.b', 'c.a', 'yellow'],
        ['c.b', 'r.a', 'yellow'],
        ['r.b', 'g.gnd', 'black'],
        ['s.ch1', 'g.out', 'yellow'],
        ['s.ch2', 'r.a', 'blue'],
        ['s.gnd', 'g.gnd', 'black'],
      ],
    ),
  },
  {
    name: 'LED and resistor',
    circuit: build(
      [
        ['v', 'dcSupply', -340, 0, { voltage: 5 }],
        ['r', 'resistor', -40, -100, { resistance: 150 }],
        ['d', 'led', 140, -100, { color: 'red' }],
        ['amm', 'ammeter', 340, 0],
      ],
      [
        ['v.pos', 'r.a', 'red'],
        ['r.b', 'd.a', 'yellow'],
        ['d.k', 'amm.pos', 'yellow'],
        ['amm.neg', 'v.neg', 'black'],
      ],
    ),
  },
  {
    name: 'Half-wave rectifier',
    circuit: build(
      [
        ['g', 'funcGen', -560, -40, { vpp: 20, freq: 50 }],
        ['d', 'diode', -120, -120],
        ['sw', 'spst', 60, -20],
        ['c', 'capacitor', 60, 80, { capacitance: 1e-5 }],
        ['r', 'resistor', 60, 180, { resistance: 10000 }],
        ['s', 'scope', 660, -20, { tdiv: 0.01, tdiv2: 0.01, vdiv1: 5, vdiv2: 5 }],
      ],
      [
        ['g.out', 'd.a', 'red'],
        ['d.k', 'sw.b', 'yellow'],
        ['sw.a', 'c.a', 'yellow'],
        ['sw.b', 'r.b', 'yellow'],
        ['c.b', 'g.gnd', 'black'],
        ['r.a', 'g.gnd', 'black'],
        ['s.ch1', 'g.out', 'yellow'],
        ['s.ch2', 'd.k', 'blue'],
        ['s.gnd', 'g.gnd', 'black'],
      ],
    ),
  },
  {
    name: 'Zener regulator',
    circuit: build(
      [
        ['v', 'dcSupply', -340, 0, { voltage: 12 }],
        ['r', 'resistor', -40, -100, { resistance: 470, rating: 1 }],
        ['z', 'zener', 40, 60, { vz: 5.1 }],
        ['vm', 'voltmeter', 360, -20],
      ],
      [
        ['v.pos', 'r.a', 'red'],
        ['r.b', 'z.k', 'yellow'],
        ['z.a', 'v.neg', 'black'],
        ['vm.pos', 'z.k', 'blue'],
        ['vm.neg', 'z.a', 'green'],
      ],
    ),
  },
]
