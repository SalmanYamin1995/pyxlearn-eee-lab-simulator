import { useState, type Ref } from 'react'
import type { Landmarks, ResponsePoint } from '../../engine/response'
import { formatSI } from '../../engine/units'
import { logTicks, spread, ticks } from './chart'
import { THEMES, type ThemeName } from './theme'

const LEFT = 52
const RIGHT = 14
const HEADER = 26
const BOTTOM = 34
const FONT = 'system-ui, -apple-system, "Segoe UI", sans-serif'

/** Frequencies on an axis or label: 159.2 Hz, 1.592 kHz. */
export const hertz = (f: number) => formatSI(f, 'Hz')
const short = (f: number) => (f >= 1000 ? `${f / 1000}k` : String(f))

/** Gain above phase on a shared logarithmic frequency axis. SVG attributes only, so exports match the screen. */
export function FrequencyChart({ points, marks, from, to, width, height, theme, svgRef }: {
  points: ResponsePoint[]; marks: Landmarks | null; from: number; to: number
  width: number; height: number; theme: ThemeName; svgRef: Ref<SVGSVGElement>
}) {
  const colors = THEMES[theme]
  const [hover, setHover] = useState<number | null>(null)
  const plotW = Math.max(10, width - LEFT - RIGHT)
  const span = Math.log(to / from)
  const x = (f: number) => LEFT + (Math.log(f / from) / span) * plotW
  const each = Math.max(50, (height - BOTTOM - 2 * HEADER) / 2)

  const panels = ([
    { title: 'Gain (dB)', value: (p: ResponsePoint) => p.gainDb, least: 6, steps: [1, 2, 5, 10, 20, 40, 60] },
    { title: 'Phase (degrees)', value: (p: ResponsePoint) => p.phase, least: 30, steps: [5, 15, 30, 45, 90, 180, 360] },
  ]).map((p, k) => {
    const [min, max] = spread(points.map(p.value), p.least)
    const y0 = HEADER + k * (each + HEADER)
    const rows = Math.max(3, Math.floor(each / 28))
    const step = p.steps.find((s) => (max - min) / s <= rows)
    const lines = step ? Array.from({ length: Math.floor(max / step) - Math.ceil(min / step) + 1 }, (_, i) => (Math.ceil(min / step) + i) * step) : ticks(min, max, rows)
    return { ...p, y0, lines, color: colors.series[k], y: (v: number) => y0 + each - ((v - min) / (max - min)) * each }
  })
  const bottom = panels[1].y0 + each
  const svgHeight = Math.max(height, bottom + BOTTOM)
  const grid = logTicks(from, to)

  const at = hover === null || !points.length ? null
    : points.reduce((best, p) => (Math.abs(x(p.f) - hover) < Math.abs(x(best.f) - hover) ? p : best))

  return (
    <div className="relative">
      <svg ref={svgRef} width={width} height={svgHeight} viewBox={`0 0 ${width} ${svgHeight}`} fontFamily={FONT} fontSize={11}
        role="img" aria-label="Gain and phase against frequency"
        onPointerMove={(e) => {
          const px = e.clientX - e.currentTarget.getBoundingClientRect().left
          setHover(px >= LEFT && px <= LEFT + plotW ? px : null)
        }}
        onPointerLeave={() => setHover(null)}>
        <rect width={width} height={svgHeight} fill={colors.surface} />
        {panels.map((p) => (
          <g key={p.title}>
            <text x={LEFT} y={p.y0 - 9} fill={colors.text} fontSize={12} fontWeight={600}>{p.title}</text>
            {grid.map(({ f, major }) => (
              <line key={f} x1={x(f)} x2={x(f)} y1={p.y0} y2={p.y0 + each} stroke={major ? colors.axis : colors.grid} />
            ))}
            {p.lines.map((v) => (
              <g key={v}>
                <line x1={LEFT} x2={LEFT + plotW} y1={p.y(v)} y2={p.y(v)} stroke={v === 0 ? colors.axis : colors.grid} />
                <text x={LEFT - 6} y={p.y(v) + 4} textAnchor="end" fill={colors.muted}>{Number(v.toPrecision(6))}</text>
              </g>
            ))}
            {marks?.cutoffs.map((f) => (
              <line key={f} x1={x(f)} x2={x(f)} y1={p.y0} y2={p.y0 + each} stroke={colors.muted} strokeDasharray="4 4" />
            ))}
            <path fill="none" stroke={p.color} strokeWidth={2} strokeLinejoin="round" strokeLinecap="round"
              d={points.map((q, k) => `${k ? 'L' : 'M'}${x(q.f).toFixed(1)} ${p.y(p.value(q)).toFixed(1)}`).join('')} />
          </g>
        ))}
        {grid.filter((g) => g.major).map(({ f }) => (
          <text key={f} x={x(f)} y={bottom + 15} textAnchor="middle" fill={colors.muted}>{short(f)}</text>
        ))}
        <text x={LEFT + plotW / 2} y={bottom + 29} textAnchor="middle" fill={colors.muted}>Frequency (Hz)</text>
        {at && (
          <g data-hover pointerEvents="none">
            {panels.map((p) => (
              <g key={p.title}>
                <line x1={x(at.f)} x2={x(at.f)} y1={p.y0} y2={p.y0 + each} stroke={colors.muted} />
                <circle cx={x(at.f)} cy={p.y(p.value(at))} r={4} fill={p.color} stroke={colors.surface} strokeWidth={2} />
              </g>
            ))}
          </g>
        )}
      </svg>
      {at && (
        <div className="readout pointer-events-none absolute top-1 rounded border px-2 py-1 text-xs shadow-lg"
          style={{
            background: colors.surface, color: colors.text, borderColor: colors.axis,
            ...(x(at.f) > width / 2 ? { right: width - x(at.f) + 10 } : { left: x(at.f) + 10 }),
          }}>
          <div style={{ color: colors.muted }}>{hertz(at.f)}</div>
          <div><b>{at.gainDb.toFixed(2)} dB</b> <span style={{ color: colors.muted }}>× {(10 ** (at.gainDb / 20)).toPrecision(3)}</span></div>
          <div><b>{at.phase.toFixed(1)}°</b></div>
        </div>
      )}
    </div>
  )
}
