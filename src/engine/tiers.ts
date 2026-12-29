import type { Board, Gate, Kind } from './types';
import { KINDS, line } from './parts';
import { build } from './board';
import { gate, Sim } from './sim';
import { finish } from './goals';
import { BRIEFS, computer, FAULTS, MISSIONS } from './content';

/**
 * The learning ladder. It holds no circuits of its own: every tier is a choice from the missions, repairs and exams in
 * content.ts, and what a tier shows is worked out from the boards of that choice. Every job starts from its own board, so
 * any tier can be opened first.
 */
export type Tier = 0 | 1 | 2 | 3 | 4 | 5;
export const TIERS: Tier[] = [0, 1, 2, 3, 4, 5];
export interface Play { mode: 'mission' | 'fault' | 'exam' | 'lab'; ref: string }
const jobs = (mode: Play['mode'], ...refs: string[]): Play[] => refs.map((ref) => ({ mode, ref }));
const SIMPLE = ['press', 'stairs', 'fridge', 'burnt'], DEEP = ['minus', 'loop'];
/** What can be started in each tier. Tier 0 has its own small tasks, see LOOK. */
export const TIER_PLAY: Record<Tier, Play[]> = {
  0: [],
  1: jobs('mission', 'both', 'stairs'),
  2: jobs('mission', 'half', 'full', 'four', 'latch'),
  3: [...jobs('mission', 'which', 'count'), ...jobs('fault', ...SIMPLE)],
  4: [...jobs('mission', 'cpu', 'program'), ...jobs('fault', ...DEEP)],
  5: [...jobs('lab', ''), ...jobs('fault', ...FAULTS.map((f) => f.id).filter((id) => ![...SIMPLE, ...DEEP].includes(id))), ...jobs('exam', ...BRIEFS.map((b) => b.id))],
};
/** Tiers below 5 only explain: no clock, no counted mistakes, and "Show me" comes after a hint. The original modes have no tier. */
export const guided = (t: Tier | null) => t !== null && t < 5;

/* ---------- what each tier shows ---------- */
/** All kinds of parts that a job needs: those on its board and those that its solution adds. */
function kindsOf({ mode, ref }: Play): Kind[] {
  const m = mode === 'mission' && MISSIONS.find((x) => x.id === ref), f = mode === 'fault' && FAULTS.find((x) => x.id === ref), e = mode === 'exam' && BRIEFS.find((x) => x.id === ref), todo = f ? f.cure : e ? e.done : [];
  return [...(m ? m.start() : f ? f.make() : e ? e.make() : { parts: [] }).parts.map((p) => p.kind), ...(m ? Object.values(m.plan).map((p) => p[0]) : []), ...todo.flatMap((a) => (a.t === 'add' || a.t === 'swap' ? [a.kind] : []))];
}
const FROM = new Map<Kind, Tier>(); for (const t of TIERS) for (const k of TIER_PLAY[t].flatMap(kindsOf)) if (!FROM.has(k)) FROM.set(k, t);
const kindFrom = (k: Kind): Tier => FROM.get(k) ?? 5;
export const kindsFor = (t: Tier) => KINDS.filter((k) => kindFrom(k) <= t);
/** Parts that appear in this tier for the first time. */
export const newKinds = (t: Tier) => KINDS.filter((k) => kindFrom(k) === t);
/** Tier in which a tool first appears. */
const TOOL_FROM = { undo: 1, slow: 2, nums: 2, power: 3 } as const;
export type Tool = keyof typeof TOOL_FROM;
export const toolsFor = (t: Tier) => (Object.keys(TOOL_FROM) as Tool[]).filter((k) => TOOL_FROM[k] <= t);
/** `strict` is off once the player has asked for everything. */
export interface Rules { tier: Tier | null; strict: boolean }
export const offers = (r: Rules, k: Kind) => !r.strict || r.tier === null || kindFrom(k) <= r.tier;
export const allows = (r: Rules, k: Tool) => !r.strict || r.tier === null || TOOL_FROM[k] <= r.tier;

/* ---------- explanations ---------- */
/** The subjects of the academy, in the order of its texts. */
export const TOPICS = ['bit', 'numbers', 'gate', 'table', 'nand', 'add', 'carry', 'sub', 'latch', 'clock', 'pick', 'cpu', 'program', 'jump'] as const;
export type Topic = (typeof TOPICS)[number];
export const TIER_TOPICS: Record<Tier, Topic[]> = { 0: ['bit', 'numbers', 'gate', 'table'], 1: ['gate', 'table', 'nand'], 2: ['carry', 'add', 'latch'], 3: ['pick', 'clock'], 4: ['cpu', 'program', 'jump', 'sub'], 5: [] };
/** Subjects that open by themselves, once, when a step begins in which they are needed. */
const OPENS: Record<string, [step: number, Topic][]> = {
  'mission:both': [[0, 'gate']], 'mission:stairs': [[0, 'table'], [1, 'nand']], 'mission:half': [[2, 'carry']], 'mission:four': [[0, 'add']], 'mission:latch': [[1, 'latch']], 'mission:which': [[0, 'pick']],
  'mission:count': [[0, 'clock']], 'mission:cpu': [[0, 'cpu']], 'mission:program': [[0, 'program'], [3, 'jump']], 'fault:minus': [[0, 'sub']],
};
export const topicAt = (p: Play, step: number): Topic | undefined => OPENS[`${p.mode}:${p.ref}`]?.find(([i]) => i === step)?.[1];
/** The last subject that has come up, to read it again. */
export const topicUpTo = (p: Play, step: number): Topic | undefined => OPENS[`${p.mode}:${p.ref}`]?.filter(([i]) => i <= step).at(-1)?.[1];

/** One question after each mission. Answers in the order they are shown. The tests check every right answer against the simulation. */
export const QUESTIONS: Record<string, { options: string[]; right: string }> = {
  both: { options: ['weak', 'both', 'cables'], right: 'both' }, stairs: { options: ['nand', 'or', 'used'], right: 'nand' }, half: { options: ['one', 'none', 'carry'], right: 'carry' }, full: { options: ['two', 'three', 'one'], right: 'three' }, four: { options: ['room', 'zero', 'broken'], right: 'room' },
  latch: { options: ['finger', 'slow', 'loop'], right: 'loop' }, which: { options: ['follows', 'nothing', 'always'], right: 'nothing' }, count: { options: ['tick', 'always', 'dial'], right: 'tick' }, cpu: { options: ['reg', 'dec', 'clock'], right: 'dec' }, program: { options: ['jumps', 'stops', 'goes'], right: 'goes' },
};

/* ---------- tier 0: a first look ---------- */
/** What the two tools of the academy show at the moment. */
export type Seen = { tool: 'bits'; v: number } | { tool: 'gates'; k: Gate; a: number; b: number };
const lit = (s: Seen, k: Gate) => s.tool === 'gates' && s.k === k && gate(k, s.a, s.b) === 1;
/** Small tasks without a clock and without mistakes. They are done as soon as the tool shows the right thing. */
export const LOOK: { id: string; tool: Seen['tool']; ok: (s: Seen) => boolean }[] = [
  { id: 'five', tool: 'bits', ok: (s) => s.tool === 'bits' && s.v === 5 }, { id: 'most', tool: 'bits', ok: (s) => s.tool === 'bits' && s.v === 15 },
  { id: 'and', tool: 'gates', ok: (s) => lit(s, 'and') }, { id: 'or', tool: 'gates', ok: (s) => lit(s, 'or') && s.tool === 'gates' && s.a !== s.b }, { id: 'not', tool: 'gates', ok: (s) => lit(s, 'not') },
];
export const LOOK_GATES: Gate[] = ['and', 'or', 'not'];

/* ---------- progress ---------- */
export const PASS = 60;
type Best = Record<string, number>;
/** How much of a tier is done. It is read from the results of the jobs themselves, so work from the original lists counts too. */
export function progress(t: Tier, best: Best, look: string[]): { n: number; of: number } {
  if (t === 0) return { n: LOOK.filter((l) => look.includes(l.id)).length, of: LOOK.length };
  if (t === 5) return { n: BRIEFS.some((b) => (best[`exam:${b.id}`] ?? 0) >= PASS) ? 1 : 0, of: 1 };
  return { n: TIER_PLAY[t].filter((p) => best[`${p.mode}:${p.ref}`] !== undefined).length, of: TIER_PLAY[t].length };
}
export const passed = (t: Tier, best: Best, look: string[]) => { const { n, of } = progress(t, best, look); return n === of; };
/** The job after this one in the same tier. */
export const nextIn = (t: Tier, p: Play): Play | undefined => { const l = TIER_PLAY[t].filter((x) => x.mode !== 'lab'); return l[l.findIndex((x) => x.mode === p.mode && x.ref === p.ref) + 1]; };

/* ---------- small pictures for the explanations, all taken from the simulation ---------- */
const dial = (b: Board, v: Record<string, number>) => build(b, ...Object.entries(v).map(([id, n]) => ({ t: 'set' as const, id, v: n })));
const mission = (id: string) => { const m = MISSIONS.find((x) => x.id === id)!; return finish(m.start(), m); };
/** A sum in columns for 16, 8, 4, 2 and 1. `carry` is what each place receives from the one before it. */
export function longSum(P: number, Q: number) {
  const s = new Sim(dial(mission('four'), { P, Q })), bits = (n: number) => [4, 3, 2, 1, 0].map((i) => (n >> i) & 1), co = (i: number) => s.val.get(`f${i}.co`) ?? 0;
  return { carry: [co(3), co(2), co(1), co(0), 0], a: bits(P), b: bits(Q), sum: bits(s.shows('D') + 16 * s.shows('16')) };
}
/** The latch while S and then R is pressed and let go. */
export function latchStory(): { S: number; R: number; L: number }[] {
  const s = new Sim(mission('latch')), at = () => ({ S: s.shows('S'), R: s.shows('R'), L: s.shows('L') }); s.press('R', true); s.press('R', false);
  return ([['S', true], ['S', false], ['R', true], ['R', false]] as const).map(([id, v]) => { s.press(id, v); return at(); });
}
/** The line that follows line 1, "If A is 0, jump to line 5", for some value of A. */
export const JUMP = line('jumpz', 5);
export function afterJump(a: number): number { const s = new Sim(computer([line('set', a), JUMP])); s.tick(2); return s.shows('PC'); }
