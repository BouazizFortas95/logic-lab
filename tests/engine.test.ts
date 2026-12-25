import { describe, expect, it, vi } from 'vitest';
import type { Board, Gate, Kind } from '../src/engine/types';
import { deleteLine, insertLine, KINDS, line, LINES, NEEDS_RAM, OPS, opOf, pinAt, pinOf, program, SPEC, split } from '../src/engine/parts';
import { apply, build, emptyBoard, fits, sizeOf } from '../src/engine/board';
import { gate, hasLoop, Sim, tableOf } from '../src/engine/sim';
import { advance, finish, holds, match, missing, play, sofar, solve, strays } from '../src/engine/goals';
import { BRIEFS, computer, COUNTDOWN, EXAMPLES, FAULTS, FIBONACCI, MISSIONS, newLab, solved } from '../src/engine/content';
import { examScore, stars } from '../src/engine/score';
import * as opened from '../src/engine/open';

const put = (...l: [Kind, string][]): Board => build(emptyBoard(60, 30), ...l.map(([kind, id], i) => ({ t: 'add' as const, kind, id, x: 1 + (i % 7) * 8, y: Math.floor(i / 7) * 10 })));
const join = (b: Board, ...l: string[]) => build(b, ...l.map((x) => { const [a, c] = x.split('>'); return { t: 'wire' as const, a, b: c }; }));
const set = (b: Board, v: Record<string, number>) => build(b, ...Object.entries(v).map(([id, n]) => ({ t: 'set' as const, id, v: n })));
const boards = () => [...MISSIONS.map((m) => [m.id, m.start()] as const), ...FAULTS.map((f) => [f.id, f.make()] as const), ...BRIEFS.map((e) => [e.id, e.make()] as const), ...Object.entries(EXAMPLES).map(([k, f]) => [k, f()] as const)];

describe('parts', () => {
  it('knows its pins', () => {
    expect(SPEC.split.out.map((p) => p.n)).toEqual(['b3', 'b2', 'b1', 'b0']); expect(SPEC.reg.in).toEqual([{ n: 'd', w: 4, idle: 0 }, { n: 'load', w: 1, idle: 1 }, { n: 'clk', w: 1, idle: 0 }]); expect(SPEC.and.in[0]).toEqual({ n: 'a', w: 1 });
    for (const k of KINDS) for (const p of [...SPEC[k].in, ...SPEC[k].out]) expect(p.n, k).toBeTruthy();
  });
  it('answers as the gate tables say', () => {
    const t: Record<Exclude<Gate, 'not'>, number[]> = { and: [0, 0, 0, 1], or: [0, 1, 1, 1], nand: [1, 1, 1, 0], nor: [1, 0, 0, 0], xor: [0, 1, 1, 0] };
    for (const [k, v] of Object.entries(t)) expect([0, 1, 2, 3].map((n) => gate(k as Gate, n >> 1, n & 1)), k).toEqual(v); expect([gate('not', 0), gate('not', 1)]).toEqual([1, 0]);
  });
  it('adds and subtracts every pair of numbers', () => {
    const b = join(put(['dial', 'P'], ['dial', 'Q'], ['switch', 'S'], ['adder', 'u'], ['digit', 'D'], ['lamp', 'C']), 'P.q>u.a', 'Q.q>u.b', 'S.q>u.sub', 'u.s>D.a', 'u.co>C.a');
    for (let P = 0; P < 16; P++) for (let Q = 0; Q < 16; Q++) { const add = new Sim(set(b, { P, Q, S: 0 })), sub = new Sim(set(b, { P, Q, S: 1 })); expect([add.shows('D'), add.shows('C')]).toEqual([(P + Q) % 16, P + Q > 15 ? 1 : 0]); expect([sub.shows('D'), sub.shows('C')]).toEqual([(P - Q + 16) % 16, P >= Q ? 1 : 0]); }
  });
  it('splits a number into bits and joins them again', () => {
    const b = join(put(['dial', 'P'], ['split', 's'], ['join', 'j'], ['digit', 'D']), 'P.q>s.a', 's.b0>j.b0', 's.b1>j.b1', 's.b2>j.b2', 's.b3>j.b3', 'j.q>D.a');
    for (let P = 0; P < 16; P++) expect(new Sim(set(b, { P })).shows('D')).toBe(P);
  });
  it('has one line of the decoder for everything an operation needs', () => { expect(OPS).toHaveLength(11); for (const op of OPS) for (const l of LINES[op]) expect(SPEC.dec.out.some((p) => p.n === l)).toBe(true); for (const op of NEEDS_RAM) expect(LINES[op].some((l) => l === 'mem' || l === 'save')).toBe(true); expect(opOf(line('jump', 3))).toBe('jump'); });
  it('keeps jumps on target when lines are inserted or deleted', () => { const c = program(line('set', 5), line('show'), line('jump', 1)); const more = insertLine(c, 1); expect(more[3]).toBe(line('jump', 2)); expect(more).toHaveLength(16); expect(deleteLine(more, 1)).toEqual(c); });
});

describe('board', () => {
  const b = put(['switch', 'A'], ['and', 'g'], ['lamp', 'L'], ['dial', 'P'], ['prog', 'M']);
  it('never changes the board it was given', () => { const before = JSON.stringify(b); apply(b, { t: 'wire', a: 'A.q', b: 'g.a' }); apply(b, { t: 'remove', id: 'g' }); apply(b, { t: 'set', id: 'A', v: 1 }); expect(JSON.stringify(b)).toBe(before); });
  it('takes the ends of a cable in any order and replaces the old cable', () => { const c = join(b, 'g.a>A.q'); expect(c.wires).toEqual([{ from: 'A.q', to: 'g.a' }]); const d = join(c, 'g.q>L.a', 'A.q>L.a'); expect(d.wires.filter((w) => w.to === 'L.a')).toEqual([{ from: 'A.q', to: 'L.a' }]); });
  it('refuses impossible actions', () => {
    const code = (a: Parameters<typeof apply>[1], on = b) => apply(on, a).code;
    expect(code({ t: 'wire', a: 'A.q', b: 'g.q' })).toBe('outOut'); expect(code({ t: 'wire', a: 'L.a', b: 'g.a' })).toBe('inIn'); expect(code({ t: 'wire', a: 'P.q', b: 'g.a' })).toBe('width'); expect(code({ t: 'wire', a: 'A.q', b: 'M.at' })).toBe('width'); expect(code({ t: 'wire', a: 'A.q', b: 'zz.a' })).toBe('gone');
    expect(code({ t: 'move', id: 'g', x: b.parts[0].x, y: 0 })).toBe('taken'); expect(code({ t: 'move', id: 'g', x: 0, y: 0 })).toBe('taken'); expect(code({ t: 'swap', id: 'A', kind: 'or' })).toBe('noSwap'); expect(code({ t: 'set', id: 'g', v: 1 })).toBe('noSet'); expect(code({ t: 'code', id: 'g', code: program() })).toBe('noCode'); expect(code({ t: 'cut', to: 'g.a' })).toBe('gone');
    expect(code({ t: 'remove', id: 'A' }, MISSIONS[0].start())).toBe('fixed');
  });
  it('takes the cables of a removed part with it', () => expect(build(join(b, 'A.q>g.a', 'g.q>L.a'), { t: 'remove', id: 'g' }).wires).toEqual([]));
  it('finds a free place, and says so when there is none', () => { let c = emptyBoard(12, 8), n = 0; for (;;) { const r = apply(c, { t: 'add', kind: 'and' }); if (!r.ok) { expect(r.code).toBe('noRoom'); break; } c = r.board; n++; } expect(n).toBeGreaterThan(3); expect(new Set(c.parts.map((p) => p.id)).size).toBe(n); });
  it('starts with parts that are in place and cables that fit, everywhere', () => {
    for (const [id, x] of boards()) { for (const p of x.parts) expect(fits(x, p.kind, p.x, p.y, p.id), `${id}: ${p.id}`).toBe(true); for (const w of x.wires) { const f = pinOf(x, w.from), t = pinOf(x, w.to); expect(f?.out, `${id}: ${w.from}`).toBe(true); expect(t && !t.out, `${id}: ${w.to}`).toBe(true); expect(f!.pin.w, `${id}: ${w.from}>${w.to}`).toBe(t!.pin.w); } expect(new Set(x.wires.map((w) => w.to)).size).toBe(x.wires.length); expect(new Set(x.parts.map((p) => p.id)).size).toBe(x.parts.length); }
  });
  it('keeps the sockets of a part inside its edge', () => { for (const p of EXAMPLES.computer().parts) SPEC[p.kind].out.forEach((_, i) => { const [x, y] = pinAt(p, i, true); expect(x).toBe(p.x + SPEC[p.kind].size[0]); expect(y).toBeGreaterThan(p.y); expect(y).toBeLessThan(p.y + SPEC[p.kind].size[1]); }); });
});

describe('running', () => {
  it('lets a change travel part by part', () => {
    const four = finish(MISSIONS.find((m) => m.id === 'four')!.start(), MISSIONS.find((m) => m.id === 'four')!), s = new Sim(set(four, { P: 15, Q: 0 })); s.load(set(four, { P: 15, Q: 1 }));
    expect(s.shows('16')).toBe(1); const when = ['f0.co', 'f1.co', 'f2.co', 'f3.co'].map((r) => s.when.get(r)!); expect(when).toEqual([...when].sort((a, b) => a - b)); expect(new Set(when).size).toBe(4); expect(s.old.get('f3.co')).toBe(0);
  });
  it('keeps one bit in two NOR gates', () => {
    const m = MISSIONS.find((x) => x.id === 'latch')!, s = new Sim(finish(m.start(), m)); expect(s.swing).toBe(false);
    for (const [id, want] of [['S', 1], ['R', 0], ['S', 1]] as const) { s.press(id, true); expect(s.shows('L')).toBe(want); s.press(id, false); expect(s.shows('L')).toBe(want); }
  });
  it('notices a circuit that never rests', () => { const s = new Sim(join(put(['not', 'n'], ['lamp', 'L']), 'n.q>n.a', 'n.q>L.a')); expect(s.swing).toBe(true); const v = s.shows('L'); s.wobble(); expect(s.shows('L')).toBe(1 - v); s.load(put(['not', 'n'])); expect(s.swing).toBe(false); });
  it('lets all registers look before any of them changes', () => {
    const b = join(put(['clock', 'K'], ['dial', 'P'], ['reg', 'r1'], ['reg', 'r2']), 'K.q>r1.clk', 'K.q>r2.clk', 'P.q>r1.d', 'r1.q>r2.d'), s = new Sim(set(b, { P: 9 }));
    s.tick(); expect([s.shows('r1'), s.shows('r2')]).toEqual([9, 0]); s.tick(); expect([s.shows('r1'), s.shows('r2')]).toEqual([9, 9]);
  });
  it('counts, jumps and stops', () => {
    const b = join(put(['clock', 'K'], ['dial', 'P'], ['switch', 'J'], ['switch', 'H'], ['count', 'c']), 'K.q>c.clk', 'P.q>c.n', 'J.q>c.load', 'H.q>c.stop'), s = new Sim(set(b, { P: 7 }));
    s.tick(18); expect(s.shows('c')).toBe(2); s.load(set(b, { P: 7, J: 1 })); s.tick(); expect(s.shows('c')).toBe(7); s.load(set(b, { P: 7, H: 1 })); s.tick(3); expect(s.shows('c')).toBe(7); s.reset(); expect([s.shows('c'), s.ticks]).toEqual([0, 0]);
  });
  it('writes a cell only when told to', () => {
    const b = join(put(['clock', 'K'], ['dial', 'P'], ['dial', 'Q'], ['switch', 'W'], ['ram', 'r']), 'K.q>r.clk', 'P.q>r.at', 'Q.q>r.d', 'W.q>r.write'), s = new Sim(set(b, { P: 3, Q: 9 }));
    s.tick(); expect(s.shows('r')).toBe(0); s.load(set(b, { P: 3, Q: 9, W: 1 })); s.tick(); expect(s.shows('r')).toBe(9); s.load(set(b, { P: 4 })); expect(s.shows('r')).toBe(0); expect(s.cells('r')[3]).toBe(9);
  });
  it('gives nothing from a burnt part', () => { const b = join(put(['switch', 'A'], ['not', 'n'], ['lamp', 'L']), 'A.q>n.a', 'n.q>L.a'), dead = { ...b, parts: b.parts.map((p) => (p.id === 'n' ? { ...p, dead: true as const } : p)) }; expect(new Sim(b).shows('L')).toBe(1); expect(new Sim(dead).shows('L')).toBe(0); expect(new Sim(build(dead, { t: 'fresh', id: 'n' })).shows('L')).toBe(1); });
  it('makes the table of a circuit, or says why not', () => {
    const m = MISSIONS.find((x) => x.id === 'half')!, t = tableOf(finish(m.start(), m)); expect(t).toMatchObject({ ins: ['A', 'B'], outs: ['1', '2'], rows: [{ in: [0, 0], out: [0, 0] }, { in: [0, 1], out: [1, 0] }, { in: [1, 0], out: [1, 0] }, { in: [1, 1], out: [0, 1] }] });
    expect(tableOf(emptyBoard())).toBe('none'); expect(tableOf(EXAMPLES.digit())).toBe('memory'); expect(tableOf(EXAMPLES.adder())).toBe('many'); expect(hasLoop(m.start())).toBe(false); const l = MISSIONS.find((x) => x.id === 'latch')!; expect(tableOf(finish(l.start(), l))).toBe('memory');
  });
});

/** The same machine in a few lines of ordinary code. The circuit has to agree with it. */
function machine(code: number[], ticks: number) { let pc = 0, a = 0, out = 0; const cells = Array<number>(16).fill(0), seen: number[][] = []; for (let i = 0; i < ticks; i++) { const op = opOf(code[pc]), n = code[pc] & 15; let next = (pc + 1) & 15; switch (op) { case 'stop': next = pc; break; case 'set': a = n; break; case 'add': a = (a + n) & 15; break; case 'sub': a = (a - n) & 15; break; case 'show': out = a; break; case 'jump': next = n; break; case 'jumpz': if (a === 0) next = n; break; case 'save': cells[n] = a; break; case 'load': a = cells[n]; break; case 'addm': a = (a + cells[n]) & 15; break; case 'subm': a = (a - cells[n]) & 15; break; } pc = next; seen.push([pc, a, out]); } return seen; }
describe('computer', () => {
  const trace = (code: number[], ram: boolean, ticks: number) => { const s = new Sim(computer(code, ram)); return Array.from({ length: ticks }, () => { s.tick(); return [s.shows('PC'), s.shows('A'), s.shows('O')]; }); };
  it('runs the example programs', () => { expect(play(computer(COUNTDOWN), { id: 'x', list: { on: 'D', want: [5, 4, 3, 2, 1, 0], ticks: 60, rest: true } })).toBeNull(); expect(play(computer(FIBONACCI, true), { id: 'x', list: { on: 'D', want: [1, 2, 3, 5, 8, 13, 1, 2], ticks: 120 } })).toBeNull(); });
  it('agrees with a plain interpreter on random programs', () => {
    let seed = 7; const rnd = (n: number) => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * n); };
    for (let i = 0; i < 60; i++) { const ram = i % 2 === 0, ops = ram ? OPS : OPS.filter((o) => !NEEDS_RAM.includes(o)), code = program(...Array.from({ length: 16 }, () => line(ops[rnd(ops.length)], rnd(16)))); expect(trace(code, ram, 40), JSON.stringify(code)).toEqual(machine(code, 40)); }
  });
  it('does nothing for the operation numbers that are not used', () => { const c = program(line('set', 5), 11 * 16 + 3, 15 * 16, line('show')); expect(trace(c, true, 4)[3]).toEqual([4, 5, 5]); });
});

describe('missions', () => {
  it.each(MISSIONS.map((m) => [m.id, m] as const))('%s can be finished step by step', (_, m) => {
    let b = m.start(), step = 0; const s = new Sim(b); if (m.check) expect(missing(b, m.check), 'must not be finished at the start').not.toBeNull(); const pushed = new Set<string>();
    expect(advance(b, m, 0, false)).toBe(0);
    m.steps.forEach((g, i) => {
      expect(step, `step ${i}`).toBeLessThanOrEqual(i); if (step > i) return;
      if (g.g !== 'see') { const todo = solve(b, m, i); expect(todo.length, `step ${i} needs something`).toBeGreaterThan(0); for (const a of todo) { const r = apply(b, a); expect(r.ok, `${i} ${JSON.stringify(a)} ${r.code}`).toBe(true); b = r.board; } if (g.g === 'code') s.reset(); step = advance(b, m, step, false); }
      else {
        s.load(b); pushed.clear(); expect(holds(s, g, pushed), `step ${i} must not be true at once`).toBe(false);
        for (const d of g.do) { if (d.d === 'set') { b = build(b, { t: 'set', id: d.id, v: d.v }); s.load(b); } else if (d.d === 'push') { s.press(d.id, true); s.press(d.id, false); pushed.add(d.id); } }
        if (g.do.some((d) => d.d === 'run')) for (let n = 0; n < 60 && !holds(s, g, pushed); n++) s.tick(); expect(holds(s, g, pushed), `step ${i}`).toBe(true); step = advance(b, m, step, true);
      }
      expect(step, `after step ${i}`).toBeGreaterThan(i);
    });
    expect(step).toBe(m.steps.length); if (m.check) expect(missing(b, m.check)).toBeNull(); expect(strays(b, m.start(), m, m.steps.length - 1)).toEqual([]);
  });
  it('offers every part that the plan needs', () => { for (const m of MISSIONS) { for (const [k] of Object.values(m.plan)) expect(m.kit, m.id).toContain(k); const all = sofar(m.steps, 99); expect(new Set(all.parts)).toEqual(new Set(Object.keys(m.plan))); } });
  it('accepts gates under other names, in other places and with exchanged inputs', () => {
    const m = MISSIONS[1]; let b = m.start(); b = build(b, { t: 'add', kind: 'nand' }, { t: 'add', kind: 'or' }, { t: 'wire', a: 'or1.b', b: 'A.q' }); expect(advance(b, m, 0, false)).toBe(0); b = build(b, { t: 'wire', a: 'B.q', b: 'or1.a' }); expect(advance(b, m, 0, false)).toBe(1);
    expect(match(b, m.plan, ['o', 'n'], ['A.q>o.a'])).toEqual({ o: 'or1', n: 'nand1' }); for (const a of solve(b, m, 3)) b = build(b, a); expect(b.parts.filter((p) => !p.fixed)).toHaveLength(3); expect(advance(b, m, 1, false)).toBe(4);
  });
  it('accepts another circuit that does the same', () => { const m = MISSIONS[1], b = join(build(m.start(), { t: 'add', kind: 'xor', id: 'x' }), 'A.q>x.a', 'B.q>x.b', 'x.q>L.a'); expect(advance(b, m, 0, false)).toBe(4); });
  it('goes back when a needed cable is pulled', () => { const m = MISSIONS[2]; let b = m.start(); for (const a of solve(b, m, 0)) b = build(b, a); expect(advance(b, m, 0, false)).toBe(1); b = build(b, { t: 'cut', to: '1.a' }); expect(advance(b, m, 1, false)).toBe(0); });
  it('finds cables that do not belong', () => { const m = MISSIONS[5], b = join(finish(m.start(), m), 'S.q>L.a'); expect(strays(b, m.start(), m, 5)).toEqual([{ t: 'cut', to: 'L.a' }]); });
});

describe('repairs and exams', () => {
  it.each(FAULTS.map((f) => [f.id, f] as const))('%s is broken before and works after the repair', (_, f) => { const b = f.make(); expect(f.checks.some((c) => missing(b, c))).toBe(true); const done = build(b, ...f.cure); for (const c of f.checks) expect(missing(done, c), c.id).toBeNull(); });
  it('says what is wrong', () => { const f = FAULTS[0]; expect(play(f.make(), f.checks[0])).toMatchObject({ set: { A: 1, B: 1 }, at: 'L', want: 0, got: 1 }); const l = FAULTS.find((x) => x.id === 'loop')!; expect(play(l.make(), l.checks[0])).toMatchObject({ at: 'D', want: 4, list: [5] }); });
  it.each(BRIEFS.map((e) => [e.id, e] as const))('%s gives 100 to the model answer and 0 to an empty one', (_, e) => { expect(examScore(solved(e), e, e.par * 0.9)).toMatchObject({ total: 100, grade: 'A' }); expect(examScore(e.make(), e, 5)).toMatchObject({ total: 0, grade: 'F' }); expect(sizeOf(solved(e))).toBeLessThanOrEqual(e.size); });
  it('gives points for part of the work, a lean design and speed', () => { const e = BRIEFS[0], b = build(solved(e), { t: 'cut', to: 'U.a' }); expect(examScore(b, e, 0).rows.map((r) => r.got)).toEqual([35, 8, 8]); expect(examScore(solved(e), e, e.par * 1.5).rows[2].got).toBe(8); expect(examScore(solved(e), e, 9999).total).toBe(85); });
  it('gives stars', () => { const r = { mistakes: 0, hints: 0, seconds: 10, par: 60 }; expect(stars(r)).toBe(3); expect(stars({ ...r, seconds: 121 })).toBe(2); expect(stars({ ...r, hints: 1 })).toBe(2); expect(stars({ ...r, mistakes: 6 })).toBe(1); });
  it('names every check once', () => { const ids = [...FAULTS.flatMap((f) => f.checks), ...BRIEFS.flatMap((e) => e.checks)].map((c) => c.id); expect(ids.filter((x, i) => ids.indexOf(x) !== i)).toEqual(['countdown'].filter((x) => ids.filter((y) => y === x).length > 1)); });
  it('has an empty free lab without fixed parts', () => { expect(newLab().parts).toEqual([]); for (const f of Object.values(EXAMPLES)) expect(f().parts.some((p) => p.fixed)).toBe(false); });
});

describe('open inputs', () => {
  const rules: Record<string, typeof opened.open> = { zero: () => 0, one: () => 1, neutral: (k) => (k === 'and' || k === 'nand' ? 1 : 0), follow: (_, o) => o ?? 0 };
  it.each(Object.entries(rules))('no task depends on the choice: %s', (_, rule) => {
    const spy = vi.spyOn(opened, 'open').mockImplementation(rule);
    for (const f of FAULTS) { expect(f.checks.some((c) => play(f.make(), c)), f.id).toBe(true); const b = build(f.make(), ...f.cure); for (const c of f.checks) expect(play(b, c), f.id).toBeNull(); }
    for (const m of MISSIONS) if (m.check) { expect(play(m.start(), m.check), m.id).not.toBeNull(); expect(play(finish(m.start(), m), m.check), m.id).toBeNull(); }
    for (const e of BRIEFS) { expect(e.checks.every((c) => play(e.make(), c)), e.id).toBe(true); for (const c of e.checks) expect(play(solved(e), c), e.id).toBeNull(); } spy.mockRestore();
  });
  it('gives a gate 0 or 1', () => { for (const k of ['not', 'and', 'or', 'nand', 'nor', 'xor'] as Gate[]) for (const o of [0, 1, null] as const) expect([0, 1]).toContain(opened.open(k, k === 'not' ? null : o)); });
  it('shows all bits of a splitter and a full adder', () => { const s = new Sim(join(put(['dial', 'N'], ['split', 'x'], ['full', 'f']), 'N.q>x.a', 'x.b2>f.a', 'x.b1>f.b')), at = (N: number) => { s.load({ ...s.board, parts: s.board.parts.map((p) => (p.id === 'N' ? { ...p, v: N } : p)) }); return [s.shows('x'), s.shows('f')]; }; expect([at(9), at(4), at(6)]).toEqual([[9, 0], [4, 1], [6, 2]]); });
  it('is asked for gates only', () => { expect(new Sim(put(['adder', 'u'])).shows('u')).toBe(0); expect(split('a.b')).toEqual(['a', 'b']); });
});
