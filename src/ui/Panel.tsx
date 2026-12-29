import { useEffect, useState, type ReactNode } from 'react';
import type { Board, Kind, Part } from '../engine/types';
import { deleteLine, GATE2, hasNumber, insertLine, isGate, isGate2, isInput, line, NEEDS_RAM, OPS, opOf, partOf, SPEC, split, wireTo } from '../engine/parts';
import { tableOf } from '../engine/sim';
import { hasProgram, kitOf, live, selected, sources, useGame, usePulse, wanted } from '../store/game';
import { lineText, partName, pinName, refName, say, type Lang } from '../i18n';
import { Bulb, Holes, Icon, Sign, useLanding, useT, type IconName } from './common';

const Title = ({ children, className = '' }: { children: ReactNode; className?: string }) => { const ref = useLanding<HTMLHeadingElement>(); return <h2 ref={ref} tabIndex={-1} className={className}>{children}</h2>; };
/** "Switch A" for parts with one output, "Splitter: Bit for 8" for the others. */
const srcName = (lang: Lang, b: Board, ref: string) => { const p = partOf(b, split(ref)[0]); return p && SPEC[p.kind].out.length === 1 ? partName(lang, b, p.id) : refName(lang, b, ref); };
/** A value as it is right now: one lamp, or four with their number. */
const Value = ({ v, w }: { v: number; w: number }) => w === 1 ? <span className="flex items-center gap-2" dir="ltr"><span className="tabular-nums">{v}</span><Bulb v={v} /></span> : <span className="flex items-center gap-2.5" dir="ltr"><span className="tabular-nums">{v}</span><span className="flex gap-1.5" aria-hidden>{Array.from({ length: w }, (_, i) => w - 1 - i).map((i) => <Bulb key={i} v={(v >> i) & 1} className="size-3" />)}</span></span>;

function Setter({ p }: { p: Part }) {
  const T = useT(), { edit, press, push } = useGame(), v = p.v ?? 0;
  if (p.kind === 'switch') return <div><h3 className="mb-1.5 text-sm font-normal text-mute">{T.ui.position}</h3><div className="flex gap-1.5" dir="ltr">{[0, 1].map((n) => <button key={n} className="chip min-w-14 text-base" aria-pressed={v === n} onClick={() => edit({ t: 'set', id: p.id, v: n })}>{n}</button>)}</div></div>;
  if (p.kind === 'button') return <button className="btn-main justify-self-start px-6 select-none" onPointerDown={() => press(p.id, true)} onPointerUp={() => press(p.id, false)} onPointerLeave={() => { if (live.sim?.shows(p.id)) press(p.id, false); }} onClick={(e) => { if (!e.detail) push(p.id); }}>{T.ui.press}</button>;
  return <label className="grid gap-1"><span className="flex items-center justify-between text-sm text-mute">{T.ui.number}<span className="light text-lg font-medium text-ink"><Value v={v} w={4} /></span></span><input type="range" dir="ltr" className="h-9 w-full" min={0} max={15} value={v} onChange={(e) => edit({ t: 'set', id: p.id, v: Number(e.target.value) })} /></label>;
}
function Inspector({ p, b }: { p: Part; b: Board }) {
  usePulse(); const T = useT(), { lang, act, set, s } = useGame(), spec = SPEC[p.kind], sim = live.sim;
  const step = (n: IconName, dx: number, dy: number) => <button className="grid size-9 place-items-center rounded-md border border-line hover:border-petrol" aria-label={T.ui[n]} title={T.ui[n]} onClick={() => act({ t: 'move', id: p.id, x: p.x + dx, y: p.y + dy })}><Icon n={n} className="size-4" /></button>;
  return <div className="light grid gap-4 px-4 py-4"><div className="flex items-start gap-3"><Sign k={p.kind} className="mt-0.5 h-7 w-10 text-teal" /><div className="flex-1"><Title className="text-lg leading-tight">{partName(lang, b, p.id)}</Title><p className="mt-1 text-sm leading-relaxed text-mute">{T.role[p.kind]}</p></div><button className="icon-btn -me-2 -mt-1.5" aria-label={T.ui.close} onClick={() => set({ sel: null })}><Icon n="close" /></button></div>
    {isInput(p.kind) && <Setter p={p} />}
    {spec.in.length > 0 && <div><h3 className="text-sm font-normal text-mute">{T.ui.inputs}</h3><ul className="mt-1 grid gap-2">{spec.in.map((x) => { const ref = `${p.id}.${x.n}`, w = wireTo(b, ref), v = w ? (sim?.val.get(w.from) ?? 0) : null, name = pinName(lang, p.kind, x.n); return <li key={x.n}><div className="flex min-h-6 items-center justify-between gap-3 text-[15px]"><span className="font-medium">{name}</span>{v !== null && <Value v={v} w={x.w} />}</div>
      <select className="slot mt-0.5 w-full" aria-label={`${name}, ${T.ui.cableFrom}`} value={w?.from ?? ''} onChange={(e) => (e.target.value ? act({ t: 'wire', a: e.target.value, b: ref }) : act({ t: 'cut', to: ref }))}><option value="">{T.ui.open}</option>{sources(b, ref).map((r) => <option key={r} value={r}>{srcName(lang, b, r)}</option>)}</select>{v === null && <p className="mt-1 text-sm text-mute">{say(lang, T.ui.idle, { v: sim?.read(p, x.n) ?? 0 })}</p>}</li>; })}</ul></div>}
    {spec.out.length > 0 && !isInput(p.kind) && <div><h3 className="text-sm font-normal text-mute">{T.ui.outputs}</h3><ul className="mt-1">{spec.out.map((x) => <li key={x.n} className="flex min-h-8 items-center justify-between gap-3 text-[15px]"><span className="font-medium">{pinName(lang, p.kind, x.n)}</span><Value v={sim?.val.get(`${p.id}.${x.n}`) ?? 0} w={x.w} /></li>)}</ul></div>}
    {isGate2(p.kind) && !p.fixed && <div><h3 className="mb-1.5 text-sm font-normal text-mute">{T.ui.swapFor}</h3><div className="flex flex-wrap gap-1.5" dir="ltr">{GATE2.filter((k) => k !== p.kind).map((k) => <button key={k} className="chip" onClick={() => act({ t: 'swap', id: p.id, kind: k })}><Sign k={k} className="h-5 w-7" />{k.toUpperCase()}</button>)}</div></div>}
    <div className="flex flex-wrap items-center gap-2 border-t border-line pt-3"><div className="flex gap-1" dir="ltr" role="group" aria-label={T.ui.move}>{step('left', -1, 0)}{step('up', 0, -1)}{step('down', 0, 1)}{step('right', 1, 0)}</div>{!p.fixed && <button className="btn-small min-h-9" onClick={() => act({ t: 'remove', id: p.id })}>{T.ui.remove}</button>}{s?.mode === 'fault' && isGate(p.kind) && !p.fixed && <button className="btn-small min-h-9" onClick={() => act({ t: 'fresh', id: p.id })}>{T.ui.fresh}</button>}</div>
  </div>;
}
const GROUPS: [string, Kind[]][] = [['gIn', ['switch', 'button', 'dial', 'lamp', 'digit', 'clock']], ['gGate', ['and', 'or', 'not', 'xor', 'nand', 'nor']], ['gNum', ['split', 'join', 'full', 'adder', 'pick']], ['gMem', ['reg', 'count', 'ram', 'prog', 'dec']]];
export function PartsPanel() {
  usePulse(); const T = useT(), { s, sel, lang, set, add, act, pull } = useGame(); if (!s) return null; const b = s.board, wire = sel?.includes('.') ? wireTo(b, sel) : undefined, p = wire ? undefined : selected(s, sel);
  if (pull) return <div className="rise grid gap-3 px-4 py-4"><Title className="text-lg">{refName(lang, b, pull)}</Title><p className="leading-relaxed text-mute">{T.ui.aim}</p><button className="btn justify-self-start" onClick={() => set({ pull: null })}>{T.ui.cancel}</button></div>;
  if (wire) return <div className="light grid gap-4 px-4 py-4"><div className="flex items-start justify-between"><Title className="text-lg">{T.ui.cable}</Title><button className="icon-btn -me-2 -mt-1.5" aria-label={T.ui.close} onClick={() => set({ sel: null })}><Icon n="close" /></button></div>
    <ul className="grid gap-1.5">{[wire.from, wire.to].map((r) => <li key={r}><button className="flex min-h-10 w-full items-center gap-3 rounded-md bg-wash px-3 text-start font-medium hover:bg-line" onClick={() => set({ sel: split(r)[0] })}><Sign k={partOf(b, split(r)[0])!.kind} className="h-5 w-7 text-teal" />{refName(lang, b, r)}</button></li>)}</ul><button className="btn justify-self-start" onClick={() => { act({ t: 'cut', to: wire.to }); set({ sel: null }); }}>{T.ui.unplug}</button></div>;
  if (p) return <Inspector key={p.id} p={p} b={b} />;
  const kit = kitOf(s), need = wanted(s).kinds;
  return <div className="light">
    <section className="px-4 pt-3 pb-3"><Title>{T.ui.box}</Title>{!kit.length ? <p className="mt-1 leading-relaxed text-mute">{T.ui.noneNeeded}</p> : GROUPS.map(([g, l]) => { const k = l.filter((x) => kit.includes(x)); return k.length > 0 && <div key={g} className="mt-2">{kit.length > 6 && <h3 className="text-sm font-normal text-mute">{T.ui[g]}</h3>}<ul className="mt-1 grid grid-cols-2 gap-1.5">{k.map((x) => { const n = need.filter((y) => y === x).length; return <li key={x}><button title={T.role[x]} onClick={() => add(x)} className={`flex min-h-10 w-full items-center gap-2 rounded-md border px-2 text-start text-sm leading-tight font-medium transition-colors ${n ? 'border-orange bg-warm hover:bg-[#ffd3b5]' : 'border-line hover:border-petrol'}`}><Sign k={x} className={n ? 'h-6 w-9 text-ember' : 'h-6 w-9 text-teal'} /><span className="min-w-0">{T.kind[x]}</span>{n > 1 && <span className="ms-auto tabular-nums" dir="ltr">×{n}</span>}</button></li>; })}</ul></div>; })}</section>
    <section className="border-t border-line px-4 py-3"><h2>{T.ui.onBoard}</h2><ul className="mt-1">{b.parts.map((x) => <li key={x.id}><button className="-mx-2 flex min-h-9 w-[calc(100%+1rem)] items-center gap-2.5 rounded-md px-2 text-start hover:bg-wash" onClick={() => set({ sel: x.id })}><Sign k={x.kind} className="h-5 w-7.5 text-teal" /><span className="flex-1 leading-tight">{partName(lang, b, x.id)}</span>{x.kind !== 'prog' && x.kind !== 'dec' && <Value v={live.sim?.shows(x.id) ?? 0} w={x.kind === 'full' ? 2 : x.kind === 'split' ? 4 : (SPEC[x.kind].out[0] ?? SPEC[x.kind].in[0]).w} />}</button></li>)}</ul></section>
  </div>;
}

export function TablePanel() {
  usePulse(); const T = useT(), { s, lang, edit } = useGame(); if (!s) return null; const b = s.board, t = tableOf(b);
  if (typeof t === 'string') return <div className="px-4 py-4"><Title className="text-lg">{T.ui.table}</Title><p className="mt-1.5 leading-relaxed text-mute">{T.ui[{ none: 'tabNone', many: 'tabMany', memory: 'tabMemory' }[t]]}</p></div>;
  const now = t.ins.map((id) => live.sim?.shows(id) ?? 0), can = t.ins.every((id) => partOf(b, id)?.kind === 'switch'), head = (id: string) => partOf(b, id)?.name ?? partName(lang, b, id), pick = (row: number[]) => row.forEach((v, i) => { if (now[i] !== v) edit({ t: 'set', id: t.ins[i], v }); });
  return <div className="light px-4 py-4"><Title className="text-lg">{T.ui.table}</Title>{can && <p className="mt-1 text-sm leading-relaxed text-mute">{T.ui.tableHow}</p>}
    <table className="mt-3 w-full border-collapse text-center tabular-nums" dir="ltr"><thead><tr className="border-b-2 border-petrol">{t.ins.map((id) => <th key={id} scope="col" className="py-1.5 text-lg font-medium" title={partName(lang, b, id)}>{head(id)}</th>)}{t.outs.map((id, i) => <th key={id} scope="col" className={`bg-wash py-1.5 text-lg font-medium ${i ? '' : 'border-s-2 border-petrol'}`} title={partName(lang, b, id)}>{head(id)}</th>)}<th className="w-14 max-w-14"><span className="sr-only">{T.ui.tableNow}</span></th></tr></thead>
      <tbody>{t.rows.map((r) => { const on = r.in.every((v, i) => v === now[i]); return <tr key={r.in.join('')} className={`border-b border-line text-lg ${on ? 'bg-warm' : ''} ${can ? 'cursor-pointer hover:bg-wash' : ''}`} onClick={() => can && pick(r.in)}>{r.in.map((v, i) => <td key={i} className={`h-10 ${v ? 'font-semibold' : 'font-light text-mute'}`}>{v}</td>)}{r.out.map((v, i) => <td key={i} className={i ? '' : 'border-s-2 border-petrol'}><span className="inline-flex items-center gap-2"><span className={v ? 'font-semibold' : 'font-light text-mute'}>{v}</span><Bulb v={v} /></span></td>)}<td>{on ? <span dir="auto" className="text-sm font-medium text-ember">{T.ui.tableNow}</span> : can && <button className="sr-only focus:not-sr-only" onClick={() => pick(r.in)}>{r.in.join(' ')}</button>}</td></tr>; })}</tbody></table></div>;
}

export function ProgramPanel() {
  usePulse(); const T = useT(), { s, lang, edit } = useGame(), [at, setAt] = useState(0), p = s && hasProgram(s.board); if (!s || !p) return null;
  const code = p.code ?? [], ram = s.board.parts.some((x) => x.kind === 'ram'), ops = OPS.filter((o) => ram || !NEEDS_RAM.includes(o)), now = live.sim ? live.sim.read(p, 'at') & 15 : 0, put = (l: number[]) => edit({ t: 'code', id: p.id, code: l }), change = (i: number, c: number) => put(code.map((x, k) => (k === i ? c : x))), last = code.reduce((n, c, i) => (c ? i : n), 0) + 1;
  return <div className="px-3 py-3"><p className="px-1 text-sm leading-relaxed text-mute">{T.ui.progHow}</p>
    <div className="mt-2 flex gap-1.5 px-1"><button className="btn-small" title={say(lang, T.ui.insert, { n: at })} aria-label={say(lang, T.ui.insert, { n: at })} disabled={at > 15} onClick={() => put(insertLine(code, at))}><Icon n="plus" className="size-4" />{say(lang, T.ui.insert, { n: at })}</button></div><div className="mt-1.5 flex gap-1.5 px-1"><button className="btn-small" onClick={() => put(deleteLine(code, at))}><Icon n="minus" className="size-4" />{say(lang, T.ui.del, { n: at })}</button></div>
    <ol className="mt-2.5">{code.map((c, i) => { const op = opOf(c)!, on = i === now, far = i > last; return <li key={i} onFocus={() => setAt(i)} onPointerDown={() => setAt(i)} className={`flex items-stretch ${on ? 'bg-warm' : at === i ? 'bg-wash' : ''}`}>
      <span className={`grid w-7 shrink-0 place-items-center text-sm tabular-nums ${on ? 'font-semibold text-ember' : 'text-mute'}`}>{i}</span>
      <span className={`flex min-w-0 flex-1 items-center gap-1 py-0.5 ${far ? 'opacity-55 focus-within:opacity-100 hover:opacity-100' : ''}`}><select className="slot min-w-0 flex-1" aria-label={`${say(lang, T.ui.lineN, { n: i })}: ${T.ui.operation}`} value={op} onChange={(e) => { const o = e.target.value as typeof op; change(i, line(o, hasNumber(o) ? c & 15 : 0)); }}>{ops.map((o) => <option key={o} value={o}>{T.op[o]}</option>)}</select>
        {hasNumber(op) && <select className="slot w-15 shrink-0 tabular-nums" aria-label={`${say(lang, T.ui.lineN, { n: i })}: ${T.ui.number}`} value={c & 15} onChange={(e) => change(i, (c & 0xf0) | Number(e.target.value))}>{Array.from({ length: 16 }, (_, n) => <option key={n} value={n}>{n}</option>)}</select>}</span>
      <span className="ms-1.5 grid w-[104px] shrink-0 place-items-center bg-tape" title={lineText(lang, c)}><Holes v={c} bits={8} lit={on} size="size-2" gap="gap-[3px]" /></span></li>; })}</ol></div>;
}

export const useKeys = () => useEffect(() => {
  const k = (e: KeyboardEvent) => {
    const g = useGame.getState(), field = (e.target as HTMLElement).closest?.('input:not([type=range]),select,textarea'), p = selected(g.s, g.sel); if (document.querySelector('[role=dialog]')) return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z' && !field) { e.preventDefault(); g.undo(); return; }
    if (e.key === 'Escape') { if (g.pull) g.set({ pull: null }); else g.set({ sel: null }); return; }
    if ((e.key === 'Delete' || e.key === 'Backspace') && !field && g.sel) { e.preventDefault(); if (g.sel.includes('.')) { g.act({ t: 'cut', to: g.sel }); g.set({ sel: null }); } else g.act({ t: 'remove', id: g.sel }); return; }
    // The arrow keys belong to the board only while nothing in the panel has the focus.
    const d = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (d && p && !g.sel!.includes('.') && !document.activeElement?.matches('input,select,textarea,button,a,summary')) { e.preventDefault(); g.act({ t: 'move', id: p.id, x: p.x + d[0], y: p.y + d[1] }); }
  };
  window.addEventListener('keydown', k); return () => window.removeEventListener('keydown', k);
}, []);
