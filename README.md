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
- **Graphs** plots voltage, current or power of any part against time, up to eight signals, one plot per unit. Select a part and press *Graph this part* (also on the right-click menu), or add signals in the panel. *Hold* freezes the picture; export it as PNG or SVG (dark or light background) or the data as CSV.
- Drop a part so its terminals sit on breadboard holes to plug it in. Dragging the board carries it along.

## Layout

- `src/engine` - MNA solver, component models, time-step loop, scope processing. No UI imports.
- `src/components/equipment` - instrument faces and the oscilloscope screen.
- `src/components/workbench` - pan/zoom canvas, wiring, tray, inspector, toolbar.
- `src/state` - circuit store and starter presets.

## Modelling notes

DC supply: 0.01 Ω output with constant-current limiting. Function generator: two 50 Ω outputs with a common ground. Breadboard:
five-hole column strips either side of the centre channel, and four full-length rails. Voltmeter 10 MΩ,
ammeter 0.01 Ω, scope inputs 1 MΩ. Lamp filaments are about ten times less resistive cold than hot.

Capacitors and inductors are integrated with the trapezoidal rule, falling back to backward Euler for two
steps after a switch, edge or rewire. Time constants below about 40 µs are drawn coarsely. Opening an
inductive circuit shows a voltage spike whose height depends on the time step, so it is not a real value.
