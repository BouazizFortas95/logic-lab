import type { Board, Gate, Part } from './types';
import { hasClock, isGate, LINES, opOf, SPEC, wireTo, type Line } from './parts';
import { open } from './open';

type Out = Record<string, number>;
const bit = (n: number, i: number) => (n >> i) & 1, one = (v: boolean) => (v ? 1 : 0);
export function gate(k: Gate, a: number, b = 0): 0 | 1 { return one(k === 'not' ? !a : k === 'and' ? !!(a & b) : k === 'or' ? !!(a | b) : k === 'nand' ? !(a & b) : k === 'nor' ? !(a | b) : a !== b); }

/** What a part keeps between two ticks. */
interface Memory { q: number; clk: number; cells: number[] }
/**
 * A running board. Every part takes one round to answer, so a change travels through the circuit part by part, as in
 * real chips. `settle` repeats the rounds until nothing changes any more.
 */
export class Sim {
  board: Board; level: 0 | 1 = 0; ticks = 0;
  /** True while the circuit cannot come to rest, for example with a NOT gate that feeds itself. */ swing = false;
  /** How many rounds the last change needed. */ rounds = 0;
  /** Counts the changes, so that the picture knows when a new one starts. */ change = 0;
  /** Every output as "part.pin". `old` holds the values before the last change, `when` the round in which each one changed. */
  val = new Map<string, number>(); old = new Map<string, number>(); when = new Map<string, number>();
  private mem = new Map<string, Memory>(); private down = new Set<string>(); private from = new Map<string, string>();

  constructor(board: Board) { this.board = board; this.load(board); }
  /** Puts a rebuilt board in place. Parts that are still there keep what they remember. */
  load(board: Board) {
    this.board = board; const ids = new Set(board.parts.map((p) => p.id)); this.from = new Map(board.wires.map((w) => [w.to, w.from]));
    for (const m of [this.mem, this.down] as { keys(): Iterable<string>; delete(k: string): boolean }[]) for (const k of [...m.keys()]) if (!ids.has(k)) m.delete(k);
    for (const k of [...this.val.keys()]) if (!ids.has(k.split('.')[0])) this.val.delete(k);
    this.settle();
  }
  /** Switches the board off and on again: registers, counters and cells are 0. */
  reset() { this.mem.clear(); this.val.clear(); this.level = 0; this.ticks = 0; this.settle(); }
  private memory(p: Part): Memory { let m = this.mem.get(p.id); if (!m) this.mem.set(p.id, (m = { q: 0, clk: 0, cells: Array<number>(16).fill(0) })); return m; }
  /** What arrives at an input. */
  read(p: Part, n: string): number {
    const src = this.from.get(`${p.id}.${n}`); if (src !== undefined) return this.val.get(src) ?? 0;
    if (!isGate(p.kind)) return SPEC[p.kind].in.find((x) => x.n === n)?.idle ?? 0;
    const b = this.from.get(`${p.id}.${n === 'a' ? 'b' : 'a'}`); return open(p.kind, p.kind === 'not' || b === undefined ? null : ((this.val.get(b) ?? 0) as 0 | 1));
  }
  private answer(p: Part): Out {
    const i = (n: string) => this.read(p, n);
    switch (p.kind) {
      case 'switch': case 'dial': return { q: p.v ?? 0 };
      case 'button': return { q: one(this.down.has(p.id)) };
      case 'clock': return { q: this.level };
      case 'lamp': case 'digit': return {};
      case 'split': { const v = i('a'); return { b3: bit(v, 3), b2: bit(v, 2), b1: bit(v, 1), b0: bit(v, 0) }; }
      case 'join': return { q: i('b3') * 8 + i('b2') * 4 + i('b1') * 2 + i('b0') };
      case 'full': { const n = i('a') + i('b') + i('c'); return { s: n & 1, co: n >> 1 }; }
      // Subtracting is adding the opposite: all bits turned round, and one more.
      case 'adder': { const sub = i('sub'), n = i('a') + (sub ? 15 - i('b') : i('b')) + sub; return { s: n & 15, co: n >> 4 }; }
      case 'pick': return { q: i('s') ? i('b') : i('a') };
      case 'reg': { const { q } = this.memory(p); return { q, zero: one(q === 0) }; }
      case 'count': return { q: this.memory(p).q };
      case 'ram': return { q: this.memory(p).cells[i('at')] };
      case 'prog': { const c = p.code?.[i('at')] ?? 0; return { op: c >> 4, n: c & 15 }; }
      case 'dec': { const op = opOf(i('op') * 16), on = op ? LINES[op] : [], idle = op === 'jumpz' && !i('zero'); return Object.fromEntries(SPEC.dec.out.map((o) => [o.n, one(!idle && on.includes(o.n as Line))])); }
      default: return { q: gate(p.kind, i('a'), p.kind === 'not' ? 0 : i('b')) };
    }
  }
  private round(together: boolean, r: number): boolean {
    const next: [string, number][] = []; let moved = false;
    for (const p of this.board.parts) { const o = this.answer(p); for (const k in o) { const ref = `${p.id}.${k}`, v = p.dead ? 0 : o[k]; if (this.val.get(ref) === v) continue; if (this.val.has(ref) || v) { moved = true; this.when.set(ref, r); } if (together) next.push([ref, v]); else this.val.set(ref, v); } }
    for (const [k, v] of next) this.val.set(k, v); return moved;
  }
  /** Parts whose clock input has just gone from 0 to 1. All of them look at their inputs before any of them changes. */
  private edges(): boolean {
    const up = this.board.parts.filter((p) => { if (!hasClock(p.kind)) return false; const m = this.memory(p), c = this.read(p, 'clk'), rise = c === 1 && m.clk === 0; m.clk = c; return rise; });
    const seen = up.map((p) => { const i = (n: string) => this.read(p, n), m = this.memory(p); return p.kind === 'reg' ? (i('load') ? i('d') : m.q) : p.kind === 'count' ? (i('load') ? i('n') : i('stop') ? m.q : (m.q + 1) & 15) : i('write') ? [i('at'), i('d')] : null; });
    up.forEach((p, k) => { const m = this.memory(p), s = seen[k]; if (Array.isArray(s)) m.cells = m.cells.map((v, a) => (a === s[0] ? s[1] : v)); else if (s !== null) m.q = s; });
    return up.length > 0;
  }
  /**
   * First all parts answer at the same moment. Two gates in a loop can then chase each other for ever, although a real
   * pair falls to one side. So after a while the parts answer one after the other, which lets one of them win.
   */
  settle() {
    this.old = new Map(this.val); this.when = new Map(); this.change++; const n = this.board.parts.length * 2 + 12;
    for (let r = 1; r <= n * 2; r++) { const up = this.edges(), moved = this.round(r <= n, Math.min(r, n)); if (!up && !moved) { this.rounds = r - 1; this.swing = false; return; } }
    this.rounds = 0; this.when.clear(); this.swing = true;
  }
  /** One round of a circuit that cannot come to rest, so that it can be seen swinging. */
  wobble() { this.edges(); this.when = new Map(); this.round(false, 0); this.change++; }
  press(id: string, v: boolean) { if (this.down.has(id) === v) return; if (v) this.down.add(id); else this.down.delete(id); this.settle(); }
  clock(v: 0 | 1) { if (this.level === v) return; this.level = v; if (v) this.ticks++; this.settle(); }
  tick(n = 1) { for (let i = 0; i < n; i++) { this.clock(0); this.clock(1); this.clock(0); } }
  /** The number a part shows to the outside: the position of a switch, the light of a lamp, the content of a register, all bits of a splitter or a full adder. */
  shows(id: string): number { const p = this.board.parts.find((x) => x.id === id); return !p ? 0 : p.kind === 'lamp' || p.kind === 'digit' || p.kind === 'split' ? this.read(p, 'a') : p.kind === 'full' ? 2 * (this.val.get(`${id}.co`) ?? 0) + (this.val.get(`${id}.s`) ?? 0) : (this.val.get(`${id}.${SPEC[p.kind].out[0].n}`) ?? 0); }
  cells(id: string): number[] { const p = this.board.parts.find((x) => x.id === id); return p ? this.memory(p).cells : []; }
}

/** All answers of a circuit without memory, or the reason why such a table cannot be made. */
export interface Table { ins: string[]; outs: string[]; rows: { in: number[]; out: number[] }[] }
export function tableOf(b: Board): Table | 'none' | 'many' | 'memory' {
  const ins = b.parts.filter((p) => p.kind === 'switch' || p.kind === 'button'), outs = b.parts.filter((p) => p.kind === 'lamp' && wireTo(b, `${p.id}.a`));
  if (b.parts.some((p) => p.kind === 'clock' || hasClock(p.kind)) || hasLoop(b)) return 'memory'; if (ins.length > 4 || b.parts.some((p) => p.kind === 'dial')) return 'many'; if (!ins.length || !outs.length) return 'none';
  const rows = Array.from({ length: 2 ** ins.length }, (_, n) => { const v = ins.map((_, i) => bit(n, ins.length - 1 - i)), s = new Sim({ ...b, parts: b.parts.map((p) => { const i = ins.indexOf(p); return i < 0 ? p : { ...p, kind: 'switch' as const, v: v[i] }; }) }); return { in: v, out: outs.map((o) => s.shows(o.id)) }; });
  return { ins: ins.map((p) => p.id), outs: outs.map((p) => p.id), rows };
}
/** Whether some output finds its way back to its own part. */
export function hasLoop(b: Board): boolean {
  const next = new Map<string, string[]>(); for (const w of b.wires) { const f = w.from.split('.')[0]; next.set(f, [...(next.get(f) ?? []), w.to.split('.')[0]]); }
  const state = new Map<string, 1 | 2>(), visit = (id: string): boolean => { const s = state.get(id); if (s) return s === 1; state.set(id, 1); const loop = (next.get(id) ?? []).some(visit); state.set(id, 2); return loop; };
  return b.parts.some((p) => visit(p.id));
}
