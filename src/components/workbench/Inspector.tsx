import { useEffect, useState } from 'react'
import type { Component, ComponentType } from '../../engine/types'
import { formatSI, parseSI } from '../../engine/units'
import { componentName, useLab } from '../../state/store'

type Field =
  | { key: string; label: string; min: number; max: number }
  | { key: string; label: string; options: [string, string][] }
  | { key: string; label: string; toggle: true }

const POSITION: [string, string][] = [['p', 'Throw 1 / a'], ['q', 'Throw 2 / b']]

const FIELDS: Record<ComponentType, Field[]> = {
  dcSupply: [
    { key: 'on', label: 'Output on', toggle: true },
    { key: 'voltage', label: 'Voltage (V)', min: 0, max: 30 },
    { key: 'limit', label: 'Current limit (A)', min: 0.001, max: 20 },
  ],
  funcGen: [
    { key: 'on', label: 'Output on', toggle: true },
    { key: 'wave', label: 'Waveform', options: [['sine', 'Sine'], ['square', 'Square'], ['triangle', 'Triangle']] },
    { key: 'vpp', label: 'Amplitude (Vpp)', min: 0, max: 20 },
    { key: 'freq', label: 'Frequency (Hz)', min: 1, max: 10000 },
    { key: 'offset', label: 'DC offset (V)', min: -10, max: 10 },
    { key: 'phase', label: 'Phase (degrees)', min: -360, max: 360 },
  ],
  resistor: [
    { key: 'resistance', label: 'Resistance (Ω)', min: 1, max: 1e7 },
    { key: 'rating', label: 'Power rating (W)', min: 0.05, max: 100 },
  ],
  pot: [
    { key: 'resistance', label: 'Total resistance (Ω)', min: 1, max: 1e7 },
    { key: 'alpha', label: 'Wiper position (0–1)', min: 0, max: 1 },
  ],
  lampBoard: [0, 1, 2, 3].flatMap((k) => [
    { key: `v${k}`, label: `L${k + 1} rated voltage (V)`, min: 1, max: 240 },
    { key: `w${k}`, label: `L${k + 1} rated power (W)`, min: 0.1, max: 100 },
  ]),
  spst: [{ key: 'closed', label: 'Closed', toggle: true }],
  dpst: [{ key: 'closed', label: 'Closed', toggle: true }],
  spdt: [{ key: 'pos', label: 'Position', options: POSITION }],
  dpdt: [{ key: 'pos', label: 'Position', options: POSITION }],
  pushNO: [{ key: 'latched', label: 'Latched', toggle: true }],
  pushNC: [{ key: 'latched', label: 'Latched', toggle: true }],
  ammeter: [{ key: 'ac', label: 'AC (true RMS)', toggle: true }],
  voltmeter: [{ key: 'ac', label: 'AC (true RMS)', toggle: true }],
  multimeter: [
    {
      key: 'mode',
      label: 'Range',
      options: [['off', 'Off'], ['dcv', 'DC V'], ['acv', 'AC V'], ['dca', 'DC A'], ['aca', 'AC A'], ['ohm', 'Resistance'], ['cont', 'Continuity']],
    },
  ],
  scope: [],
}

/** Accepts engineering notation such as 4.7k; commits on Enter or blur and clamps to range. */
function NumberField({ value, min, max, onCommit }: { value: number; min: number; max: number; onCommit: (v: number) => void }) {
  const [text, setText] = useState(String(value))
  useEffect(() => setText(String(value)), [value])
  const commit = () => {
    const parsed = parseSI(text)
    if (parsed === null) return setText(String(value))
    const next = Math.min(max, Math.max(min, parsed))
    setText(String(next))
    if (next !== value) onCommit(next)
  }
  return (
    <input className="field w-full" value={text} onChange={(e) => setText(e.target.value)} onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && commit()} />
  )
}

export function Inspector() {
  const selected = useLab((s) => s.selected)
  const c: Component | undefined = useLab((s) =>
    s.selected?.kind === 'comp' ? s.components.find((o) => o.id === s.selected!.id) : undefined,
  )
  const { setProps, rotate, removeSelected } = useLab.getState()
  if (!selected) return null
  return (
    <aside className="absolute right-3 top-3 z-10 max-h-[calc(100%-1.5rem)] w-60 overflow-y-auto rounded border border-line bg-panel p-3 text-sm"
      aria-label="Inspector">
      <h2 className="mb-2 font-semibold">{c ? componentName(c) : 'Jump wire'}</h2>
      {c &&
        FIELDS[c.type].map((f) => (
          <label key={`${c.id}-${f.key}`} className="mb-2 block">
            <span className="text-muted">{f.label}</span>
            {'toggle' in f ? (
              <input type="checkbox" className="ml-2 accent-amber-400" checked={!!c.props[f.key]}
                onChange={(e) => setProps(c.id, { [f.key]: e.target.checked })} />
            ) : 'options' in f ? (
              <select className="field w-full" value={c.props[f.key] as string}
                onChange={(e) => setProps(c.id, { [f.key]: e.target.value })}>
                {f.options.map(([v, name]) => <option key={v} value={v}>{name}</option>)}
              </select>
            ) : (
              <NumberField value={c.props[f.key] as number} min={f.min} max={f.max}
                onCommit={(v) => setProps(c.id, { [f.key]: v })} />
            )}
          </label>
        ))}
      {c?.type === 'resistor' && <p className="mb-2 text-muted">{formatSI(c.props.resistance as number, 'Ω')}</p>}
      {!c && <p className="mb-2 text-muted">Pick a colour in the toolbar to recolour this wire.</p>}
      <div className="flex gap-2">
        {c && <button className="btn" onClick={() => rotate(c.id)}>Rotate (R)</button>}
        <button className="btn" onClick={removeSelected}>Delete</button>
      </div>
    </aside>
  )
}
