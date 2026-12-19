import { useLab } from '../../state/store'
import { INK, Label, control } from './parts'
import type { EquipmentProps } from './types'

const contact = (x: number, y: number) => <circle cx={x} cy={y} r={4} fill="#fff" stroke={INK} strokeWidth={2} />

/** Schematic lever pivoting at (x1, y1). */
function Blade({ x1, y1, x2, y2 }: { x1: number; y1: number; x2: number; y2: number }) {
  return <line x1={x1} y1={y1} x2={x2} y2={y2} stroke="#d9480f" strokeWidth={4.5} strokeLinecap="round" />
}

const lead = (x1: number, y1: number, x2: number, y2: number) => (
  <line x1={x1} y1={y1} x2={x2} y2={y2} stroke={INK} strokeWidth={2} />
)

export function Switch({ c }: EquipmentProps) {
  const setProps = useLab((s) => s.setProps)
  const closed = !!c.props.closed
  const first = c.props.pos === 'p'
  const double = c.type === 'dpst' || c.type === 'dpdt'
  const throwing = c.type === 'spdt' || c.type === 'dpdt'
  const rows = c.type === 'dpst' ? [-20, 20] : c.type === 'dpdt' ? [-40, 40] : [0]
  const toggle = () => setProps(c.id, throwing ? { pos: first ? 'q' : 'p' } : { closed: !closed })

  return (
    <g className="cursor-pointer" role="button" aria-label="Toggle switch" onPointerDown={control(toggle)}>
      <rect x={-32} y={rows[0] - 24} width={64} height={rows[rows.length - 1] - rows[0] + 36} fill="transparent" />
      {rows.map((y) => {
        const target = throwing ? (first ? y - 20 : y + 20) : closed ? y : y - 17
        return (
          <g key={y}>
            {lead(-60, y, -22, y)}
            {throwing ? (
              <>
                {lead(22, y - 20, 60, y - 20)}
                {lead(22, y + 20, 60, y + 20)}
                {contact(22, y - 20)}
                {contact(22, y + 20)}
              </>
            ) : (
              <>
                {lead(22, y, 60, y)}
                {contact(22, y)}
              </>
            )}
            <Blade x1={-22} y1={y} x2={22} y2={target} />
            {contact(-22, y)}
          </g>
        )
      })}
      {double && <line x1={0} x2={0} y1={rows[0] - 6} y2={rows[1] - 6} stroke={INK} strokeDasharray="3 3" />}
      <Label x={0} y={c.type === 'dpdt' ? 0 : c.type === 'spst' ? 24 : 38} size={10}>
        {c.type.toUpperCase()} {throwing ? (first ? (c.type === 'spdt' ? '→ 1' : '→ a') : c.type === 'spdt' ? '→ 2' : '→ b') : closed ? 'on' : 'off'}
      </Label>
    </g>
  )
}

export function PushButton({ c }: EquipmentProps) {
  const setProps = useLab((s) => s.setProps)
  const nc = c.type === 'pushNC'
  const latched = !!c.props.latched
  const actuated = !!c.props.pressed || latched
  const closed = nc !== actuated
  const release = () => c.props.pressed && setProps(c.id, { pressed: false })
  return (
    <g>
      {lead(-60, 20, -18, 20)}
      {lead(18, 20, 60, 20)}
      {contact(-18, 20)}
      {contact(18, 20)}
      <Blade x1={-20} y1={closed ? 20 : nc ? 32 : 8} x2={20} y2={closed ? 20 : nc ? 32 : 8} />
      <g
        className="cursor-pointer"
        role="button"
        aria-label={`Push button ${nc ? 'normally closed' : 'normally open'}. Shift-click to latch.`}
        onPointerDown={control((e) => {
          if (e.shiftKey) return setProps(c.id, { latched: !latched, pressed: false })
          e.currentTarget.setPointerCapture(e.pointerId)
          setProps(c.id, { pressed: true, latched: false })
        })}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
      >
        <circle cy={-16} r={18} fill={nc ? '#d7262b' : '#2f9e44'} stroke={INK} strokeWidth={2} />
        <circle cy={actuated ? -15 : -18} r={12} fill={actuated ? '#00000055' : '#ffffff40'} />
      </g>
      <Label x={0} y={40} size={10}>{nc ? 'NC' : 'NO'}{latched ? ' latched' : ''}</Label>
    </g>
  )
}
