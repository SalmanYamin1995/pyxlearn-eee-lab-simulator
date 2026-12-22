import { useState } from 'react'
import { CATALOG } from '../../engine/catalog'
import type { ComponentType } from '../../engine/types'
import { useLab } from '../../state/store'
import { ComponentInfo } from './ComponentInfo'
import { GEOMETRY } from './geometry'
import { PartIcon } from './Icons'
import { DRAG_TYPE } from './Workbench'

const GROUPS: [string, ComponentType[]][] = [
  ['Prototyping', ['breadboard']],
  ['Sources', ['dcSupply', 'funcGen']],
  ['Passives', ['resistor', 'pot', 'capacitor', 'inductor']],
  ['Diodes', ['diode', 'zener', 'led']],
  ['Switches', ['spst', 'spdt', 'dpst', 'dpdt', 'pushNO', 'pushNC']],
  ['Loads', ['lampBoard']],
  ['Instruments', ['multimeter', 'ammeter', 'voltmeter', 'scope']],
]

/** Click-to-place: the middle of the visible bench, nudged until the spot is free. */
function place(type: ComponentType) {
  const { view, components, add } = useLab.getState()
  const sizeOf = (t: ComponentType, rot: number, scale = 1) => {
    const { w, h } = GEOMETRY[t]
    return rot % 180 ? [h * scale, w * scale] : [w * scale, h * scale]
  }
  const [nw, nh] = sizeOf(type, 0)
  const overlaps = (px: number, py: number) =>
    components.some((c) => {
      const [cw, ch] = sizeOf(c.type, c.rot, c.scale ?? 1)
      return Math.abs(c.x - px) < (cw + nw) / 2 + 20 && Math.abs(c.y - py) < (ch + nh) / 2 + 20
    })
  let x = -view.x / view.k
  let y = -view.y / view.k
  for (let tries = 0; tries < 60 && overlaps(x, y); tries++) {
    x += 60
    y += 60
  }
  add(type, x, y)
}

export function Tray() {
  const [info, setInfo] = useState<ComponentType | null>(null)
  return (
    <aside className="min-h-0 flex-1 overflow-y-auto p-2" aria-label="Equipment">
      <p className="mb-3 text-xs text-muted">Click a part to place it, or drag it onto the bench.</p>
      {GROUPS.map(([name, types]) => (
        <div key={name} className="mb-3">
          <h2 className="mb-1 text-sm font-semibold">{name}</h2>
          {types.map((type) => (
            <div key={type} className="mb-1 flex gap-1">
              <button draggable className="btn flex min-w-0 flex-1 cursor-grab items-center gap-2 text-left leading-tight" onClick={() => place(type)}
                onDragStart={(e) => e.dataTransfer.setData(DRAG_TYPE, type)}>
                <PartIcon type={type} />
                {CATALOG[type].name}
              </button>
              <button className="btn shrink-0 px-1.5! text-muted" aria-haspopup="dialog" aria-label={`About ${CATALOG[type].name}`}
                title={`About ${CATALOG[type].name}`} onClick={() => setInfo(type)}>
                <svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true">
                  <circle cx="8" cy="8" r="6.5" />
                  <path d="M8 7.2V11.5M8 4.6v.3" strokeLinecap="round" />
                </svg>
              </button>
            </div>
          ))}
        </div>
      ))}
      {info && <ComponentInfo type={info} onClose={() => setInfo(null)} />}
    </aside>
  )
}
