import type { ComponentType as ReactComponent } from 'react'
import type { Component, ComponentType } from '../../engine/types'
import { sim, useLab } from '../../state/store'
import { GEOMETRY } from '../workbench/geometry'
import { Breadboard } from './Breadboard'
import { BAKELITE, PORCELAIN, PORCELAIN_EDGE, WOOD, WOOD_EDGE } from './materials'
import { Multimeter, PanelMeter } from './Meters'
import { TekScope } from './TekScope'
import { Diode, Led } from './Diodes'
import { Capacitor, Inductor, LampBoard, Pot, Resistor } from './Passives'
import { FuncGen } from './FunctionGenerator'
import { DcSupply } from './Sources'
import { PushButton, Switch } from './Switches'
import type { EquipmentProps } from './types'

const FACES: Record<ComponentType, ReactComponent<EquipmentProps>> = {
  breadboard: Breadboard,
  dcSupply: DcSupply, funcGen: FuncGen, resistor: Resistor, pot: Pot, lampBoard: LampBoard,
  capacitor: Capacitor, inductor: Inductor, diode: Diode, zener: Diode, led: Led,
  spst: Switch, spdt: Switch, dpst: Switch, dpdt: Switch, pushNO: PushButton, pushNC: PushButton,
  ammeter: PanelMeter, voltmeter: PanelMeter, multimeter: Multimeter, scope: TekScope,
}

const CASE: Record<ComponentType, [fill: string, edge: string]> = {
  breadboard: ['#ecebe4', '#a9a699'],
  dcSupply: ['#efefec', '#b4b4ae'], funcGen: ['#e9ebec', '#9ea3a7'], resistor: ['transparent', 'none'],
  pot: ['#ddd7c4', '#8d8672'], lampBoard: [WOOD, WOOD_EDGE],
  capacitor: ['transparent', 'none'], inductor: ['transparent', 'none'],
  diode: ['transparent', 'none'], zener: ['transparent', 'none'], led: ['transparent', 'none'],
  spst: [PORCELAIN, PORCELAIN_EDGE], spdt: [PORCELAIN, PORCELAIN_EDGE],
  dpst: [PORCELAIN, PORCELAIN_EDGE], dpdt: [PORCELAIN, PORCELAIN_EDGE],
  pushNO: ['#ddd7c4', '#8d8672'], pushNC: ['#ddd7c4', '#8d8672'],
  ammeter: [BAKELITE, '#6b6158'], voltmeter: [BAKELITE, '#6b6158'],
  multimeter: ['#f2b705', '#9a7400'], scope: ['#e9ebec', '#9ea3a7'],
}

/** Enclosure plus live face of one instrument. Terminals are drawn separately, above the wires. */
/** Outline of whatever is selected. Not orange, which is the multimeter's own edge. */
export const SELECTED = '#38bdf8'

export function Equipment({ c, selected }: { c: Component; selected: boolean }) {
  useLab((s) => s.frame) // re-render when readings change
  const reading = sim.readings[c.id]
  const Face = FACES[c.type]
  const { w, h } = GEOMETRY[c.type]
  const [fill, edge] = CASE[c.type]
  const alarm = reading?.warning === 'Short circuit' || reading?.warning === 'Overload' || reading?.warning === 'Fuse blown'
  return (
    <>
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={c.type === 'multimeter' ? 18 : 8} fill={fill}
        stroke={selected ? SELECTED : alarm ? '#ff3b30' : edge} strokeWidth={selected ? 5 : alarm ? 4 : 2}
        style={selected ? { filter: `drop-shadow(0 0 7px ${SELECTED}) drop-shadow(0 0 16px ${SELECTED})` } : undefined} />
      <Face c={c} reading={reading} />
      {reading?.warning === 'Short circuit' && (
        <g>
          <rect x={-62} y={-h / 2 - 24} width={124} height={20} rx={3} fill="#ff3b30" />
          <text x={0} y={-h / 2 - 13} textAnchor="middle" dominantBaseline="middle" fontSize={12} fontWeight={700} fill="#fff">
            Short circuit
          </text>
        </g>
      )}
    </>
  )
}
