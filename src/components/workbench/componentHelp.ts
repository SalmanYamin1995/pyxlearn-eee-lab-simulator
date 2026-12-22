import type { ComponentType } from '../../engine/types'

export interface Help {
  /** What the part is and what it does. */
  what: string
  /** How to work it in this lab. */
  use: string[]
  example: { title: string; steps: string[]; result: string }
}

export const COMPONENT_HELP: Record<ComponentType, Help> = {
  breadboard: {
    what: 'A solderless board for building circuits. Holes are already joined inside it in groups, so parts that share a group are connected without a wire. Each column of five holes (a to e, or f to j) is one group, the channel down the middle separates the two halves, and each of the four long + and − rails is one group from end to end.',
    use: [
      'Place the board first, then drop parts onto it so that their terminals sit on holes.',
      'Click a hole, then another hole or terminal, to run a jump wire.',
      'Feed the + and − rails from a supply, then take power from any rail hole.',
      'Drag the board to move it together with everything plugged into it.',
    ],
    example: {
      title: 'Two resistors in series without a wire between them',
      steps: [
        'Plug one resistor in along row a, from column 1 to column 7.',
        'Plug a second along row b, from column 7 to column 13.',
        'Wire a DC supply to column 1 and column 13.',
      ],
      result: 'Both resistors have a leg in the top half of column 7, so they are joined there and the same current flows through both.',
    },
  },
  dcSupply: {
    what: 'A regulated source of steady (direct) voltage, from 0 to 30 V, with an adjustable current limit. While the circuit draws less than the limit it holds the set voltage (CV, constant voltage). If the circuit tries to draw more, it lowers the voltage to hold the current at the limit (CC, constant current).',
    use: [
      'Connect the circuit between the red + and black − terminals.',
      'Drag around a knob to turn it: COARSE sweeps the whole range, FINE steps the last digit. Or select the supply and type exact values.',
      'The red POWER button switches the output. The left display shows current, the right one voltage.',
      'The green GND post is the case earth. It is not connected to the + or − output.',
      'A lit C.C. lamp means the current limit is in control: check for a short, or raise the limit.',
    ],
    example: {
      title: 'Protecting a circuit with the current limit',
      steps: [
        'Set 12 V and a current limit of 0.1 A.',
        'Connect a 47 Ω resistor rated 1 W across the output.',
      ],
      result: '12 V would push 255 mA, so the supply goes to C.C. and drops to about 4.7 V to hold 0.1 A.',
    },
  },
  funcGen: {
    what: 'A source of repeating signals: sine, square, triangle, ramp, pulse, noise or DC, from 1 Hz to 10 kHz and up to 20 Vpp (peak to peak). It has two outputs, CH1 and CH2, that share one GND terminal. Each output has 50 Ω inside, so its voltage sags when the load resistance is small.',
    use: [
      'Connect the load between CH1 (or CH2) and GND.',
      'Press CH1 or CH2 to choose which channel you are setting.',
      'Pick a shape under Waveforms. Select Frequency, Amplitude, Offset or Phase, then type a number and choose its unit, or turn the Adjust knob (◀ ▶ change the step).',
      'The Output key switches the chosen channel on and off. CH1 starts on and CH2 starts off.',
    ],
    example: {
      title: 'A 1 kHz square wave',
      steps: [
        'Under Waveforms, pick Square.',
        'Select Frequency, type 1 and choose kHz. Select Amplitude, type 4 and choose Vpp.',
        'Wire CH1 to the scope CH1 input and GND to the scope ground, then press Autoset on the scope.',
      ],
      result: 'The scope shows a square wave swinging between +2 V and −2 V, one cycle every 1 ms.',
    },
  },
  resistor: {
    what: 'Opposes current. Ohm’s law gives the current through it: I = V / R. It turns the power it takes (P = V² / R) into heat, and has a rating in watts for how much it can stand. The colour bands encode its value.',
    use: [
      'It works either way round.',
      'Select it to type its resistance (entries like 4.7k work) and power rating.',
      'It warns “over rating” above its rated power, and burns out if held far above it. Press Replace to fit a new one.',
    ],
    example: {
      title: 'Voltage divider',
      steps: [
        'Set a DC supply to 12 V.',
        'Connect 1 kΩ and 2.2 kΩ in series across it.',
        'Put a voltmeter across the 2.2 kΩ resistor.',
      ],
      result: 'The meter reads 12 × 2.2 / (1 + 2.2) = 8.25 V, and 3.75 mA flows through both.',
    },
  },
  diode: {
    what: 'Lets current through one way only: from the anode to the cathode, the end marked with a band. Conducting, it drops about 0.6 to 0.9 V, more at higher current. The other way it blocks. The 1N4007 is a 1 A power rectifier and the 1N4148 a small 200 mA signal diode.',
    use: [
      'The banded end is the cathode. Current flows towards the band.',
      'Always have something in series to limit the current. Far over its rating it burns out; press Replace to fit a new one.',
      'Its reverse breakdown, far above any voltage a supply here can give, is not modelled.',
    ],
    example: {
      title: 'Half-wave rectifier',
      steps: [
        'Set the function generator to a 50 Hz sine wave of 20 Vpp.',
        'Connect its output through the diode to a 10 kΩ resistor, and the other end of the resistor to GND.',
        'Show the generator on scope CH1 and the resistor on CH2.',
      ],
      result: 'Only the positive halves reach the resistor, peaking at about 9.4 V: the 10 V peak less the diode’s drop.',
    },
  },
  zener: {
    what: 'A diode made to be used backwards. Connected in reverse it blocks until the voltage reaches its Zener voltage, then conducts and holds the voltage there. Forwards it behaves like an ordinary diode.',
    use: [
      'To regulate, put the cathode (banded end) towards the positive side.',
      'Feed it through a resistor, which takes up the rest of the supply voltage.',
      'Select it to set its Zener voltage and power rating. It burns out if held far above that rating.',
    ],
    example: {
      title: 'A steady 5.1 V',
      steps: [
        'Connect a 12 V supply through 470 Ω to the banded end of a 5.1 V Zener, and the other end to −.',
        'Put a voltmeter across the Zener.',
        'Turn the supply up to 15 V and down to 9 V.',
      ],
      result: 'The meter stays close to 5.1 V throughout, moving by about 0.1 V.',
    },
  },
  led: {
    what: 'A diode that gives off light when current flows forwards through it. It drops about 2 V if red, yellow or green and 3.2 V if blue or white, and is rated for 20 mA here.',
    use: [
      'The cathode is the end beside the flat edge. Reversed, it stays dark.',
      'It always needs a series resistor: R = (supply − LED voltage) / current.',
      'Without one it burns out. Press Replace to fit a new one.',
    ],
    example: {
      title: 'Choosing the resistor',
      steps: [
        'Set a DC supply to 5 V.',
        'For a red LED at 20 mA, R = (5 − 2) / 0.02 = 150 Ω.',
        'Connect the supply, a 150 Ω resistor, the LED and an ammeter in series.',
      ],
      result: 'The LED lights fully and the ammeter reads 20 mA.',
    },
  },
  pot: {
    what: 'A variable resistor: a resistance wire between ends A and B, with a sliding contact (the wiper, W). The resistance from A to W grows as the slider moves right, while W to B shrinks by the same amount.',
    use: [
      'Drag the slider, or select the part and type the wiper position from 0 to 1.',
      'As a variable resistor, use W and one end only.',
      'As a voltage divider, put the source across A and B and take the output from W.',
    ],
    example: {
      title: 'Adjustable voltage',
      steps: [
        'Connect a 12 V supply across A and B, with + on B and − on A.',
        'Connect a voltmeter from W to A.',
        'Move the slider.',
      ],
      result: 'The reading follows the slider from 0 V at the left to 12 V at the right, and is 6 V in the middle.',
    },
  },
  capacitor: {
    what: 'Stores energy as charge on two plates: Q = C × V. Its voltage cannot change suddenly. On steady DC it charges up and then passes no current; on AC it passes more current the higher the frequency.',
    use: [
      'It has no polarity and no voltage rating in this lab.',
      'Select it to set the capacitance, such as 470u or 100n.',
      'Charging through a resistor R takes a time constant τ = R × C to reach about 63 % of the final voltage, and about 5τ to settle.',
      'It keeps its charge when disconnected. Press Reset in the top bar to empty it.',
    ],
    example: {
      title: 'RC charge and discharge',
      steps: [
        'Load “RC charge and discharge” from Example circuits (12 V, 10 kΩ, 470 µF).',
        'Click the switch to throw it between 1 (charge) and 2 (discharge).',
      ],
      result: 'τ = 10 kΩ × 470 µF = 4.7 s. The voltmeter reaches about 7.6 V after 4.7 s of charging and nearly 12 V after about 25 s.',
    },
  },
  inductor: {
    what: 'A coil of wire that stores energy in its magnetic field: v = L × di/dt. Its current cannot change suddenly. On steady DC it behaves as just the resistance of its winding; on AC it opposes current more the higher the frequency.',
    use: [
      'It works either way round.',
      'Select it to set the inductance and the winding resistance.',
      'With a series resistance R, the current rises with time constant τ = L / R.',
      'Breaking its current causes a voltage spike. The height shown in this lab depends on the time step, so do not measure it.',
    ],
    example: {
      title: 'RL step response',
      steps: [
        'Load “RL step response” from Example circuits (square wave, 100 mH, 100 Ω).',
        'Compare the two traces on the scope: CH1 is the input, CH2 the resistor voltage.',
      ],
      result: 'CH2 rises and falls gradually after each edge. The total resistance is 151 Ω (resistor, winding and generator), so τ = 0.1 / 151 ≈ 0.66 ms.',
    },
  },
  spst: {
    what: 'Single pole, single throw: the simplest switch. One blade either joins its two terminals or leaves them open.',
    use: ['Wire it in series with whatever it should control.', 'Click the blade to switch between ON and OFF.'],
    example: {
      title: 'Lamp on/off switch',
      steps: ['Connect + of a 12 V supply to the switch, the switch to lamp L1, and L1 back to −.', 'Click the switch.'],
      result: 'The lamp lights when the switch is ON and goes out when it is OFF.',
    },
  },
  spdt: {
    what: 'Single pole, double throw: the common terminal C is always joined to one of two others, 1 or 2. It chooses between two paths.',
    use: ['Put what you want to redirect on C.', 'Click to move the blade between terminal 1 and terminal 2.'],
    example: {
      title: 'Two-way (staircase) lighting',
      steps: [
        'Use two SPDT switches. Join terminal 1 to terminal 1, and 2 to 2.',
        'Connect the supply + to C of the first switch.',
        'Connect C of the second switch to a lamp, and the lamp back to the supply −.',
      ],
      result: 'Either switch turns the lamp on or off. It is lit when both switches point the same way.',
    },
  },
  dpst: {
    what: 'Double pole, single throw: two SPST switches moved together by one handle, with the two circuits kept separate. Often used to break both supply leads at once.',
    use: ['Each pole runs straight across: top left to top right, bottom left to bottom right.', 'Click to close or open both poles.'],
    example: {
      title: 'Isolating a load on both sides',
      steps: [
        'Run the supply + through the top pole to a lamp.',
        'Run the lamp’s other post back to the supply − through the bottom pole.',
        'Click the switch.',
      ],
      result: 'ON lights the lamp. OFF disconnects it from both supply terminals.',
    },
  },
  dpdt: {
    what: 'Double pole, double throw: two SPDT switches moved together. C1 goes to 1a or 1b while C2 goes to 2a or 2b.',
    use: ['Click to throw both blades between the “a” and “b” contacts.'],
    example: {
      title: 'Polarity reversal',
      steps: [
        'Connect the supply + to 1a and 2b.',
        'Connect the supply − to 1b and 2a.',
        'Put a voltmeter from C1 (+) to C2 (−), then throw the switch.',
      ],
      result: 'With a 12 V supply the meter reads +12 V one way and −12 V the other.',
    },
  },
  pushNO: {
    what: 'Push button, normally open: the circuit is broken until you press it, as on a doorbell.',
    use: ['Wire it in series with the load.', 'Hold the mouse button on it to press.', 'Shift-click to latch it down, and again to release.'],
    example: {
      title: 'Flash a lamp',
      steps: ['Connect a 12 V supply, the button and a lamp in one loop.', 'Press and hold the button.'],
      result: 'The lamp is lit only while you hold the button.',
    },
  },
  pushNC: {
    what: 'Push button, normally closed: it conducts until you press it, as on a stop button.',
    use: ['Wire it in series with the load.', 'Hold the mouse button on it to break the circuit.', 'Shift-click to latch it open, and again to release.'],
    example: {
      title: 'Stop button',
      steps: ['Connect a 12 V supply, the button and a lamp in one loop.', 'Press and hold the button.'],
      result: 'The lamp is lit normally and goes out while you hold the button.',
    },
  },
  lampBoard: {
    what: 'Four separate filament lamps, L1 to L4, each with two terminals. They start rated 12 V, 5 W. A cold filament has about a tenth of its hot resistance, so a lamp draws a surge of current as it lights and its resistance rises with brightness.',
    use: [
      'Connect each lamp between its own pair of posts.',
      'The window under each lamp shows the power it is taking.',
      'Select the board to change each lamp’s rated voltage and power.',
      'A badly overdriven lamp blows. Press Replace bulb.',
    ],
    example: {
      title: 'Series against parallel',
      steps: [
        'Connect L1 across a 12 V supply and note how bright it is.',
        'Then connect L1 and L2 in series across the same supply.',
      ],
      result: 'Alone, L1 takes 5 W. In series each lamp gets 6 V and both are much dimmer. Connected in parallel instead, both would be at full brightness.',
    },
  },
  multimeter: {
    what: 'One instrument that measures DC or AC voltage, DC or AC current, resistance, and continuity, chosen with its dial.',
    use: [
      'Click a symbol around the dial to choose the range.',
      'Voltage, resistance and continuity use VΩ and COM. Current uses 10A and COM, in series with the circuit.',
      'Measure resistance only with the circuit unpowered, or it shows “Live circuit”.',
      'Continuity beeps below 50 Ω when Beeper is on in the top bar.',
      'Putting more than 10 A through the current jack blows its fuse. Press Replace fuse.',
    ],
    example: {
      title: 'Checking a resistor',
      steps: ['Wire VΩ and COM to the two ends of a 1 kΩ resistor that is not powered.', 'Set the dial to Ω.'],
      result: 'The display reads 1 kΩ.',
    },
  },
  ammeter: {
    what: 'Measures current. It has a very small resistance (0.01 Ω), so it barely disturbs the circuit it is part of.',
    use: [
      'Break the circuit and put the meter in the gap, in series. Never connect it straight across a source.',
      'Current entering the red + terminal reads positive.',
      'The DC/AC button chooses the average value or the true RMS of the alternating part.',
      'The scale changes range by itself.',
    ],
    example: {
      title: 'Current through a resistor',
      steps: ['Connect 12 V supply + to the ammeter +.', 'Connect the ammeter − to a 1 kΩ resistor, and the resistor to supply −.'],
      result: 'The meter reads 12 mA.',
    },
  },
  voltmeter: {
    what: 'Measures the voltage between two points. It has a very large resistance (10 MΩ), so it draws almost no current.',
    use: [
      'Connect it across the part you are measuring, in parallel.',
      'It reads positive when the red + terminal is at the higher voltage.',
      'The DC/AC button chooses the average value or the true RMS of the alternating part.',
      'The scale changes range by itself.',
    ],
    example: {
      title: 'Supply check',
      steps: ['Set a DC supply to 9 V.', 'Connect the meter + to supply + and the meter − to supply −.'],
      result: 'The meter reads 9 V. Swap the leads and it reads −9 V.',
    },
  },
  scope: {
    what: 'A two-channel oscilloscope: it draws voltage against time, so you can see the shape, size and frequency of a signal. CH1 and CH2 are both measured against the one ground terminal. Each input is 1 MΩ.',
    use: [
      'Connect the ground terminal to the circuit’s reference point, and CH1 and CH2 to the points you want to see.',
      'Press Autoset for a usable picture, then adjust the Scale knobs: volts per division and time per division.',
      'If the trace will not stand still, open the Trigger menu and set the level with the Level knob.',
      'Measure shows readings, Cursor gives two movable lines, Math adds or subtracts the channels, and Run/Stop freezes the picture.',
      '“Enlarge screen” shows the display at the side.',
    ],
    example: {
      title: 'Looking at a sine wave',
      steps: [
        'Load “AC generator and scope” from Example circuits (10 Vpp, 100 Hz).',
        'Press Measure.',
      ],
      result: 'CH1 shows the generator sine at 100 Hz and CH2 a smaller copy from the voltage divider, about 0.69 times as large.',
    },
  },
}
