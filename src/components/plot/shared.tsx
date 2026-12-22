import { useEffect, useRef, useState } from 'react'
import { CATALOG } from '../../engine/catalog'
import type { Component } from '../../engine/types'
import { useLab } from '../../state/store'

/** Part names, numbered when the bench has more than one of a kind. */
export function partNames(components: Component[]): Map<string, string> {
  const sorted = [...components].sort((a, b) => a.id.localeCompare(b.id))
  const total = new Map<string, number>()
  for (const c of sorted) total.set(c.type, (total.get(c.type) ?? 0) + 1)
  const seen = new Map<string, number>()
  return new Map(sorted.map((c) => {
    const n = (seen.get(c.type) ?? 0) + 1
    seen.set(c.type, n)
    return [c.id, total.get(c.type)! > 1 ? `${CATALOG[c.type].name} ${n}` : CATALOG[c.type].name]
  }))
}

/** The element's size, kept current. */
export function useSize() {
  const ref = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect
      setSize({ width: Math.floor(width), height: Math.floor(height) })
    })
    observer.observe(ref.current!)
    return () => observer.disconnect()
  }, [])
  return [ref, size] as const
}

/** Switches the dock between signals over time and the response over frequency. */
export function ModeTabs() {
  const mode = useLab((s) => s.graph.mode)
  const { setGraphMode } = useLab.getState()
  return (
    <div className="mr-1 flex shrink-0 items-center gap-1" role="group" aria-label="Kind of graph">
      <b className="mr-1">Graphs</b>
      <button className="btn" aria-pressed={mode === 'time'} onClick={() => setGraphMode('time')}>Time</button>
      <button className="btn" aria-pressed={mode === 'frequency'} title="Gain and phase against frequency (Bode plot)"
        onClick={() => setGraphMode('frequency')}>Frequency</button>
    </div>
  )
}
