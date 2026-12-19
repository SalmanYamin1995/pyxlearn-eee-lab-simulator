import { useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from 'react'
import { turnTracker } from './knobDrag'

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
    <g className="cursor-pointer" role="button" tabIndex={0} aria-label={label}
      onPointerDown={control(onPress)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          e.stopPropagation()
          onPress()
        }
      }}>
      <rect x={x} y={y} width={w} height={h} rx={3} fill={active ? color : '#f4f5f2'} stroke={INK} />
      <Label x={x + w / 2} y={y + h / 2 + 1} size={10}>{label}</Label>
    </g>
  )
}

/** Starts following a drag round the knob that was pressed. */
function grabKnob(e: ReactPointerEvent) {
  e.currentTarget.setPointerCapture(e.pointerId)
  // The knob is round, so the middle of its box is its axis at any zoom or instrument rotation.
  const box = e.currentTarget.getBoundingClientRect()
  return turnTracker(box.left + box.width / 2, box.top + box.height / 2, e.clientX, e.clientY)
}

/** Rotary knob: drag round it, clockwise to increase. `value` is 0..1. */
export function Knob({ x, y, r = 18, value, onChange, label, face = 'black' }: {
  x: number; y: number; r?: number; value: number; onChange: (v: number) => void; label: string
  face?: 'black' | 'white'
}) {
  const white = face === 'white'
  // The unrounded value is kept here, so small steps add up even when the owner rounds what it is given.
  const drag = useRef<{ turn: ReturnType<typeof turnTracker>; v: number } | null>(null)
  const angle = -135 + 270 * value
  const clamp = (v: number) => Math.min(1, Math.max(0, v))
  return (
    <g
      transform={`translate(${x} ${y})`}
      className="cursor-grab active:cursor-grabbing"
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-valuenow={Math.round(value * 100)}
      onPointerDown={control((e) => {
        drag.current = { turn: grabKnob(e), v: value }
      })}
      onPointerMove={(e) => {
        const d = drag.current
        if (!d) return
        const turned = d.turn(e.clientX, e.clientY)
        if (!turned) return
        // The pointer mark sweeps 270 degrees from end stop to end stop.
        d.v = clamp(d.v + turned / 270)
        onChange(d.v)
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
      onKeyDown={(e) => {
        const d = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 0.02 : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -0.02 : 0
        if (d) {
          e.preventDefault()
          onChange(clamp(value + d))
        }
      }}
    >
      <circle r={r} fill={white ? '#eef0f1' : '#2b3135'} stroke={white ? '#8c9196' : INK} strokeWidth={2} />
      <line x1={0} y1={-r * 0.3} x2={0} y2={-r + 3} stroke={white ? '#6b7075' : '#fff'} strokeWidth={3} strokeLinecap="round"
        transform={`rotate(${angle})`} />
    </g>
  )
}

export function Led({ x, y, on, color = '#ff5a36' }: { x: number; y: number; on: boolean; color?: string }) {
  return <circle cx={x} cy={y} r={5} fill={on ? color : '#4a4f4c'} stroke={INK} />
}

/** A pressable area: pointer and keyboard, without starting a drag of the instrument. */
export function Press({ label, onPress, disabled, children }: {
  label: string; onPress?: () => void; disabled?: boolean; children: ReactNode
}) {
  if (disabled || !onPress) {
    return (
      <g opacity={0.45} aria-label={`${label} (not available)`}>
        <title>{`${label}: not available in this lab`}</title>
        {children}
      </g>
    )
  }
  return (
    <g className="cursor-pointer" role="button" tabIndex={0} aria-label={label}
      onPointerDown={control(onPress)}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault()
          e.stopPropagation()
          onPress()
        }
      }}>
      {children}
    </g>
  )
}

/** A moulded key. `size` is the text size in the drawing's own units. */
export function Key({ x, y, w, h, label, text = label, onPress, fill = '#fbfbfa', size = 10, disabled, rx = 4 }: {
  x: number; y: number; w: number; h: number; label: string; text?: ReactNode; onPress?: () => void
  fill?: string; size?: number; disabled?: boolean; rx?: number
}) {
  return (
    <Press label={label} onPress={onPress} disabled={disabled}>
      <rect x={x} y={y + h * 0.08} width={w} height={h} rx={rx} fill="#9a9fa4" />
      <rect x={x} y={y} width={w} height={h} rx={rx} fill={fill} stroke="#8c9196" />
      <Label x={x + w / 2} y={y + h / 2 + 0.5} size={size} weight={600}>{text}</Label>
    </Press>
  )
}

/**
 * Endless rotary encoder: every 15 degrees of circular drag, or each arrow key, is one click.
 * Double-click or Enter pushes it, where the real knob has a push action.
 */
export function Encoder({ x, y, r, ring, label, onTurn, onPush }: {
  x: number; y: number; r: number; ring: string; label: string; onTurn: (clicks: number) => void; onPush?: () => void
}) {
  const drag = useRef<{ turn: ReturnType<typeof turnTracker>; degrees: number } | null>(null)
  const [turned, setTurned] = useState(0)
  const turn = (clicks: number) => {
    setTurned((t) => t + clicks)
    onTurn(clicks)
  }
  return (
    <g transform={`translate(${x} ${y})`} className="cursor-grab active:cursor-grabbing" role="slider" tabIndex={0} aria-label={label}
      aria-valuenow={turned}
      onPointerDown={control((e) => {
        drag.current = { turn: grabKnob(e), degrees: 0 }
      })}
      onPointerMove={(e) => {
        const d = drag.current
        if (!d) return
        d.degrees += d.turn(e.clientX, e.clientY)
        const clicks = Math.trunc(d.degrees / 15)
        if (clicks) {
          d.degrees -= clicks * 15
          turn(clicks)
        }
      }}
      onPointerUp={() => (drag.current = null)}
      onPointerCancel={() => (drag.current = null)}
      onDoubleClick={(e) => {
        e.stopPropagation()
        onPush?.()
      }}
      onKeyDown={(e) => {
        const d = e.key === 'ArrowUp' || e.key === 'ArrowRight' ? 1 : e.key === 'ArrowDown' || e.key === 'ArrowLeft' ? -1 : 0
        if (d) {
          e.preventDefault()
          turn(d)
        } else if (e.key === 'Enter' && onPush) {
          e.preventDefault()
          e.stopPropagation()
          onPush()
        }
      }}>
      <title>{onPush ? `${label} (double-click to push)` : label}</title>
      <circle r={r * 1.14} fill={ring} />
      <circle r={r} fill="#dfe2e4" stroke="#8c9196" />
      <circle r={r * 0.76} fill="#eef0f1" stroke="#c3c7ca" />
      <circle cy={-r * 0.55} r={r * 0.14} fill="#c3c7ca" transform={`rotate(${turned * 15})`} />
    </g>
  )
}
