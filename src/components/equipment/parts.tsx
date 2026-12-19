import { useRef, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'

export const INK = '#15191b'

/** Pointer handler for a control that sits on a draggable component. */
export const control = (fn: (e: ReactPointerEvent) => void) => (e: ReactPointerEvent) => {
  if (e.button !== 0) return
  e.stopPropagation()
  fn(e)
}

export function Label({ x, y, children, size = 11, anchor = 'middle', fill = INK, weight = 500 }: {
  x: number; y: number; children: ReactNode; size?: number
  anchor?: 'start' | 'middle' | 'end'; fill?: string; weight?: number
}) {
  return (
    <text x={x} y={y} fontSize={size} textAnchor={anchor} fill={fill} fontWeight={weight} dominantBaseline="middle">
      {children}
    </text>
  )
}

export function Display({ x, y, w, h, text, color = '#8dfc8d', size = 18 }: {
  x: number; y: number; w: number; h: number; text: string; color?: string; size?: number
}) {
  return (
    <g>
      <rect x={x} y={y} width={w} height={h} rx={3} fill="#08100b" stroke="#000" />
      <text className="readout" x={x + w - 7} y={y + h / 2 + 1} fontSize={size} textAnchor="end"
        dominantBaseline="middle" fill={color}>
        {text}
      </text>
    </g>
  )
}

export function Button({ x, y, w, h = 18, label, active, onPress, color = '#ffb224' }: {
  x: number; y: number; w: number; h?: number; label: string; active?: boolean; onPress: () => void; color?: string
}) {
  return (
    <g className="cursor-pointer" role="button" onPointerDown={control(onPress)}>
      <rect x={x} y={y} width={w} height={h} rx={3} fill={active ? color : '#f4f5f2'} stroke={INK} />
      <Label x={x + w / 2} y={y + h / 2 + 1} size={10}>{label}</Label>
    </g>
  )
}

/** Rotary knob: drag up or right to increase. `value` is 0..1. */
export function Knob({ x, y, r = 18, value, onChange, label }: {
  x: number; y: number; r?: number; value: number; onChange: (v: number) => void; label: string
}) {
  const start = useRef<{ x: number; y: number; v: number } | null>(null)
  const angle = -135 + 270 * value
  const clamp = (v: number) => Math.min(1, Math.max(0, v))
  return (
    <g
      transform={`translate(${x} ${y})`}
      className="cursor-ns-resize"
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuenow={Math.round(value * 100)}
      onPointerDown={control((e) => {
        e.currentTarget.setPointerCapture(e.pointerId)
        start.current = { x: e.clientX, y: e.clientY, v: value }
      })}
      onPointerMove={(e) => {
        const s = start.current
        if (s) onChange(clamp(s.v + (s.y - e.clientY + e.clientX - s.x) / 160))
      }}
      onPointerUp={() => (start.current = null)}
      onPointerCancel={() => (start.current = null)}
      onKeyDown={(e) => {
        const d = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 0.02 : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -0.02 : 0
        if (d) {
          e.preventDefault()
          onChange(clamp(value + d))
        }
      }}
    >
      <circle r={r} fill="#2b3135" stroke={INK} strokeWidth={2} />
      <line x1={0} y1={-r * 0.3} x2={0} y2={-r + 3} stroke="#fff" strokeWidth={3} strokeLinecap="round"
        transform={`rotate(${angle})`} />
    </g>
  )
}

export function Led({ x, y, on, color = '#ff5a36' }: { x: number; y: number; on: boolean; color?: string }) {
  return <circle cx={x} cy={y} r={5} fill={on ? color : '#4a4f4c'} stroke={INK} />
}
