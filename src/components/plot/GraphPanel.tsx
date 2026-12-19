import { useEffect, useRef, useState } from 'react'
import { CATALOG } from '../../engine/catalog'
import { signalsFor } from '../../engine/signals'
import { traceKey } from '../../engine/simulator'
import type { Component } from '../../engine/types'
import { formatSI } from '../../engine/units'
import { GRAPH_WINDOWS, MAX_TRACES, sim, useLab } from '../../state/store'
import { toCsv } from './chart'
import { downloadCsv, downloadPng, downloadSvg } from './export'
import { GraphChart, type Series } from './GraphChart'
import { THEMES, type ThemeName } from './theme'

/** Part names, numbered when the bench has more than one of a kind. */
function partNames(components: Component[]): Map<string, string> {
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
function useSize() {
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

/** Dock under the bench that plots signals against time and saves them as pictures or data. */
function Panel() {
  const graph = useLab((s) => s.graph)
  const components = useLab((s) => s.components)
  const running = useLab((s) => s.running)
  const { addTrace, removeTrace, setGraphWindow, closeGraph } = useLab.getState()
  useLab((s) => s.frame) // redraw as the traces advance
  const [large, setLarge] = useState(false)
  const [theme, setTheme] = useState<ThemeName>('dark')
  const [held, setHeld] = useState<{ series: Series[]; end: number; csv: string } | null>(null)
  const [body, size] = useSize()
  const svg = useRef<SVGSVGElement>(null)

  // A held picture belongs to the signals and window it was taken with.
  useEffect(() => setHeld(null), [graph.traces, graph.window])

  const sorted = [...components].sort((a, b) => a.id.localeCompare(b.id))
  const names = partNames(sorted)
  const traces = graph.traces.flatMap((t) => {
    const c = components.find((o) => o.id === t.comp)
    const signal = c && signalsFor(c).find((x) => x.id === t.signal)
    return signal ? [{ ...t, key: traceKey(t), unit: signal.unit, name: `${names.get(t.comp)} · ${signal.label}` }] : []
  })

  const csv = () => {
    const rows = sim.recorder.table()
    // The recorder's columns follow every trace, including those of deleted parts.
    const columns = traces.map((t) => sim.recorder.keys.indexOf(t.key))
    const picked = rows.map((r) => ({ t: r.t, lo: columns.map((k) => r.lo[k]), hi: columns.map((k) => r.hi[k]) }))
    return toCsv(traces.map((t) => `${t.name} (${t.unit})`), picked)
  }
  const live = (): Series[] => traces.map((t) => ({ ...t, points: sim.recorder.points(t.key) }))
  const activeHeld = traces.length ? held : null
  const series = activeHeld?.series ?? live()
  const end = activeHeld?.end ?? sim.time
  const empty = !traces.length || series.every((s) => !s.points.length)

  const dot = (slot: number) => <span className="inline-block h-2 w-2 rounded-full" style={{ background: THEMES[theme].series[slot] }} />

  return (
    <section aria-label="Graphs"
      className={`flex flex-col border-line bg-panel text-sm ${large ? 'absolute inset-3 z-20 rounded border' : 'h-[46%] min-h-64 shrink-0 border-t'}`}>
      <div className="flex flex-wrap items-center gap-1 p-2">
        <b className="mr-1">Graphs</b>
        <select className="field max-w-52" aria-label="Add a signal to the graph" value=""
          disabled={traces.length >= MAX_TRACES}
          onChange={(e) => {
            const [comp, signal] = e.target.value.split(' ')
            addTrace(comp, signal)
          }}>
          <option value="" disabled>{traces.length >= MAX_TRACES ? `Limit of ${MAX_TRACES} signals` : '+ Add signal…'}</option>
          {sorted.map((c) => {
            const free = signalsFor(c).filter((x) => !traces.some((t) => t.comp === c.id && t.signal === x.id))
            return free.length > 0 && (
              <optgroup key={c.id} label={names.get(c.id)}>
                {free.map((x) => <option key={x.id} value={`${c.id} ${x.id}`}>{names.get(c.id)}: {x.label}</option>)}
              </optgroup>
            )
          })}
        </select>
        <label className="ml-1 flex items-center gap-1">
          <span className="text-muted">Span</span>
          <select className="field" value={graph.window} onChange={(e) => setGraphWindow(Number(e.target.value))}>
            {GRAPH_WINDOWS.map((w) => <option key={w} value={w}>{formatSI(w, 's').replace(/\.0+ /, ' ')}</option>)}
          </select>
        </label>
        <button className="btn" aria-pressed={!!activeHeld} disabled={!activeHeld && empty} title="Freeze the graph while the circuit keeps running"
          onClick={() => setHeld(activeHeld ? null : { series, end, csv: csv() })}>Hold</button>
        <div className="ml-auto flex items-center gap-1">
          <button className="btn" title="Background of the graph and of saved pictures"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? 'Light' : 'Dark'}</button>
          <span className="ml-1 text-muted">Export</span>
          <button className="btn" disabled={empty} onClick={() => svg.current && downloadPng(svg.current)}>PNG</button>
          <button className="btn" disabled={empty} onClick={() => svg.current && downloadSvg(svg.current)}>SVG</button>
          <button className="btn" disabled={empty} onClick={() => downloadCsv(activeHeld?.csv ?? csv())}>CSV</button>
          <button className="btn ml-1" onClick={() => setLarge(!large)}>{large ? 'Dock' : 'Enlarge'}</button>
          <button className="btn" onClick={closeGraph}>Close</button>
        </div>
      </div>
      {traces.length > 0 && (
        <ul className="flex flex-wrap gap-1 px-2 pb-1">
          {traces.map((t) => (
            <li key={t.key}>
              <button className="btn flex items-center gap-1.5 text-xs" title="Remove from the graph"
                onClick={() => removeTrace(t.comp, t.signal)}>
                {dot(t.slot)}{t.name}<span className="text-muted">✕</span>
              </button>
            </li>
          ))}
        </ul>
      )}
      <div ref={body} className="relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
        {traces.length > 0 && size.width > 0 && (
          <div className="absolute inset-x-0 top-0">
            <GraphChart svgRef={svg} series={series} window={graph.window} end={end} theme={theme}
              width={size.width} height={Math.max(160, size.height)} />
          </div>
        )}
        {(!traces.length || empty) && (
          <p className="pointer-events-none absolute inset-0 flex items-center justify-center p-4 text-center text-muted">
            {!traces.length
              ? 'Add a signal above, or select a part and press Graph.'
              : running ? 'Waiting for samples…' : 'The circuit is paused. Press Run or Step to record.'}
          </p>
        )}
      </div>
    </section>
  )
}

export function GraphPanel() {
  const open = useLab((s) => s.graph.open)
  return open ? <Panel /> : null
}
