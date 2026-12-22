import { formatSI } from '../../engine/units'
import { useLab } from '../../state/store'
import { Button, INK, Label } from './parts'
import type { EquipmentProps } from './types'

/** What a diode says about itself when it is too hot or gone. */
function Condition({ c, reading, y }: EquipmentProps & { y: number }) {
  const repair = useLab((s) => s.repair)
  if (reading?.burnt) return <Button x={-34} y={y - 8} w={68} h={15} label="Replace" onPress={() => repair(c.id)} />
  if (reading?.warning) return <Label x={0} y={y} fill="#ff8a65" weight={700}>over rating</Label>
  return null
}

/** Axial package, for the rectifier and signal diodes (black) and the Zener (orange glass). The band is the cathode. */
export function Diode({ c, reading }: EquipmentProps) {
  const zener = c.type === 'zener'
  const burnt = !!reading?.burnt
  return (
    <g>
      <line x1={-60} x2={60} stroke="#aab2b6" strokeWidth={4} />
      <rect x={-30} y={-12} width={60} height={24} rx={4} fill={burnt ? '#3b302a' : zener ? '#c9682e' : '#22272a'} stroke={zener ? INK : '#69747a'} />
      <rect x={15} y={-12} width={8} height={24} fill={zener ? '#15191b' : '#d5dadd'} opacity={burnt ? 0.4 : 1} />
      {/* the symbol, pointing the way current flows */}
      <path d="M-18 0H-12 M-12 -6V6L0 0Z M0 -6V6 M0 0H8" fill="none" stroke="#fff" strokeWidth={1.6} opacity={burnt ? 0.3 : 0.85} />
      <Label x={0} y={23} fill="#e8ecee">{zener ? `Zener ${formatSI(c.props.vz as number, 'V')}` : (c.props.model as string)}</Label>
      <Condition c={c} reading={reading} y={-22} />
    </g>
  )
}

const LENS: Record<string, string> = { red: '#ff3b30', yellow: '#ffd21f', green: '#30d158', blue: '#3b82ff', white: '#f4f8ff' }

export function Led({ c, reading }: EquipmentProps) {
  const color = LENS[c.props.color as string] ?? LENS.red
  const burnt = !!reading?.burnt
  // Eyes judge brightness roughly by its square root, so a few mA is already plainly lit.
  const glow = Math.min(1, Math.sqrt(Math.max(0, reading?.glow ?? 0)))
  return (
    <g>
      <line x1={-60} x2={60} stroke="#aab2b6" strokeWidth={4} />
      {glow > 0.02 && [34, 27].map((r) => <circle key={r} r={r} fill={color} opacity={0.22 * glow} pointerEvents="none" />)}
      {/* The rim is flattened on the cathode side, as on the real part. */}
      <path d="M15 -14V14A20.5 20.5 0 1 1 15 -14Z" fill={burnt ? '#3b302a' : '#2a3035'} stroke="#8d989e" />
      <circle cx={-1} r={14} fill={burnt ? '#241d19' : color} opacity={burnt ? 1 : 0.3 + 0.7 * glow} />
      <ellipse cx={-6} cy={-6} rx={4} ry={2.5} fill="#fff" opacity={burnt ? 0.1 : 0.4 + 0.5 * glow} />
      <Label x={0} y={32} fill="#e8ecee">{`LED ${c.props.color}`}</Label>
      <Label x={32} y={12} fill="#9aa8b0">−</Label>
      <Condition c={c} reading={reading} y={-31} />
    </g>
  )
}
