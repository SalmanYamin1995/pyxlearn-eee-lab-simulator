import { parseSI } from '../engine/units'

export interface Question {
  ask: string
  unit: string
  answer: number
  /** how far off still counts, as a fraction of the answer */
  within: number
  hint: string
}

export interface Experiment {
  id: string
  title: string
  aim: string
  /** name of the starter circuit it is done on */
  preset: string
  steps: string[]
  questions: Question[]
  conclusion: string
}

/** The answers are checked against the simulator in experiments.test.ts. */
export const EXPERIMENTS: Experiment[] = [
  {
    id: 'divider',
    title: 'Voltage divider',
    aim: 'Find how two resistors share a voltage, and what a load does to it.',
    preset: 'DC voltage divider',
    steps: [
      'The supply gives 12 V across 1 kΩ and 2.2 kΩ in series. The multimeter reads the voltage across the 2.2 kΩ resistor.',
      'Work out what it should read from V × R2 / (R1 + R2), then compare.',
      'For question 3, select the 2.2 kΩ resistor and change it to 1k.',
      'For question 4, add another 1 kΩ resistor and wire it across the one you changed.',
    ],
    questions: [
      { ask: 'Voltage across the 2.2 kΩ resistor', unit: 'V', answer: 8.25, within: 0.02, hint: '12 × 2.2 / (1 + 2.2).' },
      { ask: 'Current through both resistors', unit: 'A', answer: 0.00375, within: 0.03, hint: 'The same current flows through both: 12 V over the total resistance.' },
      { ask: 'Voltage after changing 2.2 kΩ to 1 kΩ', unit: 'V', answer: 6, within: 0.02, hint: 'Equal resistors share the voltage equally.' },
      { ask: 'Voltage with a second 1 kΩ across it', unit: 'V', answer: 4, within: 0.02, hint: 'Two 1 kΩ in parallel make 500 Ω. Use that as R2.' },
    ],
    conclusion: 'The output depends only on the ratio of the resistors, until something draws current from it. A load lowers R2, and the voltage with it.',
  },
  {
    id: 'rc',
    title: 'Charging a capacitor',
    aim: 'Measure the time constant of an RC circuit and see that it is R × C.',
    preset: 'RC charge and discharge',
    steps: [
      'The switch connects 470 µF to 12 V through 10 kΩ, or shorts it out through the same resistor.',
      'Open Graphs, add the voltmeter’s voltage and set the span to 30 s.',
      'Press Reset to start with an empty capacitor and watch it charge. Hold freezes the graph; point at it to read values.',
      'Once it is close to 12 V, throw the switch and watch it discharge.',
      'For question 4, change the resistor to 5k.',
    ],
    questions: [
      { ask: 'Time constant, R × C', unit: 's', answer: 4.7, within: 0.03, hint: '10 000 Ω × 0.00047 F.' },
      { ask: 'Voltage one time constant after starting to charge', unit: 'V', answer: 7.59, within: 0.06, hint: 'It has covered 63.2 % of the way to 12 V.' },
      { ask: 'Voltage one time constant after starting to discharge from 12 V', unit: 'V', answer: 4.41, within: 0.08, hint: 'What is left is 36.8 % of 12 V.' },
      { ask: 'Time constant with 5 kΩ', unit: 's', answer: 2.35, within: 0.03, hint: 'It is proportional to R.' },
    ],
    conclusion: 'Whatever the voltage, the capacitor covers 63 % of the remaining distance in each time constant. After five of them it is within 1 %.',
  },
  {
    id: 'resonance',
    title: 'Series resonance',
    aim: 'Find the resonant frequency and bandwidth of a series RLC circuit.',
    preset: 'Series RLC resonance',
    steps: [
      'A 10 mH coil with 1 Ω of winding, 1 µF and 100 Ω are in series across the generator. Scope CH2 shows the resistor.',
      'Work out the resonant frequency from 1 / (2π√(LC)).',
      'Open Graphs and choose Frequency. The input is the generator and the output is scope CH2.',
      'Read the peak and the two −3 dB frequencies above the plot. The bandwidth is the gap between them.',
      'Set the generator to the peak, then well to either side, and watch CH2 shrink on the scope.',
      'For question 4, change the resistor to 200.',
    ],
    questions: [
      { ask: 'Resonant frequency', unit: 'Hz', answer: 1591.5, within: 0.03, hint: '√(0.01 × 0.000001) = 0.0001.' },
      { ask: 'Bandwidth with 100 Ω', unit: 'Hz', answer: 1607, within: 0.05, hint: 'Upper −3 dB frequency less the lower one. It should be close to R / (2πL).' },
      { ask: 'Quality factor, resonant frequency / bandwidth', unit: '', answer: 0.99, within: 0.06, hint: 'Divide your first answer by your second.' },
      { ask: 'Bandwidth with 200 Ω', unit: 'Hz', answer: 3199, within: 0.05, hint: 'It is proportional to the total resistance, winding included.' },
    ],
    conclusion: 'L and C set where the peak is; the resistance sets how sharp it is. Less resistance gives a narrower, more selective circuit.',
  },
  {
    id: 'rectifier',
    title: 'Half-wave rectifier',
    aim: 'Turn AC into DC with a diode, and smooth it with a capacitor.',
    preset: 'Half-wave rectifier',
    steps: [
      'Scope CH1 shows the generator, a 50 Hz sine wave of 10 V peak. CH2 shows the 10 kΩ load after the diode.',
      'Measure the peak of CH2 with the scope’s Cursor or Measure button.',
      'Close the switch to put 10 µF across the load. Measure the ripple: the highest voltage less the lowest.',
      'For question 4, change the capacitor to 100u and give it a second to settle.',
    ],
    questions: [
      { ask: 'Peak voltage across the load, switch open', unit: 'V', answer: 9.4, within: 0.03, hint: 'The 10 V peak less the drop of the diode.' },
      { ask: 'Drop across the diode at the peak', unit: 'V', answer: 0.55, within: 0.25, hint: 'The peak of CH1 less the peak of CH2.' },
      { ask: 'Ripple with 10 µF, peak to peak', unit: 'V', answer: 1.5, within: 0.15, hint: 'Roughly V / (f × R × C), and a little less because the capacitor is topped up before a full cycle is over.' },
      { ask: 'Ripple with 100 µF, peak to peak', unit: 'V', answer: 0.17, within: 0.25, hint: 'Ten times the capacitance gives about a tenth of the ripple.' },
    ],
    conclusion: 'The diode passes one half of each cycle and takes about 0.6 V for itself. The capacitor carries the load through the gaps; more capacitance means less ripple.',
  },
  {
    id: 'zener',
    title: 'Zener regulator',
    aim: 'Hold a voltage steady while the supply changes, and find where that stops working.',
    preset: 'Zener regulator',
    steps: [
      'The 5.1 V Zener is connected in reverse, fed from 12 V through 470 Ω. The voltmeter is across it.',
      'Read the voltage, then turn the supply up to 15 V and read it again.',
      'Turn the supply down to 4 V and read it once more.',
    ],
    questions: [
      { ask: 'Output with a 12 V supply', unit: 'V', answer: 5.15, within: 0.03, hint: 'Close to the Zener voltage.' },
      { ask: 'Current through the 470 Ω resistor at 12 V', unit: 'A', answer: 0.0146, within: 0.04, hint: 'The resistor has 12 V less the output across it.' },
      { ask: 'Output with a 15 V supply', unit: 'V', answer: 5.18, within: 0.03, hint: 'It should have hardly moved.' },
      { ask: 'Output with a 4 V supply', unit: 'V', answer: 4, within: 0.03, hint: 'Below its Zener voltage the diode conducts almost nothing.' },
    ],
    conclusion: 'In breakdown the Zener takes whatever current keeps its voltage nearly constant, and the resistor drops the rest. Below the Zener voltage there is nothing left to regulate.',
  },
]

export type Mark = 'blank' | 'unreadable' | 'right' | 'prefix' | 'wrong'

/** Mark a typed answer. Units are optional and prefixes count: 3.75m, 3.75 mA and 0.00375 are the same. */
export function mark(q: Question, text: string): Mark {
  if (!text.trim()) return 'blank'
  const value = parseSI(text.replace('−', '-'))
  if (value === null) return 'unreadable'
  const close = (v: number) => Math.abs(v - q.answer) <= Math.abs(q.answer) * q.within
  if (close(value)) return 'right'
  return [1e-6, 1e-3, 1e3, 1e6].some((k) => close(value * k)) ? 'prefix' : 'wrong'
}
