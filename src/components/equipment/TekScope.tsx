import { useState } from 'react'
import { defaultProps } from '../../engine/catalog'
import { autoset, HDIVS, horizontal, runStop, singleShot, TDIVS, VDIVS } from '../../engine/scope'
import type { Props } from '../../engine/types'
import { formatSI } from '../../engine/units'
import { sim, useLab } from '../../state/store'
import { Encoder, INK, Key, Label, Press } from './parts'
import { SCREEN_H, SCREEN_W, TekScreen, TRACE, type SideMenu } from './TekScreen'
import type { EquipmentProps } from './types'

const TEAL = '#0f7fa8'
const GREY = '#dfe2e4'
const KNOB_RING = '#c9cdd0'

type Menu = 'ch1' | 'ch2' | 'math' | 'trig' | 'cursor' | null
type Item = SideMenu['items'][number] & { press?: () => void }

const clamp = (v: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, Math.round(v * 1e6) / 1e6))
const next = <T,>(list: T[], value: T) => list[(list.indexOf(value) + 1) % list.length]
/** One click along a 1-2-5 list. Turning clockwise makes the scale finer. */
const stepScale = (list: number[], value: number, clicks: number) => {
  const at = list.findIndex((v) => v >= value)
  return list[clamp((at < 0 ? list.length - 1 : at) - clicks, 0, list.length - 1)]
}

/**
 * Front panel of a Tektronix TBS1000C. It is drawn in the coordinates of a 2000 px wide
 * photograph of the instrument, then scaled down to the bench.
 */
export function TekScope({ c }: EquipmentProps) {
  const setProps = useLab((s) => s.setProps)
  const set = useLab((s) => s.set)
  const docked = useLab((s) => s.scopeId === c.id)
  const [menu, setMenu] = useState<Menu>('math')
  const [shown, setShown] = useState(true)
  const p = c.props
  const view = sim.scopeView(c.id)
  const put = (patch: Props) => setProps(c.id, patch)
  const open = (m: Menu) => {
    setMenu(m)
    setShown(true)
  }

  /** A channel key opens its menu; pressed again with the menu up, it turns the channel off. */
  const channelKey = (k: 1 | 2) => () => {
    const id = `ch${k}` as const
    const on = p[`on${k}`] !== false
    if (on && menu === id && shown) put({ [`on${k}`]: false })
    else {
      if (!on) put({ [`on${k}`]: true })
      open(id)
    }
  }
  const half = () => {
    if (!view) return
    const data = p.trigSrc === 'ch2' ? view.ch2 : view.ch1
    if (!data.length) return
    put({ trigLevel: clamp((Math.max(...data) + Math.min(...data)) / 2, -100, 100) })
  }

  /** Where a cursor may sit, in divisions: from the left edge for time, from the centre for volts. */
  const cursorRange = (type: unknown) => (type === 'time' ? [0, HDIVS] : [-4, 4])
  const cursorType = (type: string) =>
    put(type === 'time' ? { curType: type, cur1: 5, cur2: 10 } : type === 'amp' ? { curType: type, cur1: 2, cur2: -2 } : { curType: type })
  const cursorKey = () => {
    if (menu === 'cursor' && shown && p.curType !== 'off') return put({ curType: 'off' })
    if (p.curType === 'off') cursorType('time')
    open('cursor')
  }
  const moveCursor = (clicks: number) => {
    if (p.curType === 'off') return
    const key = `cur${p.curSel}`
    const [lo, hi] = cursorRange(p.curType)
    put({ [key]: clamp((p[key] as number) + clicks * 0.1, lo, hi) })
  }
  const cursorItem = (k: 1 | 2): Item => ({
    label: `Cursor ${k}`,
    value: p.curSel === k ? 'Selected' : 'Select',
    press: () => put({ curSel: k }),
  })

  const channelItems = (k: 1 | 2): Item[] => [
    { label: 'Coupling', value: String(p[`coup${k}`]).toUpperCase(), press: () => put({ [`coup${k}`]: next(['dc', 'ac', 'gnd'], p[`coup${k}`] as string) }) },
    { label: 'Channel', value: p[`on${k}`] !== false ? 'On' : 'Off', press: () => put({ [`on${k}`]: p[`on${k}`] === false }) },
    { label: 'Volts/div', value: formatSI(p[`vdiv${k}`] as number, 'V'), press: () => put({ [`vdiv${k}`]: next(VDIVS, p[`vdiv${k}`] as number) }) },
    { label: 'Position', value: `${p[`pos${k}`]} div`, press: () => put({ [`pos${k}`]: 0 }) },
  ]
  const items: Record<Exclude<Menu, null>, [title: string, items: Item[]]> = {
    ch1: ['CH1', channelItems(1)],
    ch2: ['CH2', channelItems(2)],
    cursor: ['Cursor', [
      { label: 'Type', value: p.curType === 'time' ? 'Time' : p.curType === 'amp' ? 'Amplitude' : 'Off', press: () => cursorType(next(['off', 'time', 'amp'], p.curType as string)) },
      { label: 'Source', value: String(p.curSrc).toUpperCase(), press: () => put({ curSrc: p.curSrc === 'ch1' ? 'ch2' : 'ch1' }) },
      cursorItem(1),
      cursorItem(2),
    ]],
    math: ['Math', [
      { label: 'Source 1', value: 'CH1' },
      { label: 'Operator', value: p.mathOp === '+' ? '+' : '−', press: () => put({ mathOp: p.mathOp === '+' ? '-' : '+' }) },
      { label: 'Source 2', value: 'CH2' },
      { label: 'Math', value: p.math ? 'On' : 'Off', press: () => put({ math: !p.math }) },
    ]],
    trig: ['Trigger', [
      { label: 'Type', value: 'Edge' },
      { label: 'Source', value: String(p.trigSrc).toUpperCase(), press: () => put({ trigSrc: p.trigSrc === 'ch1' ? 'ch2' : 'ch1' }) },
      { label: 'Slope', value: p.edge === 'rising' ? 'Rising' : 'Falling', press: () => put({ edge: p.edge === 'rising' ? 'falling' : 'rising' }) },
      { label: 'Set to 50%', press: half },
    ]],
  }
  const side = shown && menu ? { title: items[menu][0], items: items[menu][1] } : null

  const key = (x: number, y: number, w: number, label: string, onPress?: () => void, fill = GREY, text: string = label, size = 23) => (
    <Key x={x - w / 2} y={y - 23} w={w} h={45} rx={20} size={size} fill={fill} label={label} text={text} onPress={onPress} />
  )

  return (
    <g transform="scale(0.44) translate(-1000 -787)">
      {/* name plate */}
      <rect x={122} y={374} width={915} height={56} rx={14} fill="none" stroke="#b9bdc1" strokeWidth={2} />
      <Label x={163} y={403} anchor="start" size={34} weight={800} fill="#4a5258">Tektronix</Label>
      <Label x={483} y={405} anchor="start" size={25} weight={700} fill="#8a9095">TBS 1000C SERIES</Label>
      <Label x={718} y={405} anchor="start" size={25} fill="#8a9095">DIGITAL OSCILLOSCOPE</Label>
      <rect x={880} y={1092} width={152} height={66} rx={6} fill="#8d9398" />
      <Label x={956} y={1110} size={26} weight={800} fill="#fff">TBS1202C</Label>
      <Label x={956} y={1143} size={17} fill="#fff">200 MHz | 1 GS/s</Label>
      <rect x={1092} y={1108} width={78} height={32} rx={3} fill="#22272b" />

      {/* screen */}
      <rect x={118} y={480} width={920} height={560} rx={6} fill="#cfd2d4" />
      <svg x={127} y={489} width={SCREEN_W} height={SCREEN_H} viewBox={`0 0 ${SCREEN_W} ${SCREEN_H}`}>
        <TekScreen view={view} p={p} menu={side} />
      </svg>

      {/* softkeys beside the screen */}
      {key(1140, 470, 62, 'Save', undefined)}
      {[0, 1, 2, 3, 4].map((i) => (
        <Key key={i} x={1110} y={536 + 91 * i} w={60} h={45} rx={10} fill={GREY} text=""
          label={side?.items[i] ? `${side.title}: ${side.items[i].label}` : `Softkey ${i + 1}`}
          onPress={(shown && menu && items[menu][1][i]?.press) || undefined} />
      ))}
      <Press label="Menu on/off" onPress={() => setShown(!shown)}>
        <circle cx={1140} cy={1010} r={27} fill={GREY} stroke="#6d7277" strokeWidth={4} />
      </Press>
      <Label x={1075} y={1010} size={23} fill="#8a9095">Menu</Label>

      {/* multipurpose knob and top keys */}
      <Label x={1225} y={420} anchor="start" size={23} weight={700}>Multipurpose</Label>
      <circle cx={1208} cy={420} r={12} fill="#1ca3dd" />
      <Encoder x={1298} y={508} r={62} ring={KNOB_RING} label="Multipurpose knob: moves the selected cursor"
        onTurn={moveCursor} onPush={() => put({ curSel: p.curSel === 1 ? 2 : 1 })} />
      {key(1446, 433, 96, 'Cursor', cursorKey, p.curType !== 'off' ? '#cfe7f5' : GREY)}
      {key(1579, 433, 96, 'Measure', () => put({ measure: !p.measure }), p.measure ? '#cfe7f5' : GREY)}
      {key(1711, 433, 96, 'Help')}
      {key(1843, 433, 96, 'Run / Stop', () => put(runStop(p, view)), p.frozen || view?.single === 'done' ? '#f4b4ac' : '#c6edc0', 'Run/Stop', 20)}
      {key(1446, 510, 96, 'Zoom')}
      {key(1579, 510, 96, 'Save/Recall', undefined, GREY, 'Recall')}
      {key(1711, 510, 96, 'Default Setup', () => put(defaultProps('scope')), GREY, 'Default')}
      {key(1843, 509, 96, 'Single', () => put(singleShot()), view?.single === 'ready' ? '#ffe9a8' : GREY)}
      {key(1579, 586, 96, 'Function')}
      {key(1711, 586, 96, 'Utility')}
      {key(1843, 585, 96, 'Autoset', () => view && put(autoset(view.stats)), '#fff')}

      {/* section headers */}
      {([[1192, 358, 'Vertical'], [1556, 216, 'Horizontal'], [1778, 126, 'Trigger']] as const).map(([x, w, name]) => (
        <g key={name}>
          <rect x={x} y={625} width={w} height={370} rx={8} fill="none" stroke="#3a4046" strokeWidth={2} />
          <rect x={x} y={625} width={w} height={32} fill="#2a3036" />
          <Label x={x + w / 2} y={642} size={22} weight={700} fill="#fff">{name}</Label>
        </g>
      ))}

      {/* vertical */}
      <Label x={1237} y={676} size={25} weight={700}>Math</Label>
      {key(1237, 721, 60, 'Math', () => { put({ math: menu === 'math' && shown ? !p.math : true }); open('math') }, p.math ? '#f3b7ad' : GREY, 'M')}
      {key(1237, 814, 62, 'FFT')}
      <Label x={1237} y={880} size={25} weight={700}>Ref</Label>
      {key(1237, 924, 60, 'Ref', undefined, GREY, 'R')}
      {([1, 2] as const).map((k) => {
        const x = k === 1 ? 1325 : 1494
        const color = k === 1 ? TRACE.ch1 : TRACE.ch2
        return (
          <g key={k}>
            <Encoder x={x} y={720} r={33} ring={color} label={`CH${k} vertical position`}
              onTurn={(n) => put({ [`pos${k}`]: clamp((p[`pos${k}`] as number) + n * 0.2, -4, 4) })}
              onPush={() => put({ [`pos${k}`]: 0 })} />
            {key(x, 814, 70, `CH${k} menu`, channelKey(k), p[`on${k}`] !== false ? color : GREY, String(k))}
            <Encoder x={x} y={924} r={49} ring={color} label={`CH${k} volts per division`}
              onTurn={(n) => put({ [`vdiv${k}`]: stepScale(VDIVS, p[`vdiv${k}`] as number, n) })} />
          </g>
        )
      })}
      <Label x={1410} y={720} size={25} weight={700}>Position</Label>
      <Label x={1410} y={814} size={25} weight={700}>Menu</Label>
      <Label x={1410} y={924} size={25} weight={700}>Scale</Label>

      {/* horizontal: a column of knobs for each channel */}
      <Label x={1664} y={674} size={25} weight={700}>Position</Label>
      <Label x={1664} y={861} size={25} weight={700}>Scale</Label>
      {([1, 2] as const).map((k) => {
        const x = k === 1 ? 1610 : 1718
        const color = k === 1 ? TRACE.ch1 : TRACE.ch2
        const { tdiv, hpos } = horizontal(p, `ch${k}`)
        const [posKey, tdivKey] = k === 1 ? ['hpos', 'tdiv'] : ['hpos2', 'tdiv2']
        return (
          <g key={k}>
            <Encoder x={x} y={720} r={32} ring={color} label={`CH${k} horizontal position`}
              onTurn={(n) => put({ [posKey]: clamp(hpos + n * 0.25, -7.5, 7.5) })} onPush={() => put({ [posKey]: 0 })} />
            <Label x={x} y={772} size={23} weight={700}>{`CH${k}`}</Label>
            <Encoder x={x} y={925} r={44} ring={color} label={`CH${k} time per division`}
              onTurn={(n) => put({ [tdivKey]: stepScale(TDIVS, tdiv, n) })} />
            <Label x={x} y={984} size={23} weight={700}>{`CH${k}`}</Label>
          </g>
        )
      })}
      {key(1664, 814, 92, 'Acquire')}

      {/* trigger */}
      {key(1842, 720, 94, 'Trigger menu', () => open('trig'), GREY, 'Menu')}
      <Label x={1842} y={773} size={25} weight={700}>Level</Label>
      <Encoder x={1845} y={825} r={32} ring={KNOB_RING} label="Trigger level"
        onTurn={(n) => put({ trigLevel: clamp((p.trigLevel as number) + n * (p[p.trigSrc === 'ch2' ? 'vdiv2' : 'vdiv1'] as number) / 10, -100, 100) })}
        onPush={half} />
      {key(1842, 924, 98, 'Force Trig')}

      {/* connectors; the bench terminals are drawn on top of these */}
      {([[1344, '1', TRACE.ch1], [1529, '2', TRACE.ch2], [1708, 'Aux In', null]] as const).map(([x, name, color]) => (
        <g key={name} pointerEvents="none">
          <Label x={color ? x - 36 : x} y={1046} size={23} weight={700}>{name}</Label>
          {color && <rect x={x - 8} y={1042} width={46} height={8} fill={color} />}
          <circle cx={x} cy={1100} r={34} fill="#d7dadd" stroke="#8c9196" strokeWidth={4} />
          <circle cx={x} cy={1100} r={17} fill="#eceeef" stroke="#7d8287" strokeWidth={5} />
          <circle cx={x} cy={1100} r={5} fill={INK} />
        </g>
      ))}
      <Label x={1915} y={1098} anchor="end" size={22}>Probe Comp</Label>
      <Label x={1818} y={1150} anchor="end" size={23}>GND ⏚</Label>

      {/* full-size screen beside the bench */}
      <Key x={330} y={1100} w={240} h={48} rx={10} size={23} fill={docked ? '#cfe7f5' : GREY}
        label={docked ? 'Screen shown at right' : 'Enlarge screen'} onPress={() => set({ scopeId: c.id })} />
      <Label x={180} y={1190} anchor="start" size={22} fill={TEAL}>Drag knobs in a circle · double-click to push</Label>
    </g>
  )
}
