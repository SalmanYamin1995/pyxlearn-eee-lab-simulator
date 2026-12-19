import { useEffect, useRef, useState } from 'react'
import { signalsFor } from '../../engine/signals'
import { selectedIds, useLab } from '../../state/store'

interface Spot {
  x: number
  y: number
  /** where on the bench to paste, when the click was on the bench itself */
  at?: [number, number]
}

const WIDTH = 192
const HEIGHT = 210

/** The part an element belongs to: its drawing, its row in the list, or one of its terminals. */
function partAt(el: Element): string | undefined {
  const part = el.closest('[data-part]')?.getAttribute('data-part')
  if (part) return part
  const terminal = el.closest('[data-terminal]')?.getAttribute('data-terminal')
  return terminal?.slice(0, terminal.lastIndexOf('.'))
}

/** Right-click menu for the bench and the parts list. */
export function ContextMenu() {
  const [spot, setSpot] = useState<Spot | null>(null)
  const menu = useRef<HTMLDivElement>(null)
  const selected = useLab((s) => s.selected)
  const clipboard = useLab((s) => s.clipboard)
  const empty = useLab((s) => s.components.length === 0)

  useEffect(() => {
    const open = (e: MouseEvent) => {
      const el = e.target as Element
      const bench = el.closest('svg.bench')
      if (!bench && !el.closest('[data-parts-list]')) return setSpot(null)
      e.preventDefault()
      const lab = useLab.getState()
      const id = partAt(el)
      const wireId = el.closest('[data-wire]')?.getAttribute('data-wire')
      // Right-clicking a part outside the selection picks it; inside, the whole selection is acted on.
      if (id) {
        if (!selectedIds(lab.selected).includes(id)) lab.select({ kind: 'comp', id })
      } else if (wireId) {
        lab.select({ kind: 'wire', id: wireId })
      } else {
        lab.select(null)
      }
      let at: Spot['at']
      if (bench) {
        const r = bench.getBoundingClientRect()
        const { view } = lab
        at = [(e.clientX - r.left - r.width / 2 - view.x) / view.k, (e.clientY - r.top - r.height / 2 - view.y) / view.k]
      }
      setSpot({ x: Math.min(e.clientX, innerWidth - WIDTH), y: Math.min(e.clientY, innerHeight - HEIGHT), at })
    }
    const close = () => setSpot(null)
    const outside = (e: Event) => {
      if (!menu.current?.contains(e.target as Node)) close()
    }
    const escape = (e: KeyboardEvent) => e.key === 'Escape' && close()
    window.addEventListener('contextmenu', open)
    window.addEventListener('pointerdown', outside, true)
    window.addEventListener('wheel', outside, true)
    window.addEventListener('keydown', escape)
    window.addEventListener('blur', close)
    return () => {
      window.removeEventListener('contextmenu', open)
      window.removeEventListener('pointerdown', outside, true)
      window.removeEventListener('wheel', outside, true)
      window.removeEventListener('keydown', escape)
      window.removeEventListener('blur', close)
    }
  }, [])

  if (!spot) return null
  const parts = selectedIds(selected).length > 0
  const deletable = parts || selected?.kind === 'wire'
  const lab = useLab.getState()
  const one = selectedIds(selected).length === 1 ? lab.components.find((c) => c.id === selectedIds(selected)[0]) : undefined
  const items: [label: string, keys: string, enabled: boolean, run: () => void][] = [
    ['Copy', 'Ctrl+C', parts, lab.copy],
    ['Paste', 'Ctrl+V', !!clipboard, () => lab.paste(spot.at)],
    ['Duplicate', 'Ctrl+D', parts, lab.duplicate],
    ['Delete', 'Del', deletable, lab.removeSelected],
    ['Graph', '', !!one && signalsFor(one).length > 0, () => lab.showGraph(one!.id)],
    ['Select all', 'Ctrl+A', !empty, lab.selectAll],
  ]

  return (
    <div ref={menu} role="menu" aria-label="Part actions" style={{ left: spot.x, top: spot.y, width: WIDTH }}
      className="fixed z-30 select-none rounded border border-line bg-panel p-1 text-sm shadow-lg">
      {items.map(([label, keys, enabled, run]) => (
        <button key={label} role="menuitem" disabled={!enabled}
          className="flex w-full justify-between rounded px-3 py-1 text-left hover:bg-white/10 disabled:opacity-40 disabled:hover:bg-transparent"
          onClick={() => {
            run()
            setSpot(null)
          }}>
          <span>{label}</span>
          <span className="text-muted">{keys}</span>
        </button>
      ))}
    </div>
  )
}
