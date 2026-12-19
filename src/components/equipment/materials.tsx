/** Surfaces shared by the equipment faces: the wood, porcelain, bakelite and brass of a teaching lab. */
export const WOOD = '#9a6b42'
export const WOOD_EDGE = '#5f3f24'
export const PORCELAIN = '#ebe8df'
export const PORCELAIN_EDGE = '#8d897d'
export const BAKELITE = '#26211d'
export const BRASS = '#c9a227'
export const BRASS_DARK = '#8a6d12'
export const COPPER = '#c56a31'

export function Screws({ w, h, color = '#8b8f92' }: { w: number; h: number; color?: string }) {
  return (
    <g pointerEvents="none">
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, y]) => (
        <g key={`${x}${y}`} transform={`translate(${x * (w / 2 - 8)} ${y * (h / 2 - 8)})`}>
          <circle r={3} fill={color} />
          <path d="M-2 0 H2" stroke="#333" strokeWidth={1} />
        </g>
      ))}
    </g>
  )
}
