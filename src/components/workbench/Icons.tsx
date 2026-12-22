import type { ComponentType } from '../../engine/types'

/** Circuit symbols, so parts can be recognised the way they appear in a lab sheet. */
const PATHS: Record<ComponentType, string> = {
  breadboard: 'M2 3H26V21H2Z M2 12H26 M7 7h0.1 M12 7h0.1 M17 7h0.1 M22 7h0.1 M7 17h0.1 M12 17h0.1 M17 17h0.1 M22 17h0.1',
  dcSupply: 'M2 12H11 M11 4V20 M17 8V16 M17 12H26',
  funcGen: 'M4 12a10 10 0 1 0 20 0a10 10 0 1 0 -20 0 M8 12q3 -8 6 0t6 0',
  resistor: 'M1 12H6l2 -5 4 10 4 -10 4 10 2 -5H27',
  pot: 'M1 16H6l2 -5 4 10 4 -10 4 10 2 -5H27 M14 2V9 M11 6l3 4 3 -4',
  lampBoard: 'M2 12H7 M21 12H26 M7 12a7 7 0 1 0 14 0a7 7 0 1 0 -14 0 M9 7l10 10 M19 7L9 17',
  capacitor: 'M2 12H11 M11 4V20 M17 4V20 M17 12H26',
  inductor: 'M1 14H5 a3 3 0 0 1 6 0 a3 3 0 0 1 6 0 a3 3 0 0 1 6 0 H27',
  diode: 'M2 12H9 M9 6V18L19 12Z M19 6V18 M19 12H26',
  zener: 'M2 12H9 M9 6V18L19 12Z M16 4L19 6V18L22 20 M19 12H26',
  led: 'M2 14H9 M9 8V20L19 14Z M19 8V20 M19 14H26 M12 6l3 -4 M17 6l3 -4',
  spst: 'M2 16H8 L20 7 M20 16H26',
  spdt: 'M2 12H8 L20 6 M20 6H26 M20 18H26',
  dpst: 'M2 8H8 L19 2 M20 8H26 M2 20H8 L19 14 M20 20H26 M13 6V16',
  dpdt: 'M2 7H8 L20 3H26 M20 10H26 M2 18H8 L20 14H26 M20 21H26 M13 6V16',
  pushNO: 'M2 17H9 M19 17H26 M8 10H20 M14 10V3',
  pushNC: 'M2 13H9 M19 13H26 M7 17H21 M14 17V3',
  ammeter: 'M5 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0 M10 17l4 -10 4 10 M11.5 14h5',
  voltmeter: 'M5 12a9 9 0 1 0 18 0a9 9 0 1 0 -18 0 M10 7l4 10 4 -10',
  multimeter: 'M7 2H21V22H7Z M10 5H18V9H10Z M11 16a3 3 0 1 0 6 0a3 3 0 1 0 -6 0',
  scope: 'M2 3H26V21H2Z M5 12q4 -10 8 0t8 0',
}

export function PartIcon({ type }: { type: ComponentType }) {
  return (
    <svg width={28} height={24} viewBox="0 0 28 24" fill="none" stroke="currentColor" strokeWidth={1.6}
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="shrink-0 text-amber-300">
      <path d={PATHS[type]} />
    </svg>
  )
}
