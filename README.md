# EEE virtual lab

A browser workbench for wiring up sources, passives, switches, lamps and instruments and watching them behave.

    npm install
    npm run dev      # start the lab
    npm test         # solver and file-format tests
    npm run build    # type-check and bundle

## Controls

The lab needs a laptop or PC: windows narrower than 1024 px or shorter than 500 px get a message saying so.

- Click or drag a part from the tray onto the bench. The ⓘ button beside it explains what the part is, how to use it, and gives an example.
- Click a terminal, then another, to run a jump wire (or drag between them).
- Turn knobs by dragging in a circle around them. Drag a corner of a selected part to resize it, and Ctrl+click, Shift+click or Ctrl+A to select several. Ctrl+C, Ctrl+V, Ctrl+D and Delete copy, paste, duplicate and remove them; the same actions are on the right-click menu. Shift-click a push button to latch it.
- `R` rotates the selected part, `Delete` removes it, `Esc` cancels a wire.
- Drag the bench to pan, scroll to zoom.
- `Ctrl+Z` undoes and `Ctrl+Y` redoes, changes to values included. One turn of a knob is one step.
- The bench is saved in the browser as you work and is there on the next visit. **Share** makes a link holding the whole circuit; nothing is sent to a server. **Export** saves it to a file.
- **Experiments** opens a guided lab: steps, a ready circuit, and boxes that check the readings you type.
- **Graphs** plots voltage, current or power of any part against time, up to eight signals, one plot per unit. Select a part and press *Graph this part* (also on the right-click menu), or add signals in the panel. *Hold* freezes the picture; export it as PNG or SVG (dark or light background) or the data as CSV.
- **Graphs → Frequency** plots gain and phase from any voltage to another (a Bode plot), with the peak and the −3 dB frequencies.
- Drop a part so its terminals sit on breadboard holes to plug it in. Dragging the board carries it along.

## Layout

- `src/engine` - MNA solver, component and diode models, time-step loop, frequency response, scope processing. No UI imports.
- `src/components/equipment` - instrument faces and the oscilloscope screen.
- `src/components/workbench` - pan/zoom canvas, wiring, tray, inspector, toolbar.
- `src/components/plot` - graphs against time and frequency.
- `src/state` - circuit store, starter presets, guided experiments, autosave and share links.

## Adding an experiment

Add an entry to `src/state/experiments.ts` naming a starter circuit from `presets.ts`, and check its answers against the
simulator in `experiments.test.ts`.

## Modelling notes

DC supply: 0.01 Ω output with constant-current limiting. Function generator: two 50 Ω outputs with a common ground. Breadboard:
five-hole column strips either side of the centre channel, and four full-length rails. Voltmeter 10 MΩ,
ammeter 0.01 Ω, scope inputs 1 MΩ. Lamp filaments are about ten times less resistive cold than hot.

Capacitors and inductors are integrated with the trapezoidal rule, falling back to backward Euler for two
steps after a switch, edge or rewire. Time constants below about 40 µs are drawn coarsely. Opening an
inductive circuit shows a voltage spike whose height depends on the time step, so it is not a real value.

Diodes follow the Shockley equation with series resistance, solved by Newton's method at each step. The 1N4007 and 1N4148
use SPICE model figures; an LED has the forward voltage of its colour at 20 mA; a Zener shows its rated voltage at 5 mA.
Temperature, junction capacitance and the reverse breakdown of ordinary diodes and LEDs are not modelled.

The frequency response is a small-signal analysis: diodes and lamps count as the resistance they have at their DC bias
point, so clipping and other large-signal effects show on the scope but not in the Bode plot.
