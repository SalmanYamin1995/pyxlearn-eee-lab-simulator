import { formatSI } from '../../engine/units'
import { useLab } from '../../state/store'
import { Screws } from './materials'
import { Button, Display, Knob, Label, Led } from './parts'
import type { EquipmentProps } from './types'

export function DcSupply({ c, reading }: EquipmentProps) {
  const setProps = useLab((s) => s.setProps)
  const { on, voltage, limit } = c.props as { on: boolean; voltage: number; limit: number }
  return (
    <g>
      <Screws w={220} h={160} />
      <Label x={-96} y={-66} anchor="start" size={12} weight={700}>DC regulated power supply</Label>
      <Display x={-100} y={-56} w={96} h={28} color="#ff6b57" text={on ? formatSI(reading?.value ?? 0, 'V') : ''} />
      <Display x={4} y={-56} w={96} h={28} color="#ffd23f" text={on ? formatSI(reading?.current ?? 0, 'A') : ''} />
      <Knob x={-52} y={-2} r={19} label="Voltage" value={Math.min(1, Math.max(0, voltage / 30))}
        onChange={(v) => setProps(c.id, { voltage: Math.round(v * 300) / 10 })} />
      <Label x={-52} y={24} size={10}>Voltage {voltage.toFixed(1)} V</Label>
      <Knob x={52} y={-2} r={19} label="Current limit" value={Math.min(1, Math.max(0, limit / 20))}
        onChange={(v) => setProps(c.id, { limit: Math.max(0.01, Math.round(v * 2000) / 100) })} />
      <Label x={52} y={24} size={10}>Current {limit} A</Label>
      <Button x={-100} y={34} w={40} label={on ? 'ON' : 'OFF'} active={on} color="#7ddc6b"
        onPress={() => setProps(c.id, { on: !on })} />
      <Led x={78} y={38} on={!!on && !reading?.cc} color="#4ade5a" />
      <Label x={78} y={52} size={9}>CV</Label>
      <Led x={98} y={38} on={!!reading?.cc} />
      <Label x={98} y={52} size={9}>CC</Label>
    </g>
  )
}
