**English** | [العربية](README.ar.md)

# Logic Lab

A 3D browser game about the inside of a computer: begin with switches and a single AND gate, teach a circuit to add and to remember, and finish with a small processor that runs a program you wrote yourself. Every signal can be watched on its way through the cables. English and Arabic.

**[Play it in your browser](https://bouazizfortas95.github.io/logic-lab/)**

The boards in this game work with 0 and 1 only. There is no mains power, no soldering and nothing that could be dangerous.

## Screenshots

![The main menu with the computer at work](docs/screenshots/home.jpg)

| | |
| --- | --- |
| ![Four full adders work out 7 + 5](docs/screenshots/adder.jpg) Four full adders in a row work out 7 + 5 | ![The processor runs a program that counts down](docs/screenshots/program.jpg) Your own program, line by line, and the processor that runs it |
| ![A repair with the truth table of the circuit](docs/screenshots/repair.jpg) A repair: the table shows the one row that is wrong | ![Numbers in bits and a gate to try out](docs/screenshots/academy.jpg) The academy: numbers in bits, and one gate with its four cases |

<img src="docs/screenshots/mobile.jpg" width="280" alt="Phone layout"> <img src="docs/screenshots/ar/mobile.jpg" width="280" alt="Phone layout in Arabic">

## What you can do

| Mode | Content |
| --- | --- |
| Missions | 10 guided lessons: an AND gate, one lamp with two switches, 1 + 1, the carry, numbers up to 15, a latch, a selector, counting with a register, the processor, a program of your own |
| Repairs | 10 circuits with one mistake each: a wrong gate, a cable in the wrong place, a gate that no longer works, or a mistake in the program |
| Exam | 3 tasks with an empty or unfinished board, a target time and a grade |
| Free lab | A board of your own, or one of three finished examples to take apart. It is saved in your browser |
| Learning ladder | 6 levels for a class, from two small tools to the exam |
| Academy | 14 short topics, eight keys that make a number, and a gate to try out |

There are 22 kinds of part, from a switch to a decoder. A thin cable carries one bit, and a wide one carries four, drawn as four cores. The processor knows 11 operations, among them add, subtract, store, load, jump, and jump only if the result is 0.

Slow motion shows how a change travels from part to part. For a circuit without memory the game writes the truth table. The clock can run, run faster, or go forward one tick at a time.

Everything you can do in the 3D view also works from the panel with the keyboard: placing, moving, connecting and setting parts.

## Learning ladder

![The learning ladder with level 2 open](docs/screenshots/ladder.jpg)

Six levels lead through the same missions, repairs and exams that the main menu offers. Nothing is locked, and a result counts in both places.

| Level | Name | Content |
| --- | --- | --- |
| 0 | A first look | Five small things to try with the bits tool and with AND, OR and NOT |
| 1 | Basic gates | Missions 1 and 2, with the reason beside every step |
| 2 | Sums and memory | Missions 3 to 6: the carry in 1 + 1 and 7 + 5, and the latch. Slow motion appears |
| 3 | Timing and choice | Missions 7 and 8 and four simple repairs |
| 4 | Processor and program | Missions 9 and 10 and two deeper repairs, with the jump that depends on a condition |
| 5 | The whole game | Free lab, the other four repairs and the three exam tasks, with all the rules |

- Every level can be opened directly, also with a link: add `?tier=3` to the address. The button "Copy the link to this level" does it for you.
- In levels 0 to 4 no time is counted and no mistakes are counted. A refused move is explained, with the cause and a way out.
- "What now?" first says what to do. Only the second press makes a move, and only one, and that costs a star.
- A gate that does not fit and an input without a cable are explained as soon as the player stops for a moment.
- After each mission there is one question. Every answer gets a reply, and the next mission opens after the right one.
- The parts box shows only what the level needs. "Show all parts and tools" in the menu of the board lifts this.

## Run

    npm install
    npm run dev        # development server
    npm run build      # production files in dist/
    npm run preview    # serve the production build
    npm test           # gate, circuit, program, mission, repair, exam, ladder, save and translation tests

The production build must be opened through a web server, not as a local file.

## What is simulated

After every change the parts answer in rounds. In each round every part looks at its inputs and gives its output, and this goes on until nothing changes any more. The number of rounds is the time the circuit needs, and slow motion shows exactly these rounds. Registers, counters and memory take in a new value only when their clock input goes from 0 to 1, and all of them look at their inputs before any of them changes.

The example computer is not a film. Its program is stored as bits, a decoder turns each operation into control signals, and the result comes out of the same adder that you connect in the missions. Exam results and repairs are not looked up in a list either: the game plays every case through on a fresh copy of the board.

Modelled: gates, adders with carry, subtraction by turning the bits round, two gates that hold a bit, a loop that never comes to rest, a register, a counter, 16 cells of memory, and a program of 16 lines.

Simplified:

- Every part answers after one equal step, whether it is a NOT gate or a whole adder. Real gates take different times, and large circuits take longer than small ones.
- Two gates in a loop that chase each other are settled by letting them answer one after the other. In a real circuit chance decides which one wins.
- Registers, counters and memory hold 0 when the board is switched on. Most real memory wakes up with random contents.
- An input without a cable reads as 0. In real chips an open input can be anything.
- One output can feed any number of inputs, and there is no electrical noise, heat or voltage.
- Numbers have four bits, so they end at 15. After 15 comes 0.
- The processor carries out one line per tick. Real processors work on many lines at once, and guess which way a jump will go.

The sounds are made by the program and were not checked by ear. The phone layout was checked in a browser at phone size, not on a real phone.

## Structure

| Folder | Purpose |
| --- | --- |
| `src/engine` | Pure logic. `parts.ts` (kinds of part, operations), `board.ts` (parts, cables, actions), `sim.ts` (runs a board, truth table), `open.ts` (what an input without a cable reads), `goals.ts` (mission steps and tests), `content.ts` (missions, faults, exams), `tiers.ts` (the learning ladder: what each level offers, asks and explains), `score.ts` |
| `src/scene` | 3D board, parts, camera. `layout.ts` finds a way for each cable |
| `src/ui` | Menus, parts panel, truth table, program editor, academy, learning ladder |
| `src/i18n` | All text, `en.ts` and `ar.ts` |
| `src/store` | Game state. `save.ts` reads what the browser kept, also from version 1.0 |
| `src/audio` | Synthesised sounds |

`apply(board, action)` never changes its input. The game, the "Show me" button and the tests all use it.

## Adding a fault

Add an entry to `FAULTS` in `src/engine/content.ts`: `make` builds the broken board, `checks` lists what it must do and `cure` is the repair. Then add its text to `en.ts` and `ar.ts`. The tests check that the board fails before the cure and passes after it.

In `ar.ts`, put at most one vowel mark on a letter. A test looks for a second one.

## License

[MIT](LICENSE)
