import { useEffect } from 'react'
import { GraphPanel } from './components/plot/GraphPanel'
import { ScopePanel } from './components/equipment/ScopeScreen'
import { BenchOverlay } from './components/workbench/BenchOverlay'
import { ContextMenu } from './components/workbench/ContextMenu'
import { Inspector } from './components/workbench/Inspector'
import { PartsList } from './components/workbench/PartsList'
import { Toolbar } from './components/workbench/Toolbar'
import { SideColumn } from './components/workbench/SideColumn'
import { Workbench } from './components/workbench/Workbench'
import { selectedIds, sim, useLab } from './state/store'

/** Runs the simulation in real time and drives the continuity beeper. */
function useSimulationLoop() {
  useEffect(() => {
    let last = performance.now()
    let request = 0
    let audio: { ctx: AudioContext; gain: GainNode } | null = null
    const loop = (now: number) => {
      request = requestAnimationFrame(loop)
      const lab = useLab.getState()
      const elapsed = Math.min(0.05, (now - last) / 1000)
      last = now
      if (lab.running && elapsed > 0) {
        sim.advance(elapsed)
        lab.tick()
      }
      const beep = lab.sound && lab.running && lab.components.some((c) => sim.readings[c.id]?.beep)
      if (beep && !audio) {
        try {
          const ctx = new AudioContext()
          const gain = ctx.createGain()
          const tone = ctx.createOscillator()
          tone.frequency.value = 2000
          tone.connect(gain).connect(ctx.destination)
          tone.start()
          audio = { ctx, gain }
        } catch {
          // Ignore blocked audio contexts in restricted environments.
        }
      }
      if (audio) {
        if (beep && audio.ctx.state === 'suspended') audio.ctx.resume().catch(() => {})
        audio.gain.gain.value = beep ? 0.06 : 0
      }
    }
    request = requestAnimationFrame(loop)
    return () => {
      cancelAnimationFrame(request)
      audio?.ctx.close()
    }
  }, [])
}

function useShortcuts() {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null
      // An open dialog has the keyboard: nothing typed in it should reach the parts behind.
      if (target?.closest?.('dialog') || document.querySelector('dialog[open]')) return
      const lab = useLab.getState()
      // These belong to the bench everywhere but in a box being typed in. A focused dropdown or slider
      // has no text of its own: left to itself, Ctrl+A there would select the whole page's.
      // On a non-Latin keyboard layout e.key is that layout's letter, so fall back to which key was pressed.
      const letter = /^[a-z]$/i.test(e.key) ? e.key.toLowerCase() : (e.code ?? '').replace('Key', '').toLowerCase()
      const combo = (e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey ? letter : ''
      const inTextBox = Boolean(target?.closest?.('textarea, input:not([type=range], [type=checkbox], [type=file])'))
      if (['a', 'c', 'v', 'd'].includes(combo)) {
        if (inTextBox) return
        // Text the user has picked out on the page is still theirs to copy.
        if (combo === 'c' && (window.getSelection()?.toString() || !selectedIds(lab.selected).length)) return
        e.preventDefault() // Ctrl+D would otherwise bookmark the page
        target?.blur?.() // so that Delete and Escape reach the bench next
        if (combo === 'a') lab.selectAll()
        else if (combo === 'c') lab.copy()
        else if (combo === 'v') lab.paste()
        else lab.duplicate()
        return
      }
      if (inTextBox) return
      // Redo is Ctrl+Y, or Ctrl+Shift+Z as on a Mac.
      const redo = combo === 'y' || ((e.ctrlKey || e.metaKey) && !e.altKey && e.shiftKey && letter === 'z')
      if (combo === 'z' || redo) {
        e.preventDefault()
        if (redo) lab.redo()
        else lab.undo()
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && !e.ctrlKey && !e.metaKey && !e.altKey) lab.removeSelected()
      else if (e.key === 'Escape') {
        lab.cancelWire()
        lab.select(null)
      } else if (letter === 'r' && !e.ctrlKey && !e.metaKey && !e.altKey && !e.shiftKey && lab.selected?.kind === 'comp' && !lab.selected.others) {
        lab.rotate(lab.selected.id)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])
}

export default function App() {
  useSimulationLoop()
  useShortcuts()
  const scope = useLab((s) => s.components.find((c) => c.id === s.scopeId))
  return (
    <>
      <div role="alert" className="fixed inset-0 z-50 hidden flex-col items-center justify-center gap-3 bg-mat p-8 text-center small-screen:flex">
        <h1 className="text-xl font-semibold">This screen is too small for the lab</h1>
        <p className="max-w-sm text-muted">Please visit this site on a laptop or PC. If you are already on one, maximise the window or zoom out.</p>
      </div>
      {/* Hidden rather than removed, so a narrowed window keeps the bench as it was. */}
      <div className="flex h-full flex-col small-screen:invisible small-screen:fixed small-screen:inset-0 small-screen:overflow-hidden">
        <Toolbar />
        <div className="flex min-h-0 flex-1">
          <SideColumn />
          <main className="relative flex min-h-0 min-w-0 flex-1">
            <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
              <div className="relative min-h-0 flex-1">
                <Workbench />
                <BenchOverlay />
                <PartsList />
                <ContextMenu />
                <Inspector />
              </div>
              <GraphPanel />
            </div>
            {scope && <ScopePanel c={scope} />}
          </main>
        </div>
      </div>
    </>
  )
}
