import { useEffect, useMemo, useState } from 'react';
import Scene from '../scene/Scene';
import type { Board } from '../engine/types';
import { BRIEFS, EXAMPLES, FAULTS, MISSIONS, newLab } from '../engine/content';
import { advise, type Advice } from '../engine/goals';
import { allows, passed, PASS, TOPICS, topicUpTo, type Play, type Tier, type Tool } from '../engine/tiers';
import { asks, calm, checksOf, clueOf, goalOf, hasProgram, missionOf, nextOf, ticking, useGame, type Session, type Tab } from '../store/game';
import { adviceText, clueText, fill, missText, say } from '../i18n';
import { clock, Icon, LangSwitch, Modal, SoundSwitch, Stars, useT, type IconName } from './common';
import { PartsPanel, ProgramPanel, TablePanel, useKeys } from './Panel';
import { Question, TopicModal } from './Learn';

function Ask({ title, text, yes, onYes, onClose }: { title: string; text: string; yes: string; onYes: () => void; onClose: () => void }) {
  const T = useT(); return <Modal title={title} onClose={onClose}><p className="leading-relaxed text-mute">{text}</p><div className="mt-5 flex justify-end gap-2"><button className="btn" onClick={onClose}>{T.ui.cancel}</button><button className="btn-main" onClick={() => { onClose(); onYes(); }}>{yes}</button></div></Modal>;
}
const BOARDS: Record<string, [string, () => Board]> = { empty: ['labEmpty', newLab], computer: ['labComputer', EXAMPLES.computer], adder: ['labAdder', EXAMPLES.adder], digit: ['labDigit', EXAMPLES.digit] };
function Top() {
  const T = useT(), { s, lang, go, submit, set, start, showAll } = useGame(), [ask, setAsk] = useState(''), close = () => setAsk(''); if (!s) return null;
  const name = s.mode === 'mission' ? T.mission[s.ref].name : s.mode === 'fault' ? T.fault[s.ref].name : s.mode === 'exam' ? T.exam[s.ref].name : T.ui.lab, fresh = BOARDS[ask];
  const more: [string, string][] = s.mode === 'lab' ? Object.entries(BOARDS).map(([k, [t]]) => [k, T.ui[t]]) : [['restart', T.ui.restart], ...(s.strict ? [['all', T.ui.showAll] as [string, string]] : [])], back = () => (s.tier !== null ? go('tiers') : s.mode === 'lab' ? go('home') : go('list', s.mode));
  return <header className="on-dark bg-petrol text-white [grid-area:top]"><div className="flex items-center gap-2 px-2 py-1.5 sm:gap-4 sm:px-3">
    <button className="icon-btn" aria-label={s.tier !== null ? T.ui.toLevel : s.mode === 'lab' ? T.ui.home : T.ui.list} onClick={back}><Icon n="back" /></button>
    <h1 className="min-w-0 flex-1 truncate text-xl leading-normal font-light">{name}</h1>
    {s.tier !== null && <span className={`shrink-0 text-sm text-white/80 ${calm(s) ? '' : 'max-sm:hidden'}`}>{say(lang, T.ui.level, { n: s.tier })}</span>}
    {s.mode !== 'lab' && !calm(s) && <><span className="flex items-baseline gap-1.5 text-sm text-white/80 max-sm:hidden">{T.ui.mistakes}<span className="text-base font-medium text-white tabular-nums">{s.mistakes}</span></span><span className="flex items-baseline gap-1.5 text-sm text-white/80"><span className="max-sm:hidden">{T.ui.time}</span><span className="text-base font-medium text-white tabular-nums" dir="ltr" aria-label={T.ui.time}>{clock(s.seconds)}</span></span></>}
    {s.mode === 'exam' && <button className="btn-main" disabled={s.status === 'done'} onClick={() => setAsk('submit')}>{T.ui.submit}</button>}
    <SoundSwitch /><button className="icon-btn" aria-label={T.ui.more} title={T.ui.more} onClick={() => setAsk('more')}><Icon n="more" className="size-6" /></button></div>
    {ask === 'more' && <Modal title={s.mode === 'lab' ? T.ui.labNew : name} onClose={close}><div className="grid gap-2">{more.map(([id, text]) => <button key={id} className="btn min-h-11" onClick={() => { if (id === 'all') { showAll(); close(); } else setAsk(id); }}>{text}</button>)}<div className="mt-2 border-t border-line pt-4 [&>button]:w-full"><LangSwitch /></div></div></Modal>}
    {ask === 'submit' && <Ask title={T.ui.submit} text={T.ui.submitAsk} yes={T.ui.submit} onYes={submit} onClose={close} />}
    {ask === 'restart' && <Ask title={T.ui.restart} text={T.ui.restartAsk} yes={T.ui.restart} onYes={() => start(s.mode, s.ref, s.tier)} onClose={close} />}
    {fresh && <Ask title={T.ui[fresh[0]]} text={T.ui.labAsk} yes={T.ui.replaceIt} onYes={() => { set({ lab: fresh[1]() }); start('lab', '', s.tier); }} onClose={close} />}
  </header>;
}

/** In the guided tiers the reason stands beside the task: open, until a hint needs the room. A phone shows its first two lines until it is opened. */
function Why({ text, away, extra }: { text: string; away: boolean; extra: React.ReactNode }) {
  const T = useT(), wish = () => !away && matchMedia('(min-width: 768px)').matches, [open, setOpen] = useState(wish); useEffect(() => setOpen(wish()), [away, text]);
  return <div className="mt-2 border-s-4 border-orange ps-3"><div className="flex items-center justify-between gap-3"><button className="min-h-9 font-medium" aria-expanded={open} onClick={() => setOpen(!open)}><span className="inline-flex items-center gap-1.5">{T.ui.why}<Icon n={open ? 'up' : 'down'} className="size-4 text-teal" /></span></button>{extra}</div>
    {(open || !away) && <p className={`text-sm leading-relaxed ${open ? 'pb-1' : 'line-clamp-2 md:hidden'}`} onClick={() => setOpen(true)}>{text}</p>}</div>;
}
const CARD = 'rise pointer-events-auto rounded-lg bg-card/97 shadow-[0_2px_16px_rgb(9_41_45/0.3)]';
/** Explains a gate that does not fit or an input without a cable, but only once the player has stopped for a moment. */
function useAdvice(s: Session | null) {
  const board = s?.board, step = s?.step ?? 0, on = s?.status === 'play' && (s.mode === 'mission' || s.mode === 'fault'), m = missionOf(s), found = useMemo(() => (board && on ? advise(board, m, step) : null), [board, on, m, step]), key = found ? `${found.a}${found.id}` : '', [late, setLate] = useState('');
  useEffect(() => { if (!key) { setLate(''); return; } const t = setTimeout(() => setLate(key), 1500); return () => clearTimeout(t); }, [key]);
  return found && late === key ? found : null;
}
/** The advice in words. On a phone it stands above the parts box, because in the card it would hide the gate it speaks about. */
function Tip({ tip, className }: { tip: Advice | null; className: string }) {
  const { s, lang } = useGame(); if (!s || !tip) return null;
  return <p className={`flex gap-2 rounded-md bg-warm px-3 py-2 text-sm leading-relaxed ${className}`} role="status"><Icon n="warn" className="mt-0.5 size-5 text-ember" /><span>{adviceText(lang, s.board, tip)}</span></p>;
}
/** What to do now: the current step, the customer's complaint or the list of requirements. */
function Task({ tip }: { tip: Advice | null }) {
  const T = useT(), { s, lang, speed, set, showMe, hint, hintsShown, test } = useGame(); if (!s || s.mode === 'lab') return null;
  const box = `${CARD} w-full max-w-[560px] px-4 py-2.5`, more = 'cursor-pointer text-sm font-medium text-teal', soft = calm(s), topic = topicUpTo(s as Play, s.step), advice = <Tip tip={tip} className="rise mt-2 max-[859px]:hidden" />;
  const read = soft && topic && <button className="btn-small min-h-9" onClick={() => set({ topic })}>{T.topics[TOPICS.indexOf(topic)][0]}</button>;
  if (s.mode === 'mission') {
    const goal = goalOf(s), n = MISSIONS.find((m) => m.id === s.ref)!.steps.length, M = T.mission[s.ref], next = clueOf(s); if (!goal) return null;
    return <section data-task className={box} aria-live="polite" key={s.step}>
      <div className="flex items-center justify-between gap-3"><p className="text-sm text-mute">{fill(T.ui.step, { n: s.step + 1, of: n })}</p><button className="btn-small" onClick={showMe}>{soft && !next ? T.ui.whatNow : T.ui.showMe}</button></div>
      <h2 className="mt-0.5 text-base leading-snug">{M.say[s.step]}</h2>
      {next && <p className="rise mt-2 rounded-md bg-wash px-3 py-2 text-sm leading-relaxed font-medium" role="status">{next.c === 'run' && speed !== 'stop' ? T.clue.wait : clueText(lang, s.board, next)}</p>}{advice}
      {soft ? <Why text={M.why[s.step]} away={!!next || (!!tip && innerWidth >= 860)} extra={read} /> : <><details className="mt-1 md:hidden"><summary className={more}>{T.ui.why}</summary><p className="mt-1 text-sm leading-relaxed text-mute">{M.why[s.step]}</p></details>
      <p className="mt-1 hidden text-sm leading-relaxed text-mute md:block">{M.why[s.step]}</p></>}
      <div className="mt-2 flex gap-1" aria-hidden>{Array.from({ length: n }, (_, i) => <span key={i} className={`h-1.5 flex-1 rounded-[2px] ${i < s.step ? 'bg-orange' : i === s.step ? 'bg-petrol' : 'bg-line'}`} />)}</div>
    </section>;
  }
  const needs = <ul className="mt-2 grid gap-1.5 text-[15px] leading-snug">{checksOf(s).map((c, i) => { const m = s.failed?.[i]; return <li key={c.id} className="flex gap-2">{m === undefined ? <span className="mx-1 mt-1.5 size-2.5 shrink-0 rounded-full border-2 border-petrol" /> : <Icon n={m ? 'close' : 'check'} className={`mt-0.5 size-4.5 ${m ? 'text-bad' : 'text-ok'}`} />}<span><span className={m ? 'max-md:hidden' : ''}>{T.check[c.id]}</span>{m !== undefined && <span className="sr-only"> ({m ? T.ui.failed : T.ui.passed})</span>}{m && <span className="block text-sm font-medium text-bad">{missText(lang, s.board, m)}</span>}</span></li>; })}</ul>;
  if (s.mode === 'fault') { const f = T.fault[s.ref]; return <section data-task className={box} aria-live="polite">
    <div className="flex items-center justify-between gap-3"><p className="text-sm text-mute">{T.ui.customer}</p><button className="btn-small" disabled={hintsShown >= 2} onClick={hint}>{hintsShown >= 2 ? T.ui.noHints : T.ui.hint}</button></div>
    <p className="mt-1 text-base leading-snug font-medium">{lang === 'ar' ? `«${f.say}»` : `“${f.say}”`}</p>
    {f.hints.slice(0, hintsShown).map((h) => <p key={h} className="rise mt-2 border-t border-line pt-2 text-sm leading-relaxed">{h}</p>)}
    {advice}{read && <div className="mt-2">{read}</div>}
    <div className="relative mt-2 border-t border-line pt-2"><details className="min-h-10 [&>summary]:w-fit [&>summary]:py-2" open={innerWidth >= 860 || !!s.failed} key={String(!!s.failed)}><summary className={more}>{T.ui.should}</summary>{needs}</details>
    <button className="btn-main absolute end-0 top-2 max-md:px-3" onClick={test}>{T.ui.test}</button></div>
  </section>; }
  return <section data-task className={`${box} !max-w-[480px]`}><p className="text-sm leading-relaxed text-mute">{T.exam[s.ref].text}</p><details className="mt-1.5" open={innerWidth >= 860}><summary className="cursor-pointer font-medium">{T.ui.needs}</summary>{needs}</details></section>;
}

/** Everything that has to do with time, and with taking things back. */
function Bar() {
  const T = useT(), { speed, slow, nums, set, tickOnce, power, undo, past, s } = useGame(); if (!s) return null; const has = (k: Tool) => allows(s, k); const runs = ticking(s.board), stop = speed === 'stop', over = s.status !== 'play';
  const btn = (n: IconName, name: string, run: () => void, on?: boolean, off = false) => <button className="bar-btn" aria-label={name} title={name} aria-pressed={on} disabled={off || over} onClick={run}><Icon n={n} /></button>, gap = <span className="mx-0.5 w-px self-stretch bg-line" aria-hidden />;
  return <div className={`${CARD} flex gap-0.5 p-1`} role="toolbar">
    {runs && <><button className="bar-btn !bg-petrol !text-white hover:!bg-deep" aria-label={stop ? T.ui.play : T.ui.pause} title={stop ? T.ui.play : T.ui.pause} disabled={over} onClick={() => set({ speed: stop ? 'play' : 'stop' })}><Icon n={stop ? 'play' : 'pause'} className="size-5 fill-current" /></button>{btn('one', T.ui.one, tickOnce)}{btn('fast', T.ui.fast, () => set({ speed: speed === 'fast' ? 'play' : 'fast', slow: false }), speed === 'fast')}{gap}</>}
    {has('slow') && btn('slow', T.ui.slow, () => set({ slow: !slow, ...(speed === 'fast' ? { speed: 'play' } : {}) }), slow)}{has('nums') && btn('nums', T.ui.nums, () => set({ nums: !nums }), nums)}{has('slow') && gap}{has('power') && btn('power', T.ui.power, power)}{btn('undo', T.ui.undo, undo, undefined, !past.length)}
  </div>;
}
/** On a phone a refusal lies over the parts box, so that the board it speaks about stays in view. */
function Notes() {
  const T = useT(), { note, lang, set } = useGame();
  useEffect(() => { if (!note) return; const t = setTimeout(() => useGame.setState((g) => (g.note?.id === note.id ? { note: null } : {})), note.ok ? 2200 : 14000); return () => clearTimeout(t); }, [note]);
  if (!note) return null;
  if (note.ok) return <div role="status" key={note.id} className="rise rounded-md bg-petrol px-4 py-1.5 text-sm text-white shadow">{say(lang, T.okay[note.code], note.p)}</div>;
  return <div role="alert" key={note.id} className="rise pointer-events-auto flex w-full max-w-[540px] items-start gap-2.5 rounded-lg border-2 border-bad bg-card py-2 ps-4 pe-1.5 text-sm leading-relaxed shadow-lg max-[859px]:fixed max-[859px]:inset-x-3 max-[859px]:bottom-3 max-[859px]:z-20 max-[859px]:mx-auto max-[859px]:w-auto"><Icon n="warn" className="mt-0.5 size-5 text-bad" /><div className="flex-1">{say(lang, T.err[note.code], note.p)}</div><button className="grid size-8 shrink-0 place-items-center rounded-md hover:bg-wash max-[859px]:size-10" aria-label={T.ui.close} onClick={() => set({ note: null })}><Icon n="close" className="size-4" /></button></div>;
}
function Views() {
  const T = useT(), { view, zoom } = useGame(), b = 'grid size-10 place-items-center border-line hover:bg-wash not-first:border-t', btn = (n: IconName, name: string, run: () => void) => <button className={b} aria-label={name} title={name} onClick={run}><Icon n={n} className="size-4.5" /></button>;
  return <div className="pointer-events-auto grid overflow-hidden rounded-lg bg-card shadow">{btn('centre', T.ui.centre, () => useGame.setState({ view: view + 1 }))}{btn('plus', T.ui.zoomIn, () => useGame.setState({ zoom: zoom + 1 }))}{btn('minus', T.ui.zoomOut, () => useGame.setState({ zoom: zoom - 1 }))}</div>;
}
function Done() {
  const T = useT(), { s, best, look, go, start, set } = useGame(), [shown, setShown] = useState(false), done = s?.status === 'done', wait = s?.mode === 'mission' ? 1500 : 0;
  // First a moment to look at the board: the last step often makes a lamp light up.
  useEffect(() => { setShown(false); if (!done) return; const t = setTimeout(() => setShown(true), wait); return () => clearTimeout(t); }, [done, wait]);
  if (!s || !done || !shown) return null;
  const next = nextOf(s), soft = calm(s), wait4 = asks(s), over = s.tier !== null && !next && s.tier < 5 && passed(s.tier, best, look), f = s.mode === 'fault' ? FAULTS.find((x) => x.id === s.ref)! : null;
  return <Modal title={s.mode === 'mission' ? T.ui.done : f ? T.ui.fixed : T.ui.graded}>
    {s.stars && <Stars n={s.stars} big />}
    {f && <p className="mt-3 leading-relaxed">{T.fault[f.id].cause}</p>}
    {s.score && <><p className="flex items-baseline gap-3"><span dir="ltr"><span className="text-5xl font-light tabular-nums">{s.score.total}</span> <span className="text-xl text-mute">/ 100</span></span><span className="ms-auto text-mute">{T.ui.grade}</span><span className="text-3xl font-semibold">{s.score.grade}</span></p>
      <dl className="mt-3 grid gap-1">{s.score.rows.map((r) => <div key={r.k} className="flex justify-between"><dt>{r.k === 'needs' ? T.ui.needsRow : r.k === 'lean' ? T.ui.leanRow : T.ui.speedRow}</dt><dd className="tabular-nums" dir="ltr">{r.got} / {r.max}</dd></div>)}</dl>
      <ul className="mt-3 grid gap-1.5 border-t border-line pt-3">{BRIEFS.find((b) => b.id === s.ref)!.checks.map((c, i) => { const ok = s.score!.met[i]; return <li key={c.id} className="flex gap-2"><Icon n={ok ? 'check' : 'close'} className={`mt-0.5 size-4.5 ${ok ? 'text-ok' : 'text-bad'}`} /><span>{T.check[c.id]}<span className="sr-only"> ({ok ? T.ui.passed : T.ui.failed})</span></span></li>; })}</ul></>}
    {soft && s.mode === 'mission' && <Question s={s} key={s.ref} />}
    {!soft && <dl className="mt-4 flex flex-wrap gap-x-7 gap-y-2 text-sm">{([[T.ui.time, clock(s.seconds)], [T.ui.mistakes, s.mistakes], ...(s.mode === 'exam' ? [] : [[T.ui.hints, s.hints]])] as [string, string | number][]).map(([k, v]) => <div key={k}><dt className="text-mute">{k}</dt><dd className="text-lg font-medium tabular-nums">{v}</dd></div>)}</dl>}
    {over && !wait4 && <p className="rise mt-4 flex items-center gap-2 rounded-md bg-warm px-3 py-2 font-medium"><Icon n="check" className="size-5 text-ok" />{T.ui.levelDone}</p>}
    <div className="mt-6 grid gap-2">{next && !wait4 && (!s.score || s.score.total >= PASS) && <button className="btn-main min-h-11" onClick={() => start(next.mode, next.ref, s.tier)}>{T.ui.next}</button>}{over && !wait4 && <button className="btn-main min-h-11" onClick={() => { set({ tier: (s.tier! + 1) as Tier }); go('tiers'); }}>{T.ui.nextLevel}</button>}<button className="btn" onClick={() => start(s.mode, s.ref, s.tier)}>{T.ui.again}</button><button className="btn" onClick={() => (s.tier !== null ? go('tiers') : go('list', s.mode))}>{s.tier !== null ? T.ui.toLevel : T.ui.list}</button></div>
  </Modal>;
}

const PANEL = { parts: PartsPanel, table: TablePanel, program: ProgramPanel };
export default function Game() {
  const T = useT(), { s, sel, pull, tab, set, ready, tick, topic } = useGame(), tip = useAdvice(s); useKeys();
  useEffect(() => { const t = setInterval(() => { if (!document.hidden) tick(); }, 1000); return () => clearInterval(t); }, [tick]);
  if (!s) return null;
  // Boards with a program are far too large for a table.
  const tabs: Tab[] = ['parts', hasProgram(s.board) ? 'program' : 'table'], show = pull ? 'parts' : tabs.includes(tab) ? tab : 'parts', Panel = PANEL[show];
  return <div className="game">
    <Top />
    <aside className="flex min-h-0 flex-col border-line bg-card [grid-area:panel] max-[859px]:border-t min-[860px]:border-s"><div role="tablist" className="flex shrink-0 border-b border-line px-1">{tabs.map((k) => <button key={k} role="tab" aria-selected={show === k} className="min-h-11 flex-1 border-b-4 border-transparent text-[15px] font-medium text-mute hover:text-ink aria-selected:border-orange aria-selected:text-ink" onClick={() => set({ tab: k, pull: null, ...(k === 'parts' && show === 'parts' ? { sel: null } : {}) })}>{T.ui[k]}</button>)}</div>
      <div className="min-h-0 flex-1 overflow-y-auto" key={show === 'parts' ? `${sel}${pull}` : show}><Tip tip={tip} className="mx-4 mt-3 min-[860px]:hidden" /><Panel /></div></aside>
    <div className="relative isolate min-h-0 min-w-0 overflow-hidden bg-[#c5d3d3] [grid-area:view]">
      <div className="absolute inset-0 isolate" dir="ltr"><Scene board={s.board} /></div>
      {!ready && <div role="status" className="absolute inset-0 z-30 grid place-content-center justify-items-center gap-4 bg-[#c5d3d3] text-ink"><span className="size-8 animate-spin rounded-full border-4 border-white/70 border-t-petrol" />{T.ui.loading}</div>}
      <div className="pointer-events-none absolute inset-0 z-20 flex flex-col justify-between gap-2 p-2.5 sm:p-3">
        <div className="flex items-start justify-between gap-2"><div className="min-w-0 flex-1"><Task tip={tip} /></div><Views /></div>
        <div className="grid grid-cols-[minmax(0,1fr)] justify-items-center gap-2"><Notes /><Bar /></div>
      </div>
    </div>
    <Done />{topic && ready && <TopicModal t={topic} onClose={() => set({ topic: null })} />}
  </div>;
}
