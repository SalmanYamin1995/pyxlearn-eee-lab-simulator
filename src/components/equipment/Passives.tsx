import { colorBands, formatSI } from '../../engine/units'
import { useLab } from '../../state/store'
import { Button, Knob, Label } from './parts'
import type { EquipmentProps } from './types'

const BAND: Record<string, string> = {
  black: '#111', brown: '#7a4a1e', red: '#d7262b', orange: '#f07f13', yellow: '#f4d21f', green: '#2f9e44',
  blue: '#2563c9', violet: '#8a3fc0', grey: '#8b9296', white: '#f8f9fa', gold: '#b8962e', silver: '#c0c6ca',
}

export function Resistor({ c, reading }: EquipmentProps) {
  const repair = useLab((s) => s.repair)
  const ohms = c.props.resistance as number
  const heat = reading?.heat ?? 0
  const burnt = !!reading?.burnt
  const hot = Math.min(1, Math.max(0, heat - 1))
  return (
    <g>
      <line x1={-60} x2={60} stroke="#aab2b6" strokeWidth={4} />
      {hot > 0 && !burnt && <rect x={-38} y={-19} width={76} height={38} rx={14} fill="#ff4d1f" opacity={0.25 + 0.5 * hot} />}
      <rect x={-34} y={-13} width={68} height={26} rx={9} fill={burnt ? '#3b302a' : '#e4cfa0'} stroke="#15191b" />
      {colorBands(ohms).map((b, i) => (
        <rect key={i} x={[-24, -13, -2, 18][i]} y={-12.5} width={6} height={25} fill={BAND[b]} opacity={burnt ? 0.35 : 1} />
      ))}
      <Label x={0} y={23} fill="#e8ecee">{formatSI(ohms, 'Ω')} {c.props.rating} W</Label>
      {burnt && <Button x={-34} y={-30} w={68} h={15} label="Replace" onPress={() => repair(c.id)} />}
      {!burnt && heat > 1 && <Label x={0} y={-22} fill="#ff8a65" weight={700}>over rating</Label>}
    </g>
  )
}

export function Pot({ c }: EquipmentProps) {
  const setProps = useLab((s) => s.setProps)
  const { resistance, alpha } = c.props as { resistance: number; alpha: number }
  return (
    <g>
      <Label x={0} y={-66}>Potentiometer {formatSI(resistance, 'Ω')}</Label>
      <Knob x={0} y={-22} r={32} label="Wiper position" value={alpha}
        onChange={(v) => setProps(c.id, { alpha: Math.round(v * 1000) / 1000 })} />
      <Label x={0} y={22} size={12}>{(alpha * 100).toFixed(0)} %</Label>
      <Label x={0} y={37} size={10}>A–W {formatSI(alpha * resistance, 'Ω')}</Label>
    </g>
  )
}

export function LampBoard({ c, reading }: EquipmentProps) {
  const repair = useLab((s) => s.repair)
  return (
    <g>
      <Label x={-168} y={-66} anchor="start" size={12}>Lamp board</Label>
      {[0, 1, 2, 3].map((k) => {
        const lamp = reading?.lamps?.[k]
        const rated = c.props[`w${k}`] as number
        const glow = lamp && !lamp.blown ? Math.min(1, Math.sqrt(Math.max(0, lamp.power / rated))) : 0
        const x = -120 + 80 * k
        return (
          <g key={k} transform={`translate(${x} 0)`}>
            <circle cy={-20} r={24 + 12 * glow} fill="#ffcf4d" opacity={glow * 0.45} />
            <circle cy={-20} r={24} fill={lamp?.blown ? '#6f7579' : '#f7f7f2'} stroke="#15191b" strokeWidth={2} />
            <circle cy={-20} r={24} fill="#ffc21a" opacity={glow} />
            <path d={lamp?.blown ? 'M-9 -6 L-7 -22 L-3 -20 M3 -27 L8 -22 L9 -6' : 'M-9 -6 L-7 -24 l4 5 3 -7 3 7 4 -5 2 18'}
              fill="none" stroke="#15191b" strokeWidth={1.5} />
            <Label x={0} y={16} size={10}>{c.props[`v${k}`]} V {rated} W</Label>
            {lamp?.blown ? (
              <Button x={-34} y={24} w={68} h={16} label="Replace bulb" onPress={() => repair(c.id, k)} />
            ) : (
              <Label x={0} y={31} size={10}>{formatSI(lamp?.power ?? 0, 'W')}</Label>
            )}
            <Label x={0} y={61} size={10}>L{k + 1}</Label>
          </g>
        )
      })}
    </g>
  )
}
