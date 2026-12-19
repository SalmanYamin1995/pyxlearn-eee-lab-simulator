import { useEffect } from 'react'
import { ScopePanel } from './components/equipment/ScopeScreen'
import { Inspector } from './components/workbench/Inspector'
import { Toolbar } from './components/workbench/Toolbar'
import { Tray } from './components/workbench/Tray'
import { Workbench } from './components/workbench/Workbench'
import { sim, useLab } from './state/store'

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
      const beep = lab.sound && lab.running && Object.values(sim.readings).some((r) => r.beep)
      if (beep && !audio) {
        const ctx = new AudioContext()
        const gain = ctx.createGain()
        const tone = ctx.createOscillator()
        tone.frequency.value = 2000
        tone.connect(gain).connect(ctx.destination)
        tone.start()
        audio = { ctx, gain }
      }
      if (audio) audio.gain.gain.value = beep ? 0.06 : 0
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
      if ((e.target as Element).closest('input, select, textarea')) return
      const lab = useLab.getState()
      if (e.key === 'Delete' || e.key === 'Backspace') lab.removeSelected()
      else if (e.key === 'Escape') {
        lab.cancelWire()
        lab.select(null)
      } else if (e.key.toLowerCase() === 'r' && !e.ctrlKey && !e.metaKey && lab.selected?.kind === 'comp') {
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
    <div className="flex h-full flex-col">
      <Toolbar />
      <div className="flex min-h-0 flex-1">
        <Tray />
        <main className="relative flex min-w-0 flex-1 flex-col">
          <div className="relative min-h-0 flex-1">
            <Workbench />
            <Inspector />
          </div>
          {scope && <ScopePanel c={scope} />}
        </main>
      </div>
    </div>
  )
}
