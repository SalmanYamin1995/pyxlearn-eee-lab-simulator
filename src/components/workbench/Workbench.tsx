import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent } from 'react'
import { CATALOG } from '../../engine/catalog'
import type { Component, ComponentType, Wire } from '../../engine/types'
import { selectedIds, componentName, snap, useLab } from '../../state/store'
import { Equipment, SELECTED } from '../equipment/Equipment'
import { clampScale, GEOMETRY, nearestTerminal, pluggedInto, rotatePoint, terminalPosition } from './geometry'

export const WIRE_HEX = { red: '#e5484d', black: '#0b0d0e', yellow: '#f5d90a', blue: '#3b82f6', green: '#30a46c' }
export const DRAG_TYPE = 'application/x-lab-part'
/** How close, in screen pixels, a wire end has to be to jump onto a terminal. */
const SNAP_PX = 30

const isBoard = (c: Component) => c.type === 'breadboard'

/** Half the width and height a part covers on the bench, as it is turned and sized. */
function halfSize(c: Component): [number, number] {
  const { w, h } = GEOMETRY[c.type]
  const k = (c.scale ?? 1) / 2
  return c.rot % 180 ? [h * k, w * k] : [w * k, h * k]
}

function wirePath([x1, y1]: [number, number], [x2, y2]: [number, number], ortho: boolean, lane = 0): string {
  if (ortho) {
    const mid = Math.max(y1, y2) + 26 + lane * 8
    return `M${x1} ${y1} V${mid} H${x2} V${y2}`
  }
  const sag = 25 + Math.hypot(x2 - x1, y2 - y1) * 0.18
  return `M${x1} ${y1} C${x1} ${y1 + sag} ${x2} ${y2 + sag} ${x2} ${y2}`
}

type Gesture =
  | { kind: 'pan'; px: number; py: number; x: number; y: number; moved: boolean }
  | { kind: 'drag'; id: string; dx: number; dy: number; moved: boolean }
  | { kind: 'resize'; id: string; from: number; scale: number; moved: boolean }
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
    const { components: parts, set, experiment } = useLab.getState()
    if (!autoFit || !parts.length) return
    const half = (c: (typeof parts)[number]) => {
      return halfSize(c)
    }
    const left = Math.min(...parts.map((c) => c.x - half(c)[0]))
    const right = Math.max(...parts.map((c) => c.x + half(c)[0]))
    const top = Math.min(...parts.map((c) => c.y - half(c)[1]))
    const bottom = Math.max(...parts.map((c) => c.y + half(c)[1]))
    // Keep clear of the parts list down the left side, where the bench is wide enough to spare it.
    const inset = size.w > 600 && !experiment ? 220 : 0
    const k = Math.min(1.2, Math.max(0.3, Math.min((size.w - inset) / (right - left + 80), size.h / (bottom - top + 100))))
    set({ view: { k, x: (-(left + right) / 2) * k + inset / 2, y: (-(top + bottom) / 2) * k } })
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

  /** The other terminal the pending wire would land on if released at this bench point. */
  const snapTarget = (point: [number, number]) => {
    const { pending: from, components: parts, view: v } = useLab.getState()
    if (!from) return null
    const hit = nearestTerminal(parts, point, SNAP_PX / v.k)
    return hit && (hit.comp !== from.comp || hit.term !== from.term) ? hit : null
  }

  const onBackground = (e: ReactPointerEvent) => {
    if (e.button === 2) return useLab.getState().cancelWire()
    svg.current!.setPointerCapture(e.pointerId)
    gesture.current = { kind: 'pan', px: e.clientX, py: e.clientY, x: view.x, y: view.y, moved: false }
  }

  /** Runs before parts and controls: a click while the wire is snapped finishes it, wherever it lands. */
  const onDownCapture = (e: ReactPointerEvent) => {
    if (e.button !== 0) return
    const target = snapTarget(toBench(e.clientX, e.clientY))
    if (!target) return
    e.stopPropagation()
    useLab.getState().connect(target)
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
      const part = lab.components.find((c) => c.id === g.id)
      if (!part) return
      // One undo entry per drag, made only if the part actually leaves its spot.
      if (!g.moved && (snap(x - g.dx) !== part.x || snap(y - g.dy) !== part.y)) {
        g.moved = true
        lab.record()
      }
      lab.move(g.id, x - g.dx, y - g.dy)
    } else if (g?.kind === 'resize') {
      const [x, y] = toBench(e.clientX, e.clientY)
      const part = lab.components.find((c) => c.id === g.id)
      if (!part) return
      const scale = clampScale((g.scale * Math.hypot(x - part.x, y - part.y)) / g.from)
      // As with a drag, one undo entry, and only if something changes.
      if (!g.moved && scale !== (part.scale ?? 1)) {
        g.moved = true
        lab.record()
      }
      lab.resize(g.id, scale)
    }
  }

  const onUp = (e: ReactPointerEvent) => {
    const g = gesture.current
    gesture.current = null
    // End of a drag-to-wire: no pan or part drag was in progress.
    if (!g && e.type === 'pointerup') {
      const target = snapTarget(toBench(e.clientX, e.clientY))
      if (target) useLab.getState().connect(target)
    }
    // A click on one of several selected parts that did not drag them picks out that one.
    if (g?.kind === 'drag' && !g.moved && e.type === 'pointerup') {
      useLab.getState().select({ kind: 'comp', id: g.id })
    }
    if (g?.kind === 'pan' && !g.moved) {
      useLab.getState().select(null)
      useLab.getState().cancelWire()
    }
  }

  const renderWire = (w: Wire, index: number) => {
    const a = terminalPosition(components, w.from)
    const b = terminalPosition(components, w.to)
    if (!a || !b) return null
    const d = wirePath(a, b, ortho, index % 5)
    const active = selected?.kind === 'wire' && selected.id === w.id
    return (
      <g key={w.id} data-wire={w.id} className="cursor-pointer"
        onPointerDown={(e) => {
          if (e.button !== 0) return
          e.stopPropagation()
          useLab.getState().cancelWire()
          useLab.getState().select({ kind: 'wire', id: w.id })
        }}>
        <path d={d} fill="none" stroke="transparent" strokeWidth={12} pointerEvents="stroke" />
        {active && <path d={d} fill="none" stroke={SELECTED} strokeWidth={10} strokeLinecap="round" />}
        {/* A light casing keeps the black lead visible on the dark mat. */}
        <path d={d} fill="none" stroke={w.color === 'black' ? '#8d989e' : '#00000080'} strokeWidth={6} strokeLinecap="round" />
        <path d={d} fill="none" stroke={WIRE_HEX[w.color]} strokeWidth={4} strokeLinecap="round" />
      </g>
    )
  }

  const pendingFrom = pending && terminalPosition(components, pending)
  const target = pending && snapTarget(cursor)

  const renderPart = (c: Component) => (
    <g key={c.id} transform={`translate(${c.x} ${c.y}) rotate(${c.rot}) scale(${c.scale ?? 1})`} className="cursor-move"
      aria-label={componentName(c)} data-part={c.id}
      // Working a knob or switch also picks the part, so the keyboard shortcuts act on what was last touched.
      // This runs on the way down, before a control stops the event.
      onPointerDownCapture={(e) => {
        const lab = useLab.getState()
        if (e.button !== 0) return
        lab.cancelWire()
        if (e.shiftKey || e.ctrlKey || e.metaKey) return
        if (!selectedIds(lab.selected).includes(c.id)) lab.select({ kind: 'comp', id: c.id })
      }}
      onPointerDown={(e) => {
        if (e.button !== 0) return
        e.stopPropagation()
        const lab = useLab.getState()
        lab.cancelWire()
        // Shift adds to the selection, Ctrl (Cmd on a Mac) adds or takes out. Neither starts a drag.
        if (e.shiftKey) return lab.include(c.id)
        if (e.ctrlKey || e.metaKey) return lab.toggle(c.id)
        if (!selectedIds(lab.selected).includes(c.id)) lab.select({ kind: 'comp', id: c.id })
        useLab.getState().set({ autoFit: false })
        const [x, y] = toBench(e.clientX, e.clientY)
        gesture.current = { kind: 'drag', id: c.id, dx: x - c.x, dy: y - c.y, moved: false }
        svg.current!.setPointerCapture(e.pointerId)
      }}>
      <Equipment c={c} selected={selectedIds(selected).includes(c.id)} />
    </g>
  )

  const renderTerminals = (c: Component) =>
    Object.entries(GEOMETRY[c.type].terms).map(([term, spot]) => {
      const [dx, dy] = rotatePoint(spot.x * (c.scale ?? 1), spot.y * (c.scale ?? 1), c.rot)
      const [lx, ly] = rotatePoint(0, spot.y > 0 && spot.label.length ? -15 : -13, c.rot)
      const ref = { comp: c.id, term }
      const armed = pending?.comp === c.id && pending.term === term
      const snapped = target?.comp === c.id && target.term === term
      return (
        <g key={`${c.id}.${term}`} transform={`translate(${c.x + dx} ${c.y + dy})`}
          className={`cursor-crosshair ${isBoard(c) ? 'hole' : `terminal ${pending && !armed ? 'target' : ''}`}`}
          data-terminal={`${c.id}.${term}`}
          onPointerDown={(e) => {
            if (e.button !== 0) return
            e.stopPropagation()
            // Let the release land on whichever terminal is under the pointer (drag-to-wire).
            e.currentTarget.releasePointerCapture(e.pointerId)
            setCursor(toBench(e.clientX, e.clientY))
            useLab.getState().connect(ref)
          }}>
          <title>{`${componentName(c)}: ${spot.label || term}`}</title>
          {isBoard(c) ? (
            <>
              <rect x={-9} y={-9} width={18} height={18} fill="transparent" />
              <rect x={-3.5} y={-3.5} width={7} height={7} rx={1} fill="#3a3d40" stroke={armed ? '#ffb224' : '#b9b6ab'}
                strokeWidth={armed ? 3 : 1} />
            </>
          ) : (
            <>
              <circle r={11} fill="transparent" />
              <circle r={7} fill={spot.color} stroke={armed ? '#ffb224' : '#eef1f2'} strokeWidth={armed ? 4 : 1.5} />
              <circle r={2.5} fill="#2b3135" />
            </>
          )}
          {snapped && <circle r={13} fill="none" stroke="#ffb224" strokeWidth={3} pointerEvents="none" />}
          {spot.label && (
            <g transform={`translate(${lx} ${ly})`} pointerEvents="none">
              <rect x={-spot.label.length * 3.4 - 3} y={-6.5} width={spot.label.length * 6.8 + 6} height={13} rx={3}
                fill="#f4f1e8" />
              <text y={1} fontSize={10} fontWeight={700} textAnchor="middle" dominantBaseline="middle" fill="#15191b">
                {spot.label}
              </text>
            </g>
          )}
        </g>
      )
    })
  /** Corner handles on the one selected part. A board and the parts plugged into one keep their size. */
  const renderHandles = () => {
    const ids = selectedIds(selected)
    const c = ids.length === 1 ? components.find((o) => o.id === ids[0]) : undefined
    if (!c || isBoard(c) || components.some((b) => isBoard(b) && pluggedInto(components, b.id).includes(c.id))) return null
    const [w, h] = halfSize(c)
    const s = 12 / view.k // the same size on screen at any zoom
    return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([sx, sy]) => (
      <rect key={`${sx}${sy}`} x={c.x + sx * w - s / 2} y={c.y + sy * h - s / 2} width={s} height={s} rx={s / 4}
        fill="#fff" stroke={SELECTED} strokeWidth={2 / view.k}
        className={sx === sy ? 'cursor-nwse-resize' : 'cursor-nesw-resize'} aria-label="Resize handle"
        onPointerDown={(e) => {
          if (e.button !== 0) return
          e.stopPropagation()
          useLab.getState().set({ autoFit: false })
          const [x, y] = toBench(e.clientX, e.clientY)
          gesture.current = { kind: 'resize', id: c.id, from: Math.hypot(x - c.x, y - c.y), scale: c.scale ?? 1, moved: false }
          svg.current!.setPointerCapture(e.pointerId)
        }} />
    ))
  }
  const looseEnd = (target && terminalPosition(components, target)) || cursor
  const grid = 20 * view.k

  return (
    <svg
      ref={svg}
      className="bench h-full w-full touch-none select-none"
      onPointerDownCapture={onDownCapture}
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
        {/* Breadboards and their holes lie under everything that can be plugged into them. */}
        {components.filter(isBoard).map((c) => (
          <g key={c.id}>
            {renderPart(c)}
            {renderTerminals(c)}
          </g>
        ))}
        {components.filter((c) => !isBoard(c)).map(renderPart)}

        {wires.map(renderWire)}
        {pendingFrom && (
          <path d={wirePath(pendingFrom, looseEnd, ortho)} fill="none" stroke={WIRE_HEX[wireColor]} strokeWidth={4}
            strokeDasharray={target ? undefined : '6 5'} pointerEvents="none" />
        )}

        {components.filter((c) => !isBoard(c)).map(renderTerminals)}
        {renderHandles()}
      </g>
    </svg>
  )
}
