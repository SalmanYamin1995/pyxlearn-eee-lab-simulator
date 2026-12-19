import { useLab } from '../../state/store'
import { Encoder, Knob, Label, Led, Press } from './parts'
import type { EquipmentProps } from './types'

const SEGMENTS: Record<string, string> = {
  '0': 'abcdef', '1': 'bc', '2': 'abged', '3': 'abgcd', '4': 'fgbc',
  '5': 'afgcd', '6': 'afgedc', '7': 'abc', '8': 'abcdefg', '9': 'abfgcd',
}
/** The seven bars of one digit, in a cell 12 wide and 22 high. */
const BARS = {
  a: 'M1.5 1 H10.5', b: 'M11 2 V10', c: 'M11 12 V20', d: 'M1.5 21 H10.5',
  e: 'M1 12 V20', f: 'M1 2 V10', g: 'M1.5 11 H10.5',
}

/** Red LED digits. Blank digits (supply off) still show their unlit bars. */
function Digits({ x, y, text, label }: { x: number; y: number; text: string; label: string }) {
  let at = 0
  return (
    <g transform={`translate(${x} ${y}) skewX(-6)`} role="img" aria-label={label} strokeWidth={2.6} strokeLinecap="round">
      {[...text].map((ch, i) => {
        const left = at
        if (ch === '.') {
          at += 7
          return <circle key={i} cx={left + 1} cy={21} r={2} fill={/[0-9]/.test(text) ? '#ff2f24' : '#2a0d0c'} />
        }
        at += 18
        return Object.entries(BARS).map(([bar, d]) => (
          <path key={`${i}${bar}`} d={d} transform={`translate(${left} 0)`} fill="none"
            stroke={SEGMENTS[ch]?.includes(bar) ? '#ff2f24' : '#2a0d0c'} />
        ))
      })}
    </g>
  )
}

export function DcSupply({ c, reading }: EquipmentProps) {
  const setProps = useLab((s) => s.setProps)
  const { on, voltage, limit } = c.props as { on: boolean; voltage: number; limit: number }
  const volts = Math.abs(reading?.value ?? 0)
  const amps = Math.abs(reading?.current ?? 0)
  const voltText = on ? volts.toFixed(2).padStart(5, '0') : '  .  '
  const ampText = on ? amps.toFixed(amps < 9.9995 ? 3 : 2) : ' .   '
  const setVoltage = (v: number) => setProps(c.id, { voltage: Math.min(30, Math.max(0, Math.round(v * 100) / 100)) })
  const setLimit = (a: number) => setProps(c.id, { limit: Math.min(20, Math.max(0.001, Math.round(a * 1000) / 1000)) })
  return (
    <g>
      <rect x={-144} y={-145} width={288} height={28} rx={2} fill="#dcdcd8" />
      <Label x={0} y={-131} size={13} fill="#4a4d50" weight={600}>REGULATED DC POWER SUPPLY</Label>

      <rect x={-138} y={-110} width={276} height={66} rx={4} fill="#0b0a0a" />
      <Digits x={-112} y={-101} text={ampText} label={on ? `${ampText} A` : 'Current display off'} />
      <Label x={-70} y={-55} size={11} fill="#e8b9a8" weight={700}>A</Label>
      <Digits x={39} y={-101} text={voltText} label={on ? `${voltText} V` : 'Voltage display off'} />
      <Label x={78} y={-55} size={11} fill="#e8b9a8" weight={700}>V</Label>

      <rect x={-142} y={-36} width={284} height={94} rx={5} fill="#e4e4e1" stroke="#c4c4bf" />
      {([['CURRENT', -76], ['VOLTAGE', 76]] as const).map(([name, x]) => (
        <g key={name}>
          <rect x={x - 28} y={-32} width={56} height={14} fill="none" stroke="#4a4d50" />
          <Label x={x} y={-24.5} size={9} weight={600}>{name}</Label>
        </g>
      ))}

      {/* Fine knobs turn without end stops; each click is the last digit of the setting. */}
      <Encoder x={-108} y={10} r={18} ring="#c9c9c5" label="Current fine"
        onTurn={(n) => setLimit(limit + n * 0.001)} />
      <Knob x={-44} y={10} r={20} face="white" label="Current coarse" value={Math.min(1, Math.max(0, limit / 20))}
        onChange={(v) => setLimit(Math.round(v * 200) / 10)} />
      <Encoder x={44} y={10} r={18} ring="#c9c9c5" label="Voltage fine"
        onTurn={(n) => setVoltage(voltage + n * 0.01)} />
      <Knob x={108} y={10} r={20} face="white" label="Voltage coarse" value={Math.min(1, Math.max(0, voltage / 30))}
        onChange={(v) => setVoltage(Math.round(v * 300) / 10)} />
      <Label x={-108} y={45} size={10}>FINE</Label>
      <Label x={-44} y={45} size={10}>COARSE</Label>
      <Label x={44} y={45} size={10}>FINE</Label>
      <Label x={108} y={45} size={10}>COARSE</Label>
      {/* The settings: the big digits show only what the output is actually doing. */}
      <Label x={-76} y={55} size={8} fill="#6b7075">SET {limit.toFixed(3)} A</Label>
      <Label x={76} y={55} size={8} fill="#6b7075">SET {voltage.toFixed(2)} V</Label>
      <Led x={-76} y={30} on={!!reading?.cc} />
      <Label x={-76} y={45} size={10}>C.C.</Label>
      <Led x={76} y={30} on={!!on && !reading?.cc} color="#4ade5a" />
      <Label x={76} y={45} size={10}>C.V.</Label>

      <Press label="Power" onPress={() => setProps(c.id, { on: !on })}>
        <rect x={-138} y={74} width={66} height={32} rx={14} fill="#8f1d16" />
        <rect x={-138} y={on ? 74 : 71} width={66} height={29} rx={14} fill="#d9342b" stroke="#8f1d16" />
        <Label x={-105} y={on ? 89 : 86} size={11} fill="#5c0f0b" weight={700}>POWER</Label>
      </Press>
      <Label x={-66} y={82} size={8} anchor="start" weight={on ? 700 : 400}>▂ ON</Label>
      <Label x={-66} y={98} size={8} anchor="start" weight={on ? 400 : 700}>▆ OFF</Label>

      {[-10, 50, 110].map((x) => <circle key={x} cx={x} cy={108} r={18} fill="#f6f6f4" stroke="#bcbcb7" />)}
    </g>
  )
}
