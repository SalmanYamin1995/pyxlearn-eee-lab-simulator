import type { ComponentType as ReactComponent } from 'react'
import type { Component, ComponentType } from '../../engine/types'
import { sim, useLab } from '../../state/store'
import { GEOMETRY } from '../workbench/geometry'
import { Multimeter, PanelMeter, ScopeBox } from './Meters'
import { LampBoard, Pot, Resistor } from './Passives'
import { DcSupply, FuncGen } from './Sources'
import { PushButton, Switch } from './Switches'
import type { EquipmentProps } from './types'

const FACES: Record<ComponentType, ReactComponent<EquipmentProps>> = {
  dcSupply: DcSupply, funcGen: FuncGen, resistor: Resistor, pot: Pot, lampBoard: LampBoard,
  spst: Switch, spdt: Switch, dpst: Switch, dpdt: Switch, pushNO: PushButton, pushNC: PushButton,
  ammeter: PanelMeter, voltmeter: PanelMeter, multimeter: Multimeter, scope: ScopeBox,
}

/** Enclosure plus live face of one instrument. Terminals are drawn separately, above the wires. */
export function Equipment({ c, selected }: { c: Component; selected: boolean }) {
  useLab((s) => s.frame) // re-render when readings change
  const reading = sim.readings[c.id]
  const Face = FACES[c.type]
  const { w, h } = GEOMETRY[c.type]
  const alarm = reading?.warning === 'Short circuit' || reading?.warning === 'Overload' || reading?.warning === 'Fuse blown'
  return (
    <>
      <rect x={-w / 2} y={-h / 2} width={w} height={h} rx={c.type === 'resistor' ? 6 : 8}
        fill={c.type === 'resistor' ? 'transparent' : '#d9dcd6'}
        stroke={selected ? '#ffb224' : alarm ? '#ff3b30' : c.type === 'resistor' ? 'none' : '#6c757a'}
        strokeWidth={selected || alarm ? 3 : 1} />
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
