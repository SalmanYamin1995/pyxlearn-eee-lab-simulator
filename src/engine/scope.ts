const CAPACITY = 12000

export interface ChannelStats {
  vpp: number
  vrms: number
  mean: number
  freq: number | null
}

export interface ScopeView {
  /** seconds across the screen */
  span: number
  /** sample times relative to the left edge */
  t: number[]
  ch1: number[]
  ch2: number[]
  stats: { ch1: ChannelStats; ch2: ChannelStats }
  triggered: boolean
}

export class ScopeBuffer {
  private t = new Float64Array(CAPACITY)
  private a = new Float64Array(CAPACITY)
  private b = new Float64Array(CAPACITY)
  private head = 0
  private count = 0
  private last = -Infinity

  clear(): void {
    this.head = this.count = 0
    this.last = -Infinity
  }

  push(t: number, ch1: number, ch2: number, interval: number): void {
    if (t - this.last < interval * 0.999) return
    this.last = t
    this.t[this.head] = t
    this.a[this.head] = ch1
    this.b[this.head] = ch2
    this.head = (this.head + 1) % CAPACITY
    this.count = Math.min(CAPACITY, this.count + 1)
  }

  view(span: number, source: 'ch1' | 'ch2', level: number, rising: boolean, ac: [boolean, boolean]): ScopeView | null {
    const n = this.count
    if (n < 2) return null
    const at = (k: number) => (this.head - n + k + CAPACITY) % CAPACITY // k = 0 is oldest
    const now = this.t[at(n - 1)]

    // Measure over the most recent four screens.
    let from = n - 1
    while (from > 0 && now - this.t[at(from - 1)] <= span * 4) from--
    const all = (arr: Float64Array) => {
      const times: number[] = []
      const values: number[] = []
      for (let k = from; k < n; k++) {
        times.push(this.t[at(k)])
        values.push(arr[at(k)])
      }
      return { times, values }
    }
    const s1 = all(this.a)
    const s2 = all(this.b)
    const stats = { ch1: measure(s1.times, s1.values), ch2: measure(s2.times, s2.values) }

    // Latest trigger crossing that still has a full screen of samples after it.
    const src = source === 'ch1' ? this.a : this.b
    const coupled = (source === 'ch1' ? ac[0] : ac[1]) ? stats[source].mean : 0
    const threshold = level + coupled
    let start = -1
    let startTime = now - span
    for (let k = n - 1; k > 0; k--) {
      const t1 = this.t[at(k)]
      if (t1 > now - span) continue
      if (now - t1 > span * 3) break
      const y0 = src[at(k - 1)]
      const y1 = src[at(k)]
      if (rising ? y0 < threshold && y1 >= threshold : y0 > threshold && y1 <= threshold) {
        start = k
        const t0 = this.t[at(k - 1)]
        startTime = t0 + ((threshold - y0) / (y1 - y0)) * (t1 - t0)
        break
      }
    }
    const triggered = start >= 0
    if (!triggered) {
      start = n - 1
      while (start > 0 && this.t[at(start - 1)] >= startTime) start--
    }

    const view: ScopeView = { span, t: [], ch1: [], ch2: [], stats, triggered }
    for (let k = start; k < n; k++) {
      const i = at(k)
      const t = this.t[i] - startTime
      if (t > span * 1.001) break
      view.t.push(t)
      view.ch1.push(this.a[i] - (ac[0] ? stats.ch1.mean : 0))
      view.ch2.push(this.b[i] - (ac[1] ? stats.ch2.mean : 0))
    }
    return view
  }
}

/** Amplitude, true RMS and frequency (from rising mean crossings with hysteresis). */
export function measure(t: number[], y: number[]): ChannelStats {
  let min = Infinity
  let max = -Infinity
  let sum = 0
  let sq = 0
  for (const v of y) {
    if (v < min) min = v
    if (v > max) max = v
    sum += v
    sq += v * v
  }
  const mean = sum / y.length
  const vpp = max - min
  const hyst = vpp * 0.1
  let armed = false
  let first: number | null = null
  let lastCross = 0
  let cycles = 0
  if (vpp > 1e-3) {
    for (let k = 1; k < y.length; k++) {
      if (y[k] < mean - hyst) armed = true
      else if (armed && y[k] >= mean && y[k - 1] < mean) {
        const tc = t[k - 1] + ((mean - y[k - 1]) / (y[k] - y[k - 1])) * (t[k] - t[k - 1])
        if (first === null) first = tc
        else cycles++
        lastCross = tc
        armed = false
      }
    }
  }
  const freq = cycles > 0 ? cycles / (lastCross - first!) : null
  return { vpp, vrms: Math.sqrt(sq / y.length), mean, freq }
}
