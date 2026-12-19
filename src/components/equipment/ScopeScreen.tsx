import { useState } from 'react'
import { horizontal, runStop, singleShot, TDIVS, VDIVS } from '../../engine/scope'
import type { Component, Props } from '../../engine/types'
import { formatSI } from '../../engine/units'
import { sim, useLab } from '../../state/store'
import { SCREEN_H, SCREEN_W, TekScreen, TRACE as COLORS } from './TekScreen'

const withValue = (list: number[], current: number) =>
  list.includes(current) ? list : [...list, current].sort((a, b) => a - b)

function Pick({ label, value, options, onChange }: {
  label: string; value: string | number; options: [string | number, string][]; onChange: (v: string) => void
}) {
  return (
    <label className="flex items-center justify-between gap-2">
      <span className="text-muted">{label}</span>
      <select className="field w-24" value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map(([v, text]) => <option key={v} value={v}>{text}</option>)}
      </select>
    </label>
  )
}

function Slider({ label, value, min, max, step, onChange }: {
  label: string; value: number; min: number; max: number; step: number; onChange: (v: number) => void
}) {
  return (
    <label className="flex items-center justify-between gap-2">
      <span className="text-muted">{label}</span>
      <input className="w-24 accent-amber-400" type="range" min={min} max={max} step={step} value={value}
        onChange={(e) => onChange(Number(e.target.value))} onDoubleClick={() => onChange(0)} />
    </label>
  )
}

export function ScopePanel({ c }: { c: Component }) {
  const setProps = useLab((s) => s.setProps)
  const set = useLab((s) => s.set)
  useLab((s) => s.frame) // redraw as the trace advances
  const [large, setLarge] = useState(false)
  const view = sim.scopeView(c.id)
  const p = c.props
  const put = (patch: Props) => setProps(c.id, patch)

  const channel = (n: 1 | 2) => {
    const { tdiv, hpos } = horizontal(p, `ch${n}`)
    const [posKey, tdivKey] = n === 1 ? ['hpos', 'tdiv'] : ['hpos2', 'tdiv2']
    return (
      <div className="flex flex-col gap-1">
        <b style={{ color: n === 1 ? COLORS.ch1 : COLORS.ch2 }}>CH{n}</b>
        <Pick label="Volts/div" value={p[`vdiv${n}`] as number}
          options={withValue(VDIVS, p[`vdiv${n}`] as number).map((v) => [v, formatSI(v, 'V')])}
          onChange={(v) => put({ [`vdiv${n}`]: Number(v) })} />
        <Pick label="Time/div" value={tdiv}
          options={withValue(TDIVS, tdiv).map((v) => [v, formatSI(v, 's')])}
          onChange={(v) => put({ [tdivKey]: Number(v) })} />
        <Pick label="Coupling" value={p[`coup${n}`] as string} options={[['dc', 'DC'], ['ac', 'AC'], ['gnd', 'GND']]}
          onChange={(v) => put({ [`coup${n}`]: v })} />
        <Slider label="Vertical pos" value={p[`pos${n}`] as number} min={-4} max={4} step={0.25}
          onChange={(v) => put({ [`pos${n}`]: v })} />
        <Slider label="Horiz. pos" value={hpos} min={-7.5} max={7.5} step={0.25}
          onChange={(v) => put({ [posKey]: v })} />
      </div>
    )
  }

  const stats = (name: string, key: 'ch1' | 'ch2') => {
    const s = view?.stats[key]
    return (
      <span style={{ color: COLORS[key] }}>
        {name} Vpp {formatSI(s?.vpp ?? 0, 'V')}, Vrms {formatSI(s?.vrms ?? 0, 'V')}, {s?.freq ? formatSI(s.freq, 'Hz') : '— Hz'}
      </span>
    )
  }

  return (
    <section
      className={large ? 'absolute inset-3 z-20 flex flex-col' : 'flex w-[min(28rem,40vw)] shrink-0 flex-col'}
      aria-label="Oscilloscope screen"
    >
      {/* Docked as a right sidebar: screen above controls. Enlarged: side by side. */}
      <div className={`flex min-h-0 flex-1 border-line bg-panel ${large ? 'border' : 'flex-col overflow-y-auto border-l'}`}>
        <div className={`flex min-w-0 flex-col p-2 ${large ? 'flex-1' : 'shrink-0'}`}>
          <svg viewBox={`0 0 ${SCREEN_W} ${SCREEN_H}`} className={`w-full rounded ${large ? 'min-h-0 flex-1' : ''}`}>
            <TekScreen view={view} p={p} />
          </svg>
          <div className="readout flex flex-wrap gap-x-6 pt-1 text-sm">
            {stats('CH1', 'ch1')}
            {stats('CH2', 'ch2')}
            {!view?.triggered && <span className="text-muted">auto (no trigger)</span>}
          </div>
        </div>
        <div className={`flex shrink-0 flex-col gap-2 border-line p-2 text-sm ${large ? 'w-[26rem] overflow-y-auto border-l' : 'border-t'}`}>
          <div className="flex flex-wrap gap-1">
            <button className="btn" onClick={() => put(runStop(p, view))}>{p.frozen || view?.single === 'done' ? 'Run' : 'Stop'}</button>
            <button className="btn" aria-pressed={view?.single === 'ready'} onClick={() => put(singleShot())}>Single</button>
            <button className="btn" aria-pressed={!!p.math} onClick={() => put({ math: !p.math })}>Math CH1{p.mathOp === '+' ? '+' : '−'}CH2</button>
            <button className="btn ml-auto" onClick={() => setLarge(!large)}>{large ? 'Dock' : 'Enlarge'}</button>
            <button className="btn" onClick={() => set({ scopeId: null })}>Close</button>
          </div>
          <div className="grid grid-cols-2 gap-x-3 gap-y-2">
            {channel(1)}
            {channel(2)}
            <div className="col-span-2 flex flex-col gap-1">
              <b>Trigger</b>
              <Pick label="Source" value={p.trigSrc as string} options={[['ch1', 'CH1'], ['ch2', 'CH2']]}
                onChange={(v) => put({ trigSrc: v })} />
              <Pick label="Edge" value={p.edge as string} options={[['rising', 'Rising'], ['falling', 'Falling']]}
                onChange={(v) => put({ edge: v })} />
              <Slider label={`Level ${(p.trigLevel as number).toFixed(1)} V`} value={p.trigLevel as number}
                min={-Math.max(30, Math.ceil(Math.abs(p.trigLevel as number) / 10) * 10)}
                max={Math.max(30, Math.ceil(Math.abs(p.trigLevel as number) / 10) * 10)}
                step={0.1} onChange={(v) => put({ trigLevel: v })} />
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
