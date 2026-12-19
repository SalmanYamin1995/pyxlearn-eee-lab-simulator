import { cursorReadout, HDIVS, horizontal, mathTrace, VDIVS_ON_SCREEN, type ScopeView } from '../../engine/scope'
import type { Props } from '../../engine/types'
import { formatSI } from '../../engine/units'

export const TRACE = { ch1: '#ffe500', ch2: '#22dbe6', math: '#e8705f' }
const ORANGE = '#f7941d'
const WHITE = '#f2f4f5'

/** Size of the screen drawing; callers scale it to fit. */
export const SCREEN_W = 900
export const SCREEN_H = 542

export interface SideMenu {
  title: string
  items: { label: string; value?: string }[]
}

const X0 = 24
const Y0 = 34
const GRID_H = 424
const MENU_W = 122

function Txt({ x, y, children, fill = WHITE, size = 19, anchor = 'start', weight = 500 }: {
  x: number; y: number; children: React.ReactNode; fill?: string; size?: number
  anchor?: 'start' | 'middle' | 'end'; weight?: number
}) {
  return (
    <text x={x} y={y} fill={fill} fontSize={size} textAnchor={anchor} fontWeight={weight} dominantBaseline="middle">
      {children}
    </text>
  )
}

/** The TBS1000C display: graticule, traces, channel and trigger readouts and the side menu. */
export function TekScreen({ view, p, menu }: { view: ScopeView | null; p: Props; menu?: SideMenu | null }) {
  const gw = SCREEN_W - X0 - (menu ? MENU_W : 0) - 6
  const dx = gw / HDIVS
  const dy = GRID_H / VDIVS_ON_SCREEN
  const mid = Y0 + GRID_H / 2
  const clampY = (y: number) => Math.min(Y0 + GRID_H, Math.max(Y0, y))
  const yOf = (volts: number, vdiv: number, pos: number) => mid - (volts / vdiv + pos) * dy

  const path = (t: number[], span: number, data: number[], vdiv: number, pos: number) =>
    data
      .map((v, i) => {
        const x = X0 + Math.min(1, t[i] / span) * gw
        return `${i ? 'L' : 'M'}${x.toFixed(1)} ${clampY(yOf(v, vdiv, pos)).toFixed(1)}`
      })
      .join('')

  const n = p.trigSrc === 'ch2' ? 2 : 1
  const source = n === 1 ? 'ch1' : 'ch2'
  const trigXOf = (channel: 'ch1' | 'ch2') => X0 + gw / 2 + horizontal(p, channel).hpos * dx
  const trigX = trigXOf(source)
  const other = n === 1 ? 'ch2' : 'ch1'
  const math = view && p.math ? mathTrace(view, p) : null
  const trigY = clampY(yOf(p.trigLevel as number, p[`vdiv${n}`] as number, p[`pos${n}`] as number))
  const freq = view?.stats[source].freq
  const stopped = !!p.frozen || view?.single === 'done'
  const status = view?.single === 'done' ? 'Acq Complete' : p.frozen ? 'Stopped' : view?.single ? 'Ready' : view?.triggered ? "Trig'd" : 'Auto'
  const cursors = cursorReadout(p)
  const cursorUnit = p.curType === 'time' ? 's' : 'V'

  return (
    <g pointerEvents="none">
      <rect width={SCREEN_W} height={SCREEN_H} fill="#000" />

      <Txt x={6} y={16} size={20} weight={800}>Tek</Txt>
      <Txt x={52} y={17}>{stopped ? 'Stop' : 'Run'}</Txt>
      <Txt x={96} y={17} size={17}>{status}</Txt>
      <rect x={196} y={8} width={520} height={17} fill="none" stroke="#777" />
      <path d={`M300 16.5 H610 M340 9 h-6 v15 h6 M576 9 h6 v15 h-6`} stroke={ORANGE} fill="none" />
      <path d="M452 10 h12 v7 l-6 6 l-6 -6 Z" fill={ORANGE} />

      {/* graticule */}
      <rect x={X0} y={Y0} width={gw} height={GRID_H} fill="none" stroke="#4a4f52" />
      {Array.from({ length: HDIVS - 1 }, (_, i) => (
        <path key={i} d={`M${X0 + (i + 1) * dx} ${Y0} v${GRID_H}`} stroke="#3c4144" strokeDasharray={`1.5 ${dy / 5 - 1.5}`} />
      ))}
      {Array.from({ length: VDIVS_ON_SCREEN - 1 }, (_, i) => (
        <path key={i} d={`M${X0} ${Y0 + (i + 1) * dy} h${gw}`} stroke="#3c4144" strokeDasharray={`1.5 ${dx / 5 - 1.5}`} />
      ))}
      <path d={`M${X0 + gw / 2} ${Y0} v${GRID_H} M${X0} ${mid} h${gw}`} stroke="#6b7175" />

      {view && (
        <g fill="none" strokeWidth={2} strokeLinejoin="round">
          {p.on1 !== false && <path d={path(view.t.ch1, view.span.ch1, view.ch1, p.vdiv1 as number, p.pos1 as number)} stroke={TRACE.ch1} />}
          {p.on2 !== false && <path d={path(view.t.ch2, view.span.ch2, view.ch2, p.vdiv2 as number, p.pos2 as number)} stroke={TRACE.ch2} />}
          {math && <path d={path(math.t, view.span.ch1, math.v, p.vdiv1 as number, 0)} stroke={TRACE.math} />}
        </g>
      )}

      {/* ground markers on the left, trigger markers on top and right */}
      {([1, 2] as const).filter((k) => p[`on${k}`] !== false).map((k) => {
        const y = clampY(mid - (p[`pos${k}`] as number) * dy)
        return (
          <g key={k}>
            <path d={`M4 ${y - 8} h11 l8 8 l-8 8 h-11 Z`} fill={k === 1 ? TRACE.ch1 : TRACE.ch2} />
            <Txt x={11} y={y + 1} size={12} anchor="middle" fill="#000" weight={700}>{k}</Txt>
          </g>
        )
      })}
      {!!p.math && <path d={`M4 ${mid - 8} h11 l8 8 l-8 8 h-11 Z`} fill={TRACE.math} />}
      {/* the other channel's trigger point, when it has been moved away from this one */}
      {p[`on${other === 'ch1' ? 1 : 2}`] !== false && trigXOf(other) !== trigX && (
        <path d={`M${trigXOf(other) - 8} ${Y0} h16 v10 l-8 8 l-8 -8 Z`} fill={TRACE[other]} />
      )}
      <path d={`M${trigX - 8} ${Y0} h16 v10 l-8 8 l-8 -8 Z`} fill={ORANGE} />
      <Txt x={trigX} y={Y0 + 8} size={12} anchor="middle" fill="#000" weight={800}>T</Txt>
      <path d={`M${X0 + gw} ${trigY} l12 -7 v14 Z`} fill={n === 1 ? TRACE.ch1 : TRACE.ch2} transform={`translate(-6 0)`} />

      {cursors && (
        <g>
          {([1, 2] as const).map((k) => {
            const div = p[`cur${k}`] as number
            const d = p.curType === 'time'
              ? `M${X0 + div * dx} ${Y0} v${GRID_H}`
              : `M${X0} ${clampY(mid - div * dy)} h${gw}`
            return <path key={k} d={d} stroke={WHITE} strokeWidth={p.curSel === k ? 2 : 1} strokeDasharray={p.curSel === k ? undefined : '7 5'} />
          })}
          <rect x={X0 + gw - 186} y={Y0 + 24} width={180} height={p.curType === 'time' ? 98 : 76} fill="#000" opacity={0.85} stroke="#777" />
          {[
            ['1', formatSI(cursors.a, cursorUnit)],
            ['2', formatSI(cursors.b, cursorUnit)],
            ['Δ', formatSI(cursors.delta, cursorUnit)],
            ...(p.curType === 'time' ? [['1/Δ', cursors.freq ? formatSI(cursors.freq, 'Hz') : '—']] : []),
          ].map(([name, value], i) => (
            <Txt key={name} x={X0 + gw - 176} y={Y0 + 37 + 23 * i} size={17}>{`${name}   ${value}`}</Txt>
          ))}
        </g>
      )}

      {!!p.measure && view && (
        <g>
          <rect x={X0 + 6} y={Y0 + GRID_H - 62} width={580} height={56} fill="#000" opacity={0.82} />
          {([['CH1', view.stats.ch1, TRACE.ch1], ['CH2', view.stats.ch2, TRACE.ch2]] as const).map(([name, s, color], i) => (
            <Txt key={name} x={X0 + 14} y={Y0 + GRID_H - 46 + 24 * i} fill={color} size={16}>
              {`${name}  Pk-Pk ${formatSI(s.vpp, 'V')}   RMS ${formatSI(s.vrms, 'V')}   Mean ${formatSI(s.mean, 'V')}   Freq ${s.freq ? formatSI(s.freq, 'Hz') : '—'}`}
            </Txt>
          ))}
        </g>
      )}

      {/* bottom readouts */}
      {([1, 2] as const).filter((k) => p[`on${k}`] !== false).map((k) => {
        const x = k === 1 ? 30 : 204
        return (
          <g key={k}>
            <rect x={x} y={478} width={42} height={20} fill={k === 1 ? TRACE.ch1 : TRACE.ch2} />
            <Txt x={x + 21} y={489} anchor="middle" fill="#000" weight={700}>{`CH${k}`}</Txt>
            <Txt x={x + 54} y={489} fill={k === 1 ? TRACE.ch1 : TRACE.ch2}>{formatSI(p[`vdiv${k}`] as number, 'V')}</Txt>
            {p[`coup${k}`] !== 'dc' && <Txt x={x + 54} y={509} size={15}>{String(p[`coup${k}`]).toUpperCase()}</Txt>}
          </g>
        )
      })}
      {!!p.math && <Txt x={30} y={529} size={17} fill={TRACE.math}>{`Math CH1${p.mathOp === '+' ? '+' : '−'}CH2 ${formatSI(p.vdiv1 as number, 'V')}`}</Txt>}
      {([1, 2] as const).filter((k) => p[`on${k}`] !== false).map((k) => {
        const { tdiv, hpos } = horizontal(p, `ch${k}`)
        const y = k === 1 ? 489 : 519
        const color = TRACE[`ch${k}`]
        return (
          <g key={k}>
            <Txt x={376} y={y} fill={color}>{formatSI(tdiv, 's')}</Txt>
            <Txt x={462} y={y} fill={color}>{`→▾ ${formatSI(hpos * tdiv, 's')}`}</Txt>
          </g>
        )
      })}
      <rect x={644} y={478} width={38} height={20} fill={n === 1 ? TRACE.ch1 : TRACE.ch2} />
      <Txt x={663} y={489} anchor="middle" fill="#000" weight={700}>{`CH${n}`}</Txt>
      <Txt x={690} y={489} fill={n === 1 ? TRACE.ch1 : TRACE.ch2}>{`${p.edge === 'rising' ? '╱' : '╲'} ${formatSI(p.trigLevel as number, 'V')}`}</Txt>
      <Txt x={644} y={519} fill={n === 1 ? TRACE.ch1 : TRACE.ch2}>{freq ? formatSI(freq, 'Hz') : '< 10 Hz'}</Txt>

      {menu && (
        <g>
          <rect x={SCREEN_W - MENU_W} y={4} width={MENU_W} height={SCREEN_H - 34} fill="#2b3137" />
          <rect x={SCREEN_W - MENU_W} y={4} width={MENU_W} height={26} fill="#4a535c" />
          <Txt x={SCREEN_W - MENU_W / 2} y={18} anchor="middle">{menu.title}</Txt>
          {menu.items.map((item, i) => (
            <g key={item.label}>
              <Txt x={SCREEN_W - MENU_W / 2} y={ITEM_Y(i) - (item.value ? 16 : 0)} anchor="middle" size={17}>{item.label}</Txt>
              {item.value && (
                <g>
                  <rect x={SCREEN_W - MENU_W + 22} y={ITEM_Y(i) + 4} width={MENU_W - 44} height={22} fill="#5a636b" />
                  <Txt x={SCREEN_W - MENU_W / 2} y={ITEM_Y(i) + 16} anchor="middle" size={17}>{item.value}</Txt>
                </g>
              )}
              <path d={`M${SCREEN_W - MENU_W} ${ITEM_Y(i) + 45} h${MENU_W}`} stroke="#000" strokeWidth={2} />
            </g>
          ))}
        </g>
      )}
    </g>
  )
}

/** Centre of side-menu row `i`, level with the softkey beside it. */
const ITEM_Y = (i: number) => 70 + 91 * i
