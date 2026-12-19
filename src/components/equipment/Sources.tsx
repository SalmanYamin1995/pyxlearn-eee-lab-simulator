import { formatSI } from '../../engine/units'
import { useLab } from '../../state/store'
import { Button, Display, Knob, Label, Led } from './parts'
import type { EquipmentProps } from './types'

export function DcSupply({ c, reading }: EquipmentProps) {
  const setProps = useLab((s) => s.setProps)
  const { on, voltage, limit } = c.props as { on: boolean; voltage: number; limit: number }
  const off = !on
  return (
    <g>
      <Label x={-88} y={-66} anchor="start" size={12}>DC power supply</Label>
      <Display x={-90} y={-54} w={112} h={28} color="#ff6b57" text={off ? '— V' : formatSI(reading?.value ?? 0, 'V')} />
      <Display x={-90} y={-22} w={112} h={28} color="#ffd23f" text={off ? '— A' : formatSI(reading?.current ?? 0, 'A')} />
      <Knob x={58} y={-30} r={24} label="Voltage" value={voltage / 30}
        onChange={(v) => setProps(c.id, { voltage: Math.round(v * 300) / 10 })} />
      <Label x={58} y={6}>{voltage.toFixed(1)} V set</Label>
      <Button x={-90} y={14} w={44} label={on ? 'ON' : 'OFF'} active={on} color="#7ddc6b"
        onPress={() => setProps(c.id, { on: !on })} />
      <Led x={-28} y={23} on={!!reading?.cc} />
      <Label x={-19} y={24} anchor="start" size={10}>CC</Label>
      <Label x={90} y={24} anchor="end" size={10}>limit {limit} A</Label>
    </g>
  )
}

const WAVES = [['sine', 'Sine'], ['square', 'Square'], ['triangle', 'Tri']] as const

export function FuncGen({ c, reading }: EquipmentProps) {
  const setProps = useLab((s) => s.setProps)
  const { on, wave, vpp, freq } = c.props as { on: boolean; wave: string; vpp: number; freq: number }
  return (
    <g>
      <Label x={-98} y={-66} anchor="start" size={12}>Function generator</Label>
      <Display x={-100} y={-54} w={130} h={26} color="#3fd0ff" text={formatSI(freq, 'Hz')} />
      <Display x={-100} y={-24} w={130} h={22} size={13} color="#3fd0ff" text={`${vpp.toFixed(2)} Vpp`} />
      {WAVES.map(([id, name], i) => (
        <Button key={id} x={-100 + 44 * i} y={4} w={42} label={name} active={wave === id}
          onPress={() => setProps(c.id, { wave: id })} />
      ))}
      <Knob x={60} y={-36} r={17} label="Frequency" value={Math.log10(Math.max(1, freq)) / 4}
        onChange={(v) => setProps(c.id, { freq: Number((10 ** (v * 4)).toPrecision(3)) })} />
      <Label x={60} y={-10} size={10}>freq</Label>
      <Knob x={60} y={14} r={15} label="Amplitude" value={vpp / 20}
        onChange={(v) => setProps(c.id, { vpp: Math.round(v * 200) / 10 })} />
      <Label x={90} y={15} size={10}>amp</Label>
      <Button x={-100} y={28} w={42} label={on ? 'ON' : 'OFF'} active={on} color="#7ddc6b"
        onPress={() => setProps(c.id, { on: !on })} />
      {reading?.warning && (
        <>
          <Led x={86} y={38} on />
          <Label x={78} y={39} anchor="end" size={10} fill="#b3261e">overload</Label>
        </>
      )}
    </g>
  )
}
