import { useEffect, useRef, useState, type ReactNode } from 'react'
import { parseCircuit, serializeCircuit } from '../../engine/io'
import type { WireColor } from '../../engine/types'
import { EXPERIMENTS } from '../../state/experiments'
import { useLab } from '../../state/store'
import { PRESETS } from '../../state/presets'
import { startExperiment } from './ExperimentPanel'
import { ShareButton } from './ShareButton'
import { WIRE_HEX } from './Workbench'

function exportCircuit() {
  const url = URL.createObjectURL(new Blob([serializeCircuit(useLab.getState())], { type: 'application/json' }))
  const a = document.createElement('a')
  a.href = url
  a.download = 'circuit.json'
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const HELP: [string, string][] = [
  ['Add a part', 'Click it in the left list, or drag it onto the bench'],
  ['Connect', 'Click one terminal, then another (or drag between them)'],
  ['Move or select', 'Drag a part; click a wire to select it'],
  ['Operate', 'Drag around knobs to turn them; drag the rheostat slider; click switches and dials'],
  ['Push button', 'Hold to press, Shift-click to latch'],
  ['Select several', 'Ctrl+click or Shift+click; Ctrl+A for everything'],
  ['Copy and paste', 'Ctrl+C, Ctrl+V; Ctrl+D to duplicate; or right-click'],
  ['Resize', 'Drag a corner of the selected part'],
  ['Experiments', 'Pick one in the toolbar for steps, and boxes that check your readings'],
  ['Frequency response', 'Graphs, then Frequency: gain and phase from any point to another'],
  ['Graph', 'Select a part and press Graph, or use Graphs in the toolbar; export PNG, SVG or CSV'],
  ['Rotate / delete', 'R / Delete'],
  ['Undo / redo', 'Ctrl+Z / Ctrl+Y'],
  ['Saving', 'The bench is kept in this browser. Share makes a link; Export saves a file'],
  ['Pan and zoom', 'Drag the empty bench; scroll wheel'],
]

const Group = ({ children }: { children: ReactNode }) => (
  <div className="flex items-center gap-1 border-r border-line pr-3">{children}</div>
)

export function Toolbar() {
  const running = useLab((s) => s.running)
  const wireColor = useLab((s) => s.wireColor)
  const ortho = useLab((s) => s.ortho)
  const sound = useLab((s) => s.sound)
  const message = useLab((s) => s.message)
  const notice = useLab((s) => s.notice)
  const canUndo = useLab((s) => s.past.length > 0)
  const canRedo = useLab((s) => s.future.length > 0)
  const graphing = useLab((s) => s.graph.open)
  const { set, step, reset, undo, redo, clearWires, load, setWireColor, showGraph, closeGraph } = useLab.getState()
  const file = useRef<HTMLInputElement>(null)
  const helpRef = useRef<HTMLDivElement>(null)
  const [help, setHelp] = useState(false)

  useEffect(() => {
    if (!help) return
    const onDown = (e: PointerEvent) => {
      if (!helpRef.current?.contains(e.target as Node)) setHelp(false)
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setHelp(false)
    }
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('keydown', onKey)
    }
  }, [help])

  return (
    <header className="relative flex flex-wrap items-center gap-x-3 gap-y-2 border-b border-line bg-panel px-3 py-2 text-sm">
      <h1 className="text-base font-semibold">EEE virtual lab</h1>
      <Group>
        <button className={`btn w-24 ${running ? '' : 'border-emerald-400! text-emerald-300'}`}
          onClick={() => set({ running: !running })}>
          {running ? '❚❚ Pause' : '▶ Run'}
        </button>
        <button className="btn" disabled={running} title="Advance a moment while paused" onClick={step}>Step</button>
        <button className="btn" title="Restart time and replace blown parts" onClick={reset}>Reset</button>
        <button className="btn" aria-pressed={graphing} title="Plot any part against time"
          onClick={() => (graphing ? closeGraph() : showGraph())}>Graphs</button>
      </Group>
      <Group>
        <button className="btn" disabled={!canUndo} title="Ctrl+Z" onClick={undo}>↶ Undo</button>
        <button className="btn" disabled={!canRedo} title="Ctrl+Y" onClick={redo}>↷ Redo</button>
        <button className="btn" onClick={clearWires}>Clear wires</button>
      </Group>
      <Group>
        <span className="text-muted">Wire</span>
        <div className="flex items-center gap-1" role="radiogroup" aria-label="Wire colour">
          {(Object.keys(WIRE_HEX) as WireColor[]).map((c) => (
            <button key={c} role="radio" aria-checked={c === wireColor} aria-label={`${c} wire`} title={`${c} wire`}
              className={`h-6 w-6 cursor-pointer rounded-full border-2 ${c === wireColor ? 'scale-110 border-amber-400 ring-2 ring-amber-400' : 'border-slate-400'}`}
              style={{ background: WIRE_HEX[c] }} onClick={() => setWireColor(c)} />
          ))}
        </div>
        <button className="btn ml-1" aria-pressed={ortho} title="Right-angle wires" onClick={() => set({ ortho: !ortho })}>
          {ortho ? 'Square' : 'Curved'}
        </button>
      </Group>

      <div className="ml-auto flex flex-wrap items-center gap-2">
        {message && <span className="text-red-400" role="alert">{message}</span>}
        {!message && notice && <span className="text-emerald-300" role="status">{notice}</span>}
        <select className="field" aria-label="Start a guided experiment" value="" onChange={(e) => startExperiment(e.target.value)}>
          <option value="" disabled>Experiments…</option>
          {EXPERIMENTS.map((e) => <option key={e.id} value={e.id}>{e.title}</option>)}
        </select>
        <select className="field" aria-label="Load an example circuit" value=""
          onChange={(e) => load(PRESETS[Number(e.target.value)].circuit())}>
          <option value="" disabled>Example circuits…</option>
          {PRESETS.map((p, i) => <option key={p.name} value={i}>{p.name}</option>)}
        </select>
        <ShareButton />
        <button className="btn" title="Save this circuit to a file" onClick={exportCircuit}>Export</button>
        <button className="btn" title="Open a saved circuit file" onClick={() => file.current!.click()}>Import</button>
        <button className="btn" aria-pressed={sound} title="Continuity beeper" onClick={() => set({ sound: !sound })}>
          {sound ? '🔊' : '🔇'} Beeper
        </button>
        <div ref={helpRef} className="relative">
          <button className="btn" aria-expanded={help} onClick={() => setHelp(!help)}>? Help</button>
          {help && (
            <dl className="absolute right-0 top-full z-30 mt-1 grid w-md grid-cols-[8rem_1fr] gap-x-3 gap-y-1 rounded border border-line bg-panel p-3">
              {HELP.map(([term, text]) => (
                <div key={term} className="contents">
                  <dt className="font-semibold">{term}</dt>
                  <dd className="text-muted">{text}</dd>
                </div>
              ))}
            </dl>
          )}
        </div>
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
