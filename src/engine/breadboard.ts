/** Hole layout of a solderless breadboard, in bench units around its centre. */
export const COLUMNS = 29
export const PITCH = 20

export interface Hole {
  id: string
  x: number
  y: number
  /** holes with the same strip are joined inside the board */
  strip: string
}

const columns = Array.from({ length: COLUMNS }, (_, k) => k + 1)
const at = (column: number) => PITCH * (column - (COLUMNS + 1) / 2)

export const RAILS = [['tp', -160], ['tn', -140], ['bp', 140], ['bn', 160]] as const
export const ROWS = [
  ['a', -100], ['b', -80], ['c', -60], ['d', -40], ['e', -20],
  ['f', 20], ['g', 40], ['h', 60], ['i', 80], ['j', 100],
] as const

export const HOLES: Hole[] = [
  ...RAILS.flatMap(([rail, y]) => columns.map((n) => ({ id: `${rail}${n}`, x: at(n), y, strip: rail }))),
  ...ROWS.flatMap(([row, y]) => columns.map((n) => ({ id: `${row}${n}`, x: at(n), y, strip: `${y < 0 ? 'T' : 'B'}${n}` }))),
]
