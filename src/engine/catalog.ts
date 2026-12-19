import type { ComponentType, Props } from './types'

interface Spec {
  name: string
  terminals: string[]
  props: Props
}

const meter = { ac: false }

export const CATALOG: Record<ComponentType, Spec> = {
  dcSupply: { name: 'DC supply', terminals: ['pos', 'neg'], props: { on: true, voltage: 12, limit: 1 } },
  funcGen: {
    name: 'Function generator',
    terminals: ['out', 'gnd'],
    props: { on: true, wave: 'sine', vpp: 10, freq: 50, offset: 0, phase: 0 },
  },
  resistor: { name: 'Resistor', terminals: ['a', 'b'], props: { resistance: 1000, rating: 0.25 } },
  pot: { name: 'Potentiometer', terminals: ['a', 'w', 'b'], props: { resistance: 10000, alpha: 0.5 } },
  lampBoard: {
    name: 'Lamp board',
    terminals: ['a0', 'b0', 'a1', 'b1', 'a2', 'b2', 'a3', 'b3'],
    props: { v0: 12, w0: 5, v1: 12, w1: 5, v2: 12, w2: 5, v3: 12, w3: 5 },
  },
  spst: { name: 'SPST switch', terminals: ['a', 'b'], props: { closed: false } },
  spdt: { name: 'SPDT switch', terminals: ['c', 't1', 't2'], props: { pos: 'p' } },
  dpst: { name: 'DPST switch', terminals: ['a1', 'b1', 'a2', 'b2'], props: { closed: false } },
  dpdt: { name: 'DPDT switch', terminals: ['c1', 'p1', 'q1', 'c2', 'p2', 'q2'], props: { pos: 'p' } },
  pushNO: { name: 'Push button NO', terminals: ['a', 'b'], props: { pressed: false, latched: false } },
  pushNC: { name: 'Push button NC', terminals: ['a', 'b'], props: { pressed: false, latched: false } },
  ammeter: { name: 'Ammeter', terminals: ['pos', 'neg'], props: meter },
  voltmeter: { name: 'Voltmeter', terminals: ['pos', 'neg'], props: meter },
  multimeter: { name: 'Multimeter', terminals: ['a', 'com', 'v'], props: { mode: 'off' } },
  scope: {
    name: 'Oscilloscope',
    terminals: ['ch1', 'ch2', 'gnd'],
    props: {
      tdiv: 0.005, vdiv1: 2, vdiv2: 2, pos1: 0, pos2: 0, coup1: 'dc', coup2: 'dc',
      trigSrc: 'ch1', trigLevel: 0, edge: 'rising', frozen: false, math: false,
    },
  },
}

export const defaultProps = (type: ComponentType): Props => ({ ...CATALOG[type].props })
