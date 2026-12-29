import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { seen, useGame, type Mode } from '../store/game';
import { BRIEFS, EXAMPLES, FAULTS, MISSIONS } from '../engine/content';
import { sfx } from '../audio/audio';
import { Ladder } from './Ladder';
import { Bulb, Holes, Icon, LangSwitch, Modal, SoundSwitch, Stars, useT } from './common';

const Scene = lazy(() => document.fonts.load('600 24px "Alexandria Variable"').catch(() => undefined).then(() => import('../scene/Scene')));
/** The bits of the computer in the picture: the line it is in, that line itself, and register A. */
const STRIP = [['panelLine', 'PC.q'], ['panelOp', 'M.op'], ['panelNumber', 'M.n'], ['panelA', 'A.q']] as const;
function Strip() {
  const T = useT(), ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let id = 0; const draw = () => { id = requestAnimationFrame(draw); ref.current?.querySelectorAll<HTMLElement>('[data-ref]').forEach((g) => { const v = seen(g.dataset.ref!); if (g.dataset.v === String(v)) return; g.dataset.v = String(v); g.querySelector('b')!.textContent = String(v); g.querySelectorAll<HTMLElement>('.bulb').forEach((b, i) => { b.dataset.lit = String((v >> (3 - i)) & 1); }); }); };
    draw(); return () => cancelAnimationFrame(id);
  }, []);
  return <div ref={ref} className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4 lg:gap-x-9" title={T.ui.panelText}>{STRIP.map(([k, r]) => <div key={k} data-ref={r} className="min-w-0"><p className="flex items-baseline justify-between gap-2 text-sm leading-tight text-white/85"><span className="truncate">{T.ui[k]}</span><b className="font-semibold text-white tabular-nums">0</b></p><div dir="ltr" className="mt-2 flex justify-between px-0.5" aria-hidden>{[0, 1, 2, 3].map((i) => <Bulb key={i} v={0} className="size-5" />)}</div></div>)}<p className="sr-only">{T.ui.panelText}</p></div>;
}
const KEYS = ['var(--color-orange)', 'var(--color-tape)'];
const Key = ({ i, name, text, note, run }: { i: number; name: string; text: string; note?: string; run: () => void }) => <button className="key grid grid-cols-[64px_1fr] items-center gap-x-4 text-start lg:grid-cols-1 lg:grid-rows-[auto_auto_1fr] lg:gap-y-2" style={{ '--key': KEYS[i % 2] } as React.CSSProperties} onClick={() => { sfx('key'); run(); }}>
  <span className="rocker row-span-2 h-13 lg:order-2 lg:row-span-1 lg:h-20" aria-hidden />
  <span className="flex items-baseline justify-between gap-2 self-end lg:order-1"><span className="text-[17px] leading-tight font-medium">{name}</span>{note && <span className="text-sm text-white/80 tabular-nums" dir="ltr">{note}</span>}</span>
  <span className="self-start text-sm leading-snug text-white/80 lg:order-3">{text}</span>
</button>;

export function Home() {
  const T = useT(), { go, start, best, look, set, reset, ready } = useGame(), [ask, setAsk] = useState(false), [board] = useState(EXAMPLES.computer);
  const count = (m: Mode, of: number) => { const n = Object.keys(best).filter((k) => k.startsWith(m + ':')).length; return n ? `${n}/${of}` : ''; };
  return <main className="grid min-h-dvh grid-rows-[34dvh_auto] bg-petrol lg:h-dvh lg:grid-rows-[minmax(0,1fr)_auto]">
    <div className="relative min-h-0 bg-[#c5d3d3]" aria-hidden dir="ltr"><Suspense fallback={null}><div className="absolute inset-0"><Scene board={board} demo /></div></Suspense>{!ready && <span className="absolute inset-0 m-auto size-8 animate-spin rounded-full border-4 border-white/50 border-t-petrol" />}</div>
    <div className="on-dark relative border-t-[6px] border-[#aebfc1] bg-petrol text-white">
      <div className="mx-auto grid max-w-[1500px] gap-x-14 gap-y-5 px-5 pt-4 pb-5 sm:px-8 lg:grid-cols-[minmax(0,370px)_minmax(0,1fr)]">
        <div className="flex flex-col">
          <h1 className="text-[2.6rem] leading-[1.1] font-light tracking-tight rtl:leading-[1.35] rtl:tracking-normal">{T.ui.title}</h1>
          <p className="mt-2 text-sm leading-relaxed text-white/85">{T.ui.subtitle}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2 lg:mt-auto lg:pt-3"><LangSwitch dark /><SoundSwitch />{Object.keys(best).length + look.length > 0 && <button className="ms-auto text-sm text-white/80 underline underline-offset-4 hover:text-white" onClick={() => setAsk(true)}>{T.ui.reset}</button>}</div>
        </div>
        <div className="grid content-start gap-5">
          <section aria-label={T.ui.levels}><h2 className="mb-2 flex flex-wrap items-baseline gap-x-3 text-[17px] leading-tight font-medium">{T.ui.levels}<span className="text-sm font-normal text-white/80">{T.ui.levelsText}</span></h2><Ladder onPick={(t) => { sfx('key'); set({ tier: t }); go('tiers'); }} /></section>
          <div className="max-lg:order-3"><Strip /></div>
          <nav className="grid gap-3 lg:grid-cols-5 lg:gap-5">
            <Key i={0} name={T.ui.missions} text={T.ui.missionsText} note={count('mission', MISSIONS.length)} run={() => go('list', 'mission')} />
            <Key i={1} name={T.ui.faults} text={T.ui.faultsText} note={count('fault', FAULTS.length)} run={() => go('list', 'fault')} />
            <Key i={2} name={T.ui.exam} text={T.ui.examText} note={count('exam', BRIEFS.length)} run={() => go('list', 'exam')} />
            <Key i={3} name={T.ui.lab} text={T.ui.labText} run={() => start('lab')} />
            <Key i={4} name={T.ui.academy} text={T.ui.academyText} run={() => go('academy')} />
          </nav>
        </div>
      </div>
    </div>
    {ask && <Modal title={T.ui.reset} onClose={() => setAsk(false)}><p className="leading-relaxed text-mute">{T.ui.resetAsk}</p><div className="mt-5 flex justify-end gap-2"><button className="btn" onClick={() => setAsk(false)}>{T.ui.cancel}</button><button className="btn-main" onClick={() => { reset(); setAsk(false); }}>{T.ui.eraseAll}</button></div></Modal>}
  </main>;
}

/** The missions as punched tape: the holes of each row are the number of the mission in bits. */
function Tape() {
  const T = useT(), { start, best } = useGame();
  return <div className="mt-6 pb-4"><div className="zig w-[104px] sm:w-[168px]" aria-hidden />
    <ol>{MISSIONS.map((m, i) => { const n = best[`mission:${m.id}`], done = n !== undefined; return <li key={m.id}><button className="group grid w-full grid-cols-[104px_1fr] items-stretch text-start sm:grid-cols-[168px_1fr]" onClick={() => start('mission', m.id)}>
      <span className="grid place-items-center bg-tape"><Holes v={i + 1} bits={4} lit={done} size="size-3.5 sm:size-4.5" gap="gap-1.5 sm:gap-3" /></span>
      <span className="grid min-w-0 grid-cols-[1.9rem_1fr_auto] items-baseline gap-x-2 border-b border-line py-3.5 ps-3 group-hover:bg-white sm:ps-5"><span className="text-xl leading-tight font-light text-mute tabular-nums">{i + 1}</span><span className="col-start-2 col-end-4 text-lg leading-snug font-medium group-hover:underline sm:col-end-3">{T.mission[m.id].name}</span><span className="col-start-2 col-end-4 row-start-2 mt-0.5 pe-2 text-[15px] leading-relaxed text-mute">{T.mission[m.id].text}</span>{done && <span className="col-start-2 row-start-3 mt-1.5 sm:col-start-3 sm:row-start-1 sm:mt-0 sm:pe-2"><Stars n={n} /></span>}</span></button></li>; })}</ol>
    <div className="zig w-[104px] -scale-y-100 sm:w-[168px]" aria-hidden /></div>;
}
export function List() {
  const T = useT(), { list, go, start, best } = useGame();
  const items = list === 'fault' ? FAULTS.map((f) => ({ id: f.id, name: T.fault[f.id].name, text: T.fault[f.id].say, par: 0 })) : BRIEFS.map((b) => ({ id: b.id, ...T.exam[b.id], par: b.par }));
  return <div className="min-h-dvh"><header className="on-dark bg-petrol text-white"><div className="mx-auto flex max-w-3xl items-center gap-3 px-3 py-2"><button className="icon-btn" aria-label={T.ui.home} onClick={() => go('home')}><Icon n="back" /></button><h1 className="text-2xl leading-tight font-light">{list === 'mission' ? T.ui.missions : list === 'fault' ? T.ui.faults : T.ui.exam}</h1></div></header>
    <main className="mx-auto max-w-3xl px-4 pb-8">
      {list === 'mission' ? <Tape /> : <ul className="light mt-3 divide-y divide-line">{items.map((x) => { const b = best[`${list}:${x.id}`]; return <li key={x.id}>
        <button className="group flex w-full items-center gap-4 py-4 text-start sm:gap-5" onClick={() => start(list, x.id)}><Bulb v={(list === 'exam' ? (b ?? 0) >= 60 : b !== undefined) ? 1 : 0} className="size-6" />
          <span className="min-w-0 flex-1"><span className="block text-lg leading-snug font-medium group-hover:underline">{x.name}</span><span className="mt-0.5 block leading-relaxed text-mute">{x.text}</span></span>
          <span className="shrink-0 text-end text-sm">{list === 'exam' ? (b !== undefined ? T.ui.best.replace('{n}', String(b)) : T.ui.par.replace('{t}', String(Math.round(x.par / 60)))) : b !== undefined && <Stars n={b} />}</span>
        </button></li>; })}</ul>}
    </main></div>;
}
