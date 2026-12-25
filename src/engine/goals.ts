import type { Action, Board, Deed, Kind } from './types';
import { evenInputs, partOf, SPEC, split, wireTo } from './parts';
import { apply } from './board';
import { Sim } from './sim';

/** Sets inputs, lets the clock tick and says what parts must then show. A part is named by its id. */
export interface Row { set?: Record<string, number>; tick?: number; see?: Record<string, number> }
/** Numbers that a part must show one after the other while the clock runs. `rest`: nothing may follow. `code`: a test program. */
export interface Series { on: string; want: number[]; ticks: number; rest?: true }
export interface Check { id: string; rows?: Row[]; list?: Series; code?: number[] }

/** Parts the player adds in a mission, with the place where "Show me" puts them. */
export type Plan = Record<string, [Kind, number, number]>;
export type Goal =
  /** These parts of the plan are on the board and these cables exist. */
  | { g: 'build'; parts: string[]; net: string[] }
  /** The running board shows these numbers. `do` is what "Show me" does, `push` a button that must have been pressed. */
  | { g: 'see'; want: Record<string, number>; do: Deed[]; push?: string }
  | { g: 'code'; check: Check; code: number[] };
/** Seconds for which a `see` step must hold, so that there is time to notice it. */
export const LINGER = 0.7;

export interface Miss { set: Record<string, number>; ticks: number; at: string; want: number; got: number; /** For a series: everything that was shown */ list?: number[]; /** Place of the wrong number in the series */ nth?: number; /** The series was right, but something came after it */ extra?: true; swing?: true }
/** Plays a check on a fresh copy of the board. Returns the first thing that is wrong, or null. */
export function play(b: Board, c: Check): Miss | null {
  let board: Board = c.code ? { ...b, parts: b.parts.map((p) => (p.kind === 'prog' ? { ...p, code: c.code } : p)) } : b; const sim = new Sim(board), set: Record<string, number> = {};
  const miss = (at: string, want: number, got: number, more: Partial<Miss> = {}): Miss => ({ set: { ...set }, ticks: sim.ticks, at, want, got, ...(sim.swing ? { swing: true as const } : {}), ...more });
  for (const r of c.rows ?? []) {
    if (r.set) { Object.assign(set, r.set); for (const [id, v] of Object.entries(r.set)) if (partOf(board, id)?.kind === 'button') sim.press(id, !!v); const dials = Object.keys(r.set).filter((id) => partOf(board, id)?.kind !== 'button'); if (dials.length) { board = { ...board, parts: board.parts.map((p) => (dials.includes(p.id) ? { ...p, v: r.set![p.id] } : p)) }; sim.load(board); } }
    if (r.tick) sim.tick(r.tick);
    for (const [id, v] of Object.entries(r.see ?? {})) if (sim.swing || sim.shows(id) !== v) return miss(id, v, sim.shows(id));
  }
  if (!c.list) return null;
  const { on, want, ticks, rest } = c.list, seen = [sim.shows(on)]; for (let i = 0; i < ticks; i++) { sim.tick(); const v = sim.shows(on); if (v !== seen[seen.length - 1]) seen.push(v); }
  if (seen[0] === 0 && want[0] !== 0) seen.shift(); // Before the first result a display shows 0.
  const nth = want.findIndex((v, k) => seen[k] !== v), list = seen.slice(0, (nth < 0 ? want.length : nth) + 1); // Up to the first wrong number
  if (nth >= 0) return miss(on, want[nth], seen[nth] ?? seen[seen.length - 1] ?? 0, { list, nth });
  return rest && seen.length > want.length ? miss(on, want[want.length - 1], seen[want.length], { list, nth: want.length, extra: true }) : null;
}
/** Boards never change, so playing each check once for each board is enough. */
const played = new WeakMap<Board, Map<Check, Miss | null>>();
export const missing = (b: Board, c: Check): Miss | null => { let m = played.get(b); if (!m) played.set(b, (m = new Map())); if (!m.has(c)) m.set(c, play(b, c)); return m.get(c)!; };

/* ---------- finding a planned circuit on the player's board ---------- */
export type Names = Record<string, string>;
const ends = (link: string) => link.split('>') as [string, string];
const rename = (names: Names, ref: string) => { const [id, pin] = split(ref); return `${names[id] ?? id}.${pin}`; };
/** Whether a planned cable exists. For a gate it does not matter which of its inputs is used. */
function linked(b: Board, names: Names, link: string): boolean {
  const [from, to] = ends(link).map((r) => rename(names, r)), part = partOf(b, split(to)[0]); if (!part) return false;
  return evenInputs(part.kind) ? SPEC[part.kind].in.some((p) => wireTo(b, `${part.id}.${p.n}`)?.from === from) : wireTo(b, to)?.from === from;
}
/**
 * The player may place gates in any order and use any of them for any job. This gives each planned part the part on the
 * board that has most of its cables. Planned parts without a partner are left out.
 */
export function match(b: Board, plan: Plan, ids: string[], net: string[]): Names {
  let best: Names = {}, top = -1; const free = b.parts.filter((p) => !p.fixed);
  const walk = (i: number, names: Names, used: Set<string>) => {
    if (i === ids.length) { const n = Object.keys(names).length + net.filter((l) => linked(b, names, l)).length * 2 + ids.filter((id) => names[id] === id).length * 0.1; if (n > top) { top = n; best = { ...names }; } return; }
    const id = ids[i], same = free.filter((p) => p.kind === plan[id][0] && !used.has(p.id));
    for (const p of same) { used.add(p.id); walk(i + 1, { ...names, [id]: p.id }, used); used.delete(p.id); }
    if (same.length < ids.slice(i).filter((x) => plan[x][0] === plan[id][0]).length) walk(i + 1, names, used);
  };
  walk(0, {}, new Set()); return best;
}
/** Everything that should be there after step `i`. */
export function sofar(steps: Goal[], i: number) { const l = steps.slice(0, i + 1).flatMap((g) => (g.g === 'build' ? [g] : [])); return { parts: l.flatMap((g) => g.parts), net: l.flatMap((g) => g.net) }; }

export interface Course { plan: Plan; steps: Goal[]; /** Any circuit that passes this is as good as the planned one. */ check?: Check }
function built(b: Board, m: Course, i: number): boolean { const { parts, net } = sofar(m.steps, i), names = match(b, m.plan, parts, net); return parts.every((id) => names[id]) && net.every((l) => linked(b, names, l)); }
/** The step the player is on. Pulling a needed cable brings its step back. `see` steps stay done. */
export function advance(b: Board, m: Course, step: number, seen: boolean): number {
  const works = m.check ? !missing(b, m.check) : false, ok = (i: number) => { const g = m.steps[i]; return g.g === 'build' ? works || built(b, m, i) : g.g === 'code' ? !missing(b, g.check) : false; };
  const back = m.steps.findIndex((g, i) => i < step && g.g === 'build' && !ok(i)); if (back >= 0) return back;
  if (seen && m.steps[step]?.g === 'see') step++;
  while (step < m.steps.length && m.steps[step].g !== 'see' && ok(step)) step++;
  return step;
}

/** The changes that reach step `i` from the present board: missing parts, missing cables, and nothing more than that. */
export function solve(b0: Board, m: Course, i: number): Action[] {
  const goal = m.steps[i], out: Action[] = []; let b = b0; const run = (a: Action) => { const r = apply(b, a); if (r.ok) { b = r.board; out.push(a); } return r; };
  if (goal.g === 'code') { const prog = b.parts.find((p) => p.kind === 'prog'); if (prog) run({ t: 'code', id: prog.id, code: goal.code }); return out; }
  if (goal.g === 'see') return out;
  const { parts, net } = sofar(m.steps, i), names = match(b, m.plan, parts, net);
  for (const id of parts) if (!names[id]) { const [kind, x, y] = m.plan[id], r = run({ t: 'add', kind, id, x, y }); if (r.ok) names[id] = String(r.p.id); }
  for (const l of net) {
    if (linked(b, names, l)) continue; const [from, to] = ends(l).map((r) => rename(names, r)), part = partOf(b, split(to)[0]); if (!part) continue;
    let pin = to; // At a gate a wanted cable may sit in the planned input. Then the other one takes this cable.
    if (evenInputs(part.kind)) { const wanted = net.filter((x) => split(rename(names, ends(x)[1]))[0] === part.id).map((x) => rename(names, ends(x)[0])), idle = SPEC[part.kind].in.map((p) => `${part.id}.${p.n}`).filter((r) => !wanted.includes(wireTo(b, r)?.from ?? '')); pin = idle.includes(to) ? to : idle[0] ?? to; }
    run({ t: 'wire', a: from, b: pin });
  }
  return out;
}
/** Cables the plan knows nothing about, in parts that belong to it. They can keep a finished circuit from working. */
export function strays(b: Board, start: Board, m: Course, i: number): Action[] {
  if (m.check && !missing(b, m.check)) return [];
  const { parts, net } = sofar(m.steps, i), names = match(b, m.plan, parts, net), ours = new Set([...start.parts.map((p) => p.id), ...Object.values(names)]), good = new Set([...start.wires.map((w) => `${w.from}>${w.to}`), ...net.map((l) => ends(l).map((r) => rename(names, r)).join('>'))]);
  const fine = (from: string, to: string) => { const p = partOf(b, split(to)[0])!; return good.has(`${from}>${to}`) || (evenInputs(p.kind) && SPEC[p.kind].in.some((x) => good.has(`${from}>${p.id}.${x.n}`))); };
  return b.wires.filter((w) => ours.has(split(w.to)[0]) && !fine(w.from, w.to)).map((w) => ({ t: 'cut', to: w.to }));
}
/** Builds a mission up to its end, for tests. */
export function finish(start: Board, m: Course): Board { let b = start; m.steps.forEach((g, i) => { if (g.g === 'see') return; for (const a of solve(b, m, i)) b = apply(b, a).board; }); return b; }
export const holds = (s: Sim, g: Goal, pushed: ReadonlySet<string>) => g.g === 'see' && !s.swing && (!g.push || pushed.has(g.push)) && Object.entries(g.want).every(([id, v]) => s.shows(id) === v);
