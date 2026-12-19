# EEE virtual lab

A browser workbench for wiring up sources, passives, switches, lamps and instruments and watching them behave.

    npm install
    npm run dev      # start the lab
    npm test         # solver and file-format tests
    npm run build    # type-check and bundle

## Controls

- Click or drag a part from the tray onto the bench.
- Click a terminal, then another, to run a jump wire (or drag between them).
- Drag knobs up or down. Shift-click a push button to latch it.
- `R` rotates the selected part, `Delete` removes it, `Esc` cancels a wire.
- Drag the bench to pan, scroll to zoom.

## Layout

- `src/engine` - MNA solver, component models, time-step loop, scope processing. No UI imports.
- `src/components/equipment` - instrument faces and the oscilloscope screen.
- `src/components/workbench` - pan/zoom canvas, wiring, tray, inspector, toolbar.
- `src/state` - circuit store and starter presets.

## Modelling notes

DC supply: 0.01 Ω output with constant-current limiting. Function generator: 50 Ω output. Voltmeter 10 MΩ,
ammeter 0.01 Ω, scope inputs 1 MΩ. Lamp filaments are about ten times less resistive cold than hot.
