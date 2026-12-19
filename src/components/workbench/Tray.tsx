import { CATALOG } from '../../engine/catalog'
import type { ComponentType } from '../../engine/types'
import { useLab } from '../../state/store'
import { GEOMETRY } from './geometry'
import { PartIcon } from './Icons'
import { DRAG_TYPE } from './Workbench'

const GROUPS: [string, ComponentType[]][] = [
  ['Prototyping', ['breadboard']],
  ['Sources', ['dcSupply', 'funcGen']],
  ['Passives', ['resistor', 'pot', 'capacitor', 'inductor']],
  ['Switches', ['spst', 'spdt', 'dpst', 'dpdt', 'pushNO', 'pushNC']],
  ['Loads', ['lampBoard']],
  ['Instruments', ['multimeter', 'ammeter', 'voltmeter', 'scope']],
]

/** Click-to-place: the middle of the visible bench, nudged until the spot is free. */
function place(type: ComponentType) {
  const { view, components, add } = useLab.getState()
  const sizeOf = (t: ComponentType, rot: number) => {
    const { w, h } = GEOMETRY[t]
    return rot % 180 ? [h, w] : [w, h]
  }
  const [nw, nh] = sizeOf(type, 0)
  const overlaps = (px: number, py: number) =>
    components.some((c) => {
      const [cw, ch] = sizeOf(c.type, c.rot)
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
  return (
    <aside className="w-52 shrink-0 overflow-y-auto border-r border-line bg-panel p-2" aria-label="Equipment">
      <p className="mb-3 text-xs text-muted">Click a part to place it, or drag it onto the bench.</p>
      {GROUPS.map(([name, types]) => (
        <div key={name} className="mb-3">
          <h2 className="mb-1 text-sm font-semibold">{name}</h2>
          {types.map((type) => (
            <button key={type} draggable className="btn mb-1 flex w-full cursor-grab items-center gap-2 text-left leading-tight" onClick={() => place(type)}
              onDragStart={(e) => e.dataTransfer.setData(DRAG_TYPE, type)}>
              <PartIcon type={type} />
              {CATALOG[type].name}
            </button>
          ))}
        </div>
      ))}
    </aside>
  )
}
