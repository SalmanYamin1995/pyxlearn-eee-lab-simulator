import { useEffect, useRef } from 'react'
import { CATALOG } from '../../engine/catalog'
import type { ComponentType } from '../../engine/types'
import { COMPONENT_HELP } from './componentHelp'
import { PartIcon } from './Icons'

/** A modal explaining one kind of part. The dialog element handles focus and Escape itself. */
export function ComponentInfo({ type, onClose }: { type: ComponentType; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null)
  useEffect(() => {
    const el = dialog.current!
    if (!el.open) el.showModal()
  }, [])
  const { what, use, example } = COMPONENT_HELP[type]

  return (
    <dialog ref={dialog} aria-labelledby="component-info-title" onClose={onClose}
      // A click on the backdrop lands on the dialog itself, never on what is inside it.
      onClick={(e) => e.target === e.currentTarget && e.currentTarget.close()}
      className="m-auto max-h-[85vh] w-lg max-w-[calc(100%-2rem)] select-text overflow-y-auto rounded border border-line bg-panel text-sm text-[#e8ecee] backdrop:bg-black/60">
      <div className="p-4">
        <div className="mb-3 flex items-center gap-2">
          <PartIcon type={type} />
          <h2 id="component-info-title" className="flex-1 text-base font-semibold">{CATALOG[type].name}</h2>
          <button className="btn" aria-label="Close" onClick={() => dialog.current!.close()}>✕</button>
        </div>
        <h3 className="mb-1 font-semibold">What it is</h3>
        <p className="mb-3 text-muted">{what}</p>
        <h3 className="mb-1 font-semibold">How to use it</h3>
        <ul className="mb-3 list-disc pl-5 text-muted">
          {use.map((line) => <li key={line}>{line}</li>)}
        </ul>
        <h3 className="mb-1 font-semibold">Example: {example.title}</h3>
        <ol className="mb-2 list-decimal pl-5 text-muted">
          {example.steps.map((line) => <li key={line}>{line}</li>)}
        </ol>
        <p className="text-muted">{example.result}</p>
      </div>
    </dialog>
  )
}
