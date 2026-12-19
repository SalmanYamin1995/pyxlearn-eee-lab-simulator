import { useState } from 'react'
import { waveform, type Channel } from '../../engine/models'
import type { Component, Props } from '../../engine/types'
import { useLab } from '../../state/store'
import { applyKey, parseMemory, PARAMS, toMemory, UNITS, WAVE_NAMES, type Param } from './funcGenPanel'
import { Encoder, INK, Key, Label, Press } from './parts'
import type { EquipmentProps } from './types'

const YELLOW = '#ffd83d'
const BLUE = '#62c4ea'
const SCREEN = '#171c22'
const PANEL = '#2a323b'
const TEXT = '#e9eef2'
const DIM = '#6d7781'

type View = 'wave' | 'param' | 'utility' | 'store'

/** One or two periods of the present setting, drawn by the same function that drives the circuit. */
function tracePath(c: Component, ch: Channel, x: number, y: number, w: number, h: number): string {
  const still = { ...c, props: { ...c.props, [`freq${ch}`]: 1, [`offset${ch}`]: 0, [`vpp${ch}`]: 2 } }
  return Array.from({ length: 121 }, (_, k) => {
    const v = waveform(still, k / 60, ch)
    return `${k ? 'L' : 'M'}${(x + (w * k) / 120).toFixed(1)} ${(y - (v * h) / 2).toFixed(1)}`
  }).join(' ')
}

const ICONS: Record<string, string> = {
  sine: 'M-11 0 C-7 -11 -3 -11 0 0 S7 11 11 0',
  square: 'M-11 7 H-7 V-7 H1 V7 H9 V-7 H11',
  triangle: 'M-11 6 L-4 -7 L4 7 L11 -5',
  ramp: 'M-11 7 L2 -7 V7 H11',
  pulse: 'M-11 7 H-5 V-7 H1 V7 H11',
  noise: 'M-11 2 l2 -7 l2 10 l2 -12 l2 13 l2 -8 l2 6 l2 -11 l2 12 l2 -7 l2 4 l2 -2',
  dc: 'M-11 0 H11',
  arb: 'M-11 4 C-6 -12 -2 -8 1 1 S8 8 11 -3',
  more: 'M-8 0 h0.1 M0 0 h0.1 M8 0 h0.1',
}

export function FuncGen({ c, reading }: EquipmentProps) {
  const setProps = useLab((s) => s.setProps)
  const raw = c.props as { power: boolean; memory: string; on: boolean; on2: boolean }
  const [ch, setCh] = useState<Channel>('')
  /** The selected channel's settings under their plain names. */
  const p = {
    ...raw,
    on: ch ? raw.on2 : raw.on,
    wave: c.props[`wave${ch}`] as string,
    ...(Object.fromEntries(PARAMS.map((q) => [q.id, c.props[q.id + ch]])) as Record<Param, number>),
  }
  const color = ch ? BLUE : YELLOW
  const [view, setView] = useState<View>('wave')
  const [sel, setSel] = useState<Param>('freq')
  const [entry, setEntry] = useState<string | null>(null)
  const [digits, setDigits] = useState<Record<Param, number>>({ freq: 1, vpp: -1, offset: -1, phase: 0, duty: 0 })

  const live = p.power
  const params = PARAMS.filter((q) => q.id !== 'duty' || p.wave === 'pulse')
  const current = params.find((q) => q.id === sel) ?? params[0]
  /** Writes to the selected channel; the stored setting is shared by both. */
  const put = (patch: Props) =>
    live && setProps(c.id, Object.fromEntries(Object.entries(patch).map(([k, v]) => [k === 'memory' ? k : k + ch, v])))
  const choose = (next: Channel) => () => {
    if (!live) return
    setEntry(null)
    setCh(next)
  }
  const clamp = (v: number) => Math.min(current.max, Math.max(current.min, Math.round(v * 1e4) / 1e4))

  const pick = (id: Param) => {
    setSel(id)
    setEntry(null)
  }
  const type = (key: string) => live && setEntry((text) => applyKey(text, key))
  const commit = (scale: number) => {
    const trimmed = entry?.trim() ?? ''
    const n = Number(trimmed)
    if (trimmed !== '' && trimmed !== '-' && Number.isFinite(n)) put({ [current.id]: clamp(n * scale) })
    setEntry(null)
  }
  const nudge = (clicks: number) => {
    setEntry(null)
    put({ [current.id]: clamp(p[current.id] + clicks * 10 ** digits[current.id]) })
  }
  const shift = (by: number) =>
    live && setDigits((d) => ({ ...d, [current.id]: Math.min(3, Math.max(-3, d[current.id] + by)) }))
  const show = (next: View) => () => {
    if (!live) return
    setEntry(null)
    setView(next)
  }

  const waveName = WAVE_NAMES[p.wave] ?? p.wave
  const step = Number((10 ** digits[current.id]).toPrecision(1))
  const softkeys: [string, (() => void) | undefined][] = [
    ...PARAMS.map((q): [string, (() => void) | undefined] => [
      `Select ${q.name}`, params.includes(q) ? () => pick(q.id) : undefined,
    ]),
    ['Show waveform menu', show('wave')],
    ['Next parameter', () => pick(params[(params.indexOf(current) + 1) % params.length].id)],
  ]

  return (
    <g>
      {/* rubber corner guards */}
      {[-280, 262].map((x) => (
        <g key={x} fill="#b9bdc1" stroke="#8c9196" pointerEvents="none">
          <rect x={x} y={-145} width={18} height={52} rx={6} />
          <rect x={x} y={93} width={18} height={52} rx={6} />
        </g>
      ))}
      <Label x={-222} y={-131} anchor="start" size={12} weight={700}>Function generator</Label>

      {/* USB port and power */}
      <rect x={-255} y={-52} width={15} height={42} rx={2} fill="#b9bdc1" stroke="#6d7277" />
      <rect x={-251} y={-47} width={7} height={32} fill="#22272b" />
      <Label x={-247} y={1} size={8}>USB</Label>
      <Press label={live ? 'Power off' : 'Power on'}
        onPress={() => { setEntry(null); setProps(c.id, live ? { power: false, on: false, on2: false } : { power: true }) }}>
        <circle cx={-247} cy={82} r={11} fill="#fbfbfa" stroke="#8c9196" />
        <path d="M-250.5 79 a5 5 0 1 0 7 0 M-247 76 v6" fill="none" stroke={live ? '#2e9e46' : '#80868b'} strokeWidth={1.8}
          strokeLinecap="round" />
      </Press>

      {/* screen */}
      <rect x={-230} y={-122} width={272} height={234} rx={8} fill="#3a4046" />
      <rect x={-224} y={-116} width={260} height={222} fill={live ? SCREEN : '#07090a'} />
      {live && (
        <g>
          {([['', 'CH1', -220, YELLOW], ['2', 'CH2', -170, BLUE]] as const).map(([id, name, x, tab]) => (
            <Press key={name} label={`Show ${name} settings`} onPress={choose(id)}>
              <path d={`M${x} -100 v-10 q0 -4 4 -4 h38 q4 0 4 4 v10 Z`} fill={ch === id ? tab : PANEL} />
              <Label x={x + 23} y={-106} size={10} weight={700} fill={ch === id ? INK : tab}>{name}</Label>
            </Press>
          ))}
          <Label x={-116} y={-106} anchor="start" size={10} fill={TEXT}>High Z</Label>
          <path d="M-224 -99.5 H36" stroke={color} />

          {params.map((q, i) => (
            <Press key={q.id} label={`${q.name} ${q.show(p[q.id])}`} onPress={() => pick(q.id)}>
              <rect x={-221} y={-95 + 36 * i} width={104} height={33} rx={3}
                fill={q === current ? PANEL : 'transparent'} />
              <Label x={-216} y={-87 + 36 * i} anchor="start" size={9} fill={TEXT}>{q.name}</Label>
              <text className="readout" x={-214} y={-71 + 36 * i} fontSize={q === current && entry !== null ? 13 : 12.5}
                fill={color} dominantBaseline="middle">
                {q === current && entry !== null ? `${entry}_` : q.show(p[q.id])}
              </text>
            </Press>
          ))}

          <rect x={-112} y={-95} width={144} height={179} fill={PANEL} />
          <Label x={-40} y={-86} size={10} fill={TEXT}>
            {entry !== null ? 'Unit' : view === 'wave' ? 'Waveform' : view === 'param' ? 'Parameters' : view === 'utility' ? 'Utility' : 'Store / recall'}
          </Label>

          {entry !== null ? (
            <g>
              {[...UNITS[current.id], ['Cancel', 0] as const].map(([unit, scale], i) => (
                <Key key={unit} x={-86} y={-70 + 30 * i} w={92} h={22} label={unit}
                  onPress={() => (scale ? commit(scale) : setEntry(null))} />
              ))}
            </g>
          ) : view === 'wave' ? (
            [...Object.keys(WAVE_NAMES), 'arb', 'more'].map((id, i) => {
              const x = -88 + 48 * (i % 3)
              const y = -60 + 52 * Math.floor(i / 3)
              const name = WAVE_NAMES[id] ?? (id === 'arb' ? 'Arb' : 'More')
              const active = p.wave === id
              return (
                <Press key={id} label={name} onPress={WAVE_NAMES[id] ? () => put({ wave: id }) : undefined}>
                  <rect x={x - 22} y={y - 18} width={44} height={46} rx={3} fill="transparent"
                    stroke={active ? color : 'none'} strokeWidth={1.5} />
                  <path d={ICONS[id]} transform={`translate(${x} ${y - 2})`} fill="none" stroke={active ? color : TEXT}
                    strokeWidth={id === 'more' ? 3 : 1.5} strokeLinecap="round" strokeLinejoin="round" />
                  <Label x={x} y={y + 19} size={9} fill={active ? color : TEXT}>{name}</Label>
                </Press>
              )
            })
          ) : view === 'param' ? (
            <g>
              <path d="M-104 -20 H24" stroke={DIM} strokeDasharray="3 3" />
              <path d={tracePath(c, ch, -104, -20, 128, 80)} fill="none" stroke={color} strokeWidth={1.5} />
              <Label x={-40} y={36} size={10} fill={TEXT}>{`Period ${Number((1000 / p.freq).toPrecision(4))} ms`}</Label>
              <Label x={-40} y={54} size={10} fill={TEXT}>{`High ${(p.offset + p.vpp / 2).toFixed(2)} V`}</Label>
              <Label x={-40} y={70} size={10} fill={TEXT}>{`Low ${(p.offset - p.vpp / 2).toFixed(2)} V`}</Label>
            </g>
          ) : view === 'utility' ? (
            <g>
              {['Load: High Z', 'Output impedance: 50 Ω', `CH1 ${raw.on ? 'on' : 'off'}, CH2 ${raw.on2 ? 'on' : 'off'}`].map((line, i) => (
                <Label key={line} x={-40} y={-50 + 24 * i} size={10} fill={TEXT}>{line}</Label>
              ))}
            </g>
          ) : (
            <g>
              <Key x={-86} y={-60} w={92} h={24} label="Store setting" onPress={() => put({ memory: toMemory(p) })} />
              <Key x={-86} y={-26} w={92} h={24} label="Recall setting"
                onPress={p.memory ? () => put(parseMemory(p.memory)) : undefined} />
              <Label x={-40} y={20} size={10} fill={TEXT}>{p.memory ? 'One setting stored' : 'Nothing stored yet'}</Label>
            </g>
          )}

          <path d="M-224 87.5 H36" stroke={DIM} />
          <Label x={-216} y={97} anchor="start" size={9} fill={TEXT}>{waveName}</Label>
          <Label x={-112} y={97} anchor="start" size={9} fill={TEXT}>{`Step ${step}`}</Label>
          <Label x={32} y={97} anchor="end" size={9} fill={p.on ? '#8be04e' : DIM}>{`Output: ${p.on ? 'ON' : 'OFF'}`}</Label>
          {reading?.warning && <Label x={-60} y={97} anchor="start" size={9} weight={700} fill="#ff6b57">Overload</Label>}
        </g>
      )}

      {/* softkeys beside the screen */}
      {softkeys.map(([label, onPress], i) => (
        <Key key={label} x={49} y={-96 + 29 * i} w={22} h={20} label={label} fill="#c9cdd0"
          text={i === softkeys.length - 1 ? '▶' : ''} onPress={onPress} />
      ))}

      {/* function keys */}
      {([['Waveforms', 'wave', '∿'], ['Parameters', 'param', '≡'], ['Utility', 'utility', '⚙'], ['Store/Recall', 'store', '▣']] as const)
        .map(([name, id, icon], i) => (
          <g key={id}>
            <Label x={104 + 43 * i} y={-126} size={8}>{name}</Label>
            <Key x={86 + 43 * i} y={-117} w={36} h={20} label={name} text={icon} size={14}
              fill={view === id && live ? '#cfe7f5' : undefined} onPress={show(id)} />
          </g>
        ))}

      {/* numeric keypad */}
      {['7', '8', '9', '4', '5', '6', '1', '2', '3', '.', '0', '+/-'].map((key, i) => (
        <Key key={key} x={88 + 31 * (i % 3)} y={-83 + 23 * Math.floor(i / 3)} w={25} h={17} label={`Key ${key}`} text={key}
          onPress={() => type(key)} />
      ))}

      <Encoder x={217} y={-49} r={29} ring="#3f9fd0" label="Adjust knob" onTurn={(n) => live && nudge(n)} />
      <Key x={191} y={-6} w={24} h={18} label="Finer step" text="◀" onPress={() => shift(-1)} />
      <Key x={221} y={-6} w={24} h={18} label="Coarser step" text="▶" onPress={() => shift(1)} />

      {/* channel keys and connectors */}
      <Key x={88} y={21} w={44} h={18} label="CH1" fill="#f8ea8c" onPress={choose('')} />
      <Key x={144} y={21} w={44} h={18} label="CH2" fill="#a9dcf2" onPress={choose('2')} />
      <Key x={200} y={21} w={52} h={18} label="Output" fill={p.on ? '#8be04e' : '#b9bdc1'}
        onPress={() => put({ on: !p.on })} />
      {([[110, 'CH1', '#e8c51c'], [160, 'CH2', '#3f9fd0'], [225, 'Sync/TTL', '#8c9196']] as const).map(([x, name, ring]) => (
        <g key={name} opacity={name === 'Sync/TTL' ? 0.55 : 1} pointerEvents="none">
          <Label x={x} y={47} size={9} weight={700}>{name}</Label>
          <circle cx={x} cy={69} r={17} fill="#d7dadd" stroke={ring} strokeWidth={4} />
          <circle cx={x} cy={69} r={9} fill="#eceeef" stroke="#7d8287" strokeWidth={2} />
          <circle cx={x} cy={69} r={2.5} fill={INK} />
        </g>
      ))}
      <path d="M110 89 V96 H225 V89 M160 89 V96 M160 96 V103 M153 103 H167 M156 107 H164 M159 111 H161" fill="none"
        stroke={INK} pointerEvents="none" />
      <Label x={130} y={106} size={9}>50 Ω</Label>
    </g>
  )
}
