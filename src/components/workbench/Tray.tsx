import { CATALOG } from '../../engine/catalog'
import type { ComponentType } from '../../engine/types'
import { useLab } from '../../state/store'
import { DRAG_TYPE } from './Workbench'

const GROUPS: [string, ComponentType[]][] = [
  ['Sources', ['dcSupply', 'funcGen']],
  ['Passives', ['resistor', 'pot']],
  ['Switches', ['spst', 'spdt', 'dpst', 'dpdt', 'pushNO', 'pushNC']],
  ['Loads', ['lampBoard']],
  ['Instruments', ['multimeter', 'ammeter', 'voltmeter', 'scope']],
]

/** Click-to-place: the middle of the visible bench, nudged until the spot is free. */
function place(type: ComponentType) {
  const { view, components, add } = useLab.getState()
  let x = -view.x / view.k
  let y = -view.y / view.k
  while (components.some((c) => Math.abs(c.x - x) < 40 && Math.abs(c.y - y) < 40)) {
    x += 60
    y += 60
  }
  add(type, x, y)
}

export function Tray() {
  return (
    <aside className="w-44 shrink-0 overflow-y-auto border-r border-line bg-panel p-2" aria-label="Equipment">
      {GROUPS.map(([name, types]) => (
        <div key={name} className="mb-3">
          <h2 className="mb-1 text-sm font-semibold">{name}</h2>
          {types.map((type) => (
            <button key={type} draggable className="btn mb-1 w-full cursor-grab text-left" onClick={() => place(type)}
              onDragStart={(e) => e.dataTransfer.setData(DRAG_TYPE, type)}>
              {CATALOG[type].name}
            </button>
          ))}
        </div>
      ))}
    </aside>
  )
}
