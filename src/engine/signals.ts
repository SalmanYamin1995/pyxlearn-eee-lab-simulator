import type { Component } from './types'

export type Unit = 'V' | 'A' | 'W'

export interface SignalSpec {
  id: string
  label: string
  unit: Unit
}

/** Something to measure across: the voltage from `plus` to `minus`, and the current through `branch`. */
interface Port {
  /** prefix of the signal ids; '' for a part with a single port */
  id: string
  name: string
  plus: string
  minus: string
  /** solver branch carrying the current; null while the path is open */
  branch: string | null
  units: Unit[]
}

const ALL: Unit[] = ['V', 'A', 'W']
const VOLTS: Unit[] = ['V']

const port = (id: string, name: string, plus: string, minus: string, branch: string | null, units = ALL): Port =>
  ({ id, name, plus, minus, branch, units })

function ports(c: Component): Port[] {
  const p = c.props
  const pair = (branch: string, plus = 'a', minus = 'b') => [port('', '', plus, minus, branch)]
  switch (c.type) {
    case 'dcSupply': return [port('', '', 'pos', 'neg', 'src')]
    case 'funcGen': return [port('ch1', 'CH1', 'out', 'gnd', 'src'), port('ch2', 'CH2', 'out2', 'gnd', 'src2')]
    case 'resistor': return pair('r')
    case 'capacitor':
    case 'inductor': return pair('x')
    case 'diode':
    case 'zener':
    case 'led': return pair('d', 'a', 'k')
    case 'pot': return [port('aw', 'A–W', 'a', 'w', 'aw'), port('wb', 'W–B', 'w', 'b', 'wb')]
    case 'lampBoard': return [0, 1, 2, 3].map((k) => port(`l${k + 1}`, `L${k + 1}`, `a${k}`, `b${k}`, `lamp${k}`))
    case 'spst':
    case 'pushNO':
    case 'pushNC': return pair('s')
    case 'spdt': return (['t1', 't2'] as const).map((t) =>
      port(t, `C–${t.toUpperCase()}`, 'c', t, (p.pos === 'p') === (t === 't1') ? 's' : null))
    case 'dpst': return [port('p1', 'Pole 1', 'a1', 'b1', 's1'), port('p2', 'Pole 2', 'a2', 'b2', 's2')]
    case 'dpdt': return [1, 2].flatMap((n) => (['p', 'q'] as const).map((t) =>
      port(`${t}${n}`, `C${n}–${t.toUpperCase()}${n}`, `c${n}`, `${t}${n}`, p.pos === t ? `s${n}` : null)))
    case 'ammeter': return pair('m', 'pos', 'neg')
    case 'voltmeter': return [port('', '', 'pos', 'neg', null, VOLTS)]
    case 'multimeter': return [port('v', 'V input', 'v', 'com', null, VOLTS), port('a', 'A input', 'a', 'com', 'fuse', ['A'])]
    case 'scope': return [port('ch1', 'CH1', 'ch1', 'gnd', null, VOLTS), port('ch2', 'CH2', 'ch2', 'gnd', null, VOLTS)]
    case 'breadboard': return []
  }
}

const NAMES: Record<Unit, string> = { V: 'voltage', A: 'current', W: 'power' }
const SUFFIX: Record<Unit, string> = { V: 'v', A: 'i', W: 'p' }

const signalId = (port: Port, unit: Unit) => (port.id ? `${port.id}.` : '') + SUFFIX[unit]

/** Everything that can be plotted for a part. */
export function signalsFor(c: Component): SignalSpec[] {
  return ports(c).flatMap((x) =>
    x.units.map((unit) => {
      const label = x.name ? `${x.name} ${NAMES[unit]}` : NAMES[unit][0].toUpperCase() + NAMES[unit].slice(1)
      return { id: signalId(x, unit), label, unit }
    }),
  )
}

/** The two terminals a voltage signal is measured between. */
export function voltageTerminals(c: Component, signal: string): { plus: string; minus: string } | null {
  const x = ports(c).find((o) => o.units.includes('V') && signalId(o, 'V') === signal)
  return x ? { plus: x.plus, minus: x.minus } : null
}

/**
 * A function reading one signal from the solved circuit, or null if the part has no such signal.
 * A source's current and power are what it delivers; elsewhere they are what flows from plus to minus.
 */
export function probe(
  c: Component,
  signal: string,
  voltage: (term: string) => () => number,
  current: (branch: string) => () => number,
): (() => number) | null {
  for (const x of ports(c)) {
    const unit = x.units.find((u) => signalId(x, u) === signal)
    if (!unit) continue
    const plus = voltage(x.plus)
    const minus = voltage(x.minus)
    const i = x.branch ? current(x.branch) : () => 0
    if (unit === 'V') return () => plus() - minus()
    if (unit === 'A') return i
    return () => (plus() - minus()) * i()
  }
  return null
}
