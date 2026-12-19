import { useLab } from '../../state/store'

/** One line that always says what can be done next. */
function useHint(): string {
  const pending = useLab((s) => s.pending)
  const selected = useLab((s) => s.selected)
  const wireCount = useLab((s) => s.wires.length)
  const running = useLab((s) => s.running)
  if (pending) return 'Now click another terminal to finish the wire. Esc cancels.'
  if (selected?.kind === 'wire') return 'Wire selected. Press Delete to remove it, or pick a new colour above.'
  if (selected?.others) return 'Drag any selected part to move them all. Delete removes them, Esc clears the selection.'
  if (selected) return 'Drag to move, drag a corner to resize. R rotates, Delete removes. Exact values are in the panel on the right.'
  if (!running) return 'Paused. Press Run, or Step to move forward a little.'
  if (!wireCount) return 'Click a round terminal, then another one, to connect them with a wire.'
  return 'Turn knobs in a circle, throw switches, click terminals to wire. Drag the bench to pan, scroll to zoom.'
}

function zoom(factor: number) {
  const { view, set } = useLab.getState()
  const k = Math.min(3, Math.max(0.3, view.k * factor))
  set({ autoFit: false, view: { k, x: (view.x * k) / view.k, y: (view.y * k) / view.k } })
}

export function fitView() {
  const { set } = useLab.getState()
  set({ autoFit: false })
  requestAnimationFrame(() => set({ autoFit: true }))
}

export function BenchOverlay() {
  const hint = useHint()
  const empty = useLab((s) => s.components.length === 0)
  const k = useLab((s) => s.view.k)
  return (
    <>
      {empty && (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center text-center">
          <p className="max-w-xs text-muted">The bench is empty. Pick a part on the left, or load an example circuit from the top bar.</p>
        </div>
      )}
      <p className="pointer-events-none absolute bottom-2 left-2 max-w-[calc(100%-13rem)] rounded border border-line bg-panel/95 px-3 py-1 text-sm"
        role="status">
        {hint}
      </p>
      <div className="absolute bottom-2 right-2 flex items-center gap-1 rounded border border-line bg-panel/95 p-1 text-sm">
        <button className="btn" aria-label="Zoom out" onClick={() => zoom(1 / 1.25)}>−</button>
        <span className="readout w-12 text-center">{Math.round(k * 100)}%</span>
        <button className="btn" aria-label="Zoom in" onClick={() => zoom(1.25)}>+</button>
        <button className="btn" onClick={fitView}>Fit</button>
      </div>
    </>
  )
}
