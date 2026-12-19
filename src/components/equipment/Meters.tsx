import { formatSI } from '../../engine/units'
import { useLab } from '../../state/store'
import { Button, Display, INK, Label, Led, control } from './parts'
import type { EquipmentProps } from './types'

export function PanelMeter({ c, reading }: EquipmentProps) {
  const setProps = useLab((s) => s.setProps)
  const amps = c.type === 'ammeter'
  const ac = !!c.props.ac
  return (
    <g>
      <Label x={-68} y={-55} anchor="start" size={12}>{amps ? 'Ammeter' : 'Voltmeter'}</Label>
      <Button x={30} y={-64} w={38} h={16} label={ac ? 'AC' : 'DC'} active onPress={() => setProps(c.id, { ac: !ac })} />
      <Display x={-70} y={-42} w={140} h={40} size={22} text={formatSI(reading?.value ?? 0, amps ? 'A' : 'V')} />
      <Label x={0} y={11} size={10} fill={reading?.warning ? '#b3261e' : INK} weight={reading?.warning ? 700 : 500}>
        {reading?.warning ?? (amps ? 'wire in series, 0.01 Ω' : 'wire in parallel, 10 MΩ')}
      </Label>
    </g>
  )
}

const MODES = [
  ['off', 'OFF', -90], ['dcv', 'V⎓', -55], ['acv', 'V~', -20], ['ohm', 'Ω', 15],
  ['cont', '•)))', 50], ['aca', 'A~', 85], ['dca', 'A⎓', 120],
] as const

export function Multimeter({ c, reading }: EquipmentProps) {
  const setProps = useLab((s) => s.setProps)
  const repair = useLab((s) => s.repair)
  const mode = c.props.mode as string
  const unit = mode === 'dca' || mode === 'aca' ? 'A' : mode === 'ohm' || mode === 'cont' ? 'Ω' : 'V'
  const angle = MODES.find((m) => m[0] === mode)![2]
  const text = mode === 'off' ? '' : formatSI(reading?.value ?? 0, unit)
  const jack = mode === 'dca' || mode === 'aca' ? 'Use 10A and COM' : mode === 'off' ? 'Turn the dial' : 'Use VΩ and COM'
  return (
    <g>
      <Label x={0} y={-108} size={12}>Multimeter</Label>
      <Display x={-76} y={-96} w={152} h={46} size={24} text={text} />
      {reading?.beep && <Led x={-64} y={-84} on color="#7ddc6b" />}
      <Label x={0} y={-40} size={10} fill={reading?.warning ? '#b3261e' : INK} weight={700}>{reading?.warning ?? jack}</Label>
      <g transform="translate(0 30)">
        <circle r={32} fill="#2b3135" stroke={INK} strokeWidth={2} />
        <rect x={-4} y={-30} width={8} height={32} rx={3} fill="#ffb224" transform={`rotate(${angle})`} />
        {MODES.map(([id, name, a]) => {
          const rad = (a * Math.PI) / 180
          const x = Math.sin(rad) * 52
          const y = -Math.cos(rad) * 50
          return (
            <g key={id} className="cursor-pointer" role="button" aria-label={`Range ${id}`}
              onPointerDown={control(() => setProps(c.id, { mode: id }))}>
              <circle cx={x} cy={y} r={12} fill={mode === id ? '#ffb224' : 'transparent'} />
              <Label x={x} y={y + 1} size={11} weight={700}>{name}</Label>
            </g>
          )
        })}
      </g>
      {reading?.warning === 'Fuse blown' && <Button x={-40} y={70} w={80} label="Replace fuse" onPress={() => repair(c.id)} />}
    </g>
  )
}

export function ScopeBox({ c }: EquipmentProps) {
  const set = useLab((s) => s.set)
  const open = useLab((s) => s.scopeId === c.id)
  return (
    <g>
      <Label x={-88} y={-55} anchor="start" size={12}>Oscilloscope</Label>
      <rect x={-90} y={-45} width={120} height={66} rx={3} fill="#08100b" stroke="#000" />
      <path d="M-84 -12 q15 -30 30 0 t30 0 t30 0 t20 0" fill="none" stroke="#ffd23f" strokeWidth={2} />
      <Button x={40} y={-38} w={50} h={22} label={open ? 'Shown' : 'Show'} active={open}
        onPress={() => set({ scopeId: c.id })} />
    </g>
  )
}
