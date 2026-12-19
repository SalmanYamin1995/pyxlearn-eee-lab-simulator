import { useId, useState, type Ref } from 'react'
import type { Point } from '../../engine/recorder'
import type { Unit } from '../../engine/signals'
import { formatSI } from '../../engine/units'
import { prefix, range, ticks } from './chart'
import { THEMES, type ThemeName } from './theme'

export interface Series {
  key: string
  name: string
  unit: Unit
  slot: number
  points: Point[]
}

const QUANTITY: Record<Unit, string> = { V: 'Voltage', A: 'Current', W: 'Power' }
const UNITS: Unit[] = ['V', 'A', 'W']
const LEFT = 52
const RIGHT = 14
const BOTTOM = 34
const LINE = 16
const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif'

/** The point of a line closest in time to `t`, unless the line has nothing near it. */
function nearest(points: Point[], t: number, within: number): Point | undefined {
  let low = 0
  let high = points.length - 1
  while (low < high) {
    const mid = (low + high) >> 1
    if (points[mid].t < t) low = mid + 1
    else high = mid
  }
  const best = [points[low - 1], points[low]].filter(Boolean).sort((a, b) => Math.abs(a.t - t) - Math.abs(b.t - t))[0]
  return best && Math.abs(best.t - t) <= within ? best : undefined
}

/**
 * One plot per unit on a shared time axis. Everything is drawn with SVG attributes, not stylesheets,
 * so that the exported file looks the same as the screen.
 */
export function GraphChart({ series, window, end, width, height, theme, svgRef }: {
  series: Series[]; window: number; end: number; width: number; height: number
  theme: ThemeName; svgRef: Ref<SVGSVGElement>
}) {
  const colors = THEMES[theme]
  const id = useId()
  const [hover, setHover] = useState<number | null>(null)
  const start = end - window
  const plotW = Math.max(10, width - LEFT - RIGHT)
  const x = (t: number) => LEFT + ((t - start) / window) * plotW

  const time = prefix(window / 2)
  const xTicks = ticks(-window / time.scale, 0, Math.max(2, Math.floor(plotW / 80)))

  // Legends wrap, so each plot's header is measured before the space is shared out.
  const groups = UNITS.map((unit) => {
    const members = series.filter((s) => s.unit === unit)
    let at = LEFT
    let row = 1
    const legend = members.map((s) => {
      const w = 26 + s.name.length * 6.4
      if (at + w > width - RIGHT && at > LEFT) {
        at = LEFT
        row++
      }
      const spot = { s, x: at, row }
      at += w
      return spot
    })
    return { unit, members, legend, header: 8 + LINE * (row + 1) }
  }).filter((g) => g.members.length)

  const headers = groups.reduce((sum, g) => sum + g.header, 0)
  const each = Math.max(30, (height - BOTTOM - headers) / Math.max(1, groups.length))

  let top = 0
  const panels = groups.map((g) => {
    const [min, max] = range(g.members.map((s) => s.points))
    const { scale, symbol } = prefix(Math.max(Math.abs(min), Math.abs(max)))
    const y0 = top + g.header
    top = y0 + each
    const y = (v: number) => y0 + each - ((v - min) / (max - min)) * each
    return { ...g, min, max, scale, symbol, y0, y, legendTop: y0 - g.header }
  })
  const bottom = top
  const svgHeight = Math.max(height, bottom + BOTTOM)

  const seconds = hover === null ? null : start + ((hover - LEFT) / plotW) * window
  const marks = seconds === null ? [] : panels.flatMap((p) => p.members.flatMap((s) => {
    const point = nearest(s.points, seconds, window / 100)
    return point ? [{ s, point, cy: p.y(point.v) }] : []
  }))

  return (
    <div className="relative">
      <svg ref={svgRef} width={width} height={svgHeight} viewBox={`0 0 ${width} ${svgHeight}`} fontFamily={FONT} fontSize={11}
        role="img" aria-label="Graph of the selected signals against time"
        onPointerMove={(e) => {
          const px = e.clientX - e.currentTarget.getBoundingClientRect().left
          setHover(px >= LEFT && px <= LEFT + plotW ? px : null)
        }}
        onPointerLeave={() => setHover(null)}>
        <rect width={width} height={svgHeight} fill={colors.surface} />
        {panels.map((p) => (
          <g key={p.unit}>
            <text x={LEFT} y={p.legendTop + 18} fill={colors.text} fontSize={12} fontWeight={600}>
              {QUANTITY[p.unit]} ({p.symbol}{p.unit})
            </text>
            {p.legend.map(({ s, x: lx, row }) => (
              <g key={s.key} transform={`translate(${lx} ${p.legendTop + 18 + row * LINE})`}>
                <rect y={-6} width={12} height={4} rx={2} fill={colors.series[s.slot]} />
                <text x={17} y={0} fill={colors.muted}>{s.name}</text>
              </g>
            ))}
            {ticks(p.min / p.scale, p.max / p.scale, Math.max(2, Math.floor(each / 32))).map((v) => (
              <g key={v}>
                <line x1={LEFT} x2={LEFT + plotW} y1={p.y(v * p.scale)} y2={p.y(v * p.scale)}
                  stroke={v === 0 ? colors.axis : colors.grid} />
                <text x={LEFT - 6} y={p.y(v * p.scale) + 4} textAnchor="end" fill={colors.muted}>
                  {Number(v.toPrecision(6))}
                </text>
              </g>
            ))}
            {xTicks.map((t) => (
              <line key={t} x1={x(end + t * time.scale)} x2={x(end + t * time.scale)} y1={p.y0} y2={p.y0 + each}
                stroke={colors.grid} />
            ))}
            <clipPath id={`${id}-${p.unit}`}>
              <rect x={LEFT} y={p.y0 - 2} width={plotW} height={each + 4} />
            </clipPath>
            <g clipPath={`url(#${id}-${p.unit})`}>
              {p.members.map((s) => {
                if (!s.points.length) return null
                const line = s.points.map((q, k) => `${k ? 'L' : 'M'}${x(q.t).toFixed(1)} ${p.y(q.v).toFixed(1)}`).join('')
                const color = colors.series[s.slot]
                const zero = p.y(0).toFixed(1)
                return (
                  <g key={s.key}>
                    {p.members.length === 1 && (
                      <>
                        <linearGradient id={`${id}-fill-${p.unit}`} gradientUnits="userSpaceOnUse" x1={0} y1={p.y0} x2={0} y2={p.y0 + each}>
                          {/* Densest at the far edges, fading out at the zero line. */}
                          <stop offset={0} stopColor={color} stopOpacity={0.28} />
                          <stop offset={(p.y(0) - p.y0) / each} stopColor={color} stopOpacity={0.02} />
                          <stop offset={1} stopColor={color} stopOpacity={0.28} />
                        </linearGradient>
                        <path fill={`url(#${id}-fill-${p.unit})`}
                          d={`${line}L${x(s.points[s.points.length - 1].t).toFixed(1)} ${zero}L${x(s.points[0].t).toFixed(1)} ${zero}Z`} />
                      </>
                    )}
                    <path d={line} fill="none" stroke={color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                  </g>
                )
              })}
            </g>
          </g>
        ))}
        {panels.length > 0 && (
          <>
            {xTicks.map((t) => (
              <text key={t} x={x(end + t * time.scale)} y={bottom + 15} textAnchor="middle" fill={colors.muted}>
                {Number(t.toPrecision(6))}
              </text>
            ))}
            <text x={LEFT + plotW / 2} y={bottom + 29} textAnchor="middle" fill={colors.muted}>
              Time before now ({time.symbol}s)
            </text>
          </>
        )}
        {hover !== null && panels.length > 0 && (
          <g data-hover pointerEvents="none">
            {panels.map((p) => <line key={p.unit} x1={hover} x2={hover} y1={p.y0} y2={p.y0 + each} stroke={colors.muted} />)}
            {marks.map(({ s, point, cy }) => (
              <circle key={s.key} cx={x(point.t)} cy={cy} r={4} fill={colors.series[s.slot]} stroke={colors.surface} strokeWidth={2} />
            ))}
          </g>
        )}
      </svg>
      {hover !== null && marks.length > 0 && (
        <div className="readout pointer-events-none absolute top-1 rounded border px-2 py-1 text-xs shadow-lg"
          style={{
            background: colors.surface, color: colors.text, borderColor: colors.axis,
            ...(hover > width / 2 ? { right: width - hover + 10 } : { left: hover + 10 }),
          }}>
          <div style={{ color: colors.muted }}>{formatSI(seconds! - end, 's')}</div>
          {marks.map(({ s, point }) => (
            <div key={s.key} className="flex items-center gap-2 whitespace-nowrap">
              <span className="h-1 w-3 rounded" style={{ background: colors.series[s.slot] }} />
              <b>{formatSI(point.v, s.unit)}</b>
              <span style={{ color: colors.muted }}>{s.name}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
