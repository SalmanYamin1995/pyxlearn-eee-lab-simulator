/** Time buckets across a window: enough for one per pixel column. */
export const BUCKETS = 1000
const CAPACITY = BUCKETS + 1

export interface Point {
  t: number
  v: number
}

export interface Row {
  t: number
  /** least and greatest value of each trace within the row's time bucket; null where it has none */
  lo: (number | null)[]
  hi: (number | null)[]
}

class Ring {
  private bucket = new Float64Array(CAPACITY)
  private t = new Float64Array(CAPACITY)
  private lo = new Float64Array(CAPACITY)
  private hi = new Float64Array(CAPACITY)
  private head = 0
  private count = 0

  push(bucket: number, t: number, v: number): void {
    const last = (this.head - 1 + CAPACITY) % CAPACITY
    if (this.count && this.bucket[last] === bucket) {
      this.t[last] = t
      if (v < this.lo[last]) this.lo[last] = v
      if (v > this.hi[last]) this.hi[last] = v
      return
    }
    this.bucket[this.head] = bucket
    this.t[this.head] = t
    this.lo[this.head] = this.hi[this.head] = v
    this.head = (this.head + 1) % CAPACITY
    if (this.count < CAPACITY) this.count++
  }

  /** Oldest first, dropping what has slid out of the window ending at bucket `latest`. */
  each(latest: number, visit: (bucket: number, t: number, lo: number, hi: number) => void): void {
    for (let k = 0; k < this.count; k++) {
      const i = (this.head - this.count + k + CAPACITY) % CAPACITY
      if (this.bucket[i] > latest - BUCKETS) visit(this.bucket[i], this.t[i], this.lo[i], this.hi[i])
    }
  }
}

/**
 * The recent history of a set of traces. Each time bucket keeps its extremes, so a fast signal shows its
 * true envelope on a long window instead of aliasing.
 */
export class Recorder {
  keys: string[] = []
  window = 1
  private rings = new Map<string, Ring>()
  private latest = 0

  /** Traces already being recorded keep their history unless the window changes. */
  configure(keys: string[], window: number): void {
    if (window !== this.window) this.clear()
    this.window = window
    this.keys = keys
    this.rings = new Map(keys.map((k) => [k, this.rings.get(k) ?? new Ring()]))
  }

  clear(): void {
    this.rings = new Map(this.keys.map((k) => [k, new Ring()]))
    this.latest = 0
  }

  /** One sample per key, in order; NaN skips a key. */
  push(t: number, values: number[]): void {
    const bucket = Math.floor((t / this.window) * BUCKETS)
    this.latest = bucket
    for (let k = 0; k < this.keys.length; k++) {
      if (!Number.isNaN(values[k])) this.rings.get(this.keys[k])!.push(bucket, t, values[k])
    }
  }

  /** A trace as a line: one point per bucket, or two where the signal moved within it. */
  points(key: string): Point[] {
    const out: Point[] = []
    this.rings.get(key)?.each(this.latest, (_, t, lo, hi) => {
      if (hi - lo <= 1e-9 * Math.max(1, Math.abs(hi))) return out.push({ t, v: hi })
      // Visit first the end nearer to where the line already is.
      const previous = out.length ? out[out.length - 1].v : lo
      const rising = Math.abs(previous - lo) <= Math.abs(previous - hi)
      out.push({ t, v: rising ? lo : hi }, { t, v: rising ? hi : lo })
    })
    return out
  }

  /** All traces on one time column, for export. */
  table(): Row[] {
    const rows = new Map<number, Row>()
    this.keys.forEach((key, column) => {
      this.rings.get(key)!.each(this.latest, (bucket, t, lo, hi) => {
        let row = rows.get(bucket)
        if (!row) rows.set(bucket, (row = { t, lo: this.keys.map(() => null), hi: this.keys.map(() => null) }))
        row.lo[column] = lo
        row.hi[column] = hi
      })
    })
    return [...rows.entries()].sort((a, b) => a[0] - b[0]).map(([, row]) => row)
  }
}
