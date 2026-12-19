import { useRef } from 'react'
import { colorBands, formatSI, formatValue } from '../../engine/units'
import { useLab } from '../../state/store'
import { BAKELITE, BRASS, BRASS_DARK, PORCELAIN, WOOD_EDGE } from './materials'
import { Button, INK, Label, control } from './parts'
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
      <rect x={-34} y={-13} width={68} height={26} rx={9} fill={burnt ? '#3b302a' : '#e4cfa0'} stroke={INK} />
      {colorBands(ohms).map((b, i) => (
        <rect key={i} x={[-24, -13, -2, 18][i]} y={-12.5} width={6} height={25} fill={BAND[b]} opacity={burnt ? 0.35 : 1} />
      ))}
      <Label x={0} y={23} fill="#e8ecee">{formatSI(ohms, 'Ω')} {c.props.rating} W</Label>
      {burnt && <Button x={-34} y={-30} w={68} h={15} label="Replace" onPress={() => repair(c.id)} />}
      {!burnt && heat > 1 && <Label x={0} y={-22} fill="#ff8a65" weight={700}>over rating</Label>}
    </g>
  )
}

export function Capacitor({ c }: EquipmentProps) {
  return (
    <g>
      <line x1={-60} x2={60} stroke="#aab2b6" strokeWidth={4} />
      <rect x={-32} y={-18} width={64} height={36} rx={14} fill="#2b5c9e" stroke={INK} />
      <rect x={-26} y={-14} width={52} height={6} rx={3} fill="#fff" opacity={0.3} />
      <path d="M-5 -7 V9 M5 -7 V9" stroke="#e8ecee" strokeWidth={3} />
      <Label x={0} y={30} fill="#e8ecee">{formatValue(c.props.capacitance as number, 'F')}</Label>
    </g>
  )
}

export function Inductor({ c }: EquipmentProps) {
  return (
    <g>
      <line x1={-60} x2={60} stroke="#aab2b6" strokeWidth={4} />
      <rect x={-38} y={-9} width={76} height={18} fill="#4b5257" stroke={INK} />
      {Array.from({ length: 9 }, (_, i) => (
        <ellipse key={i} cx={-32 + i * 8} cy={0} rx={5} ry={17} fill="none" stroke="#c8742c" strokeWidth={3} />
      ))}
      <Label x={0} y={30} fill="#e8ecee">{formatValue(c.props.inductance as number, 'H')}</Label>
    </g>
  )
}

const TRAVEL = 140

/** Sliding rheostat: drag the carriage along the winding. */
export function Pot({ c }: EquipmentProps) {
  const setProps = useLab((s) => s.setProps)
  const { resistance, alpha } = c.props as { resistance: number; alpha: number }
  const drag = useRef<{ x: number; y: number; alpha: number } | null>(null)
  const put = (v: number) => setProps(c.id, { alpha: Math.round(Math.min(1, Math.max(0, v)) * 1000) / 1000 })
  const x = -TRAVEL / 2 + TRAVEL * alpha
  return (
    <g>
      <Label x={0} y={-68} size={12} weight={700}>Rheostat {formatSI(resistance, 'Ω')}</Label>
      {/* wiring: winding ends go to A and B, the slide bar to W */}
      <path d="M-74 2 V30 H-60 V60 M74 2 V30 H60 V60 M0 -40 V60" fill="none" stroke={BRASS_DARK} strokeWidth={3} />
      {/* ceramic tube with its close-wound resistance wire */}
      <rect x={-78} y={-22} width={156} height={28} fill="#7d858a" stroke={INK} />
      {Array.from({ length: 51 }, (_, i) => (
        <line key={i} x1={-75 + i * 3} y1={-22} x2={-75 + i * 3} y2={6} stroke="#4b5257" strokeWidth={1} />
      ))}
      <rect x={-77} y={-18} width={154} height={5} fill="#fff" opacity={0.35} />
      {/* cast end brackets and the slide bar between them */}
      {[-86, 74].map((end) => (
        <path key={end} d={`M${end} -48 h12 v54 l4 8 h-20 l4 -8 z`} fill="#2f3438" stroke="#000" />
      ))}
      <rect x={-74} y={-43} width={148} height={6} fill="#cfd4d7" stroke={INK} />
      <g transform={`translate(${x} 0)`} className="cursor-ew-resize" role="slider" tabIndex={0}
        aria-label="Rheostat slider" aria-valuenow={Math.round(alpha * 100)}
        onPointerDown={control((e) => {
          e.currentTarget.setPointerCapture(e.pointerId)
          drag.current = { x: e.clientX, y: e.clientY, alpha }
        })}
        onPointerMove={(e) => {
          const d = drag.current
          if (!d) return
          // Project the pointer movement onto the rail, allowing for zoom and rotation.
          const rad = (c.rot * Math.PI) / 180
          const moved = (e.clientX - d.x) * Math.cos(rad) + (e.clientY - d.y) * Math.sin(rad)
          put(d.alpha + moved / (TRAVEL * useLab.getState().view.k * (c.scale ?? 1)))
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onKeyDown={(e) => {
          const step = e.key === 'ArrowRight' ? 0.02 : e.key === 'ArrowLeft' ? -0.02 : 0
          if (step) {
            e.preventDefault()
            put(alpha + step)
          }
        }}>
        <title>Drag to change the resistance</title>
        <path d="M-5 -32 H5 L2 -21 H-2 Z" fill={BRASS} stroke={BRASS_DARK} />
        <rect x={-11} y={-49} width={22} height={18} rx={3} fill={BAKELITE} stroke="#000" />
        <rect x={-7} y={-58} width={14} height={10} rx={4} fill={BAKELITE} stroke="#000" />
        <path d="M-5 -40 H5" stroke="#8b8f92" strokeWidth={2} />
      </g>
      <rect x={-56} y={11} width={112} height={15} rx={3} fill="#ddd7c4" />
      <Label x={0} y={19} size={11}>A–W {formatSI(alpha * resistance, 'Ω')} ({(alpha * 100).toFixed(0)} %)</Label>
    </g>
  )
}

export function LampBoard({ c, reading }: EquipmentProps) {
  const repair = useLab((s) => s.repair)
  return (
    <g>
      {/* insulating panel set in a wooden frame */}
      <rect x={-172} y={-72} width={344} height={144} rx={4} fill={PORCELAIN} stroke={WOOD_EDGE} strokeWidth={2} />
      <Label x={-162} y={-61} anchor="start" size={11} weight={700}>Lamp board</Label>
      {[0, 1, 2, 3].map((k) => {
        const lamp = reading?.lamps?.[k]
        const rated = c.props[`w${k}`] as number
        const glow = lamp && !lamp.blown ? Math.min(1, Math.sqrt(Math.max(0, lamp.heat))) : 0
        const x = -120 + 80 * k
        const glass = 'M-7 -14 C-7 -21 -17 -24 -17 -36 A17 17 0 1 1 17 -36 C17 -24 7 -21 7 -14 Z'
        return (
          <g key={k} transform={`translate(${x} 0)`}>
            {/* brass links from the holder down to this lamp's two posts */}
            <path d="M-12 2 H-20 V60 M12 2 H20 V60" fill="none" stroke={BRASS} strokeWidth={3} />
            <circle cy={-36} r={20 + 14 * glow} fill="#ffcf33" opacity={glow * 0.4} />
            <rect x={-15} y={-4} width={30} height={12} rx={3} fill={BAKELITE} />
            <rect x={-8} y={-15} width={16} height={12} fill="#c4c9cc" stroke={INK} />
            <path d="M-8 -11 H8 M-8 -7 H8" stroke="#6b7276" />
            <path d={glass} fill={lamp?.blown ? '#9aa0a4' : '#fbfdfd'} stroke={INK} strokeWidth={1.3} />
            <path d={glass} fill="#ffc21a" opacity={glow} />
            <path d={lamp?.blown ? 'M-4 -15 L-5 -28 L-2 -33 M4 -38 L7 -32 M4 -15 L5 -27' : 'M-4 -15 L-6 -35 l3 4 3 -6 3 6 3 -4 -2 20'}
              fill="none" stroke={glow > 0.5 ? '#8a3b00' : '#5a6166'} strokeWidth={1.2} />
            {lamp?.blown ? (
              <Button x={-34} y={12} w={68} h={16} label="Replace bulb" onPress={() => repair(c.id, k)} />
            ) : (
              <>
                <rect x={-30} y={12} width={60} height={16} rx={3} fill="#08100b" />
                <text className="readout" y={21} fontSize={11} textAnchor="middle" dominantBaseline="middle" fill="#ffd23f">
                  {formatSI(lamp?.power ?? 0, 'W')}
                </text>
              </>
            )}
            <Label x={0} y={38} size={9}>{c.props[`v${k}`]} V {rated} W</Label>
            <Label x={0} y={61} size={10} weight={700}>L{k + 1}</Label>
          </g>
        )
      })}
    </g>
  )
}
