import { useEffect, useState } from 'react'
import { useLab } from '../../state/store'
import { ExperimentPanel } from './ExperimentPanel'
import { Tray } from './Tray'

/** Left column: the parts tray, sharing its place with the experiment when one is open. */
export function SideColumn() {
  const experiment = useLab((s) => s.experiment)
  const [parts, setParts] = useState(false)
  useEffect(() => setParts(false), [experiment])
  return (
    <div className={`flex shrink-0 flex-col border-r border-line bg-panel ${experiment ? 'w-72' : 'w-52'}`}>
      {experiment && (
        <div className="flex gap-1 border-b border-line p-2 text-sm" role="group" aria-label="Left column">
          <button className="btn flex-1" aria-pressed={!parts} onClick={() => setParts(false)}>Experiment</button>
          <button className="btn flex-1" aria-pressed={parts} onClick={() => setParts(true)}>Parts</button>
        </div>
      )}
      {experiment && !parts ? <ExperimentPanel /> : <Tray />}
    </div>
  )
}
