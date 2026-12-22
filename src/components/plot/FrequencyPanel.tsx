import { useMemo, useRef, useState } from 'react'
import type { Channel } from '../../engine/models'
import { landmarks, logSpace } from '../../engine/response'
import { signalsFor } from '../../engine/signals'
import type { Component } from '../../engine/types'
import { sim, useLab } from '../../state/store'
import { responseCsv } from './chart'
import { downloadCsv, downloadPng, downloadSvg } from './export'
import { FrequencyChart, hertz } from './FrequencyChart'
import { ModeTabs, partNames, useSize } from './shared'
import type { ThemeName } from './theme'

const DECADES = [1, 10, 100, 1e3, 1e4, 1e5, 1e6]
const POINTS = 401

interface Option {
  /** component id, space, signal id */
  value: string
  label: string
}

/** What a student most likely wants to see: a second probe, else a meter, else the last passive part. */
function likelyOutput(components: Component[]): string {
  const last = (...types: Component['type'][]) => components.filter((c) => types.includes(c.type)).at(-1)
  const scope = last('scope')
  if (scope) return `${scope.id} ch2.v`
  const part = last('voltmeter') ?? last('capacitor') ?? last('resistor', 'inductor')
  return part ? `${part.id} v` : ''
}

const trace = (value: string) => {
  const [comp, signal] = value.split(' ')
  return { comp, signal }
}

/** Dock showing how the circuit passes each frequency from one point to another. */
export function FrequencyPanel() {
  const components = useLab((s) => s.components)
  const wires = useLab((s) => s.wires)
  // A lamp warming up or a part burning out also changes the response, so look again now and then.
  const age = useLab((s) => Math.floor(s.frame / 30))
  const { closeGraph } = useLab.getState()
  const [large, setLarge] = useState(false)
  const [theme, setTheme] = useState<ThemeName>('dark')
  const [chosen, setChosen] = useState({ source: '', input: '', output: '' })
  const [from, setFrom] = useState(10)
  const [to, setTo] = useState(1e5)
  const [body, size] = useSize()
  const svg = useRef<SVGSVGElement>(null)

  const names = partNames(components)
  const sorted = [...components].sort((a, b) => a.id.localeCompare(b.id))
  const sources: Option[] = sorted.filter((c) => c.type === 'funcGen').flatMap((c) =>
    (['', '2'] as const).filter((ch) => c.props.power !== false && c.props[`on${ch}`])
      .map((ch) => ({ value: `${c.id} ${ch || 1}`, label: `${names.get(c.id)} CH${ch || 1}` })))
  const signals: Option[] = sorted.flatMap((c) => signalsFor(c).filter((x) => x.unit === 'V')
    .map((x) => ({ value: `${c.id} ${x.id}`, label: `${names.get(c.id)}: ${x.label}` })))

  // A choice lasts as long as the part it names; without one, start from the likely ones.
  const pick = (value: string, options: Option[], otherwise: string) =>
    [value, otherwise].find((v) => options.some((o) => o.value === v)) ?? options[0]?.value ?? ''
  const source = pick(chosen.source, sources, '')
  const [generator, channel] = source.split(' ')
  const input = pick(chosen.input, signals, `${generator} ch${channel}.v`)
  const output = pick(chosen.output, signals, likelyOutput(components))

  const points = useMemo(
    () => (source && input && output
      ? sim.response({ comp: generator, channel: (channel === '2' ? '2' : '') as Channel }, trace(input), trace(output), logSpace(from, to, POINTS))
      : []),
    [components, wires, age, source, input, output, from, to],
  )
  const marks = useMemo(() => landmarks(points), [points])
  const empty = !points.length

  const choose = (label: string, key: keyof typeof chosen, value: string, options: Option[]) => (
    <label className="flex items-center gap-1">
      <span className="text-muted">{label}</span>
      <select className="field max-w-48" value={value} disabled={!options.length}
        onChange={(e) => setChosen({ ...chosen, [key]: e.target.value })}>
        {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
      </select>
    </label>
  )
  const limit = (label: string, value: number, options: number[], change: (f: number) => void) => (
    <label className="flex items-center gap-1">
      <span className="text-muted">{label}</span>
      <select className="field" value={value} onChange={(e) => change(Number(e.target.value))}>
        {options.map((f) => <option key={f} value={f}>{hertz(f).replace(/\.0+ /, ' ')}</option>)}
      </select>
    </label>
  )

  return (
    <section aria-label="Graphs"
      className={`flex flex-col border-line bg-panel text-sm ${large ? 'absolute inset-3 z-20 rounded border' : 'h-[46%] min-h-64 shrink-0 border-t'}`}>
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1 p-2">
        <ModeTabs />
        {sources.length > 1 && choose('Sweep', 'source', source, sources)}
        {choose('Input', 'input', input, signals)}
        {choose('Output', 'output', output, signals)}
        {limit('From', from, DECADES.filter((f) => f < to), setFrom)}
        {limit('to', to, DECADES.filter((f) => f > from), setTo)}
        <div className="ml-auto flex items-center gap-1">
          <button className="btn" title="Background of the graph and of saved pictures"
            onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}>{theme === 'dark' ? 'Light' : 'Dark'}</button>
          <span className="ml-1 text-muted">Export</span>
          <button className="btn" disabled={empty} onClick={() => svg.current && downloadPng(svg.current)}>PNG</button>
          <button className="btn" disabled={empty} onClick={() => svg.current && downloadSvg(svg.current)}>SVG</button>
          <button className="btn" disabled={empty} onClick={() => downloadCsv(responseCsv(points))}>CSV</button>
          <button className="btn ml-1" onClick={() => setLarge(!large)}>{large ? 'Dock' : 'Enlarge'}</button>
          <button className="btn" onClick={closeGraph}>Close</button>
        </div>
      </div>
      {marks && (
        <p className="readout px-2 pb-1 text-xs">
          Highest gain {marks.peak.gainDb.toFixed(2)} dB at {hertz(marks.peak.f)}
          <span className="text-muted"> · </span>
          {marks.cutoffs.length ? `3 dB below that at ${marks.cutoffs.map(hertz).join(' and ')}` : 'no −3 dB point in this range'}
          {components.some((c) => ['diode', 'zener', 'led'].includes(c.type)) && (
            <span className="block text-muted">For small signals: each diode counts as the resistance it has at its DC bias, very high when unbiased.</span>
          )}
        </p>
      )}
      <div ref={body} className="relative min-h-0 flex-1 overflow-x-hidden overflow-y-auto">
        {!empty && size.width > 0 && (
          <div className="absolute inset-x-0 top-0">
            <FrequencyChart svgRef={svg} points={points} marks={marks} from={from} to={to} theme={theme}
              width={size.width} height={Math.max(200, size.height)} />
          </div>
        )}
        {empty && (
          <p className="pointer-events-none absolute inset-0 flex items-center justify-center p-4 text-center text-muted">
            {sources.length
              ? 'Nothing from the generator reaches these points. Check the wiring, or pick another input or output.'
              : 'Put a function generator on the bench and switch an output on to sweep its frequency.'}
          </p>
        )}
      </div>
    </section>
  )
}
