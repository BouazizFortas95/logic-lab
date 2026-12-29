import en, { type Dict } from './en';
import ar from './ar';
import type { Board, Kind, Params } from '../engine/types';
import type { Advice, Clue, Miss } from '../engine/goals';
import { hasNumber, opOf, partOf, split } from '../engine/parts';

export type Lang = 'en' | 'ar';
/** Changes every text of a dictionary. */
const each = <T,>(x: T, f: (s: string) => string): T => (typeof x === 'string' ? f(x) : Array.isArray(x) ? x.map((v) => each(v, f)) : x && typeof x === 'object' ? Object.fromEntries(Object.entries(x).map(([k, v]) => [k, each(v, f)])) : x) as T;
/** Sums such as "7 + 5 = 12" stay on one line. In Arabic text they also keep their order from left to right. */
const SUM = /(?:−?\d+|\b[A-Z]\b)(?: [+−=] (?:−?\d+|\b[A-Z]\b))+|−\d+/g;
const tie = (s: string) => s.replace(SUM, (m) => (m.length < 16 ? m.replace(/ /g, '\u00a0') : m));
const hold = (s: string) => s.replace(SUM, (m) => `\u2066${m.length < 16 ? m.replace(/ /g, '\u00a0') : m}\u2069`);
export const dicts: Record<Lang, Dict> = { en: each(en, tie), ar: each(ar, hold) };
export const fill = (s: string, p: Params = {}) => s.replace(/\{(\w+)\}/g, (m, k) => (k in p ? String(p[k]) : m));
/**
 * Unicode isolates keep numbers and Latin names in one piece inside Arabic sentences. The direction is stated, not
 * guessed (U+2068), because the guess skips nested isolates.
 */
const iso = (lang: Lang, v: string | number) => (lang === 'ar' ? `${/[\u0600-\u06ff]/.test(String(v)) ? '\u2067' : '\u2066'}${v}\u2069` : String(v));
export const say = (lang: Lang, s: string, p: Params = {}) => fill(s, Object.fromEntries(Object.entries(p).map(([k, v]) => [k, iso(lang, v)])));

/** "Lamp L", or "AND gate 2" if there are several without a name of their own. */
export function partName(lang: Lang, b: Board, id: string): string {
  const p = partOf(b, id); if (!p) return id; const name = dicts[lang].kind[p.kind]; if (p.name) return `${name} ${iso(lang, p.name)}`;
  const same = b.parts.filter((x) => x.kind === p.kind && !x.name); return same.length > 1 ? `${name} ${iso(lang, same.indexOf(p) + 1)}` : name;
}
export const pinName = (lang: Lang, kind: Kind, pin: string) => { const T = dicts[lang].pin; return T[`${kind}.${pin}`] ?? T[pin] ?? pin; };
/** "Register A: Load" */
export const refName = (lang: Lang, b: Board, ref: string) => { const [id, pin] = split(ref), p = partOf(b, id); return p ? `${partName(lang, b, id)}: ${pinName(lang, p.kind, pin)}` : ref; };
const lower = (lang: Lang, s: string) => (lang === 'en' && !/^(AND|OR|NOT|NAND|NOR|XOR)/.test(s) ? s.charAt(0).toLowerCase() + s.slice(1) : s);
/** One line of a program in words. */
export function lineText(lang: Lang, c: number): string { const op = opOf(c), T = dicts[lang]; return !op ? '' : hasNumber(op) ? `${T.op[op]} ${iso(lang, c & 15)}` : T.op[op]; }
/** "With A = 1, B = 1, lamp L shows 1 instead of 0." */
export function missText(lang: Lang, b: Board, m: Miss): string {
  const T = dicts[lang].miss, comma = lang === 'ar' ? '، ' : ', ', set = Object.entries(m.set).map(([k, v]) => iso(lang, `${k}\u00a0=\u00a0${v}`)).join(comma);
  if (m.swing) return fill(T.swing, { set });
  if (!m.list) return fill(T.set, { set, at: lower(lang, partName(lang, b, m.at)), got: iso(lang, m.got), want: iso(lang, m.want) });
  const i = m.nth ?? 0, list = m.list.map((v) => iso(lang, v)).join(comma), p = { list, want: iso(lang, m.want), got: iso(lang, m.got) };
  return !m.list.length ? T.nothing : m.extra ? fill(T.rest, p) : i ? fill(T.next, { ...p, prev: iso(lang, m.list[i - 1]) }) : fill(T.first, p);
}
/** The next move in words. */
export function clueText(lang: Lang, b: Board, c: Clue): string {
  const T = dicts[lang], put = (p: Params) => say(lang, T.clue[c.c], p);
  switch (c.c) {
    case 'add': return put({ kind: T.kind[c.kind] });
    case 'wire': return put({ from: refName(lang, b, c.from), to: refName(lang, b, c.to) });
    case 'cut': return put({ to: refName(lang, b, c.to) });
    case 'set': return put({ part: partName(lang, b, c.id), v: c.v });
    case 'push': return put({ part: partName(lang, b, c.id) });
    case 'line': return put({ n: c.at, line: lineText(lang, c.code) });
    case 'run': return T.clue.run;
  }
}
/** Why the circuit cannot work like this, and what helps. */
export function adviceText(lang: Lang, b: Board, a: Advice): string {
  const T = dicts[lang], part = partName(lang, b, a.id), kind = partOf(b, a.id)!.kind;
  return a.a === 'gate' ? say(lang, T.advice.gate, { part, a: a.in[0], b: a.in[1], gives: a.gives, needs: a.needs, want: T.kind[a.want] }) : say(lang, T.advice.open, { part, pin: pinName(lang, kind, a.pin), v: a.v });
}
