import { useEffect, useRef, useState } from 'react';
import { BRIEFS } from '../engine/content';
import { guided, LOOK, LOOK_GATES, newKinds, passed, progress, TIER_PLAY, TIER_TOPICS, TIERS, TOPICS, toolsFor, type Play, type Tier, type Topic } from '../engine/tiers';
import { useGame } from '../store/game';
import { say } from '../i18n';
import { Bits, Gates } from './Academy';
import { Ladder } from './Ladder';
import { TopicModal } from './Learn';
import { Bulb, Icon, LangSwitch, Sign, Stars, useT } from './common';

function Job({ p, tier }: { p: Play; tier: Tier }) {
  const T = useT(), { start, best } = useGame(), b = best[`${p.mode}:${p.ref}`], exam = p.mode === 'exam', x = p.mode === 'mission' ? T.mission[p.ref] : p.mode === 'fault' ? { name: T.fault[p.ref].name, text: T.fault[p.ref].say } : exam ? T.exam[p.ref] : { name: T.ui.lab, text: T.ui.labText };
  const kind = p.mode === 'fault' ? T.ui.faults : exam ? T.ui.exam : p.mode === 'mission' ? T.ui.missions : '';
  return <li><button className="group flex w-full items-center gap-4 py-3 text-start" onClick={() => start(p.mode, p.ref, tier)}><Bulb v={(exam ? (b ?? 0) >= 60 : b !== undefined) ? 1 : 0} className={`size-5 ${p.mode === 'lab' ? 'invisible' : ''}`} />
    <span className="min-w-0 flex-1"><span className="flex flex-wrap items-baseline gap-x-2.5"><span className="text-[17px] leading-snug font-medium group-hover:underline">{x.name}</span><span className="text-sm text-mute">{kind}</span></span><span className="mt-0.5 block text-[15px] leading-relaxed text-mute">{x.text}</span></span>
    <span className="shrink-0 text-end text-sm">{b === undefined ? exam && T.ui.par.replace('{t}', String(Math.round(BRIEFS.find((e) => e.id === p.ref)!.par / 60))) : exam ? T.ui.best.replace('{n}', String(b)) : <Stars n={b} />}</span></button></li>;
}
function Link({ t }: { t: Tier }) {
  const T = useT(), [state, setState] = useState<'' | 'yes' | 'no'>(''), url = `${location.origin}${location.pathname}?tier=${t}`;
  return <div className="mt-3"><button className="btn-small min-h-10" onClick={() => { void (navigator.clipboard?.writeText(url) ?? Promise.reject()).then(() => setState('yes'), () => setState('no')); }}>{T.ui.link}</button><span role="status" className="ms-3 text-sm text-ok">{state === 'yes' && T.ui.copied}</span>{state === 'no' && <label className="mt-2 grid gap-1 text-sm">{T.ui.noCopy}<input className="slot w-full" dir="ltr" readOnly value={url} onFocus={(e) => e.target.select()} /></label>}</div>;
}
const TOOL = { undo: 'undo', slow: 'slow', nums: 'nums', power: 'power' } as const;
export default function Tiers() {
  const T = useT(), { lang, tier: t, best, look, go, set, start } = useGame(), [topic, setTopic] = useState<Topic | null>(null), X = T.tiers[t], p = progress(t, best, look), jobs = TIER_PLAY[t];
  const first = jobs.find((j) => j.mode !== 'lab' && best[`${j.mode}:${j.ref}`] === undefined) ?? jobs[0], next = TIERS.find((n) => !passed(n, best, look)), tools = t && t < 5 ? toolsFor(t).filter((k) => !toolsFor((t - 1) as Tier).includes(k)) : [], fresh = newKinds(t), h3 = 'text-sm font-normal text-mute';
  return <div className="min-h-dvh"><header className="on-dark bg-petrol text-white"><div className="mx-auto max-w-5xl px-3 pt-2 pb-2 sm:px-6"><div className="flex items-center gap-3"><button className="icon-btn" aria-label={T.ui.home} onClick={() => go('home')}><Icon n="back" /></button><h1 className="flex-1 text-2xl leading-tight font-light">{T.ui.levels}</h1><LangSwitch dark /></div>
      <p className="mt-1 mb-3 text-sm leading-relaxed text-white/85 sm:ps-1">{T.ui.levelsText}</p><Ladder open={t} onPick={(n) => set({ tier: n })} /></div></header>
    <main className="mx-auto grid max-w-5xl gap-x-12 px-5 pb-8 sm:px-8 md:grid-cols-[minmax(0,1fr)_320px]" key={t}>
      <section className="light pt-5"><p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-mute"><span>{say(lang, T.ui.level, { n: t })}</span><span className={p.n === p.of ? 'font-medium text-ok' : ''}>{p.n === p.of ? T.ui.levelDone : say(lang, T.ui.levelOf, p)}</span>{next === t && t > 0 && <span className="rounded bg-warm px-2 py-0.5 font-medium text-ink">{T.ui.startHere}</span>}</p>
        <div className="mt-1 flex flex-wrap items-end justify-between gap-x-6 gap-y-3"><div><h2 className="text-3xl leading-tight font-light">{X.name}</h2><p className="mt-1 leading-relaxed text-mute">{X.text}</p></div><button className="btn-main min-h-11 px-8" onClick={() => (t ? start(first.mode, first.ref, t) : go('look'))}>{T.ui.begin}</button></div>
        {t === 0 ? <ol className="mt-4 divide-y divide-line border-y border-line">{LOOK.map((l) => <li key={l.id} className="flex items-center gap-4 py-3"><Bulb v={look.includes(l.id) ? 1 : 0} className="size-5" /><span className="leading-relaxed">{T.look[l.id][0]}</span></li>)}</ol> : <ul className="mt-4 divide-y divide-line border-y border-line">{jobs.map((j) => <Job key={j.mode + j.ref} p={j} tier={t} />)}</ul>}
        <p className="mt-3 text-sm leading-relaxed text-mute">{guided(t) ? T.ui.calmRules : T.ui.fullRules} {T.ui.original}</p></section>
      <aside className="grid content-start gap-5 pt-7 text-[15px] leading-relaxed">
        <div><h3 className={h3}>{T.ui.goal}</h3><p className="mt-0.5">{X.goal}</p></div><div><h3 className={h3}>{T.ui.know}</h3><p className="mt-0.5">{X.know}</p></div>
        <div><h3 className={h3}>{T.ui.explain}</h3><div className="mt-1.5 flex flex-wrap gap-1.5">{TIER_TOPICS[t].map((x) => <button key={x} className="chip min-h-10" onClick={() => setTopic(x)}>{T.topics[TOPICS.indexOf(x)][0]}</button>)}<button className="chip min-h-10" onClick={() => go('academy')}>{T.ui.academy}</button></div></div>
        {fresh.length > 0 && <div><h3 className={h3}>{T.ui.newParts}</h3><ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1.5">{fresh.map((k) => <li key={k} className="flex items-center gap-1.5" title={T.role[k]}><Sign k={k} className="h-5 w-7.5 text-teal" />{T.kind[k]}</li>)}</ul></div>}
        {tools.length > 0 && <div><h3 className={h3}>{T.ui.tools}</h3><ul className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1.5">{tools.map((k) => <li key={k} className="flex items-center gap-1.5"><Icon n={TOOL[k]} className="size-5 text-teal" />{T.ui[k]}</li>)}</ul></div>}
        <div className="border-t-2 border-petrol pt-3"><h3 className={h3}>{T.ui.lead}</h3><p className="mt-0.5">{X.lead}</p><Link t={t} /></div>
      </aside>
    </main>{topic && <TopicModal t={topic} onClose={() => setTopic(null)} />}</div>;
}

/** Tier 0: five small things to try with the two tools of the academy. */
export function Look() {
  const T = useT(), { lang, look, look0, go, set } = useGame(), at = LOOK.findIndex((l) => !look.includes(l.id)), now = at < 0 ? null : LOOK[at], was = useRef(look.length), last = look.length > was.current ? LOOK.filter((l) => look.includes(l.id)).at(-1) : undefined, [free, setFree] = useState<'bits' | 'gates'>('bits'), tool = now?.tool ?? free;
  useEffect(() => { document.querySelector('[data-look]')?.scrollIntoView({ block: 'nearest' }); }, [tool]);
  return <div className="min-h-dvh"><header className="on-dark bg-petrol text-white"><div className="mx-auto flex max-w-4xl items-center gap-3 px-3 py-2 sm:px-6"><button className="icon-btn" aria-label={T.ui.toLevel} onClick={() => { set({ tier: 0 }); go('tiers'); }}><Icon n="back" /></button><h1 className="flex-1 text-2xl leading-tight font-light">{T.tiers[0].name}</h1><LangSwitch dark /></div></header>
    <main className="mx-auto max-w-4xl px-5 pb-8 sm:px-8"><section data-look aria-live="polite" className="light mt-4 min-h-28 rounded-lg bg-card p-4 shadow-[0_1px_8px_rgb(9_41_45/0.14)]"><div className="flex items-center justify-between gap-4 text-sm text-mute"><span>{now ? say(lang, T.ui.look, { n: at + 1, of: LOOK.length }) : T.ui.levelDone}</span><span className="flex gap-2.5" aria-hidden>{LOOK.map((l) => <Bulb key={l.id} v={look.includes(l.id) ? 1 : 0} className="size-3.5" />)}</span></div>
        {last && <p className="rise mt-1.5 flex gap-2 text-[15px] leading-relaxed" key={last.id}><Icon n="check" className="mt-0.5 size-5 text-ok" />{T.look[last.id][1]}</p>}
        <h2 className="mt-1 text-lg leading-snug font-medium">{now ? T.look[now.id][0] : T.ui.lookDone}</h2>
        {!now && <div className="mt-3 flex flex-wrap gap-2"><button className="btn-main" onClick={() => { set({ tier: 1 }); go('tiers'); }}>{T.ui.nextLevel}</button><button className="btn" aria-pressed={free === 'bits'} onClick={() => setFree(free === 'bits' ? 'gates' : 'bits')}>{free === 'bits' ? T.ui.gates : T.ui.bits}</button></div>}</section>
      {tool === 'bits' ? <Bits keys={4} first={0} onSeen={look0} /> : <Gates list={now ? LOOK_GATES : undefined} first={[0, 0]} onSeen={look0} />}
    </main></div>;
}
