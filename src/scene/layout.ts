import type { Board, Part, Wire } from '../engine/types';
import { partOf, pinAt, pinOf, SPEC, split } from '../engine/parts';

export type V3 = [number, number, number];
/** On the board x runs to the right and z towards the player. One unit is one cell of the grid. */
export const TOP = 0.58, SOCKET = 0.5;
export const COLOR = { board: '#0e4247', hole: '#0a3237', bench: '#b3c5c6', on: '#ff7a2f', off: '#86a0a4', none: '#12292d', ink: '#10262a', pale: '#e6eeed', gate: '#dfe8e7', number: '#a3bfc0', memory: '#f0bfba', dark: '#17343a' };
export const isWide = (b: Board, ref: string) => pinOf(b, ref)?.pin.w === 4;
export const socketAt = (b: Board, ref: string): [number, number] | null => { const p = pinOf(b, ref); return p && pinAt(p.part, p.i, p.out); };
export interface Dot { p: V3; r: number }
type XY = [number, number];
/** Points along a cable, seen from above. */
export const route = (b: Board, w: Wire): XY[] | null => routes(b).get(w.to) ?? null;
/** A plain curve, for the cables of a part that is just being moved. */
export function curve(b: Board, w: Wire): XY[] | null { const a = socketAt(b, w.from), z = socketAt(b, w.to); if (!a || !z) return null; const k = Math.max(1, Math.min(4.5, Math.abs(z[0] - a[0]) * 0.45)); return bezier(a, [a[0] + k, a[1]], [z[0] - k, z[1]], z); }
const known = new WeakMap<Board, Map<string, XY[]>>();
const CELL = 0.4;
/** Lays all cables of a board, one after the other. Each takes the cheapest way: short, few corners, not across parts and not on top of another cable. */
function routes(b: Board) {
  const old = known.get(b); if (old) return old; const out = new Map<string, XY[]>(); known.set(b, out);
  // What one unit of cable costs in each cell of a fine grid, with a margin of ten cells around the board.
  const wide = Math.ceil(b.w / CELL) + 20, price = new Float32Array(wide * (Math.ceil(b.h / CELL) + 20)).fill(1), cell = (x: number, y: number) => (Math.round(y / CELL) + 10) * wide + Math.round(x / CELL) + 10;
  for (let y = -4; y < b.h + 3.5; y += CELL) if (y < 0.5 || y > b.h - 0.4) for (let x = -4; x < b.w + 3.5; x += CELL) price[cell(x, y)] = y < 0.3 || y > b.h - 0.2 ? 10 : 1.4;
  for (const p of b.parts) { const [w, h] = SPEC[p.kind].size; for (let y = Math.ceil((p.y - 0.15) / CELL) * CELL; y < p.y + h + 0.55; y += CELL) for (let x = Math.ceil((p.x - 0.15) / CELL) * CELL; x < p.x + w + 0.15; x += CELL) price[cell(x, y)] = 8; }
  /** The price of a line, or Infinity as soon as it is above `most`. The first and last piece are free to touch their own parts. */
  const cost = (l: XY[], corners: number, most: number) => {
    let c = corners * 1.5; for (let i = 1; i < l.length; i++) {
      const [x, y] = l[i - 1], dx = l[i][0] - x, dy = l[i][1] - y, d = Math.hypot(dx, dy), n = Math.ceil(d / CELL); if (i === 1 || i === l.length - 1) { c += d; continue; }
      for (let k = 0; k < n; k++) c += (price[cell(x + (dx * (k + 0.5)) / n, y + (dy * (k + 0.5)) / n)] * d) / n; if (c > most) return Infinity;
    } return c;
  };
  const jobs = b.wires.flatMap((w) => { const A = pinOf(b, w.from), B = pinOf(b, w.to); return A && B ? [{ w, a: pinAt(A.part, A.i, true), z: pinAt(B.part, B.i, false) }] : []; }).map((j) => ({ ...j, far: Math.hypot(j.z[0] - j.a[0], j.z[1] - j.a[1]) }));
  for (const { w, a, z } of jobs.sort((p, q) => p.far - q.far)) {
    const dx = z[0] - a[0], k = Math.max(0.7, Math.min(4.5, dx * 0.45)), direct = dx > 0.8 ? bezier(a, [a[0] + k, a[1]], [z[0] - k, z[1]], z) : null; let lane: XY[] = [], least = direct ? cost(direct, 0, Infinity) : Infinity;
    // Along the board in a lane, with a short piece up or down at each end.
    for (const i of [0.7, 1.15, 1.6]) for (const j of [0.7, 1.15, 1.6]) for (let y = CELL; y < b.h; y += CELL) { const l: XY[] = [a, [a[0] + i, a[1]], [a[0] + i, y], [z[0] - j, y], [z[0] - j, z[1]], z], c = cost(l, 3, least); if (c < least) { least = c; lane = l; } }
    const best = lane.length ? bend(lane) : direct!; out.set(w.to, best); for (const n of new Set(best.slice(3, -3).map(([x, y]) => cell(x, y)))) price[n] += 2.5;
  }
  return out;
}
const N = 26;
function bezier(a: XY, b: XY, c: XY, d: XY) { return Array.from({ length: N + 1 }, (_, i): XY => { const t = i / N, u = 1 - t, f = (k: 0 | 1) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]; return [f(0), f(1)]; }); }
/** A line with round corners, as points that are about half a cell apart. */
function bend(l: XY[]) {
  const out: XY[] = [l[0]], to = (p: XY) => { const q = out[out.length - 1], d = Math.hypot(p[0] - q[0], p[1] - q[1]), n = Math.ceil(d / 0.5); if (d > 0.02) for (let i = 1; i <= n; i++) out.push([q[0] + ((p[0] - q[0]) * i) / n, q[1] + ((p[1] - q[1]) * i) / n]); };
  for (let i = 1; i < l.length - 1; i++) {
    const [p, q, s] = [l[i - 1], l[i], l[i + 1]], d = Math.hypot(q[0] - p[0], q[1] - p[1]), e = Math.hypot(s[0] - q[0], s[1] - q[1]), r = Math.min(0.75, d / 2, e / 2); if (r < 0.05) continue;
    const u: XY = [q[0] + ((p[0] - q[0]) / d) * r, q[1] + ((p[1] - q[1]) / d) * r], v: XY = [q[0] + ((s[0] - q[0]) / e) * r, q[1] + ((s[1] - q[1]) / e) * r]; to(u); for (const t of [0.25, 0.5, 0.75, 1]) out.push([0, 1].map((k) => (1 - t) ** 2 * u[k] + 2 * t * (1 - t) * q[k] + t * t * v[k]) as XY);
  }
  to(l[l.length - 1]); return out;
}
/** Gives a flat path its height and moves it sideways, for the four cores of a wide cable. */
export function lift(l: [number, number][], side: number): V3[] {
  let len = 0; for (let i = 1; i < l.length; i++) len += Math.hypot(l[i][0] - l[i - 1][0], l[i][1] - l[i - 1][1]); const rise = Math.min(0.85, 0.22 + len * 0.045);
  return l.map(([x, y], i) => { const [p, q] = [l[Math.max(0, i - 1)], l[Math.min(l.length - 1, i + 1)]], tx = q[0] - p[0], ty = q[1] - p[1], n = Math.hypot(tx, ty) || 1, t = i / (l.length - 1); return [x - (ty / n) * side, SOCKET + 0.06 + Math.min(1, Math.sin(Math.PI * t) * 2.2) ** 0.8 * rise, y + (tx / n) * side]; });
}
/** Offsets of the four cores and of the lights in a wide socket. The bit for 8 is at the top. */
export const CORES = [-0.21, -0.07, 0.07, 0.21];
export const centre = (b: Board, id: string): V3 => { const p = partOf(b, split(id)[0]); if (!p) return [0, 0, 0]; const [w, h] = SPEC[p.kind].size; return [p.x + w / 2, TOP, p.y + h / 2]; };
/** Lights on the face of a chip that show stored bits, as places on that chip. */
export const LED = { row: (i: number): [number, number] => [1 + i * 0.67, 1.2], cell: (n: number, i: number): [number, number] => [(n < 8 ? 1.25 : 3.3) + i * 0.3, 0.6 + (n % 8) * 0.55], line: (n: number, i: number): [number, number] => [1.5 + i * 0.36 + (i > 3 ? 0.5 : 0), 0.62 + n * 0.385] };
export const sizeOfPart = (p: Part) => SPEC[p.kind].size;
