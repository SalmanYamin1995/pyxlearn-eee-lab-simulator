import { parseCircuit, serializeCircuit } from '../engine/io'
import type { Circuit } from '../engine/types'
import { EXPERIMENTS } from './experiments'
import { released, useLab } from './store'

export const SAVE_KEY = 'eee-lab-circuit'
export const EXPERIMENT_KEY = 'eee-lab-experiment'
const SAVE_DELAY = 500
/** Far more than any real circuit, so a crafted link cannot fill the memory. */
const MAX_LINK_BYTES = 2e6

export type Store = Pick<Storage, 'getItem' | 'setItem'>

const packed = (c: Circuit) => serializeCircuit({ components: released(c.components), wires: c.wires })

/** Put back the circuit from the last visit. */
export function openSaved(store: Store): boolean {
  try {
    const text = store.getItem(SAVE_KEY)
    if (!text) return false
    useLab.getState().load(parseCircuit(text))
    useLab.setState({ past: [], future: [] })
    return true
  } catch {
    return false // blocked storage or a damaged save: start from the example
  }
}

/** Put back the experiment that was open, and everything typed into them. */
export function openExperiment(store: Store): void {
  try {
    const { experiment, answers } = JSON.parse(store.getItem(EXPERIMENT_KEY) ?? '{}')
    const kept = EXPERIMENTS.filter((e) => Array.isArray(answers?.[e.id])).map((e) => [e.id, answers[e.id].map(String)])
    useLab.getState().set({
      experiment: EXPERIMENTS.some((e) => e.id === experiment) ? experiment : null,
      answers: Object.fromEntries(kept),
    })
  } catch {
    // Nothing usable: start with none open.
  }
}

/** Save the circuit shortly after each change. The returned function stops, saving anything still waiting. */
export function startAutosave(store: Store): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  const save = () => {
    if (timer === undefined) return
    clearTimeout(timer)
    timer = undefined
    try {
      const s = useLab.getState()
      store.setItem(SAVE_KEY, packed(s))
      store.setItem(EXPERIMENT_KEY, JSON.stringify({ experiment: s.experiment, answers: s.answers }))
    } catch {
      // Private windows and full disks cannot save; the lab still works.
    }
  }
  const unsubscribe = useLab.subscribe((s, previous) => {
    if ((['components', 'wires', 'experiment', 'answers'] as const).every((k) => s[k] === previous[k])) return
    clearTimeout(timer)
    timer = setTimeout(save, SAVE_DELAY)
  })
  const target = typeof window === 'undefined' ? null : window
  target?.addEventListener('pagehide', save)
  return () => {
    target?.removeEventListener('pagehide', save)
    unsubscribe()
    save()
  }
}

/** The circuit as compressed text that can go in a web address. */
export async function encodeCircuit(c: Circuit): Promise<string> {
  const stream = new Blob([packed(c)]).stream().pipeThrough(new CompressionStream('deflate-raw'))
  const bytes = new Uint8Array(await new Response(stream).arrayBuffer())
  let text = ''
  for (const b of bytes) text += String.fromCharCode(b)
  return btoa(text).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '')
}

export async function decodeCircuit(code: string): Promise<Circuit> {
  const bytes = Uint8Array.from(atob(code.replaceAll('-', '+').replaceAll('_', '/')), (c) => c.charCodeAt(0))
  const reader = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
  const decoder = new TextDecoder()
  let text = ''
  let size = 0
  for (;;) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > MAX_LINK_BYTES) {
      await reader.cancel()
      throw new Error('too large')
    }
    text += decoder.decode(value, { stream: true })
  }
  return parseCircuit(text + decoder.decode())
}

/** Open the circuit in a shared address, on top of whatever is on the bench. */
export async function openShared(hash: string): Promise<boolean> {
  if (!hash.startsWith('#c=')) return false
  const lab = useLab.getState()
  try {
    lab.load(await decodeCircuit(hash.slice(3)))
    lab.set({ notice: 'Opened a shared circuit. Undo goes back to yours.' })
    return true
  } catch {
    lab.set({ message: 'This link does not hold a circuit that can be opened.' })
    return false
  }
}

export const shareLink = async (c: Circuit, page: string) => `${page.split('#')[0]}#c=${await encodeCircuit(c)}`

/** Restore the last visit, open a shared link if there is one, and keep saving from then on. */
export async function startSession(): Promise<void> {
  let store: Store | null = null
  try {
    store = window.localStorage
  } catch {
    // Storage is switched off.
  }
  if (store) {
    openSaved(store)
    openExperiment(store)
    startAutosave(store)
  }
  const open = async () => {
    if (!location.hash.startsWith('#c=')) return
    const { hash } = location
    // Dropped from the address, so that a reload brings back later edits and not the link again.
    history.replaceState(null, '', location.pathname + location.search)
    await openShared(hash)
  }
  window.addEventListener('hashchange', open)
  await open()
}
