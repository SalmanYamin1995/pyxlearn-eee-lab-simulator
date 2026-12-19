import { formatSI, meterScale } from '../../engine/units'
import { useLab } from '../../state/store'
import { Screws } from './materials'
import { Button, Display, INK, Label, Led, control } from './parts'
import type { EquipmentProps } from './types'

const PIVOT = 14
const SWEEP = 48

const polar = (deg: number, r: number): [number, number] => {
  const a = (deg * Math.PI) / 180
  return [Math.sin(a) * r, PIVOT - Math.cos(a) * r]
}

/** Moving-coil style bench meter. The range follows the reading, as if the right shunt were picked. */
export function PanelMeter({ c, reading }: EquipmentProps) {
  const setProps = useLab((s) => s.setProps)
  const amps = c.type === 'ammeter'
  const ac = !!c.props.ac
  const value = reading?.value ?? 0
  const full = meterScale(value, amps ? 0.001 : 1)
  const milli = full < 1
  const top = milli ? Math.round(full * 1000) : full
  const unit = `${milli ? 'm' : ''}${amps ? 'A' : 'V'}`
  // 1 and 10 ranges divide in fifths, 3 and 30 ranges in thirds.
  const majors = String(top).startsWith('3') ? 3 : 5
  const needle = -SWEEP + 2 * SWEEP * Math.min(1.04, Math.max(-0.07, value / full))

  return (
    <g>
      <Screws w={180} h={180} />
      <Label x={-78} y={-77} anchor="start" size={12} fill="#f1ece4">{amps ? 'Ammeter' : 'Voltmeter'}</Label>
      <Button x={38} y={-86} w={42} h={16} label={ac ? 'AC ~' : 'DC ⎓'} active onPress={() => setProps(c.id, { ac: !ac })} />
      <rect x={-78} y={-66} width={156} height={92} rx={6} fill="#f7f3e8" stroke="#000" />
      {Array.from({ length: majors * 5 + 1 }, (_, i) => {
        const deg = -SWEEP + (2 * SWEEP * i) / (majors * 5)
        const major = i % 5 === 0
        const [x1, y1] = polar(deg, 62)
        const [x2, y2] = polar(deg, major ? 53 : 57)
        const [tx, ty] = polar(deg, 71)
        return (
          <g key={i}>
            <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={INK} strokeWidth={major ? 1.5 : 0.8} />
            {major && <Label x={tx} y={ty} size={8}>{Number(((top * i) / (majors * 5)).toPrecision(2))}</Label>}
          </g>
        )
      })}
      <Label x={0} y={-16} size={14} weight={700}>{unit}</Label>
      <g transform={`translate(0 ${PIVOT})`}>
        <line x1={0} y1={0} x2={0} y2={-58} stroke="#c1121f" strokeWidth={1.8}
          style={{ transform: `rotate(${needle}deg)`, transition: 'transform 180ms ease-out' }} />
        <circle r={7} fill={INK} />
      </g>
      <Label x={-70} y={17} anchor="start" size={8}>{amps ? '0.01 Ω' : '10 MΩ'}</Label>
      <text className="readout" x={72} y={18} fontSize={11} textAnchor="end" fill={INK}>
        {formatSI(value, amps ? 'A' : 'V')}
      </text>
      <Label x={0} y={33} size={9} fill={reading?.warning ? '#ff8a80' : '#c9c2b6'}>
        {reading?.warning ?? (value < 0 ? 'Reversed: swap the leads' : amps ? 'Connect in series' : 'Connect in parallel')}
      </Label>
    </g>
  )
}

const MODES = [
  ['off', 'OFF', -90, 'Off'], ['dcv', 'V⎓', -55, 'DC volts'], ['acv', 'V~', -20, 'AC volts'], ['ohm', 'Ω', 15, 'Resistance'],
  ['cont', '•)))', 50, 'Continuity'], ['aca', 'A~', 85, 'AC amps'], ['dca', 'A⎓', 120, 'DC amps'],
] as const

export function Multimeter({ c, reading }: EquipmentProps) {
  const setProps = useLab((s) => s.setProps)
  const repair = useLab((s) => s.repair)
  const mode = c.props.mode as string
  const unit = mode === 'dca' || mode === 'aca' ? 'A' : mode === 'ohm' || mode === 'cont' ? 'Ω' : 'V'
  const angle = (MODES.find((m) => m[0] === mode) ?? MODES[0])[2]
  const text = mode === 'off' ? '' : formatSI(reading?.value ?? 0, unit)
  const jack = mode === 'dca' || mode === 'aca' ? 'Use 10A and COM' : mode === 'off' ? 'Turn the dial' : 'Use VΩ and COM'
  return (
    <g>
      <rect x={-82} y={-114} width={164} height={228} rx={12} fill="#2d3236" />
      <Label x={0} y={-105} size={11} fill="#e8ecee">Digital multimeter</Label>
      <Display x={-76} y={-96} w={152} h={46} size={24} text={text} />
      {reading?.beep && <Led x={-64} y={-84} on color="#7ddc6b" />}
      <Label x={0} y={-40} size={10} fill={reading?.warning ? '#ff8a80' : '#e8ecee'} weight={700}>{reading?.warning ?? jack}</Label>
      <g transform="translate(0 30)">
        <circle r={32} fill="#15181a" stroke="#000" strokeWidth={2} />
        <rect x={-4} y={-30} width={8} height={32} rx={3} fill="#ffb224" transform={`rotate(${angle})`} />
        {MODES.map(([id, name, a, title]) => {
          const rad = (a * Math.PI) / 180
          const x = Math.sin(rad) * 52
          const y = -Math.cos(rad) * 50
          return (
            <g key={id} className="cursor-pointer" role="button" tabIndex={0} aria-label={title}
              onPointerDown={control(() => setProps(c.id, { mode: id }))}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  setProps(c.id, { mode: id })
                }
              }}>
              <title>{title}</title>
              <circle cx={x} cy={y} r={12} fill={mode === id ? '#ffb224' : 'transparent'} />
              <Label x={x} y={y + 1} size={11} weight={700} fill={mode === id ? INK : '#e8ecee'}>{name}</Label>
            </g>
          )
        })}
      </g>
      {reading?.warning === 'Fuse blown' && <Button x={-40} y={66} w={80} label="Replace fuse" onPress={() => repair(c.id)} />}
      <rect x={-82} y={86} width={164} height={28} rx={8} fill="#1b1e20" />
    </g>
  )
}
