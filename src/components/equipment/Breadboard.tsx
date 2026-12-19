import { COLUMNS, PITCH, RAILS, ROWS } from '../../engine/breadboard'
import { Label } from './parts'

const RAIL_MARK: Record<string, [sign: string, color: string]> = {
  tp: ['+', '#d8413f'], tn: ['−', '#2f6fd0'], bp: ['+', '#d8413f'], bn: ['−', '#2f6fd0'],
}

/** The printed face; the holes themselves are drawn by the bench, as they are wire terminals. */
export function Breadboard() {
  return (
    <g>
      <rect x={-296} y={-10} width={592} height={20} fill="#d9d6cb" />
      {RAILS.map(([rail, y]) => {
        const [sign, color] = RAIL_MARK[rail]
        return (
          <g key={rail}>
            <path d={`M-280 ${y} H280`} stroke={color} strokeWidth={1.5} opacity={0.7} />
            <Label x={-292} y={y} size={12} weight={700} fill={color}>{sign}</Label>
          </g>
        )
      })}
      {ROWS.map(([row, y]) => <Label key={row} x={-292} y={y} size={10} fill="#5d5a52">{row}</Label>)}
      {Array.from({ length: COLUMNS }, (_, k) => k + 1).map((n) => (
        <g key={n}>
          {[-120, 120].map((y) => (
            <Label key={y} x={PITCH * (n - (COLUMNS + 1) / 2)} y={y} size={8} fill="#5d5a52">{n}</Label>
          ))}
        </g>
      ))}
    </g>
  )
}
