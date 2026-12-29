import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import en from '../src/i18n/en';
import ar from '../src/i18n/ar';
import { dicts, lineText, missText, partName, pinName, refName, say } from '../src/i18n';
import { BRIEFS, computer, FAULTS, MISSIONS } from '../src/engine/content';
import { KINDS, line, OPS, SPEC } from '../src/engine/parts';
import { play } from '../src/engine/goals';

const flat = (o: object, at = ''): [string, string][] => Object.entries(o).flatMap(([k, v]) => (typeof v === 'string' ? [[`${at}${k}`, v] as [string, string]] : flat(v, `${at}${k}.`)));
const E = new Map(flat(en)), A = new Map(flat(ar)), nums = (s: string) => (s.match(/\d+/g) ?? []).sort();
const bare = (s: string) => s.replace(/[\u2066-\u2069]/g, '').replace(/\u00a0/g, ' ');
describe('translations', () => {
  it('have the same keys and the same placeholders', () => {
    expect([...A.keys()].sort()).toEqual([...E.keys()].sort());
    for (const [k, v] of E) expect((A.get(k)!.match(/\{\w+\}/g) ?? []).sort(), k).toEqual((v.match(/\{\w+\}/g) ?? []).sort());
  });
  it('cover every mission step, repair, exam, part, socket and operation', () => {
    for (const l of ['en', 'ar'] as const) {
      const D = dicts[l];
      expect(Object.keys(D.mission).sort()).toEqual(MISSIONS.map((m) => m.id).sort()); expect(Object.keys(D.fault).sort()).toEqual(FAULTS.map((f) => f.id).sort()); expect(Object.keys(D.exam).sort()).toEqual(BRIEFS.map((b) => b.id).sort());
      for (const m of MISSIONS) { expect(D.mission[m.id].say.length, m.id).toBe(m.steps.length); expect(D.mission[m.id].why.length, m.id).toBe(m.steps.length); }
      expect(Object.keys(D.check).sort()).toEqual([...new Set([...FAULTS, ...BRIEFS].flatMap((x) => x.checks.map((c) => c.id)))].sort());
      for (const k of KINDS) { expect(D.kind[k] && D.role[k], k).toBeTruthy(); for (const p of [...SPEC[k].in, ...SPEC[k].out]) expect(pinName(l, k, p.n), `${k}.${p.n}`).not.toBe(p.n); }
      for (const o of OPS) expect(lineText(l, line(o, 3)), o).not.toMatch(/undefined|[{}]/);
    }
  });
  it('mention the same numbers in both languages', () => { for (const [k, v] of E) if (/^(mission|fault|exam|check|topics|role|tiers|look|question|clue|advice)/.test(k)) expect(nums(A.get(k)!), k).toEqual(nums(v)); });
  it('ask for the numbers and the parts that the steps need', () => {
    for (const m of MISSIONS) m.steps.forEach((g, i) => { const t = en.mission[m.id].say[i], told = en.mission[m.id].say.slice(0, i + 1).join(' '); if (g.g === 'build') for (const id of g.parts) { const k = m.plan[id][0]; expect(t.toLowerCase(), `${m.id} ${i}`).toContain(k === 'full' ? 'full adder' : k === 'reg' ? 'register' : k); } if (g.g === 'see') for (const d of g.do) if (d.d === 'set' && !/both/.test(t)) expect(nums(told), `${m.id} ${i}`).toContain(String(d.v)); });
  });
  it('explain every message the engine can produce', () => {
    const src = readFileSync('src/engine/board.ts', 'utf8'), codes = (f: string) => [...new Set([...src.matchAll(new RegExp(`\\b${f}\\('(\\w+)'`, 'g'))].map((m) => m[1]))];
    expect(codes('fail').length).toBe(10); expect(codes('ok').length).toBe(9); for (const c of codes('fail')) expect(en.err[c], c).toBeTruthy(); for (const c of codes('ok')) expect(en.okay[c], c).toBeTruthy();
  });
  it('put parts and failed checks into words', () => {
    const b = MISSIONS[3].start(); expect(partName('en', b, 'A')).toBe('Switch A'); expect(partName('en', b, 'x1')).toBe('XOR gate'); expect(refName('en', computer([]), 'A.load')).toBe('Register A: Load'); expect(partName('en', computer([]), 'O')).toBe('Register');
    const text = (id: string, n = 0) => { const f = FAULTS.find((x) => x.id === id)!, make = f.make(); return [en, ar].map((_, i) => bare(missText(i ? 'ar' : 'en', make, play(make, f.checks[n])!))); };
    expect(text('stairs')[0]).toBe('With A = 1, B = 1, lamp L shows 1 instead of 0.'); expect(text('decade')[0]).toBe('The display showed 1, 2, 3, 4, 5, 6, 7, 8, 9, 10. After 9 should come 0.'); expect(text('loop')[0]).toBe('The display showed 5. After 5 should come 4.'); expect(text('minus')[0]).toBe('The display showed 13. The first number should be 5.');
    for (const f of FAULTS) { const make = f.make(); for (const c of f.checks) { const m = play(make, c); if (m) for (const l of ['en', 'ar'] as const) expect(missText(l, make, m), `${f.id} ${c.id}`).not.toMatch(/undefined|[{}]/); } }
  });
  it('describe the faults as they really are', () => {
    const shows = (id: string, set: Record<string, number>, at: string) => play(FAULTS.find((f) => f.id === id)!.make(), { id: 'x', rows: [{ set, see: { [at]: 99 } }] })!.got;
    expect(shows('mirror', { N: 1 }, 'D')).toBe(8); expect(shows('mirror', { N: 6 }, 'D')).toBe(6); expect(shows('carry', { P: 1, Q: 1 }, 'D')).toBe(2); expect(shows('carry', { P: 2, Q: 2 }, 'D')).toBe(8); expect(shows('burnt', { A: 1, B: 0, C: 1 }, 'L')).toBe(0); expect(shows('burnt', { A: 1, B: 1, C: 0 }, 'L')).toBe(1); expect(shows('press', { A: 1, B: 0 }, 'L')).toBe(1); expect(shows('fridge', { T: 1 }, 'L')).toBe(1);
  });
  it('put at most one vowel mark on an Arabic letter', () => { for (const [k, v] of A) expect(v, k).not.toMatch(/[\u064b-\u0652]{2}/); });
  it('keep sums from left to right inside Arabic text', () => {
    expect(say('ar', '{v}', { v: 4 })).toBe('\u20664\u2069'); expect(dicts.ar.mission.four.why[3]).toContain('\u20667\u00a0+\u00a05\u00a0=\u00a012\u2069');
    for (const [k, v] of flat(dicts.ar)) expect(v.replace(/\u2066[^\u2069]*\u2069/g, ''), k).not.toMatch(/[\dA-Z] [+−=]|[+−=] ?[\dA-Z]/);
  });
});
