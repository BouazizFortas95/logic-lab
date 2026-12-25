import type { Board, Gate, Gate2, Kind, Part } from './types';

/** `w` is the number of cores, 1 or 4. `idle` is what a chip reads at this input while nothing is plugged in. */
export interface Pin { n: string; w: 1 | 4; idle?: number }
interface Spec { size: [number, number]; in: Pin[]; out: Pin[] }
/** "a", "a:4" (four cores) or "load=1" (reads 1 while open). */
const pins = (s: string): Pin[] => s.split(' ').filter(Boolean).map((x) => { const [, n, w, idle] = /^([a-z]+\d?)(:4)?(?:=(\d))?$/.exec(x)!; return { n, w: w ? 4 : 1, ...(idle !== undefined ? { idle: Number(idle) } : w ? { idle: 0 } : {}) }; });
const spec = (w: number, h: number, ins: string, outs: string): Spec => ({ size: [w, h], in: pins(ins), out: pins(outs) });
export const SPEC: Record<Kind, Spec> = {
  switch: spec(2, 2, '', 'q'), button: spec(2, 2, '', 'q'), dial: spec(3, 3, '', 'q:4'), clock: spec(3, 2, '', 'q'), lamp: spec(2, 2, 'a=0', ''), digit: spec(4, 3, 'a:4', ''),
  not: spec(3, 2, 'a', 'q'), and: spec(3, 2, 'a b', 'q'), or: spec(3, 2, 'a b', 'q'), nand: spec(3, 2, 'a b', 'q'), nor: spec(3, 2, 'a b', 'q'), xor: spec(3, 2, 'a b', 'q'),
  split: spec(2, 4, 'a:4', 'b3 b2 b1 b0'), join: spec(2, 4, 'b3=0 b2=0 b1=0 b0=0', 'q:4'),
  full: spec(3, 3, 'a=0 b=0 c=0', 's co'), adder: spec(4, 4, 'a:4 b:4 sub=0', 's:4 co'), pick: spec(3, 4, 'a:4 b:4 s=0', 'q:4'),
  reg: spec(4, 4, 'd:4 load=1 clk=0', 'q:4 zero'), count: spec(4, 4, 'n:4 load=0 stop=0 clk=0', 'q:4'), ram: spec(5, 5, 'at:4 d:4 write=0 clk=0', 'q:4'),
  prog: spec(6, 7, 'at:4', 'op:4 n:4'), dec: spec(4, 9, 'op:4 zero=0', 'take set mem sub save show jump stop'),
};
export const KINDS = Object.keys(SPEC) as Kind[];
export const GATE2: Gate2[] = ['and', 'or', 'nand', 'nor', 'xor'];
export const isGate2 = (k: Kind): k is Gate2 => (GATE2 as Kind[]).includes(k);
export const isGate = (k: Kind): k is Gate => k === 'not' || isGate2(k);
/** Parts that keep something from one tick of the clock to the next. */
export const hasClock = (k: Kind) => k === 'reg' || k === 'count' || k === 'ram';
export const isInput = (k: Kind) => k === 'switch' || k === 'button' || k === 'dial';
/** Inputs of these parts can be exchanged without changing what the part does. */
export const evenInputs = (k: Kind) => isGate2(k) || k === 'full';

export const partOf = (b: Board, id: string) => b.parts.find((p) => p.id === id);
export const split = (ref: string) => ref.split('.') as [string, string];
export function pinOf(b: Board, ref: string): { part: Part; pin: Pin; out: boolean; i: number } | null {
  const [id, n] = split(ref), part = partOf(b, id); if (!part) return null; const s = SPEC[part.kind], o = s.out.findIndex((p) => p.n === n), i = s.in.findIndex((p) => p.n === n);
  return o >= 0 ? { part, pin: s.out[o], out: true, i: o } : i >= 0 ? { part, pin: s.in[i], out: false, i } : null;
}
/** Place of a socket on the grid: inputs on the left edge, outputs on the right one. */
export function pinAt(p: Part, i: number, out: boolean): [number, number] { const s = SPEC[p.kind], n = (out ? s.out : s.in).length; return [p.x + (out ? s.size[0] : 0), p.y + ((i + 0.5) * s.size[1]) / n]; }
export const wireTo = (b: Board, to: string) => b.wires.find((w) => w.to === to);

/* ---------- the machine language of the small computer ---------- */
export type Op = 'stop' | 'set' | 'add' | 'sub' | 'show' | 'jump' | 'jumpz' | 'save' | 'load' | 'addm' | 'subm';
export const OPS: Op[] = ['stop', 'set', 'add', 'sub', 'show', 'jump', 'jumpz', 'save', 'load', 'addm', 'subm'];
/** Operations that need the memory with its 16 cells. */
export const NEEDS_RAM: Op[] = ['save', 'load', 'addm', 'subm'];
export const hasNumber = (op: Op) => op !== 'stop' && op !== 'show';
export type Line = 'take' | 'set' | 'mem' | 'sub' | 'save' | 'show' | 'jump' | 'stop';
/** Which of its lines the decoder switches on for each operation. This table is the whole decoder. */
export const LINES: Record<Op, Line[]> = { stop: ['stop'], set: ['take', 'set'], add: ['take'], sub: ['take', 'sub'], show: ['show'], jump: ['jump'], jumpz: ['jump'], save: ['save'], load: ['take', 'set', 'mem'], addm: ['take', 'mem'], subm: ['take', 'sub', 'mem'] };
export const line = (op: Op, n = 0) => OPS.indexOf(op) * 16 + n;
export const opOf = (c: number): Op | undefined => OPS[c >> 4];
/** A program as 16 lines. Lines that were not written are 0, which means stop. */
export const program = (...l: number[]) => Array.from({ length: 16 }, (_, i) => l[i] ?? 0);
const jumps = (c: number) => opOf(c) === 'jump' || opOf(c) === 'jumpz';
/** Makes room for a line. Jumps to lines behind it keep their aim. */
export const insertLine = (code: number[], at: number) => { const l = code.map((c) => (jumps(c) && (c & 15) >= at && (c & 15) < 15 ? c + 1 : c)); l.splice(at, 0, 0); return l.slice(0, 16); };
export const deleteLine = (code: number[], at: number) => { const l = code.filter((_, i) => i !== at).map((c) => (jumps(c) && (c & 15) > at ? c - 1 : c)); return [...l, 0]; };
