import { useRef } from 'react'
import { parseCircuit, serializeCircuit } from '../../engine/io'
import type { WireColor } from '../../engine/types'
import { useLab } from '../../state/store'
import { PRESETS } from '../../state/presets'
import { WIRE_HEX } from './Workbench'

function exportCircuit() {
  const url = URL.createObjectURL(new Blob([serializeCircuit(useLab.getState())], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'circuit.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function Toolbar() {
  const running = useLab((s) => s.running)
  const wireColor = useLab((s) => s.wireColor)
  const ortho = useLab((s) => s.ortho)
  const sound = useLab((s) => s.sound)
  const message = useLab((s) => s.message)
  const { set, step, reset, clearWires, load, setWireColor } = useLab.getState()
  const file = useRef<HTMLInputElement>(null)

  return (
    <header className="flex flex-wrap items-center gap-2 border-b border-line bg-panel px-3 py-2 text-sm">
      <h1 className="mr-2 text-base font-semibold">EEE virtual lab</h1>
      <button className="btn w-16" aria-pressed={running} onClick={() => set({ running: !running })}>
        {running ? 'Pause' : 'Run'}
      </button>
      <button className="btn" disabled={running} onClick={step}>Step</button>
      <button className="btn" onClick={reset}>Reset</button>
      <button className="btn" onClick={clearWires}>Clear wires</button>
      <button className="btn" onClick={() => { set({ autoFit: false }); requestAnimationFrame(() => set({ autoFit: true })) }}>Fit view</button>

      <div className="mx-2 flex items-center gap-1" role="radiogroup" aria-label="Wire colour">
        {(Object.keys(WIRE_HEX) as WireColor[]).map((c) => (
          <button key={c} role="radio" aria-checked={c === wireColor} aria-label={`${c} wire`} title={`${c} wire`}
            className={`h-6 w-6 rounded-full border-2 ${c === wireColor ? 'border-amber-400' : 'border-slate-400'}`}
            style={{ background: WIRE_HEX[c] }} onClick={() => setWireColor(c)} />
        ))}
      </div>
      <button className="btn" aria-pressed={ortho} onClick={() => set({ ortho: !ortho })}>Right-angle wires</button>
      <button className="btn" aria-pressed={sound} onClick={() => set({ sound: !sound })}>Beeper</button>

      <div className="ml-auto flex flex-wrap items-center gap-2">
        {message && <span className="text-red-400" role="alert">{message}</span>}
        <select className="field" aria-label="Load a starter circuit" value=""
          onChange={(e) => load(PRESETS[Number(e.target.value)].circuit())}>
          <option value="" disabled>Load a preset…</option>
          {PRESETS.map((p, i) => <option key={p.name} value={i}>{p.name}</option>)}
        </select>
        <button className="btn" onClick={exportCircuit}>Export</button>
        <button className="btn" onClick={() => file.current!.click()}>Import</button>
        <input ref={file} type="file" accept=".json,application/json" hidden
          onChange={async (e) => {
            const chosen = e.target.files?.[0]
            e.target.value = ''
            if (!chosen) return
            try {
              load(parseCircuit(await chosen.text()))
            } catch (error) {
              set({ message: `Could not import: ${(error as Error).message}` })
            }
          }} />
      </div>
    </header>
  )
}
