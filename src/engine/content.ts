import type { Action, Board, Deed, Kind, Part } from './types';
import { line, program } from './parts';
import { build, emptyBoard } from './board';
import type { Check, Course, Goal, Plan, Row, Series } from './goals';

/* ---------- short names for writing boards ---------- */
type Put = [id: string, kind: Kind, x: number, y: number, more?: Partial<Part>];
/** A board with fixed parts and cables such as "A.q>g.a". */
const board = (w: number, h: number, parts: Put[], ...wires: string[]): Board => ({ w, h, parts: parts.map(([id, kind, x, y, more]) => ({ id, kind, x, y, ...(['switch', 'button', 'lamp', 'dial'].includes(kind) ? { name: id } : {}), fixed: true as const, ...more })), wires: wires.map((l) => { const [from, to] = l.split('>'); return { from, to }; }) });
const loose = { fixed: undefined };
const step = (parts: string, ...net: string[]): Goal => ({ g: 'build', parts: parts.split(' ').filter(Boolean), net });
const flip = (v: Record<string, number>): Deed[] => Object.entries(v).map(([id, n]) => ({ d: 'set', id, v: n }));
/** Set the switches like this and see that. */
const see = (set: Record<string, number>, want: Record<string, number>): Goal => ({ g: 'see', want: { ...set, ...want }, do: flip(set) });
const push = (id: string, want: Record<string, number>): Goal => ({ g: 'see', want: { ...want, [id]: 0 }, do: [{ d: 'push', id }], push: id });
/** Let the clock run until this can be seen. */
const run = (want: Record<string, number>): Goal => ({ g: 'see', want, do: [{ d: 'run' }] });

/* ---------- short names for checks ---------- */
const rows = (id: string, ...l: Row[]): Check => ({ id, rows: l });
/** All positions of some switches, with what must come out. */
const all = (id: string, ins: string[], f: (...v: number[]) => Record<string, number>): Check => rows(id, ...Array.from({ length: 2 ** ins.length }, (_, n) => { const v = ins.map((_, i) => (n >> (ins.length - 1 - i)) & 1); return { set: Object.fromEntries(ins.map((k, i) => [k, v[i]])), see: f(...v) }; }));
const series = (id: string, list: Series, first: Record<string, number> = {}, code?: number[]): Check => ({ id, rows: [{ set: first }], list, ...(code ? { code } : {}) });
const SUMS: [number, number][] = [[0, 0], [1, 0], [0, 1], [1, 1], [2, 1], [3, 1], [2, 2], [5, 2], [4, 4], [7, 1], [6, 7], [9, 5], [8, 8], [15, 1], [15, 15], [10, 5], [3, 12], [11, 6]];
const sums = (id: string, l = SUMS): Check => rows(id, ...l.map(([P, Q]) => ({ set: { P, Q }, see: { D: (P + Q) & 15, 16: (P + Q) >> 4 } })));

/* ---------- the computer ---------- */
/** The small computer, or with `ram` the large one that also has 16 memory cells. */
export function computer(code: number[], ram = false): Board {
  const right = ram ? 7 : 0, low = 13;
  return board(ram ? 41 : 36, ram ? 21 : 19, [
    ['K', 'clock', 1, 2], ['PC', 'count', 7, 2], ['M', 'prog', 14, 1, { code: program(...code) }], ['C', 'dec', 23, 1], ['O', 'reg', 30, 1], ['D', 'digit', ram ? 36 : 31, ram ? 1 : 7],
    ['U', 'adder', 8 + right, low], ['P', 'pick', 16 + right, low], ['A', 'reg', 23 + right, low, { name: 'A' }],
    ...(ram ? [['R', 'ram', 2, low + 1], ['V', 'pick', 9, low]] as Put[] : []),
  ],
  'K.q>PC.clk', 'K.q>A.clk', 'K.q>O.clk', 'PC.q>M.at', 'M.op>C.op', 'A.zero>C.zero', 'A.q>U.a', 'U.s>P.a', 'P.q>A.d', 'C.take>A.load', 'C.set>P.s', 'C.sub>U.sub', 'C.show>O.load', 'A.q>O.d', 'O.q>D.a', 'C.jump>PC.load', 'M.n>PC.n', 'C.stop>PC.stop',
  ...(ram ? ['M.n>V.a', 'R.q>V.b', 'C.mem>V.s', 'V.q>U.b', 'V.q>P.b', 'M.n>R.at', 'A.q>R.d', 'C.save>R.write', 'K.q>R.clk'] : ['M.n>U.b', 'M.n>P.b']));
}
const without = (b: Board, ...wires: string[]): Board => ({ ...b, wires: b.wires.filter((w) => !wires.includes(`${w.from}>${w.to}`)) });
export const COUNTDOWN = [line('set', 5), line('show'), line('jumpz', 5), line('sub', 1), line('jump', 1), line('stop')];
const NONSTOP = [line('set', 5), line('show'), line('sub', 1), line('jump', 1)];
export const DOUBLES = [line('set', 1), line('show'), line('save', 0), line('addm', 0), line('jumpz', 6), line('jump', 1), line('stop')];
/** 1, 1, 2, 3, 5, 8, 13: each number is the sum of the two before it. Then it starts again. */
export const FIBONACCI = [line('set', 1), line('save', 0), line('save', 1), line('load', 0), line('show'), line('sub', 13), line('jumpz', 0), line('load', 0), line('addm', 1), line('save', 2), line('load', 1), line('save', 0), line('load', 2), line('save', 1), line('jump', 3)];

/* ---------- missions ---------- */
export interface Mission extends Course { id: string; par: number; start: () => Board; /** Kinds in the parts box. Empty: none are needed. */ kit: Kind[] }
const AB: Put[] = [['A', 'switch', 2, 2], ['B', 'switch', 2, 7]];
const FULL = (n: number, y: number): Put => [`f${n}`, 'full', 12, y];
const CARRY = 'f0.co>f1.c f1.co>f2.c f2.co>f3.c'.split(' ');
const feed = (n: number) => [`p.b${n}>f${n}.a`, `q.b${n}>f${n}.b`, `f${n}.s>j.b${n}`];
const four = (parts: Put[], ...wires: string[]) => board(30, 17, [['P', 'dial', 1, 1, { v: 3 }], ['Q', 'dial', 1, 11, { v: 1 }], ['p', 'split', 7, 1], ['q', 'split', 7, 11], ['j', 'join', 18, 9], ['D', 'digit', 23, 9], ['16', 'lamp', 23, 2], ...parts], 'P.q>p.a', 'Q.q>q.a', 'j.q>D.a', ...wires);

const mission = (id: string, par: number, start: () => Board, kit: Kind[], plan: Plan, steps: Goal[], check?: Check): Mission => ({ id, par, start, kit, plan, steps, check });
const countdown = series('countdown', { on: 'D', want: [5, 4, 3, 2, 1, 0], ticks: 60, rest: true });
export const MISSIONS: Mission[] = [
  mission('both', 90, () => board(20, 11, [...AB, ['L', 'lamp', 16, 4]]), ['and'], { g: ['and', 9, 4] },
    [step('g'), step('', 'A.q>g.a', 'B.q>g.b'), step('', 'g.q>L.a'), see({ A: 1, B: 0 }, { L: 0 }), see({ A: 1, B: 1 }, { L: 1 })],
    all('both', ['A', 'B'], (A, B) => ({ L: A & B }))),
  mission('stairs', 150, () => board(24, 12, [...AB, ['L', 'lamp', 20, 5]]), ['and', 'or', 'nand', 'nor'], { o: ['or', 8, 2], n: ['nand', 8, 7], g: ['and', 14, 5] },
    [step('o', 'A.q>o.a', 'B.q>o.b'), step('n', 'A.q>n.a', 'B.q>n.b'), step('g', 'o.q>g.a', 'n.q>g.b'), step('', 'g.q>L.a'), see({ A: 1, B: 0 }, { L: 1 }), see({ A: 1, B: 1 }, { L: 0 })],
    all('stairs', ['A', 'B'], (A, B) => ({ L: A ^ B }))),
  mission('half', 120, () => board(20, 12, [...AB, ['1', 'lamp', 16, 2], ['2', 'lamp', 16, 7]]), ['and', 'or', 'nand', 'nor', 'xor'], { x: ['xor', 9, 2], g: ['and', 9, 7] },
    [step('x', 'A.q>x.a', 'B.q>x.b', 'x.q>1.a'), see({ A: 1, B: 0 }, { 1: 1 }), step('g', 'A.q>g.a', 'B.q>g.b', 'g.q>2.a'), see({ A: 1, B: 1 }, { 1: 0, 2: 1 })],
    all('half', ['A', 'B'], (A, B) => ({ 1: A ^ B, 2: A & B }))),
  mission('full', 180, () => board(29, 14, [['A', 'switch', 2, 1], ['B', 'switch', 2, 5], ['C', 'switch', 2, 10], ['x1', 'xor', 7, 1], ['a1', 'and', 7, 5], ['1', 'lamp', 25, 2], ['2', 'lamp', 25, 8]], 'A.q>x1.a', 'B.q>x1.b', 'A.q>a1.a', 'B.q>a1.b'), ['and', 'or', 'nand', 'nor', 'xor'], { x2: ['xor', 13, 2], a2: ['and', 13, 7], o: ['or', 19, 8] },
    [step('x2', 'x1.q>x2.a', 'C.q>x2.b', 'x2.q>1.a'), step('a2', 'x1.q>a2.a', 'C.q>a2.b'), step('o', 'a1.q>o.a', 'a2.q>o.b', 'o.q>2.a'), see({ A: 1, B: 1, C: 0 }, { 1: 0, 2: 1 }), see({ A: 1, B: 1, C: 1 }, { 1: 1, 2: 1 })],
    all('full', ['A', 'B', 'C'], (A, B, C) => ({ 1: (A + B + C) & 1, 2: (A + B + C) >> 1 }))),
  mission('four', 180, () => four([FULL(3, 1), FULL(2, 5), FULL(1, 9)], ...feed(3), ...feed(2), ...feed(1)), ['full'], { f0: ['full', 12, 13] },
    [step('f0', ...feed(0)), step('', ...CARRY), step('', 'f3.co>16.a'), see({ P: 7, Q: 5 }, { D: 12, 16: 0 }), see({ P: 15, Q: 1 }, { D: 0, 16: 1 })], sums('four')),
  mission('latch', 150, () => board(22, 13, [['R', 'button', 2, 2], ['S', 'button', 2, 9], ['L', 'lamp', 18, 2]]), ['and', 'or', 'nand', 'nor', 'not'], { n1: ['nor', 9, 2], n2: ['nor', 9, 8] },
    [step('n1 n2', 'R.q>n1.a', 'S.q>n2.a'), step('', 'n1.q>n2.b', 'n2.q>n1.b'), step('', 'n1.q>L.a'), push('R', { L: 0 }), push('S', { L: 1 }), push('R', { L: 0 })],
    rows('latch', { set: { S: 0, R: 1 }, see: { L: 0 } }, { set: { R: 0 }, see: { L: 0 } }, { set: { S: 1 }, see: { L: 1 } }, { set: { S: 0 }, see: { L: 1 } }, { set: { R: 1 }, see: { L: 0 } }, { set: { R: 0 }, see: { L: 0 } })),
  mission('which', 180, () => board(25, 14, [['A', 'switch', 2, 1], ['B', 'switch', 2, 11], ['S', 'switch', 2, 6], ['L', 'lamp', 21, 6]]), ['and', 'or', 'nand', 'nor', 'not'], { i: ['not', 6, 4], a: ['and', 11, 2], b: ['and', 11, 10], o: ['or', 16, 6] },
    [step('b', 'S.q>b.a', 'B.q>b.b'), step('i a', 'S.q>i.a', 'A.q>a.a', 'i.q>a.b'), step('o', 'a.q>o.a', 'b.q>o.b', 'o.q>L.a'), see({ S: 0, A: 1, B: 0 }, { L: 1 }), see({ S: 1, A: 1, B: 0 }, { L: 0 }), see({ S: 1, B: 1 }, { L: 1 })],
    all('which', ['S', 'A', 'B'], (S, A, B) => ({ L: S ? B : A }))),
  mission('count', 150, () => board(29, 13, [['K', 'clock', 2, 1], ['N', 'dial', 2, 8, { v: 1 }], ['D', 'digit', 23, 5]]), ['reg', 'adder', 'pick'], { r: ['reg', 16, 4], u: ['adder', 9, 6] },
    [step('r', 'K.q>r.clk', 'r.q>D.a'), step('u', 'r.q>u.a', 'N.q>u.b'), step('', 'u.s>r.d'), run({ D: 3 }), see({ N: 5 }, {}), run({ N: 5, D: 0 })],
    series('count', { on: 'D', want: [1, 2, 3, 4, 5], ticks: 5 }, { N: 1 })),
  mission('cpu', 300, () => without(computer([line('set', 3), line('add', 4), line('show'), line('sub', 2), line('show'), line('jump', 0)]), 'M.op>C.op', 'M.n>U.b', 'M.n>P.b', 'A.q>U.a', 'U.s>P.a', 'P.q>A.d', 'C.take>A.load', 'C.set>P.s', 'C.sub>U.sub', 'C.jump>PC.load', 'M.n>PC.n'), [], {},
    [step('', 'M.op>C.op'), step('', 'A.q>U.a', 'M.n>U.b'), step('', 'U.s>P.a', 'M.n>P.b', 'P.q>A.d'), step('', 'C.take>A.load', 'C.set>P.s', 'C.sub>U.sub'), step('', 'C.jump>PC.load', 'M.n>PC.n'), run({ D: 7 }), run({ D: 5 })],
    series('cpu', { on: 'D', want: [7, 5, 7, 5], ticks: 14 })),
  mission('program', 300, () => computer([]), [], {},
    [{ g: 'code', check: series('five', { on: 'D', want: [5], ticks: 4 }), code: program(line('set', 5), line('show')) }, { g: 'code', check: series('down', { on: 'D', want: [5, 4, 3, 2, 1, 0], ticks: 30 }), code: program(...NONSTOP) }, run({ D: 15 }), { g: 'code', check: countdown, code: program(...COUNTDOWN) }, run({ D: 0, PC: 5 })]),
];

/* ---------- repairs ---------- */
export interface Fault { id: string; par: number; make: () => Board; cure: Action[]; checks: Check[] }
const wire = (l: string): Action => { const [a, b] = l.split('>'); return { t: 'wire', a, b }; };
const votes = (dead?: string): Board => { const b = board(27, 16, [['A', 'switch', 2, 1], ['B', 'switch', 2, 7], ['C', 'switch', 2, 13], ['g1', 'and', 9, 2, loose], ['g2', 'and', 9, 7, loose], ['g3', 'and', 9, 12, loose], ['o1', 'or', 15, 4, loose], ['o2', 'or', 18, 9, loose], ['L', 'lamp', 23, 9]], 'A.q>g1.a', 'B.q>g1.b', 'A.q>g2.a', 'C.q>g2.b', 'B.q>g3.a', 'C.q>g3.b', 'g1.q>o1.a', 'g2.q>o1.b', 'o1.q>o2.a', 'g3.q>o2.b', 'o2.q>L.a'); return { ...b, parts: b.parts.map((p) => (p.id === dead ? { ...p, dead: true } : p)) }; };
/** Counts from 0 to 9 and starts again. The gate notices the 9 and makes the selector send a 0. */
const decade = (low: string): Board => board(36, 16, [['K', 'clock', 2, 1], ['N', 'dial', 2, 7, { v: 1 }], ['u', 'adder', 8, 5, loose], ['p', 'pick', 15, 5, loose], ['r', 'reg', 21, 5, loose], ['s', 'split', 25, 11, loose], ['g', 'and', 30, 12, loose], ['D', 'digit', 30, 5]], 'K.q>r.clk', 'r.q>u.a', 'N.q>u.b', 'u.s>p.a', 'p.q>r.d', 'r.q>D.a', 'r.q>s.a', 's.b3>g.a', `s.${low}>g.b`, 'g.q>p.s');
export const FAULTS: Fault[] = [
  { id: 'stairs', par: 60, make: () => board(20, 11, [...AB, ['g', 'or', 9, 4, loose], ['L', 'lamp', 16, 4]], 'A.q>g.a', 'B.q>g.b', 'g.q>L.a'), cure: [{ t: 'swap', id: 'g', kind: 'xor' }], checks: [all('eitherOne', ['A', 'B'], (A, B) => ({ L: A ^ B }))] },
  { id: 'press', par: 60, make: () => board(20, 11, [...AB, ['g', 'and', 9, 4, loose], ['L', 'lamp', 16, 4]], 'A.q>g.a', 'A.q>g.b', 'g.q>L.a'), cure: [wire('B.q>g.b')], checks: [all('bothHands', ['A', 'B'], (A, B) => ({ L: A & B }))] },
  { id: 'fridge', par: 60, make: () => board(20, 9, [['T', 'switch', 2, 3], ['L', 'lamp', 16, 3]], 'T.q>L.a'), cure: [{ t: 'add', kind: 'not', id: 'n', x: 8, y: 3 }, wire('T.q>n.a'), wire('n.q>L.a')], checks: [all('doorLight', ['T'], (T) => ({ L: 1 - T }))] },
  { id: 'forget', par: 90, make: () => board(22, 13, [['R', 'button', 2, 2], ['S', 'button', 2, 9], ['n1', 'nor', 9, 2, loose], ['n2', 'nor', 9, 8, loose], ['L', 'lamp', 18, 2]], 'R.q>n1.a', 'n2.q>n1.b', 'S.q>n2.a', 'S.q>n2.b', 'n1.q>L.a'), cure: [wire('n1.q>n2.b')], checks: [rows('callStays', { set: { S: 0, R: 1 } }, { set: { R: 0 } }, { set: { S: 1 }, see: { L: 1 } }, { set: { S: 0 }, see: { L: 1 } }), rows('callEnds', { set: { S: 1, R: 0 } }, { set: { S: 0 } }, { set: { R: 1 }, see: { L: 0 } }, { set: { R: 0 }, see: { L: 0 } })] },
  { id: 'mirror', par: 90, make: () => board(25, 9, [['N', 'dial', 1, 3, { v: 1 }], ['s', 'split', 7, 2], ['j', 'join', 14, 2], ['D', 'digit', 19, 3]], 'N.q>s.a', 's.b3>j.b0', 's.b2>j.b2', 's.b1>j.b1', 's.b0>j.b3', 'j.q>D.a'), cure: [wire('s.b0>j.b0'), wire('s.b3>j.b3')], checks: [rows('sameNumber', ...Array.from({ length: 16 }, (_, N) => ({ set: { N }, see: { D: N } })))] },
  { id: 'carry', par: 120, make: () => four([FULL(3, 1), FULL(2, 5), FULL(1, 9), FULL(0, 13)], ...[0, 1, 2, 3].flatMap(feed), 'f0.co>f1.c', 'f1.co>f3.c', 'f3.co>16.a'), cure: [wire('f1.co>f2.c'), wire('f2.co>f3.c')], checks: [sums('smallSums', SUMS.filter(([a, b]) => a + b < 8)), sums('bigSums', SUMS.filter(([a, b]) => a + b >= 8))] },
  { id: 'burnt', par: 120, make: () => votes('g2'), cure: [{ t: 'fresh', id: 'g2' }], checks: [all('majority', ['A', 'B', 'C'], (A, B, C) => ({ L: +(A + B + C > 1) }))] },
  { id: 'decade', par: 120, make: () => decade('b1'), cure: [wire('s.b0>g.b')], checks: [series('toNine', { on: 'D', want: [1, 2, 3, 4, 5, 6, 7, 8, 9, 0, 1, 2], ticks: 12 }, { N: 1 })] },
  { id: 'minus', par: 150, make: () => without(computer([line('set', 9), line('sub', 4), line('show'), line('stop')]), 'C.sub>U.sub'), cure: [wire('C.sub>U.sub')], checks: [series('nineMinusFour', { on: 'D', want: [5], ticks: 8, rest: true }), series('stillAdds', { on: 'D', want: [6], ticks: 8, rest: true }, {}, program(line('set', 2), line('add', 4), line('show')))] },
  { id: 'loop', par: 150, make: () => computer([line('set', 5), line('show'), line('jumpz', 5), line('sub', 1), line('jump', 0), line('stop')]), cure: [{ t: 'code', id: 'M', code: program(...COUNTDOWN) }], checks: [countdown] },
];

/* ---------- exams ---------- */
/** `par` is the time and `size` the number of parts and program lines for full marks. `done` is a model answer. */
export interface Brief { id: string; par: number; size: number; make: () => Board; checks: Check[]; done: Action[] }
const add = (id: string, kind: Kind, x: number, y: number): Action => ({ t: 'add', id, kind, x, y });
export const BRIEFS: Brief[] = [
  { id: 'jury', par: 300, size: 8, make: () => board(30, 18, [['A', 'switch', 2, 2], ['B', 'switch', 2, 8], ['C', 'switch', 2, 14], ['M', 'lamp', 26, 4], ['U', 'lamp', 26, 12]]), checks: [all('juryMost', ['A', 'B', 'C'], (A, B, C) => ({ M: +(A + B + C > 1) })), all('jurySame', ['A', 'B', 'C'], (A, B, C) => ({ U: +((A + B + C) % 3 === 0) }))],
    done: [add('x1', 'xor', 8, 1), add('x2', 'xor', 8, 11), add('g1', 'and', 8, 6), add('g2', 'and', 14, 3), add('o', 'or', 19, 4), add('n', 'nor', 19, 12), ...['A.q>x1.a', 'B.q>x1.b', 'B.q>x2.a', 'C.q>x2.b', 'A.q>g1.a', 'B.q>g1.b', 'x1.q>g2.a', 'C.q>g2.b', 'g1.q>o.a', 'g2.q>o.b', 'o.q>M.a', 'x1.q>n.a', 'x2.q>n.b', 'n.q>U.a'].map(wire)] },
  { id: 'digit', par: 480, size: 7, make: () => board(38, 18, [['K', 'clock', 1, 1], ['N', 'dial', 1, 7, { v: 1 }], ['R', 'button', 1, 14], ['D', 'digit', 32, 5]]), checks: [series('oneByOne', { on: 'D', want: [1, 2, 3, 4, 5, 6, 7, 8, 9], ticks: 9 }, { N: 1, R: 0 }), series('nineThenZero', { on: 'D', want: [1, 2, 3, 4, 5, 6, 7, 8, 9, 0, 1, 2], ticks: 12 }, { N: 1, R: 0 }), rows('backToZero', { set: { N: 1, R: 0 } }, { tick: 4, see: { D: 4 } }, { set: { R: 1 }, tick: 1, see: { D: 0 } }, { set: { R: 0 }, tick: 2, see: { D: 2 } })],
    done: [add('u', 'adder', 7, 4), add('p', 'pick', 14, 4), add('r', 'reg', 21, 4), add('s', 'split', 25, 11), add('g', 'and', 29, 12), add('o', 'or', 14, 14), ...['K.q>r.clk', 'r.q>u.a', 'N.q>u.b', 'u.s>p.a', 'p.q>r.d', 'r.q>D.a', 'r.q>s.a', 's.b3>g.a', 's.b0>g.b', 'g.q>o.a', 'R.q>o.b', 'o.q>p.s'].map(wire)] },
  { id: 'cells', par: 600, size: 8, make: () => without(computer([], true), 'M.n>R.at', 'A.q>R.d', 'C.save>R.write', 'K.q>R.clk', 'R.q>V.b', 'C.mem>V.s'), checks: [series('cellKeeps', { on: 'D', want: [9, 4], ticks: 14, rest: true }, {}, program(line('set', 9), line('save', 3), line('set', 4), line('save', 7), line('load', 3), line('show'), line('load', 7), line('show'), line('stop'))), series('doubles', { on: 'D', want: [1, 2, 4, 8], ticks: 60 }), series('doublesEnd', { on: 'D', want: [1, 2, 4, 8], ticks: 90, rest: true })],
    done: [...['M.n>R.at', 'A.q>R.d', 'C.save>R.write', 'K.q>R.clk', 'R.q>V.b', 'C.mem>V.s'].map(wire), { t: 'code', id: 'M', code: program(...DOUBLES) }] },
];

/* ---------- free lab ---------- */
/** Finished boards to look into. In the free lab nothing on them is fixed. */
const free = (b: Board): Board => ({ ...b, parts: b.parts.map(({ fixed: _, ...p }) => p) });
export const EXAMPLES = {
  computer: () => free(computer(FIBONACCI, true)),
  adder: () => free(four([FULL(3, 1), FULL(2, 5), FULL(1, 9), FULL(0, 13)], ...[0, 1, 2, 3].flatMap(feed), ...CARRY, 'f3.co>16.a')),
  digit: () => free(decade('b0')),
};
export type Example = keyof typeof EXAMPLES;
export const newLab = () => emptyBoard(40, 21);
export const solved = (b: Brief) => build(b.make(), ...b.done);
