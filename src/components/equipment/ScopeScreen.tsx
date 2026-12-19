import { useEffect, useRef, useState } from 'react'
import type { ScopeView } from '../../engine/scope'
import type { Component, Props } from '../../engine/types'
import { formatSI } from '../../engine/units'
import { sim, useLab } from '../../state/store'

const COLORS = { ch1: '#ffd23f', ch2: '#3fd0ff', math: '#ff6bd5' }
const TDIVS = [2e-5, 5e-5, 1e-4, 2e-4, 5e-4, 1e-3, 2e-3, 5e-3, 1e-2, 2e-2, 5e-2, 0.1, 0.2, 0.5]
const VDIVS = [0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10]

function draw(canvas: HTMLCanvasElement, view: ScopeView | null, p: Props) {
  const ratio = window.devicePixelRatio || 1
  const W = canvas.clientWidth
  const H = canvas.clientHeight
  if (canvas.width !== Math.round(W * ratio) || canvas.height !== Math.round(H * ratio)) {
    canvas.width = Math.round(W * ratio)
    canvas.height = Math.round(H * ratio)
  }
  const g = canvas.getContext('2d')!
  g.setTransform(ratio, 0, 0, ratio, 0, 0)
  g.fillStyle = '#06100b'
  g.fillRect(0, 0, W, H)

  g.lineWidth = 1
  for (let i = 0; i <= 10; i++) {
    g.strokeStyle = i === 5 ? '#4b6b57' : '#1d3226'
    const x = Math.round((i * (W - 1)) / 10) + 0.5
    g.beginPath(); g.moveTo(x, 0); g.lineTo(x, H); g.stroke()
  }
  for (let i = 0; i <= 8; i++) {
    g.strokeStyle = i === 4 ? '#4b6b57' : '#1d3226'
    const y = Math.round((i * (H - 1)) / 8) + 0.5
    g.beginPath(); g.moveTo(0, y); g.lineTo(W, y); g.stroke()
  }
  if (!view) return

  const trace = (data: number[], vdiv: number, pos: number, color: string) => {
    g.strokeStyle = color
    g.lineWidth = 1.75
    g.beginPath()
    for (let i = 0; i < data.length; i++) {
      const x = (view.t[i] / view.span) * W
      const y = H / 2 - (data[i] / vdiv + pos) * (H / 8)
      if (i) g.lineTo(x, y)
      else g.moveTo(x, y)
    }
    g.stroke()
  }
  trace(view.ch1, p.vdiv1 as number, p.pos1 as number, COLORS.ch1)
  trace(view.ch2, p.vdiv2 as number, p.pos2 as number, COLORS.ch2)
  if (p.math) trace(view.ch1.map((v, i) => v - view.ch2[i]), p.vdiv1 as number, 0, COLORS.math)

  // Trigger level marker on the right edge.
  const src = p.trigSrc === 'ch2' ? 2 : 1
  const y = H / 2 - ((p.trigLevel as number) / (p[`vdiv${src}`] as number) + (p[`pos${src}`] as number)) * (H / 8)
  g.fillStyle = src === 1 ? COLORS.ch1 : COLORS.ch2
  g.beginPath(); g.moveTo(W, y - 5); g.lineTo(W - 9, y); g.lineTo(W, y + 5); g.fill()
}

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
  const frame = useLab((s) => s.frame)
  const canvas = useRef<HTMLCanvasElement>(null)
  const [large, setLarge] = useState(false)
  const view = sim.scopeView(c.id)
  const p = c.props
  const put = (patch: Props) => setProps(c.id, patch)

  useEffect(() => {
    if (canvas.current) draw(canvas.current, view, p)
  }, [frame, view, p, large])

  const channel = (n: 1 | 2) => (
    <div className="flex flex-col gap-1">
      <b style={{ color: n === 1 ? COLORS.ch1 : COLORS.ch2 }}>CH{n}</b>
      <Pick label="Volts/div" value={p[`vdiv${n}`] as number} options={VDIVS.map((v) => [v, formatSI(v, 'V')])}
        onChange={(v) => put({ [`vdiv${n}`]: Number(v) })} />
      <Pick label="Coupling" value={p[`coup${n}`] as string} options={[['dc', 'DC'], ['ac', 'AC'], ['gnd', 'GND']]}
        onChange={(v) => put({ [`coup${n}`]: v })} />
      <Slider label="Position" value={p[`pos${n}`] as number} min={-4} max={4} step={0.25}
        onChange={(v) => put({ [`pos${n}`]: v })} />
    </div>
  )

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
      className={large ? 'absolute inset-3 z-20 flex flex-col' : 'flex h-80 shrink-0 flex-col'}
      aria-label="Oscilloscope screen"
    >
      <div className="flex min-h-0 flex-1 border-t border-line bg-panel">
        <div className="flex min-w-0 flex-1 flex-col p-2">
          <canvas ref={canvas} className="min-h-0 w-full flex-1 rounded" />
          <div className="readout flex flex-wrap gap-x-6 pt-1 text-xs">
            {stats('CH1', 'ch1')}
            {stats('CH2', 'ch2')}
            {!view?.triggered && <span className="text-muted">auto (no trigger)</span>}
          </div>
        </div>
        <div className="flex w-[26rem] shrink-0 flex-col gap-2 overflow-y-auto border-l border-line p-2 text-xs">
          <div className="flex gap-1">
            <button className="btn" onClick={() => put({ frozen: !p.frozen })}>{p.frozen ? 'Run' : 'Stop'}</button>
            <button className="btn" aria-pressed={!!p.math} onClick={() => put({ math: !p.math })}>Math CH1−CH2</button>
            <button className="btn ml-auto" onClick={() => setLarge(!large)}>{large ? 'Dock' : 'Enlarge'}</button>
            <button className="btn" onClick={() => set({ scopeId: null })}>Close</button>
          </div>
          <div className="grid grid-cols-2 gap-x-4 gap-y-2">
            {channel(1)}
            {channel(2)}
            <div className="flex flex-col gap-1">
              <b>Timebase</b>
              <Pick label="Time/div" value={p.tdiv as number} options={TDIVS.map((v) => [v, formatSI(v, 's')])}
                onChange={(v) => put({ tdiv: Number(v) })} />
            </div>
            <div className="flex flex-col gap-1">
              <b>Trigger</b>
              <Pick label="Source" value={p.trigSrc as string} options={[['ch1', 'CH1'], ['ch2', 'CH2']]}
                onChange={(v) => put({ trigSrc: v })} />
              <Pick label="Edge" value={p.edge as string} options={[['rising', 'Rising'], ['falling', 'Falling']]}
                onChange={(v) => put({ edge: v })} />
              <Slider label={`Level ${(p.trigLevel as number).toFixed(1)} V`} value={p.trigLevel as number}
                min={-15} max={15} step={0.1} onChange={(v) => put({ trigLevel: v })} />
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
