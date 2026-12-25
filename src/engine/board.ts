import type { Action, Board, Kind, Params, Part, Result } from './types';
import { isGate2, partOf, pinOf, SPEC, split } from './parts';

export const emptyBoard = (w = 30, h = 17): Board => ({ w, h, parts: [], wires: [] });

/** Whether a part of this kind fits here. Sockets need a free column beside each part. */
export function fits(b: Board, kind: Kind, x: number, y: number, but?: string, gap = 0): boolean {
  const [w, h] = SPEC[kind].size; if (x < 1 || y < 0 || x + w > b.w - 1 || y + h > b.h) return false;
  return b.parts.every((p) => { if (p.id === but) return true; const [pw, ph] = SPEC[p.kind].size; return x + w + 1 <= p.x || p.x + pw + 1 <= x || y + h + gap <= p.y || p.y + ph + gap <= y; });
}
/** The free place nearest to a wanted one. It keeps a row free above and below if it can. */
export function freeSpot(b: Board, kind: Kind, x = b.w / 2 - 2, y = b.h / 2 - 1, but?: string): [number, number] | null {
  for (const gap of [1, 0]) {
    let best: [number, number] | null = null, near = Infinity;
    for (let i = 1; i < b.w; i++) for (let j = 0; j < b.h; j++) { const d = (i - x) ** 2 + (j - y) ** 2; if (d < near && fits(b, kind, i, j, but, gap)) { near = d; best = [i, j]; } }
    if (best) return best;
  }
  return null;
}
const freeId = (b: Board, kind: Kind) => { let n = 1; while (partOf(b, `${kind}${n}`)) n++; return `${kind}${n}`; };

/** The only way to change a board. It never touches the one it was given. */
export function apply(b: Board, a: Action): Result {
  const fail = (code: string, p: Params = {}): Result => ({ ok: false, board: b, code, p }), ok = (code: string, board: Partial<Board>, p: Params = {}): Result => ({ ok: true, board: { ...b, ...board }, code, p });
  const change = (id: string, to: Partial<Part>) => b.parts.map((p) => (p.id === id ? { ...p, ...to } : p));
  if (a.t === 'add') {
    const spot = a.x !== undefined && a.y !== undefined && fits(b, a.kind, a.x, a.y) ? [a.x, a.y] : freeSpot(b, a.kind, a.x, a.y); if (!spot) return fail('noRoom');
    const id = a.id && !partOf(b, a.id) ? a.id : freeId(b, a.kind);
    return ok('added', { parts: [...b.parts, { id, kind: a.kind, x: spot[0], y: spot[1], ...(a.kind === 'prog' ? { code: Array<number>(16).fill(0) } : {}) }] }, { id });
  }
  if (a.t === 'wire') {
    const p = pinOf(b, a.a), q = pinOf(b, a.b); if (!p || !q) return fail('gone');
    if (p.out && q.out) return fail('outOut'); if (!p.out && !q.out) return fail('inIn');
    if (p.pin.w !== q.pin.w) return fail('width');
    const [from, to] = p.out ? [a.a, a.b] : [a.b, a.a]; return ok('wired', { wires: [...b.wires.filter((w) => w.to !== to), { from, to }] });
  }
  if (a.t === 'cut') return b.wires.some((w) => w.to === a.to) ? ok('cut', { wires: b.wires.filter((w) => w.to !== a.to) }) : fail('gone');
  const p = partOf(b, a.id); if (!p) return fail('gone');
  switch (a.t) {
    case 'remove': return p.fixed ? fail('fixed') : ok('removed', { parts: b.parts.filter((x) => x !== p), wires: b.wires.filter((w) => split(w.from)[0] !== p.id && split(w.to)[0] !== p.id) }, { kind: p.kind });
    case 'fresh': { const { dead: _, ...good } = p; return ok('fresh', { parts: b.parts.map((x) => (x === p ? good : x)) }, { kind: p.kind }); }
    case 'move': return fits(b, p.kind, a.x, a.y, p.id) ? ok('moved', { parts: change(p.id, { x: a.x, y: a.y }) }) : fail('taken');
    case 'swap': return p.fixed ? fail('fixed') : isGate2(p.kind) ? ok('swapped', { parts: b.parts.map((x) => { if (x !== p) return x; const { dead: _, ...good } = p; return { ...good, kind: a.kind }; }) }, { kind: a.kind }) : fail('noSwap');
    case 'set': { const top = p.kind === 'dial' ? 15 : p.kind === 'switch' ? 1 : -1; return top < 0 ? fail('noSet') : ok('set', { parts: change(p.id, { v: Math.max(0, Math.min(top, Math.round(a.v))) }) }); }
    case 'code': return p.kind === 'prog' && a.code.length === 16 ? ok('saved', { parts: change(p.id, { code: a.code.map((c) => c & 255) }) }) : fail('noCode');
  }
}
/** Several changes at once, for tests and model solutions. Throws at the first one that is refused. */
export const build = (b: Board, ...l: Action[]): Board => l.reduce((x, a) => { const r = apply(x, a); if (!r.ok) throw new Error(`${JSON.stringify(a)}: ${r.code}`); return r.board; }, b);
/** How much was built: parts that were added, and written program lines. */
export const sizeOf = (b: Board) => b.parts.reduce((n, p) => n + (p.fixed ? 0 : 1) + (p.code?.filter(Boolean).length ?? 0), 0);
