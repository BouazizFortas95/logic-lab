import { create } from 'zustand';
import type { Action, Board, Deed, Kind, Params } from '../engine/types';
import { hasClock, isInput, KINDS, partOf, pinOf, split, wireTo } from '../engine/parts';
import { apply, freeSpot } from '../engine/board';
import { Sim } from '../engine/sim';
import { advance, clue, holds, LINGER, match, missing, offLine, sofar, solve, strays, type Goal, type Miss } from '../engine/goals';
import { BRIEFS, EXAMPLES, FAULTS, MISSIONS, type Mission } from '../engine/content';
import { examScore, stars, type Score } from '../engine/score';
import { guided, LOOK, nextIn, offers, QUESTIONS, topicAt, type Play, type Rules, type Seen, type Tier, type Topic } from '../engine/tiers';
import { isTier, upgradeSave, type Saved as File } from './save';
import type { Lang } from '../i18n';
import { sfx } from '../audio/audio';

export type Mode = 'mission' | 'fault' | 'exam' | 'lab';
export type Screen = 'home' | 'list' | 'game' | 'academy' | 'tiers' | 'look';
export type Tab = 'parts' | 'table' | 'program';
export type Speed = 'stop' | 'play' | 'fast';
/** `failed` holds what each check of a repair found, or null where it passed. `clue`: the hint for the next move is shown. `tried`: answers to the question at the end. */
export interface Session extends Rules { clue: boolean; tried: string[]; mode: Mode; ref: string; board: Board; step: number; mistakes: number; hints: number; seconds: number; status: 'play' | 'done'; failed?: (Miss | null)[]; stars?: number; score?: Score }
export interface Note { id: number; ok: boolean; code: string; p: Params }
interface Saved extends File { lang: Lang }
const KEY = 'logic-lab';
const load = (): unknown => { try { return JSON.parse(localStorage.getItem(KEY) ?? '{}'); } catch { return {}; } };
const old = upgradeSave(load());
/** "?tier=3" at the end of the address opens the ladder at that tier, for a group that begins in the middle. */
const asked = new URLSearchParams(globalThis.location?.search ?? '').get('tier'), linked = asked ? Number(asked) : null;
const firstLang = (): Lang => (navigator.languages?.some((l) => l.startsWith('ar')) ? 'ar' : 'en');

interface Game extends Saved {
  screen: Screen; list: Mode; s: Session | null; past: Board[];
  /** Id of a part, or the input of a cable written as "part.pin". */ sel: string | null;
  /** The socket from which a cable is being pulled. */ pull: string | null; tab: Tab;
  speed: Speed; slow: boolean; nums: boolean; view: number; zoom: number; note: Note | null; hintsShown: number; ready: boolean; /** The explanation that is open. */ topic: Topic | null;
  set: (p: Partial<Game>) => void;
  go: (screen: Screen, list?: Mode) => void;
  start: (mode: Mode, ref?: string, tier?: Tier | null) => void;
  /** Answers the question after a mission. */ answer: (option: string) => void;
  /** Tier 0: what a tool of the academy shows now. */ look0: (x: Seen) => void;
  /** Shows the parts and tools that the tier hides. */ showAll: () => void;
  act: (...a: Action[]) => boolean;
  /** Changes that are no building work: a switch, a dial or a line of the program. */ edit: (a: Action) => void;
  undo: () => void;
  /** A click on a socket: begins a cable or ends it. */ pin: (ref: string) => void;
  add: (k: Kind) => void;
  /** Puts a finger on a button, or takes it away. */ press: (id: string, v: boolean) => void;
  push: (id: string) => void; tickOnce: () => void; power: () => void;
  frame: (dt: number) => void;
  showMe: () => void; hint: () => void; test: () => void; submit: () => void; tick: () => void; reset: () => void;
}

/** The running board and the wave that travels through it. They change with every picture, so they live outside the store. */
export const live = { sim: null as Sim | null, change: 0, /** Seconds since the last change */ since: 0, /** Seconds a part takes to answer */ step: 0.05 };
/** What an output shows at this moment. The value moves on only when the wave has reached it. `late` is for the far end of a cable. */
export function seen(ref: string, late = false): number { const { sim, since, step } = live; if (!sim) return 0; const now = sim.val.get(ref) ?? 0, r = sim.when.get(ref); return r !== undefined && since < (r - (late ? 0 : 1)) * step ? (sim.old.get(ref) ?? 0) : now; }
/** How far a change has come along a cable, from 0 to 1. */
export function front(ref: string): number { const { sim, since, step } = live, r = sim?.when.get(ref); return r === undefined ? 1 : Math.max(0, Math.min(1, since / step - (r - 1))); }
const quiet = () => { const { sim, since, step } = live; return !sim || since >= sim.rounds * step; };

export const missionOf = (s: Session | null): Mission | undefined => (s?.mode === 'mission' ? MISSIONS.find((m) => m.id === s.ref) : undefined);
export const goalOf = (s: Session | null): Goal | undefined => (s?.status === 'play' ? missionOf(s)?.steps[s.step] : undefined);
const listOf = (m: Mode) => (m === 'mission' ? MISSIONS : m === 'fault' ? FAULTS : BRIEFS).map((x) => x.id);
export const calm = (s: Session) => guided(s.tier);
/** The next job: in the same tier, or in the same list. */
export const nextOf = (s: Session): Play | undefined => { if (s.tier !== null) return nextIn(s.tier, s); const l = listOf(s.mode), ref = l[l.indexOf(s.ref) + 1]; return ref ? { mode: s.mode, ref } : undefined; };
/** Whether the question after a mission still waits for its answer. */
export const asks = (s: Session) => calm(s) && s.mode === 'mission' && !s.tried.includes(QUESTIONS[s.ref].right);
export const checksOf = (s: Session) => (s.mode === 'fault' ? FAULTS.find((f) => f.id === s.ref)!.checks : s.mode === 'exam' ? BRIEFS.find((b) => b.id === s.ref)!.checks : []);
/** What the present step still needs: kinds of parts from the box, and the two ends of the next cable. */
const needs = new WeakMap<Board, { step: number; kinds: Kind[]; ends: string[] }>();
export function wanted(s: Session | null): { kinds: Kind[]; ends: string[] } {
  const g = goalOf(s), none = { kinds: [], ends: [] }; if (!s || g?.g !== 'build') return none; const known = needs.get(s.board); if (known?.step === s.step) return known;
  const todo = solve(s.board, missionOf(s)!, s.step), wire = todo.find((a) => a.t === 'wire' && pinOf(s.board, a.a) && pinOf(s.board, a.b));
  const r = { step: s.step, kinds: todo.flatMap((a) => (a.t === 'add' ? [a.kind] : [])), ends: wire?.t === 'wire' ? [wire.a, wire.b] : [] }; needs.set(s.board, r); return r;
}
/** Kinds in the parts box. Missions have their own small box, the rest of the game offers everything but a second program. A tier leaves out what comes later. */
export const kitOf = (s: Session): Kind[] => (missionOf(s)?.kit ?? KINDS.filter((k) => k !== 'prog' || !s.board.parts.some((p) => p.kind === 'prog'))).filter((k) => offers(s, k));
export const clueOf = (s: Session) => { const m = missionOf(s); return m && s.clue && s.status === 'play' ? clue(s.board, m.start(), m, s.step) : null; };
export const ticking = (b: Board) => b.parts.some((p) => p.kind === 'clock');
export const hasProgram = (b: Board) => b.parts.find((p) => p.kind === 'prog');

const SOUND: Record<Action['t'], Parameters<typeof sfx>[0]> = { add: 'place', remove: 'unplug', fresh: 'place', move: 'place', wire: 'plug', cut: 'unplug', swap: 'place', set: 'switch', code: 'punch' };
let ids = 0, seenFor = 0, sincePulse = 0, sinceTick = 0, sinceTask = 0, sinceSwing = 0, lastEdit = 0, told = 0, letGo: { id: string; t: number } | null = null, queue: Deed[] = []; const pushed = new Set<string>();
/** Beats when the circuit has changed, at most ten times a second. Only what shows values listens to it, so that a tick does not redraw the whole page. */
export const usePulse = create<number>(() => 0);
let drawn: { sim: Sim | null; change: number } = { sim: null, change: 0 };

export const useGame = create<Game>((set, get) => {
  const save = () => { const { lang, sound, best, lab, tier, look, topics } = get(); try { localStorage.setItem(KEY, JSON.stringify({ lang, sound, best, lab, tier, look, topics })); } catch { /* private mode: play without saving */ } };
  const record = (key: string, n: number) => set((g) => ({ best: { ...g.best, [key]: Math.max(g.best[key] ?? 0, n) } }));
  const tell = (ok: boolean, code: string, p: Params = {}) => set({ note: { id: ++ids, ok, code, p } });
  /** In the guided tiers only "Show me" and hints cost a star. */
  const rate = (s: Session, par: number) => stars({ mistakes: s.mistakes, hints: s.hints, seconds: calm(s) ? 0 : s.seconds, par });
  /** An explanation opens by itself the first time it is needed. */
  const meet = () => { const { s, topics } = get(), t = s && calm(s) && s.status === 'play' ? topicAt(s as Play, s.step) : undefined; if (t && !topics.includes(t)) { set({ topic: t, topics: [...topics, t] }); save(); } };
  const wake = (b: Board) => { live.sim = new Sim(b); live.sim.when.clear(); live.sim.rounds = 0; live.change = live.sim.change; live.since = 9; seenFor = sinceTick = sinceTask = 0; told = 0; queue = []; letGo = null; pushed.clear(); };
  /** Opens the part of the panel that the current step needs. */
  const aim = () => { const g = goalOf(get().s); if (g) set({ tab: g.g === 'code' ? 'program' : 'parts', sel: null }); };
  /** Stores a changed session, checks progress and finishes the mission after its last step. */
  const commit = (next: Session, seenIt = false) => {
    let s = next; const before = get().s?.step, m = missionOf(s);
    if (live.sim && live.sim.board !== s.board) live.sim.load(s.board);
    if (m && s.status === 'play') {
      s = { ...s, step: advance(s.board, m, s.step, seenIt) };
      if (s.step >= m.steps.length) { s = { ...s, status: 'done', stars: rate(s, m.par) }; record(`mission:${s.ref}`, s.stars!); sfx('win'); }
    }
    if (s.mode === 'lab') set({ lab: s.board });
    set({ s }); save();
    if (s.status === 'play' && s.step !== before) { seenFor = 0; pushed.clear(); if (before === undefined || s.step > before) sfx('step'); aim(); meet(); }
  };
  /** After a change by hand, a circuit that cannot come to rest is worth a word. */
  const restless = () => { const n = live.sim; if (n?.swing && !told) { told = 1; tell(false, 'swing'); } else if (!n?.swing) told = 0; };
  return {
    ...old, lang: old.lang ?? firstLang(), ...(isTier(linked) ? { tier: linked } : {}), topic: null,
    screen: isTier(linked) ? 'tiers' : 'home', list: 'mission', s: null, past: [], sel: null, pull: null, tab: 'parts', speed: 'play', slow: false, nums: true, view: 0, zoom: 0, note: null, hintsShown: 0, ready: false,
    set: (p) => { set(p); save(); },
    go: (screen, list) => { live.sim = null; set({ screen, ...(list ? { list } : {}), s: null, sel: null, pull: null, note: null, slow: false, ready: false, topic: null }); },
    start: (mode, ref = '', tier = null) => {
      const board = mode === 'mission' ? MISSIONS.find((x) => x.id === ref)!.start() : mode === 'fault' ? FAULTS.find((x) => x.id === ref)!.make() : mode === 'exam' ? BRIEFS.find((x) => x.id === ref)!.make() : get().lab ?? EXAMPLES.computer();
      wake(board);
      set({ screen: 'game', ready: get().screen === 'game' && get().ready, s: { mode, ref, tier, strict: guided(tier), clue: false, tried: [], board, step: 0, mistakes: 0, hints: 0, seconds: 0, status: 'play' }, ...(tier !== null ? { tier } : {}), topic: null, past: [], sel: null, pull: null, tab: 'parts', speed: mode === 'fault' || mode === 'lab' ? 'play' : 'stop', slow: ref === 'four' || ref === 'carry', note: null, hintsShown: 0, view: get().view + 1 }); aim(); meet();
    },
    act: (...list) => {
      const { s } = get(); if (!s || s.status !== 'play' || !list.length) return false; let board = s.board, last = { code: '', p: {} as Params };
      for (const a of list) {
        const r = apply(board, a);
        if (!r.ok) { set({ s: calm(s) ? s : { ...s, mistakes: s.mistakes + 1 }, pull: null }); tell(false, r.code, r.p); sfx('error'); return false; }
        board = r.board; last = r;
      }
      const a = list[list.length - 1], { sel, past } = get(), still = (id: string | null) => id && (id.includes('.') ? wireTo(board, id) : partOf(board, id)) ? id : null;
      sfx(SOUND[a.t]); if (a.t !== 'wire' && a.t !== 'move') tell(true, last.code, last.p); else set({ note: null });
      set({ past: [...past.slice(-60), s.board], pull: null, sel: a.t === 'add' ? String(last.p.id) : still(sel) }); commit({ ...get().s!, board, clue: false, failed: undefined }); restless(); return true;
    },
    edit: (a) => {
      const { s } = get(); if (!s || s.status !== 'play') return; const r = apply(s.board, a); if (!r.ok) return; sfx(SOUND[a.t]); queue = [];
      if (a.t === 'code') { const now = performance.now(); if (now - lastEdit > 700) set((g) => ({ past: [...g.past.slice(-60), s.board] })); lastEdit = now; }
      commit({ ...s, board: r.board, clue: false, ...(a.t === 'code' ? { failed: undefined } : {}) }); if (a.t === 'code') get().power(); else restless();
    },
    undo: () => {
      const { s, past } = get(), was = past.at(-1); if (!s || !was || s.status !== 'play') return; lastEdit = 0;
      // Switches stay as they are: undo is about building.
      const board = { ...was, parts: was.parts.map((p) => { const now = isInput(p.kind) && partOf(s.board, p.id); return now ? { ...p, v: now.v } : p; }) }, code = hasProgram(board)?.code !== hasProgram(s.board)?.code;
      set({ past: past.slice(0, -1), sel: null, pull: null, note: null }); sfx('unplug'); commit({ ...s, board, failed: undefined }); if (code) get().power(); restless();
    },
    pin: (ref) => {
      const { s, pull, act } = get(); if (!s || s.status !== 'play') return;
      if (!pull) { sfx('plug'); set({ pull: ref, note: null }); return; }
      if (pull === ref) { set({ pull: null }); return; }
      act({ t: 'wire', a: pull, b: ref });
    },
    add: (kind) => {
      const { s, act } = get(), m = missionOf(s); if (!s) return; let at: [number, number] | null = null;
      if (m) { const { parts, net } = sofar(m.steps, m.steps.length), names = match(s.board, m.plan, parts, net), id = parts.find((x) => !names[x] && m.plan[x][0] === kind); if (id) at = [m.plan[id][1], m.plan[id][2]]; }
      at ??= freeSpot(s.board, kind); act({ t: 'add', kind, ...(at ? { x: at[0], y: at[1] } : {}) });
    },
    press: (id, v) => { const { s } = get(); if (!live.sim || s?.status !== 'play') return; if (v) { queue = []; sfx('press'); } else if (live.sim.shows(id)) pushed.add(id); live.sim.press(id, v); },
    push: (id) => { get().press(id, true); letGo = { id, t: 0.4 }; },
    tickOnce: () => { const n = live.sim; if (!n) return; queue = []; set({ speed: 'stop' }); if (n.level) n.clock(0); n.clock(1); sfx('tick'); sinceTick = 0; },
    /** Switches the board off and on again. */
    power: () => { const n = live.sim; if (!n) return; n.reset(); n.when.clear(); n.rounds = 0; sinceTick = 0; seenFor = 0; },
    /** One picture: lets the clock tick and looks whether the present step has been reached. */
    frame: (dt) => {
      const { sim } = live; if (!sim) return; const { s, speed, slow, screen } = get(), real = Math.min(0.06, dt); if (s?.status === 'done' && s.mode !== 'mission') return;
      live.step = slow ? 0.45 : speed === 'fast' ? 0.006 : 0.045; live.since += real; if (live.change !== sim.change) { live.change = sim.change; live.since = 0; }
      if (sim.swing && (sinceSwing += real) > (slow ? 0.7 : 0.16)) { sinceSwing = 0; sim.wobble(); }
      const still = quiet() && live.since > (slow ? 0.35 : 0);
      if (letGo && still && (letGo.t -= real) <= 0) { const { id } = letGo; letGo = null; get().press(id, false); }
      if (queue.length && still && !letGo && (sinceTask += real) > 0.35) { sinceTask = 0; const q = queue.shift()!, rest = queue; if (q.d === 'set') get().edit({ t: 'set', id: q.id, v: q.v }); else if (q.d === 'push') get().push(q.id); else if (q.d === 'run') set({ speed: speed === 'fast' ? 'fast' : 'play' }); queue = rest; }
      const g = goalOf(get().s); let stop = false;
      if (screen === 'game' && g?.g === 'see' && still && !letGo) {
        // At the wanted number the clock waits, so that there is time to look at it.
        if (holds(sim, g, pushed)) { seenFor += real; if (g.do.some((d) => d.d === 'run')) { stop = true; if (get().speed !== 'stop') set({ speed: 'stop' }); } if (seenFor > LINGER) commit(get().s!, true); } else seenFor = 0;
      }
      if (!stop && still && speed !== 'stop' && s?.status !== 'done' && (sinceTick += real) > (speed === 'fast' ? 0.05 : slow ? 0.7 : 0.45) && ticking(sim.board)) { sinceTick = 0; sim.clock(sim.level ? 0 : 1); if (sim.level && speed === 'play' && screen === 'game') sfx('tick'); }
      if (screen === 'game' && (sincePulse += real) > 0.1 && (drawn.sim !== sim || drawn.change !== sim.change)) { sincePulse = 0; drawn = { sim, change: sim.change }; usePulse.setState((n) => n + 1, true); }
    },
    showMe: () => {
      const { s, act } = get(), m = missionOf(s), goal = goalOf(s); if (!s || !m || !goal || queue.length || letGo) return;
      // In the guided tiers the first press only says what to do, and the second one makes a single move.
      const next = calm(s) ? clue(s.board, m.start(), m, s.step) : null; if (next && !s.clue) { set({ s: { ...s, clue: true }, note: null }); return; }
      if (next?.c === 'run' && get().speed !== 'stop') return; // The clock is on its way, so there is nothing to do but watch.
      set({ s: { ...s, hints: s.hints + 1, clue: false }, pull: null, note: null });
      if (goal.g === 'see') {
        const wrong = strays(s.board, m.start(), m, s.step); if (wrong.length) act(...wrong);
        if (goal.push && live.sim && holds(live.sim, { ...goal, push: undefined }, pushed)) sfx('step'); // The lamp is right already, but the button is part of the step.
        queue = goal.do.filter((d) => d.d !== 'set' || live.sim?.shows(d.id) !== d.v); sinceTask = 0.3; return;
      }
      if (goal.g === 'code' && calm(s)) { const p = hasProgram(s.board), code = p?.code ?? [], at = offLine(code, goal.code); if (p && at >= 0) get().edit({ t: 'code', id: p.id, code: code.map((c, i) => (i === at ? goal.code[at] : c)) }); return; }
      const todo = solve(s.board, m, s.step); if (goal.g === 'code') { for (const a of todo) get().edit(a); return; }
      if (!act(...(calm(s) ? todo.slice(0, 1) : todo))) tell(false, 'stuck');
    },
    hint: () => set((g) => (g.s && g.hintsShown < 2 ? { hintsShown: g.hintsShown + 1, s: { ...g.s, hints: g.s.hints + 1 } } : {})),
    /** Repairs: plays every check on a fresh copy of the board. */
    test: () => {
      const { s } = get(); if (!s || s.mode !== 'fault' || s.status !== 'play') return; set({ pull: null, note: null }); const failed = checksOf(s).map((c) => missing(s.board, c));
      if (failed.every((x) => !x)) { const n = rate(s, FAULTS.find((f) => f.id === s.ref)!.par); record(`fault:${s.ref}`, n); set({ s: { ...s, failed, status: 'done', stars: n } }); save(); sfx('win'); return; }
      // The switches go to the position in which it went wrong, so that the mistake can be seen on the board.
      let board = s.board; const bad = failed.find((x) => x)!; for (const [id, v] of Object.entries(bad.set)) { const r = apply(board, { t: 'set', id, v }); if (r.ok) board = r.board; }
      commit({ ...s, board, failed }); sfx('lost');
    },
    submit: () => {
      const { s } = get(); if (!s || s.mode !== 'exam' || s.status !== 'play') return; const score = examScore(s.board, BRIEFS.find((b) => b.id === s.ref)!, s.seconds);
      record(`exam:${s.ref}`, score.total); set({ s: { ...s, status: 'done', score }, note: null, pull: null }); save(); sfx(score.total >= 60 ? 'win' : 'lost');
    },
    tick: () => set((g) => (g.s?.status === 'play' && g.ready ? { s: { ...g.s, seconds: g.s.seconds + 1 } } : {})),
    answer: (option) => { const { s } = get(); if (!s || s.status !== 'done' || !asks(s) || s.tried.includes(option)) return; sfx(option === QUESTIONS[s.ref].right ? 'step' : 'error'); set({ s: { ...s, tried: [...s.tried, option] } }); },
    look0: (x) => { const { look } = get(), next = LOOK.find((l) => l.tool === x.tool && !look.includes(l.id)); if (!next?.ok(x)) return; const all = [...look, next.id]; set({ look: all }); save(); sfx(all.length === LOOK.length ? 'win' : 'step'); },
    showAll: () => set((g) => (g.s ? { s: { ...g.s, strict: false } } : {})),
    reset: () => { set({ best: {}, lab: null, tier: 0, look: [], topics: [] }); save(); },
  };
});
/** Outputs that could feed an input: same number of cores. */
export const sources = (b: Board, to: string) => { const w = pinOf(b, to)?.pin.w; return b.parts.flatMap((p) => ['q', 's', 'co', 'zero', 'b3', 'b2', 'b1', 'b0', 'op', 'n', 'take', 'set', 'mem', 'sub', 'save', 'show', 'jump', 'stop'].map((n) => `${p.id}.${n}`).filter((r) => { const x = pinOf(b, r); return x?.out && x.pin.w === w; })); };
export const clocked = (b: Board) => ticking(b) || b.parts.some((p) => hasClock(p.kind));
export const selected = (s: Session | null, sel: string | null) => (s && sel ? partOf(s.board, sel.includes('.') ? split(sel)[0] : sel) : undefined);
if (import.meta.env.DEV) Object.assign(window, { __game: useGame, __live: live });
