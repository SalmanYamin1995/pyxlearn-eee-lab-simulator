import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { CATALOG } from '../../engine/catalog'
import type { ComponentType, Wire } from '../../engine/types'
import { componentName, useLab } from '../../state/store'
import { Equipment } from '../equipment/Equipment'
import { GEOMETRY, rotatePoint, terminalPosition } from './geometry'

export const WIRE_HEX = { red: '#e5484d', black: '#0b0d0e', yellow: '#f5d90a', blue: '#3b82f6', green: '#30a46c' }
export const DRAG_TYPE = 'application/x-lab-part'

function wirePath([x1, y1]: [number, number], [x2, y2]: [number, number], ortho: boolean): string {
  if (ortho) {
    const mid = Math.max(y1, y2) + 30
    return `M${x1} ${y1} V${mid} H${x2} V${y2}`
  }
  const sag = 25 + Math.hypot(x2 - x1, y2 - y1) * 0.18
  return `M${x1} ${y1} C${x1} ${y1 + sag} ${x2} ${y2 + sag} ${x2} ${y2}`
}

type Gesture =
  | { kind: 'pan'; px: number; py: number; x: number; y: number; moved: boolean }
  | { kind: 'drag'; id: string; dx: number; dy: number }
  | null

export function Workbench() {
  const components = useLab((s) => s.components)
  const wires = useLab((s) => s.wires)
  const selected = useLab((s) => s.selected)
  const pending = useLab((s) => s.pending)
  const view = useLab((s) => s.view)
  const ortho = useLab((s) => s.ortho)
  const wireColor = useLab((s) => s.wireColor)
  const autoFit = useLab((s) => s.autoFit)
  const loadId = useLab((s) => s.loadId)
  const svg = useRef<SVGSVGElement>(null)
  const gesture = useRef<Gesture>(null)
  const [cursor, setCursor] = useState<[number, number]>([0, 0])

  /** Screen position to bench coordinates. The origin starts at the centre of the bench. */
  const toBench = (clientX: number, clientY: number): [number, number] => {
    const r = svg.current!.getBoundingClientRect()
    const v = useLab.getState().view
    return [(clientX - r.left - r.width / 2 - v.x) / v.k, (clientY - r.top - r.height / 2 - v.y) / v.k]
  }

  const [size, setSize] = useState({ w: 800, h: 600 })

  // Refits when a circuit is loaded or the bench is resized, not while parts are being edited.
  useEffect(() => {
    const { components: parts, set } = useLab.getState()
    if (!autoFit || !parts.length) return
    const half = (c: (typeof parts)[number]) => {
      const { w, h } = GEOMETRY[c.type]
      return c.rot % 180 ? [h / 2, w / 2] : [w / 2, h / 2]
    }
    const left = Math.min(...parts.map((c) => c.x - half(c)[0]))
    const right = Math.max(...parts.map((c) => c.x + half(c)[0]))
    const top = Math.min(...parts.map((c) => c.y - half(c)[1]))
    const bottom = Math.max(...parts.map((c) => c.y + half(c)[1]))
    const k = Math.min(1.2, Math.max(0.3, Math.min(size.w / (right - left + 80), size.h / (bottom - top + 100))))
    set({ view: { k, x: (-(left + right) / 2) * k, y: (-(top + bottom) / 2) * k } })
  }, [autoFit, size, loadId])
  useEffect(() => {
    const el = svg.current!
    const observer = new ResizeObserver(() => setSize({ w: el.clientWidth, h: el.clientHeight }))
    observer.observe(el)
    // Wheel must be non-passive to stop the page from zooming.
    const wheel = (e: WheelEvent) => {
      e.preventDefault()
      const { view: v, set } = useLab.getState()
      const r = el.getBoundingClientRect()
      const k = Math.min(3, Math.max(0.3, v.k * Math.exp(-e.deltaY * 0.0015)))
      const cx = e.clientX - r.left - r.width / 2
      const cy = e.clientY - r.top - r.height / 2
      set({ autoFit: false, view: { k, x: cx - ((cx - v.x) * k) / v.k, y: cy - ((cy - v.y) * k) / v.k } })
    }
    el.addEventListener('wheel', wheel, { passive: false })
    return () => {
      observer.disconnect()
      el.removeEventListener('wheel', wheel)
    }
  }, [])

  const onBackground = (e: ReactPointerEvent) => {
    if (e.button === 2) return useLab.getState().cancelWire()
    svg.current!.setPointerCapture(e.pointerId)
    gesture.current = { kind: 'pan', px: e.clientX, py: e.clientY, x: view.x, y: view.y, moved: false }
  }

  const onMove = (e: ReactPointerEvent) => {
    const g = gesture.current
    const lab = useLab.getState()
    if (lab.pending) setCursor(toBench(e.clientX, e.clientY))
    if (g?.kind === 'pan') {
      const dx = e.clientX - g.px
      const dy = e.clientY - g.py
      if (Math.abs(dx) + Math.abs(dy) > 3) g.moved = true
      if (g.moved) lab.set({ autoFit: false, view: { ...lab.view, x: g.x + dx, y: g.y + dy } })
    } else if (g?.kind === 'drag') {
      const [x, y] = toBench(e.clientX, e.clientY)
      lab.move(g.id, x - g.dx, y - g.dy)
    }
  }

  const onUp = () => {
    const g = gesture.current
    gesture.current = null
    if (g?.kind === 'pan' && !g.moved) {
      useLab.getState().select(null)
      useLab.getState().cancelWire()
    }
  }

  const renderWire = (w: Wire) => {
    const a = terminalPosition(components, w.from)
    const b = terminalPosition(components, w.to)
    if (!a || !b) return null
    const d = wirePath(a, b, ortho)
    const active = selected?.kind === 'wire' && selected.id === w.id
    return (
      <g key={w.id} className="cursor-pointer"
        onPointerDown={(e) => {
          e.stopPropagation()
          useLab.getState().select({ kind: 'wire', id: w.id })
        }}>
        <path d={d} fill="none" stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
        {active && <path d={d} fill="none" stroke="#ffb224" strokeWidth={10} strokeLinecap="round" />}
        {/* A light casing keeps the black lead visible on the dark mat. */}
        <path d={d} fill="none" stroke={w.color === 'black' ? '#8d989e' : '#00000080'} strokeWidth={6} strokeLinecap="round" />
        <path d={d} fill="none" stroke={WIRE_HEX[w.color]} strokeWidth={4} strokeLinecap="round" />
      </g>
    )
  }

  const pendingFrom = pending && terminalPosition(components, pending)
  const grid = 20 * view.k

  return (
    <svg
      ref={svg}
      className="bench h-full w-full touch-none select-none"
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onUp}
      onContextMenu={(e) => e.preventDefault()}
      onDragOver={(e) => e.dataTransfer.types.includes(DRAG_TYPE) && e.preventDefault()}
      onDrop={(e) => {
        const type = e.dataTransfer.getData(DRAG_TYPE)
        if (!Object.hasOwn(CATALOG, type)) return
        e.preventDefault()
        useLab.getState().add(type as ComponentType, ...toBench(e.clientX, e.clientY))
      }}
    >
      <defs>
        <pattern id="dots" width={grid} height={grid} patternUnits="userSpaceOnUse"
          x={size.w / 2 + view.x - grid / 2} y={size.h / 2 + view.y - grid / 2}>
          <circle cx={grid / 2} cy={grid / 2} r={Math.max(0.7, view.k)} fill="#38434a" />
        </pattern>
      </defs>
      <rect width="100%" height="100%" fill="url(#dots)" onPointerDown={onBackground} />

      <g transform={`translate(${size.w / 2 + view.x} ${size.h / 2 + view.y}) scale(${view.k})`}>
        {components.map((c) => (
          <g key={c.id} transform={`translate(${c.x} ${c.y}) rotate(${c.rot})`} className="cursor-move"
            aria-label={componentName(c)}
            onPointerDown={(e) => {
              if (e.button !== 0) return
              e.stopPropagation()
              useLab.getState().select({ kind: 'comp', id: c.id })
              useLab.getState().set({ autoFit: false })
              const [x, y] = toBench(e.clientX, e.clientY)
              gesture.current = { kind: 'drag', id: c.id, dx: x - c.x, dy: y - c.y }
              svg.current!.setPointerCapture(e.pointerId)
            }}>
            <Equipment c={c} selected={selected?.kind === 'comp' && selected.id === c.id} />
          </g>
        ))}

        {wires.map(renderWire)}
        {pendingFrom && (
          <path d={wirePath(pendingFrom, cursor, ortho)} fill="none" stroke={WIRE_HEX[wireColor]} strokeWidth={4}
            strokeDasharray="6 5" pointerEvents="none" />
        )}

        {components.flatMap((c) =>
          Object.entries(GEOMETRY[c.type].terms).map(([term, spot]) => {
            const [dx, dy] = rotatePoint(spot.x, spot.y, c.rot)
            const [lx, ly] = rotatePoint(0, spot.y > 0 && spot.label.length ? -15 : -13, c.rot)
            const ref = { comp: c.id, term }
            const armed = pending?.comp === c.id && pending.term === term
            return (
              <g key={`${c.id}.${term}`} transform={`translate(${c.x + dx} ${c.y + dy})`}
                className="terminal cursor-crosshair" data-terminal={`${c.id}.${term}`}
                onPointerDown={(e) => {
                  if (e.button !== 0) return
                  e.stopPropagation()
                  // Let the release land on whichever terminal is under the pointer (drag-to-wire).
                  e.currentTarget.releasePointerCapture(e.pointerId)
                  setCursor(toBench(e.clientX, e.clientY))
                  useLab.getState().connect(ref)
                }}
                onPointerUp={() => {
                  const p = useLab.getState().pending
                  if (p && (p.comp !== c.id || p.term !== term)) useLab.getState().connect(ref)
                }}>
                <circle r={11} fill="transparent" />
                <circle r={7} fill={spot.color} stroke={armed ? '#ffb224' : '#eef1f2'} strokeWidth={armed ? 4 : 1.5} />
                <circle r={2.5} fill="#2b3135" />
                {spot.label && (
                  <text x={lx} y={ly} fontSize={10} fontWeight={700} textAnchor="middle" dominantBaseline="middle"
                    fill="#15191b" pointerEvents="none">
                    {spot.label}
                  </text>
                )}
              </g>
            )
          }),
        )}
      </g>
    </svg>
  )
}
