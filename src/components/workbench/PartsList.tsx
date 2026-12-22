import { useEffect, useState, type MouseEvent } from 'react'
import type { Component } from '../../engine/types'
import { formatSI } from '../../engine/units'
import { componentName, selectedIds, useLab } from '../../state/store'
import { PartIcon } from './Icons'

/** The one setting that tells two parts of a kind apart. */
function detail(c: Component): string {
  const p = c.props
  switch (c.type) {
    case 'resistor': return formatSI(p.resistance as number, 'Ω')
    case 'pot': return formatSI(p.resistance as number, 'Ω')
    case 'capacitor': return formatSI(p.capacitance as number, 'F')
    case 'inductor': return formatSI(p.inductance as number, 'H')
    case 'dcSupply': return formatSI(p.voltage as number, 'V')
    case 'diode': return p.model as string
    case 'zener': return formatSI(p.vz as number, 'V')
    case 'led': return p.color as string
    default: return ''
  }
}

/** Everything on the bench, listed. Clicking a row jumps to that part. */
export function PartsList() {
  const components = useLab((s) => s.components)
  const selected = useLab((s) => s.selected)
  const focus = useLab((s) => s.focus)
  const toggle = useLab((s) => s.toggle)
  const selectRange = useLab((s) => s.selectRange)
  const experiment = useLab((s) => s.experiment)
  const [open, setOpen] = useState(!experiment)
  // The instructions take up room beside the bench, so give some back.
  useEffect(() => setOpen(!experiment), [experiment])
  if (!components.length) return null

  const count: Record<string, number> = {}
  // Ids keep their order; the component list itself is restacked when parts are moved.
  const rows = [...components].sort((a, b) => a.id.localeCompare(b.id)).map((c) => {
    count[c.type] = (count[c.type] ?? 0) + 1
    return { c, n: count[c.type] }
  })

  const chosen = new Set(selectedIds(selected))
  const order = rows.map((r) => r.c.id)
  /** A plain click jumps to the part; with Ctrl or Shift the view stays put while the selection grows. */
  const click = (e: MouseEvent, id: string) => {
    if (e.shiftKey) selectRange(id, order)
    else if (e.ctrlKey || e.metaKey) toggle(id)
    else focus(id)
  }

  return (
    <nav className="absolute left-3 top-3 z-10 flex max-h-[calc(100%-5rem)] w-52 flex-col select-none rounded border border-line bg-panel/95 text-sm"
      aria-label="Parts on the bench" data-parts-list>
      <button className="flex shrink-0 items-center justify-between px-3 py-1.5 font-semibold" aria-expanded={open}
        onClick={() => setOpen(!open)}>
        <span>On the bench ({components.length})</span>
        <span aria-hidden="true">{open ? '▾' : '▸'}</span>
      </button>
      {open && (
        <ul className="min-h-0 overflow-y-auto border-t border-line p-1">
          {rows.map(({ c, n }) => {
            const active = chosen.has(c.id)
            return (
              <li key={c.id}>
                <button className={`flex w-full items-center gap-2 rounded px-2 py-1 text-left leading-tight hover:bg-white/10 ${active ? 'bg-amber-400/20' : ''}`}
                  data-part={c.id} aria-current={active} onClick={(e) => click(e, c.id)}>
                  <PartIcon type={c.type} />
                  <span className="min-w-0 flex-1">
                    {componentName(c)}{count[c.type] > 1 ? ` ${n}` : ''}
                    {detail(c) && <span className="readout block text-xs text-muted">{detail(c)}</span>}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </nav>
  )
}
