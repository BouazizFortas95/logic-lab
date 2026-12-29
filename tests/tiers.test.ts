import { describe, expect, it } from 'vitest';
import type { Board, Gate, Kind } from '../src/engine/types';
import { GATE2, KINDS, line } from '../src/engine/parts';
import { apply, build, emptyBoard } from '../src/engine/board';
import { gate, Sim, tableOf } from '../src/engine/sim';
import { advance, advise, clue, finish, missing, openInput, solve, wrongGate } from '../src/engine/goals';
import { BRIEFS, computer, COUNTDOWN, FAULTS, MISSIONS, solved } from '../src/engine/content';
import { afterJump, guided, kindsFor, latchStory, LOOK, longSum, newKinds, nextIn, offers, passed, PASS, progress, QUESTIONS, TIER_PLAY, TIER_TOPICS, TIERS, toolsFor, topicAt, TOPICS, topicUpTo, type Play, type Seen, type Tier } from '../src/engine/tiers';
import { upgradeSave } from '../src/store/save';
import { adviceText, clueText, dicts } from '../src/i18n';

const all = TIERS.flatMap((t) => TIER_PLAY[t].map((p) => ({ ...p, t }))), keys = (l: Play[]) => l.map((p) => `${p.mode}:${p.ref}`), mission = (id: string) => MISSIONS.find((m) => m.id === id)!, fault = (id: string) => FAULTS.find((f) => f.id === id)!;
const put = (...l: [Kind, string][]): Board => build(emptyBoard(60, 30), ...l.map(([kind, id], i) => ({ t: 'add' as const, kind, id, x: 1 + (i % 7) * 8, y: Math.floor(i / 7) * 10 })));
const join = (b: Board, ...l: string[]) => build(b, ...l.map((x) => { const [a, c] = x.split('>'); return { t: 'wire' as const, a, b: c }; }));

describe('the ladder', () => {
  it('holds what the plan says', () => {
    const refs = (t: Tier, mode: Play['mode']) => TIER_PLAY[t].filter((p) => p.mode === mode).map((p) => p.ref);
    expect(TIERS.map((t) => refs(t, 'mission'))).toEqual([[], ['both', 'stairs'], ['half', 'full', 'four', 'latch'], ['which', 'count'], ['cpu', 'program'], []]);
    expect(refs(3, 'fault')).toEqual(expect.arrayContaining(['stairs', 'burnt'])); expect(refs(4, 'fault')).toContain('loop'); expect(refs(5, 'exam')).toEqual(['jury', 'digit', 'cells']); expect(refs(5, 'lab')).toHaveLength(1); expect(TIER_PLAY[0]).toEqual([]);
  });
  it('reaches every mission, repair and exam exactly once, and the missions in their old order', () => {
    expect(keys(all.filter((p) => p.mode !== 'lab')).sort()).toEqual([...MISSIONS.map((m) => `mission:${m.id}`), ...FAULTS.map((f) => `fault:${f.id}`), ...BRIEFS.map((b) => `exam:${b.id}`)].sort());
    expect(all.filter((p) => p.mode === 'mission').map((p) => p.ref)).toEqual(MISSIONS.map((m) => m.id));
  });
  it('only ever adds parts and tools, and offers everything at the top', () => {
    for (const t of TIERS.slice(1)) { const low = (t - 1) as Tier; for (const k of kindsFor(low)) expect(kindsFor(t), `${t} ${k}`).toContain(k); for (const k of toolsFor(low)) expect(toolsFor(t)).toContain(k); }
    expect(kindsFor(5)).toEqual(KINDS); expect(TIERS.flatMap(newKinds).sort()).toEqual([...KINDS].sort()); expect(toolsFor(1)).not.toContain('slow'); expect(toolsFor(2)).toContain('slow'); expect(toolsFor(5)).toHaveLength(4);
  });
  it('offers all the parts that a job of the tier needs', () => {
    for (const { t, mode, ref } of all) {
      const rules = { tier: t, strict: guided(t) }, has = (k: Kind) => expect(offers(rules, k), `tier ${t}, ${ref}: ${k}`).toBe(true);
      if (mode === 'mission') for (const [k] of Object.values(mission(ref).plan)) has(k); if (mode === 'fault') for (const a of fault(ref).cure) if (a.t === 'add' || a.t === 'swap') has(a.kind); if (mode === 'exam') for (const a of BRIEFS.find((b) => b.id === ref)!.done) if (a.t === 'add') has(a.kind);
    }
  });
  it('can be solved from its own boards, tier by tier', () => {
    for (const { mode, ref } of all) {
      if (mode === 'mission') { const m = mission(ref), end = finish(m.start(), m); if (m.check) expect(missing(end, m.check), ref).toBeNull(); }
      if (mode === 'fault') { const f = fault(ref); expect(f.checks.some((c) => missing(f.make(), c)), ref).toBe(true); for (const c of f.checks) expect(missing(build(f.make(), ...f.cure), c), ref).toBeNull(); }
      if (mode === 'exam') { const b = BRIEFS.find((x) => x.id === ref)!; for (const c of b.checks) expect(missing(solved(b), c), ref).toBeNull(); }
    }
  });
  it('hides nothing in the original modes, in tier 5 and once everything was asked for', () => { for (const k of KINDS) { expect(offers({ tier: null, strict: false }, k)).toBe(true); expect(offers({ tier: 1, strict: false }, k)).toBe(true); expect(offers({ tier: 5, strict: guided(5) }, k)).toBe(true); } expect(guided(null)).toBe(false); expect(offers({ tier: 1, strict: true }, 'nor')).toBe(false); });
  it('leads from one job to the next inside a tier', () => { for (const t of TIERS) { const l = TIER_PLAY[t].filter((p) => p.mode !== 'lab'); l.forEach((p, i) => expect(nextIn(t, p)).toEqual(l[i + 1])); } });
  it('counts what was done in the original lists', () => {
    const best: Record<string, number> = {}; for (const m of MISSIONS) best[`mission:${m.id}`] = 1; expect(passed(1, best, [])).toBe(true); expect(passed(2, best, [])).toBe(true); expect(passed(3, best, [])).toBe(false); expect(progress(3, best, [])).toEqual({ n: 2, of: 6 });
    expect(passed(5, { 'exam:jury': PASS - 1 }, [])).toBe(false); expect(passed(5, { 'exam:jury': PASS }, [])).toBe(true); expect(passed(0, best, ['five'])).toBe(false); expect(passed(0, {}, LOOK.map((l) => l.id))).toBe(true);
  });
  it('accepts the tasks of tier 0 only when the tool shows the right thing', () => {
    const states: Seen[] = [...Array.from({ length: 16 }, (_, v) => ({ tool: 'bits' as const, v })), ...(['and', 'or', 'not', 'xor', 'nand', 'nor'] as Gate[]).flatMap((k) => [0, 1, 2, 3].map((n) => ({ tool: 'gates' as const, k, a: n >> 1, b: n & 1 })))], hits = (id: string) => states.filter(LOOK.find((l) => l.id === id)!.ok);
    expect(hits('five')).toEqual([{ tool: 'bits', v: 5 }]); expect(hits('most')).toEqual([{ tool: 'bits', v: 15 }]); expect(hits('and')).toEqual([{ tool: 'gates', k: 'and', a: 1, b: 1 }]); expect(hits('or')).toHaveLength(2); expect(hits('not').every((s) => s.tool === 'gates' && s.a === 0)).toBe(true);
  });
});

describe('what the explanations say is true', () => {
  it('for all six gates', () => {
    const say: Record<Gate, (a: number, b: number) => number> = { and: (a, b) => +(a === 1 && b === 1), or: (a, b) => +(a + b >= 1), not: (a) => +(a === 0), nand: (a, b) => +!(a === 1 && b === 1), nor: (a, b) => +(a + b === 0), xor: (a, b) => +(a !== b) };
    for (const k of Object.keys(say) as Gate[]) { for (const a of [0, 1]) for (const b of [0, 1]) expect(gate(k, a, b), `${k} ${a} ${b}`).toBe(say[k](a, b)); const one = k === 'not', c = join(put(['switch', 'A'], ['switch', 'B'], [k, 'g'], ['lamp', 'L']), 'A.q>g.a', ...(one ? [] : ['B.q>g.b']), 'g.q>L.a'), t = tableOf(c); if (typeof t === 'string') throw new Error(t); for (const r of t.rows) expect(r.out[0], k).toBe(say[k](r.in[0], r.in[1] ?? 0)); }
  });
  it('for the carry in 1 + 1, in 7 + 5 and beyond 15', () => {
    expect(longSum(1, 1)).toEqual({ carry: [0, 0, 0, 1, 0], a: [0, 0, 0, 0, 1], b: [0, 0, 0, 0, 1], sum: [0, 0, 0, 1, 0] }); expect(longSum(7, 5)).toEqual({ carry: [0, 1, 1, 1, 0], a: [0, 0, 1, 1, 1], b: [0, 0, 1, 0, 1], sum: [0, 1, 1, 0, 0] });
    for (let P = 0; P < 16; P++) for (let Q = 0; Q < 16; Q++) { const s = longSum(P, Q), n = (l: number[]) => l.reduce((x, v) => x * 2 + v, 0); expect(n(s.sum), `${P} + ${Q}`).toBe(P + Q); s.sum.forEach((v, i) => expect(v).toBe((s.a[i] + s.b[i] + s.carry[i]) % 2)); }
  });
  it('for the latch', () => expect(latchStory()).toEqual([{ S: 1, R: 0, L: 1 }, { S: 0, R: 0, L: 1 }, { S: 0, R: 1, L: 0 }, { S: 0, R: 0, L: 0 }]));
  it('for the jump with a condition', () => {
    expect(afterJump(0)).toBe(5); for (let a = 1; a < 16; a++) expect(afterJump(a), String(a)).toBe(2);
    const reach = (code: number[]) => { const s = new Sim(computer(code)), l: number[] = []; for (let i = 0; i < 80; i++) { s.tick(1); const v = s.shows('D'); if (l.at(-1) !== v) l.push(v); } return l; }; expect(reach(COUNTDOWN).at(-1)).toBe(0); expect(new Set(reach([line('set', 5), line('show'), line('jumpz', 5), line('sub', 1), line('jump', 0), line('stop')]))).toEqual(new Set([0, 5]));
  });
  it('for the right answers to the questions', () => {
    expect(Object.keys(QUESTIONS).sort()).toEqual(MISSIONS.map((m) => m.id).sort()); for (const q of Object.values(QUESTIONS)) { expect(q.options).toContain(q.right); expect(new Set(q.options).size).toBe(3); }
    const at = (id: string, set: Record<string, number>) => new Sim(build(finish(mission(id).start(), mission(id)), ...Object.entries(set).map(([k, v]) => ({ t: 'set' as const, id: k, v }))));
    expect([at('both', { A: 1, B: 0 }).shows('L'), at('both', { A: 0, B: 1 }).shows('L')]).toEqual([0, 0]); const s = at('stairs', { A: 1, B: 1 }); expect([s.shows('o'), s.shows('n'), s.shows('L')]).toEqual([1, 0, 0]);
    const h = at('half', { A: 1, B: 1 }); expect(h.shows('1') + 2 * h.shows('2')).toBe(2); const f = at('full', { A: 1, B: 1, C: 1 }); expect(f.shows('1') + 2 * f.shows('2')).toBe(3); const four = at('four', { P: 15, Q: 1 }); expect([four.shows('D'), four.shows('16')]).toEqual([0, 1]);
    for (const B of [0, 1]) expect(at('which', { S: 1, A: 0, B }).shows('L')).toBe(at('which', { S: 1, A: 1, B }).shows('L'));
    const c = at('count', { N: 5 }), before = c.shows('D'); c.clock(1); const after = c.shows('D'); expect(after).toBe((before + 5) % 16); c.clock(0); expect(c.shows('D')).toBe(after);
  });
});

describe('explaining instead of refusing', () => {
  it('names a gate that does not fit, with a case in which it is wrong', () => {
    for (const m of MISSIONS) for (const [id, [want]] of Object.entries(m.plan)) if (GATE2.includes(want as never)) for (const other of GATE2.filter((k) => k !== want)) {
      const b = build(finish(m.start(), m), { t: 'swap', id: solvedId(m.id, id, want), kind: other }), r = wrongGate(b, m, m.steps.length - 1); if (!missing(b, m.check!)) { expect(r).toBeNull(); continue; }
      expect(r, `${m.id}: ${other} for ${want}`).toMatchObject({ a: 'gate', want }); if (r?.a === 'gate') { expect(gate(other as Gate, ...r.in)).toBe(r.gives); expect(gate(want as Gate, ...r.in)).toBe(r.needs); expect(r.gives).not.toBe(r.needs); }
    }
  });
  it('says nothing about a mission that is on the right way', () => { for (const m of MISSIONS) { let b = m.start(); m.steps.forEach((g, i) => { if (g.g !== 'build') return; for (const a of solve(b, m, i)) { b = build(b, a); expect(wrongGate(b, m, i), `${m.id} ${i}`).toBeNull(); } }); expect(advise(finish(m.start(), m), m, m.steps.length - 1), m.id).toBeNull(); } });
  it('names an input without a cable as soon as the answer of the gate is used', () => { const b = join(put(['switch', 'A'], ['and', 'g'], ['lamp', 'L']), 'A.q>g.a'); expect(openInput(b)).toBeNull(); expect(openInput(join(b, 'g.q>L.a'))).toMatchObject({ a: 'open', id: 'g', pin: 'b' }); expect(openInput(join(put(['switch', 'A'], ['and', 'g'], ['lamp', 'L']), 'A.q>g.a', 'A.q>g.b', 'g.q>L.a'))).toBeNull(); });
  it('refuses a cable between two outputs or two inputs with a reason', () => { const b = put(['switch', 'A'], ['switch', 'B'], ['and', 'g']); for (const [x, y, code] of [['A.q', 'B.q', 'outOut'], ['g.a', 'g.b', 'inIn']]) { const r = apply(b, { t: 'wire', a: x, b: y }); expect(r.ok).toBe(false); expect(r.code).toBe(code); } });
  it('gives a hint for every step, and following the hints finishes every mission', () => {
    for (const m of MISSIONS) { let b = m.start(), i = advance(b, m, 0, false); for (let n = 0; n < 60 && i < m.steps.length; n++) {
      const c = clue(b, m.start(), m, i), g = m.steps[i];
      if (c) for (const l of ['en', 'ar'] as const) expect(clueText(l, b, c), `${m.id} ${i}`).not.toMatch(/undefined|[{}]/);
      if (g.g === 'build') { expect(c, `${m.id} ${i}`).not.toBeNull(); b = build(b, solve(b, m, i)[0]); i = advance(b, m, i, false); }
      else if (g.g === 'code') { expect(c?.c).toBe('line'); if (c?.c === 'line') { const p = b.parts.find((x) => x.kind === 'prog')!; b = build(b, { t: 'code', id: p.id, code: p.code!.map((v, k) => (k === c.at ? c.code : v)) }); } i = advance(b, m, i, false); }
      else { for (const d of g.do) if (d.d === 'set') b = build(b, { t: 'set', id: d.id, v: d.v }); i = advance(b, m, i, true); }
    } expect(i, m.id).toBe(m.steps.length); }
  });
  it('is put into words in both languages', () => { const m = mission('stairs'), wrong = build(finish(m.start(), m), { t: 'swap', id: solvedId('stairs', 'g', 'and'), kind: 'or' }), a = advise(wrong, m, 3)!, b = join(put(['switch', 'A'], ['nor', 'g'], ['lamp', 'L']), 'A.q>g.a', 'g.q>L.a'); for (const l of ['en', 'ar'] as const) { expect(adviceText(l, wrong, a)).not.toMatch(/undefined|[{}]/); expect(adviceText(l, wrong, a)).toContain('AND'); expect(adviceText(l, b, openInput(b)!)).not.toMatch(/undefined|[{}]/); } });
});
/** Id that a planned gate got on the finished board. */
function solvedId(ref: string, id: string, kind: Kind) { const m = mission(ref), [, x, y] = m.plan[id]; return finish(m.start(), m).parts.find((p) => p.kind === kind && p.x === x && p.y === y)!.id; }

describe('subjects and saved games', () => {
  it('has a text for every subject, tier, question and option, in both languages', () => {
    for (const l of ['en', 'ar'] as const) { const T = dicts[l]; expect(T.topics).toHaveLength(TOPICS.length); expect(T.tiers).toHaveLength(TIERS.length); expect(Object.keys(T.look).sort()).toEqual(LOOK.map((x) => x.id).sort()); for (const [id, q] of Object.entries(QUESTIONS)) expect(Object.keys(T.question[id].options).sort(), id).toEqual([...q.options].sort()); }
    const name = (t: string) => dicts.en.topics[TOPICS.indexOf(t as never)][0]; expect([name('carry'), name('latch'), name('jump'), name('sub'), name('pick')]).toEqual(['Carry', 'Latch', 'Jump with a condition', 'Subtracting', 'Selector']);
  });
  it('opens every subject at a step that exists, and lets it be read again later', () => { for (const m of MISSIONS) m.steps.forEach((_, i) => { const t = topicAt({ mode: 'mission', ref: m.id }, i); if (t) expect(topicUpTo({ mode: 'mission', ref: m.id }, i)).toBe(t); }); const opened = all.flatMap((p) => Array.from({ length: 8 }, (_, i) => topicAt(p, i)).filter(Boolean).map((t) => [p.t, t] as const)); expect(opened.length).toBeGreaterThan(8); for (const [t, topic] of opened) expect(TIER_TOPICS[t], `${t} ${topic}`).toContain(topic); });
  it('keeps everything from a save of version 1.0', () => { const lab = finish(mission('half').start(), mission('half')), old = { lang: 'ar', sound: false, best: { 'mission:both': 3, 'fault:stairs': 2, 'exam:jury': 88 }, lab }; expect(upgradeSave(JSON.parse(JSON.stringify(old)))).toEqual({ ...JSON.parse(JSON.stringify(old)), tier: 0, look: [], topics: [] }); });
  it('starts afresh from a save that is missing or damaged, without losing the good parts', () => {
    const fresh = { sound: true, best: {}, lab: null, tier: 0, look: [], topics: [] }; for (const bad of [null, undefined, 7, 'x', [], {}, { best: 'x', lab: { parts: 3 }, tier: 9, look: 'five', topics: 1, lang: 'fr', sound: 'on' }]) expect(upgradeSave(bad)).toEqual(fresh);
    expect(upgradeSave({ best: { a: 2, b: 'x', c: null }, tier: 4, look: ['five', 'zzz'], topics: ['carry', 'zzz'], lab: { w: 5, h: 5, wires: [], parts: [{ kind: 'rocket' }] } })).toEqual({ ...fresh, best: { a: 2 }, tier: 4, look: ['five'], topics: ['carry'] }); const s = upgradeSave({ best: { x: 1 }, tier: 3, look: ['and'], topics: ['add'] }); expect(upgradeSave(JSON.parse(JSON.stringify(s)))).toEqual(s);
  });
});
