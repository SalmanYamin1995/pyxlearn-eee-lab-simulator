import { PRESETS } from '../../state/presets'
import { EXPERIMENTS, mark, type Mark } from '../../state/experiments'
import { useLab } from '../../state/store'

/** Open an experiment with its circuit on the bench. The circuit before it is one undo away. */
export function startExperiment(id: string) {
  const e = EXPERIMENTS.find((o) => o.id === id)
  const preset = PRESETS.find((p) => p.name === e?.preset)
  if (!e || !preset) return
  useLab.getState().set({ experiment: id })
  useLab.getState().load(preset.circuit())
}

const VERDICT: Record<Exclude<Mark, 'blank'>, [text: string, color: string]> = {
  right: ['✓ Right', 'text-emerald-300'],
  prefix: ['✗ Check the prefix: right digits, wrong size', 'text-amber-300'],
  wrong: ['✗ Not yet', 'text-red-300'],
  unreadable: ['Type a number, such as 4.7 or 3.75m', 'text-amber-300'],
}

/** The instructions and readings of a guided experiment, beside the bench it is done on. */
export function ExperimentPanel() {
  const e = useLab((s) => EXPERIMENTS.find((o) => o.id === s.experiment))
  const answers = useLab((s) => s.answers)
  const { set, answer } = useLab.getState()
  if (!e) return null
  const marks = e.questions.map((q, k) => mark(q, answers[e.id]?.[k] ?? ''))
  const right = marks.filter((m) => m === 'right').length
  return (
    <aside className="flex min-h-0 flex-1 flex-col overflow-y-auto p-3 text-sm" aria-label="Experiment">
      <div className="mb-1 flex items-start justify-between gap-2">
        <h2 className="text-base font-semibold">{e.title}</h2>
        <button className="btn shrink-0" aria-label="Close the experiment" onClick={() => set({ experiment: null })}>✕</button>
      </div>
      <p className="mb-3 text-muted">{e.aim}</p>
      <h3 className="mb-1 font-semibold">Steps</h3>
      <ol className="mb-2 list-decimal space-y-1 pl-5">
        {e.steps.map((s) => <li key={s}>{s}</li>)}
      </ol>
      <button className="btn mb-3 self-start" title="Undo brings back what is on the bench now" onClick={() => startExperiment(e.id)}>
        Set the circuit up again
      </button>
      <h3 className="mb-1 font-semibold">Your readings <span className="font-normal text-muted">({right} of {e.questions.length} right)</span></h3>
      <ol className="space-y-3">
        {e.questions.map((q, k) => {
          const m = marks[k]
          return (
            <li key={`${e.id}-${k}`}>
              <label>
                <span className="block">{k + 1}. {q.ask}</span>
                <span className="mt-1 flex items-center gap-2">
                  <input className="field w-28" value={answers[e.id]?.[k] ?? ''} aria-describedby={`mark-${k}`}
                    onChange={(ev) => answer(e.id, k, ev.target.value)} />
                  <span className="text-muted">{q.unit}</span>
                </span>
              </label>
              <span id={`mark-${k}`} aria-live="polite">
                {m !== 'blank' && <span className={VERDICT[m][1]}>{VERDICT[m][0]}</span>}
              </span>
              {m !== 'right' && (
                <details className="text-muted">
                  <summary className="cursor-pointer">Hint</summary>
                  {q.hint}
                </details>
              )}
            </li>
          )
        })}
      </ol>
      {right === e.questions.length && (
        <div className="mt-3 rounded border border-emerald-700 p-2" role="status">
          <b className="text-emerald-300">All done.</b> {e.conclusion}
        </div>
      )}
    </aside>
  )
}
