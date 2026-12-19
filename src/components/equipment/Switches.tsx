import { useLab } from '../../state/store'
import { BAKELITE, BRASS, BRASS_DARK, COPPER } from './materials'
import { INK, Label, control } from './parts'
import type { EquipmentProps } from './types'

/** Flat brass strip from a binding post to a contact. */
const strip = (x1: number, y: number, x2: number) => (
  <rect x={Math.min(x1, x2)} y={y - 3} width={Math.abs(x2 - x1)} height={6} fill={BRASS} stroke={BRASS_DARK} />
)

/** Clip block: the hinge at one end of a blade, the spring jaw at the other. */
const clip = (x: number, y: number) => <rect x={x - 6} y={y - 7} width={12} height={14} rx={2} fill={BRASS} stroke={BRASS_DARK} strokeWidth={1.5} />

const HINGE = -24
const JAW = 20

/** Copper knife blade with a bakelite grip, pivoting on the hinge. */
function Blade({ y, dx, dy }: { y: number; dx: number; dy: number }) {
  const angle = (Math.atan2(dy, dx) * 180) / Math.PI
  const length = Math.hypot(dx, dy)
  return (
    <g transform={`translate(${HINGE} ${y}) rotate(${angle})`}>
      <rect x={-3} y={-3.5} width={length + 6} height={7} rx={2} fill={COPPER} stroke="#6e3614" />
      <rect x={length + 3} y={-6} width={15} height={12} rx={5} fill={BAKELITE} />
      <circle r={3} fill="#efe3b4" stroke={INK} />
    </g>
  )
}

export function Switch({ c }: EquipmentProps) {
  const setProps = useLab((s) => s.setProps)
  const closed = !!c.props.closed
  const first = c.props.pos === 'p'
  const double = c.type === 'dpst' || c.type === 'dpdt'
  const throwing = c.type === 'spdt' || c.type === 'dpdt'
  const rows = c.type === 'dpst' ? [-20, 20] : c.type === 'dpdt' ? [-40, 40] : [0]
  const toggle = () => setProps(c.id, throwing ? { pos: first ? 'q' : 'p' } : { closed: !closed })
  const state = throwing ? (first ? (c.type === 'spdt' ? '→ 1' : '→ a') : c.type === 'spdt' ? '→ 2' : '→ b') : closed ? 'ON' : 'OFF'
  // Where the blade points, relative to its hinge.
  const dx = throwing || closed ? JAW - HINGE : 40
  const dy = throwing ? (first ? -20 : 20) : closed ? 0 : -18
  const tip = { x: HINGE + dx * 1.2, y: dy * 1.2 }

  return (
    <g className="cursor-pointer" role="button" tabIndex={0} aria-label="Toggle knife switch"
      onPointerDown={control(toggle)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          toggle()
        }
      }}>
      <title>Click to throw the switch</title>
      <rect x={-44} y={rows[0] - 28} width={88} height={rows[rows.length - 1] - rows[0] + 48} fill="transparent" />
      {rows.map((y) => (
        <g key={y}>
          {strip(-60, y, HINGE)}
          {(throwing ? [y - 20, y + 20] : [y]).map((t) => (
            <g key={t}>
              {strip(JAW, t, 60)}
              {clip(JAW, t)}
            </g>
          ))}
          {clip(HINGE, y)}
        </g>
      ))}
      {/* insulating crossbar that gangs the two blades */}
      {double && (
        <line x1={tip.x} y1={rows[0] + tip.y} x2={tip.x} y2={rows[1] + tip.y} stroke={BAKELITE} strokeWidth={5} />
      )}
      {rows.map((y) => <Blade key={y} y={y} dx={dx} dy={dy} />)}
      <Label x={0} y={c.type === 'dpdt' ? 71 : c.type === 'spst' ? 27 : 40} size={10} weight={700}>
        {c.type.toUpperCase()} {state}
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
  const y = closed ? 20 : nc ? 31 : 9
  return (
    <g>
      {strip(-60, 20, -18)}
      {strip(18, 20, 60)}
      <line x1={-20} y1={y} x2={20} y2={y} stroke={COPPER} strokeWidth={6} strokeLinecap="round" />
      {clip(-18, 20)}
      {clip(18, 20)}
      <g
        className="cursor-pointer"
        role="button"
        tabIndex={0}
        aria-label={`Push button ${nc ? 'normally closed' : 'normally open'}. Shift-click to latch.`}
        onPointerDown={control((e) => {
          if (e.shiftKey) return setProps(c.id, { latched: !latched, pressed: false })
          e.currentTarget.setPointerCapture(e.pointerId)
          setProps(c.id, { pressed: true, latched: false })
        })}
        onPointerUp={release}
        onPointerCancel={release}
        onLostPointerCapture={release}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault()
            if (e.shiftKey) setProps(c.id, { latched: !latched, pressed: false })
            else if (!e.repeat) setProps(c.id, { pressed: true, latched: false })
          }
        }}
        onKeyUp={(e) => {
          if (e.key === 'Enter' || e.key === ' ') release()
        }}
      >
        <title>Hold to press. Shift-click to latch.</title>
        <circle cy={-16} r={22} fill="#8b9296" stroke={INK} />
        <circle cy={actuated ? -15 : -18} r={16} fill={nc ? '#d7262b' : '#2f9e44'} stroke={INK} strokeWidth={2} />
        <circle cx={-4} cy={actuated ? -19 : -22} r={5} fill="#ffffff55" />
      </g>
      <Label x={0} y={40} size={10}>{nc ? 'NC' : 'NO'}{latched ? ' latched' : ''}</Label>
    </g>
  )
}
