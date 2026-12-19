const CAPACITY = 12000

/** Graticule of the TBS1000C: 15 divisions across, 8 up. */
export const HDIVS = 15
export const VDIVS_ON_SCREEN = 8
export const TDIVS = [2e-5, 5e-5, 1e-4, 2e-4, 5e-4, 1e-3, 2e-3, 5e-3, 1e-2, 2e-2, 5e-2, 0.1, 0.2, 0.5]
export const VDIVS = [0.05, 0.1, 0.2, 0.5, 1, 2, 5, 10]

export type Coupling = 'dc' | 'ac' | 'gnd'

export interface ChannelStats {
  vpp: number
  vrms: number
  mean: number
  freq: number | null
}

export type ScopeChannel = 'ch1' | 'ch2'

/** Time per division and horizontal position of one channel. CH1 keeps the unnumbered names. */
export const horizontal = (p: Settings, ch: ScopeChannel) => ({
  tdiv: p[ch === 'ch1' ? 'tdiv' : 'tdiv2'] as number,
  hpos: (p[ch === 'ch1' ? 'hpos' : 'hpos2'] as number) || 0,
})

/** One buffer's cut of the record: both signals on a single timebase. */
export interface Capture {
  span: number
  t: number[]
  ch1: number[]
  ch2: number[]
  stats: { ch1: ChannelStats; ch2: ChannelStats }
  triggered: boolean
}

/** What the screen shows: each channel on its own timebase. */
export interface ScopeView {
  /** seconds across the screen */
  span: { ch1: number; ch2: number }
  /** sample times relative to the left edge */
  t: { ch1: number[]; ch2: number[] }
  ch1: number[]
  ch2: number[]
  stats: { ch1: ChannelStats; ch2: ChannelStats }
  triggered: boolean
  /** present while SINGLE is in force: waiting for the trigger, or holding what it caught */
  single?: 'ready' | 'done'
}

/** A SINGLE acquisition: `id` tells one press of the key from the next. */
export interface Shot {
  id: number
  source: 'ch1' | 'ch2'
  level: number
  rising: boolean
  coupling: Coupling
  /** seconds of record still wanted once the trigger has come */
  after: number
}

export class ScopeBuffer {
  private t = new Float64Array(CAPACITY)
  private a = new Float64Array(CAPACITY)
  private b = new Float64Array(CAPACITY)
  private head = 0
  private count = 0
  private last = -Infinity
  private shot = 0
  /** when the SINGLE trigger came */
  private hit: number | null = null
  private held = false
  /** the level AC coupling takes out, as it stood when SINGLE was pressed */
  private bias = 0

  private trigT = -Infinity
  private trigY = 0

  clear(): void {
    this.head = this.count = this.shot = 0
    this.last = -Infinity
    this.trigT = -Infinity
    this.trigY = 0
    this.hit = null
    this.held = false
  }

  /** Has the acquisition asked for by SINGLE press `id` been made? */
  done(id: number): boolean {
    return this.held && this.shot === id
  }

  push(t: number, ch1: number, ch2: number, interval: number, shot?: Shot): void {
    if ((shot?.id ?? 0) !== this.shot) this.arm(shot)
    if (this.held) return
    const srcY = shot?.source === 'ch2' ? ch2 : ch1
    if (shot && this.hit === null && this.trigT > -Infinity) this.catch(shot, t, srcY)
    this.trigT = t
    this.trigY = srcY
    if (t - this.last < interval * 0.999) return
    this.last = t
    this.t[this.head] = t
    this.a[this.head] = ch1
    this.b[this.head] = ch2
    this.head = (this.head + 1) % CAPACITY
    this.count = Math.min(CAPACITY, this.count + 1)
    if (shot && this.hit !== null) this.held = t - this.hit >= shot.after
  }

  private arm(shot?: Shot): void {
    this.shot = shot?.id ?? 0
    this.hit = null
    this.held = false
    this.bias = 0
    this.trigT = -Infinity
    this.trigY = 0
    if (shot?.coupling !== 'ac' || !this.count) return
    const data = shot.source === 'ch1' ? this.a : this.b
    let sum = 0
    for (let k = 1; k <= this.count; k++) sum += data[(this.head - k + CAPACITY) % CAPACITY]
    this.bias = sum / this.count
  }

  private catch(shot: Shot, t1: number, y1: number): void {
    if (shot.coupling === 'gnd') return
    const t0 = this.trigT
    const y0 = this.trigY
    const level = shot.level + this.bias
    if (shot.rising ? y0 < level && y1 >= level : y0 > level && y1 <= level) {
      this.hit = t0 + ((level - y0) / (y1 - y0)) * (t1 - t0)
    }
  }

  view(span: number, source: 'ch1' | 'ch2', level: number, rising: boolean, coupling: [Coupling, Coupling], trigAt = 0.5): Capture | null {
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
    const zeroStats = (): ChannelStats => ({ vpp: 0, vrms: 0, mean: 0, freq: null })
    const channelStats = (arr: Float64Array, mode: Coupling): { stats: ChannelStats; offset: number } => {
      if (mode === 'gnd') return { stats: zeroStats(), offset: 0 }
      const s = all(arr)
      const raw = measure(s.times, s.values)
      if (mode === 'ac') {
        const acRms = Math.sqrt(Math.max(0, raw.vrms * raw.vrms - raw.mean * raw.mean))
        return { stats: { vpp: raw.vpp, vrms: acRms, mean: 0, freq: raw.freq }, offset: raw.mean }
      }
      return { stats: raw, offset: 0 }
    }
    const c1 = channelStats(this.a, coupling[0])
    const c2 = channelStats(this.b, coupling[1])
    const stats = { ch1: c1.stats, ch2: c2.stats }

    // Latest trigger crossing that has the rest of the screen after it. `trigAt` is where on the screen it sits.
    const srcIdx = source === 'ch1' ? 0 : 1
    const srcMode = coupling[srcIdx]
    const src = srcIdx === 0 ? this.a : this.b
    const srcOffset = srcIdx === 0 ? c1.offset : c2.offset
    const threshold = level + srcOffset
    const before = span * trigAt
    const after = span - before
    let startTime = now - span
    let triggered = false
    if (this.hit !== null) {
      // SINGLE holds on to its own trigger, whatever else is in the record.
      startTime = this.hit - before
      triggered = true
    } else if (srcMode !== 'gnd') {
      for (let k = n - 1; k > 0; k--) {
        const t1 = this.t[at(k)]
        if (t1 > now - after) continue
        if (now - t1 > span * 3) break
        const y0 = src[at(k - 1)]
        const y1 = src[at(k)]
        if (rising ? y0 < threshold && y1 >= threshold : y0 > threshold && y1 <= threshold) {
          const t0 = this.t[at(k - 1)]
          startTime = t0 + ((threshold - y0) / (y1 - y0)) * (t1 - t0) - before
          triggered = true
          break
        }
      }
    }
    let start = n - 1
    while (start > 0 && this.t[at(start - 1)] >= startTime) start--

    const view: Capture = { span, t: [], ch1: [], ch2: [], stats, triggered }
    for (let k = start; k < n; k++) {
      const i = at(k)
      const t = this.t[i] - startTime
      if (t > span * 1.001) break
      view.t.push(t)
      view.ch1.push(coupling[0] === 'gnd' ? 0 : this.a[i] - c1.offset)
      view.ch2.push(coupling[1] === 'gnd' ? 0 : this.b[i] - c2.offset)
    }
    return view
  }
}

/** CH1 plus or minus CH2 on CH1's time axis. The two are matched by time from the trigger. */
export function mathTrace(view: ScopeView, p: Settings): { t: number[]; v: number[] } {
  const sum = p.mathOp === '+' ? 1 : -1
  const trigger = (ch: ScopeChannel) => view.span[ch] * (0.5 + horizontal(p, ch).hpos / HDIVS)
  const shift = trigger('ch2') - trigger('ch1')
  const times = view.t.ch2
  const out = { t: [] as number[], v: [] as number[] }
  if (!times.length) return out
  if (times.length === 1) {
    view.t.ch1.forEach((t, i) => {
      if (Math.abs(t + shift - times[0]) <= 1e-12) {
        out.t.push(t)
        out.v.push(view.ch1[i] + sum * view.ch2[0])
      }
    })
    return out
  }
  let k = 1
  view.t.ch1.forEach((t, i) => {
    const want = t + shift
    while (k < times.length - 1 && times[k] < want) k++
    if (!(want >= times[0] && want <= times[times.length - 1])) return
    const f = (want - times[k - 1]) / (times[k] - times[k - 1] || 1)
    out.t.push(t)
    out.v.push(view.ch1[i] + sum * (view.ch2[k - 1] + f * (view.ch2[k] - view.ch2[k - 1])))
  })
  return out
}

/** Amplitude, true RMS and frequency (from rising mean crossings with hysteresis). */
export function measure(t: number[], y: number[]): ChannelStats {
  if (!y.length) return { vpp: 0, vrms: 0, mean: 0, freq: null }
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

/** Panel settings that put the measured signals on screen, like the AUTOSET key. */
export function autoset(stats: ScopeView['stats']): Record<string, number | string | boolean> {
  const live = (['ch1', 'ch2'] as const).filter((ch) => stats[ch].vpp > 1e-3)
  const source = live.find((ch) => stats[ch].freq) ?? live[0] ?? 'ch1'
  const { freq, mean } = stats[source]
  const scale = (ch: 'ch1' | 'ch2') => VDIVS.find((v) => stats[ch].vpp <= 4 * v) ?? VDIVS[VDIVS.length - 1]
  const both = live.length === 2
  // About three periods across the screen. A channel without a frequency follows the trigger source.
  const timebase = (ch: ScopeChannel) => {
    const f = stats[ch].freq ?? freq
    return f ? TDIVS.find((t) => t * HDIVS * f >= 2.5) ?? TDIVS[TDIVS.length - 1] : null
  }
  const [t1, t2] = [timebase('ch1'), timebase('ch2')]
  return {
    ...Object.fromEntries(live.map((ch) => [ch === 'ch1' ? 'vdiv1' : 'vdiv2', scale(ch)])),
    pos1: both ? 2 : 0,
    pos2: both ? -2 : 0,
    hpos: 0,
    hpos2: 0,
    trigSrc: source,
    trigLevel: mean,
    ...(t1 ? { tdiv: t1 } : {}),
    ...(t2 ? { tdiv2: t2 } : {}),
    frozen: false,
    single: 0,
  }
}

/** What the two cursors point at. Time is measured from the trigger, voltage from the channel's ground. */
export function cursorReadout(p: Record<string, number | string | boolean>) {
  if (p.curType !== 'time' && p.curType !== 'amp') return null
  const n = p.curSrc === 'ch2' ? 2 : 1
  const { tdiv, hpos } = horizontal(p, n === 2 ? 'ch2' : 'ch1')
  const read = (div: number) =>
    p.curType === 'time'
      ? (div - HDIVS / 2 - hpos) * tdiv
      : (div - (p[`pos${n}`] as number)) * (p[`vdiv${n}`] as number)
  const a = read(p.cur1 as number)
  const b = read(p.cur2 as number)
  const delta = Math.abs(b - a)
  return { a, b, delta, freq: p.curType === 'time' && delta ? 1 / delta : null }
}

type Settings = Record<string, number | string | boolean>

/** RUN/STOP: start again if stopped by hand or by a finished SINGLE, otherwise stop. */
export const runStop = (p: Settings, view: ScopeView | null) => ({
  frozen: !(p.frozen || view?.single === 'done'),
  single: 0,
})

let nextShot = 0
/** SINGLE: arm for one acquisition. */
export const singleShot = () => ({ single: (nextShot = Math.max(Date.now(), nextShot + 1)), frozen: false })
