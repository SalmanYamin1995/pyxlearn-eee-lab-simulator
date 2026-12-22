import { useEffect, useRef, useState } from 'react'
import { shareLink } from '../../state/persistence'
import { useLab } from '../../state/store'

/** Makes a link that holds the circuit, copies it, and shows it for browsers that do not allow copying. */
export function ShareButton() {
  const [link, setLink] = useState('')
  const [copied, setCopied] = useState(false)
  const box = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!link) return
    const onDown = (e: PointerEvent) => {
      if (!box.current?.contains(e.target as Node)) setLink('')
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLink('')
    }
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('keydown', onKey)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('keydown', onKey)
    }
  }, [link])

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
    } catch {
      setCopied(false) // not allowed here: the link is there to copy by hand
    }
  }
  const open = async () => {
    if (link) return setLink('')
    const { components, wires } = useLab.getState()
    const made = await shareLink({ components, wires }, location.href)
    setCopied(false)
    setLink(made)
    void copy(made)
  }

  return (
    <div ref={box} className="relative">
      <button className="btn" aria-expanded={!!link} title="Make a link that opens this circuit" onClick={open}>Share</button>
      {link && (
        <div className="absolute right-0 top-full z-30 mt-1 w-80 rounded border border-line bg-panel p-3">
          <label>
            <span className="mb-1 block">Anyone who opens this link gets a copy of the circuit.</span>
            <input className="field w-full" readOnly value={link} autoFocus onFocus={(e) => e.target.select()} />
          </label>
          <div className="mt-2 flex items-center gap-2">
            <button className="btn" onClick={() => copy(link)}>Copy</button>
            <span role="status" className={copied ? 'text-emerald-300' : 'text-muted'}>{copied ? '✓ Copied' : 'Or press Ctrl+C'}</span>
          </div>
        </div>
      )}
    </div>
  )
}
