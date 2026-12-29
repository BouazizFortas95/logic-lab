import { useState } from 'react';
import type { Gate } from '../engine/types';
import { gate } from '../engine/sim';
import type { Seen } from '../engine/tiers';
import { useGame } from '../store/game';
import { sfx } from '../audio/audio';
import { Bulb, Icon, LangSwitch, Sign, useT } from './common';

const Rocker = ({ v, name, tall = true, run }: { v: number; name: string; tall?: boolean; run: () => void }) => <button className="key grid justify-items-center gap-2 text-white" aria-pressed={!!v} aria-label={name} style={{ '--key': v ? 'var(--color-orange)' : 'var(--color-tape)' } as React.CSSProperties} onClick={() => { sfx('key'); run(); }}><Bulb v={v} className="size-4.5" /><span className={`rocker w-full ${tall ? 'h-16' : 'h-14'}`} /><span className="text-sm font-medium tabular-nums">{name}</span></button>;
/** `onSeen` hears what the tool shows after every press. */
export function Bits({ keys = 8, first = 37, onSeen }: { keys?: 4 | 8; first?: number; onSeen?: (s: Seen) => void }) {
  const T = useT(), [v, put] = useState(first), places = [128, 64, 32, 16, 8, 4, 2, 1].slice(8 - keys), on = places.filter((b) => v & b), setV = (n: number) => { put(n); onSeen?.({ tool: 'bits', v: n }); };
  return <section className="mt-6"><h2 className="text-2xl font-light">{T.ui.bits}</h2><p className="mt-1 max-w-[70ch] leading-relaxed text-mute">{T.ui.bitsText}</p>
    <div className="on-dark mt-4 grid items-center gap-x-10 gap-y-4 rounded-lg bg-petrol p-4 text-white sm:p-6 md:grid-cols-[minmax(0,1fr)_240px]"><div className={`grid gap-1.5 sm:gap-3 ${keys === 8 ? 'grid-cols-8' : 'grid-cols-4'}`} dir="ltr">{places.map((b) => <Rocker key={b} v={v & b ? 1 : 0} name={String(b)} run={() => setV(v ^ b)} />)}</div>
      <div><p className="text-sm text-white/80">{T.ui.bitsValue}</p><p className="text-5xl font-light tabular-nums" role="status">{v}</p><p className="min-h-12 text-sm leading-relaxed text-white/85" dir="ltr">{on.length > 1 ? `${on.join(' + ')} = ${v}` : '\u00a0'}</p><input type="range" dir="ltr" className="h-8 w-full [accent-color:var(--color-orange)]" min={0} max={2 ** keys - 1} value={v} aria-label={T.ui.bitsValue} onChange={(e) => setV(Number(e.target.value))} /></div></div>
  </section>;
}
const GATES: Gate[] = ['and', 'or', 'xor', 'nand', 'nor', 'not'];
export function Gates({ list = GATES, first = [1, 0], onSeen }: { list?: Gate[]; first?: [number, number]; onSeen?: (s: Seen) => void }) {
  const T = useT(), [[k, a, b], put] = useState<[Gate, number, number]>(['and', ...first]), show = (...x: [Gate, number, number]) => { put(x); onSeen?.({ tool: 'gates', k: x[0], a: x[1], b: x[2] }); }, setK = (g: Gate) => show(g, a, b), setA = (n: number) => show(k, n, b), setB = (n: number) => show(k, a, n), one = k === 'not', out = gate(k, a, b), rows = one ? [[0], [1]] : [[0, 0], [0, 1], [1, 0], [1, 1]];
  return <section className="light mt-9"><h2 className="text-2xl font-light">{T.ui.gates}</h2><p className="mt-1 max-w-[70ch] leading-relaxed text-mute">{T.ui.gatesText}</p>
    <div className="mt-4 flex flex-wrap gap-1.5" dir="ltr">{list.map((g) => <button key={g} className="chip min-h-10" aria-pressed={k === g} onClick={() => setK(g)}><Sign k={g} className="h-5 w-7.5" />{g.toUpperCase()}</button>)}</div>
    <div className="mt-3 grid gap-6 md:grid-cols-2"><div className="on-dark flex items-center justify-around gap-4 rounded-lg bg-petrol p-4 text-white" dir="ltr"><div className="grid w-20 gap-5"><Rocker v={a} name="A" tall={false} run={() => setA(1 - a)} />{!one && <Rocker v={b} name="B" tall={false} run={() => setB(1 - b)} />}</div><Sign k={k} className="h-24 w-36 text-tape" /><div className="grid justify-items-center gap-2 [&_.bulb]:shadow-[0_0_0_2px_#04191c]"><Bulb v={out} className="size-10" /><span className="text-3xl font-light tabular-nums" role="status" aria-label={`${T.ui.output}: ${out}`}>{out}</span></div></div>
      <div><p className="leading-relaxed">{T.role[k]}</p><table className="mt-2 w-full max-w-sm border-collapse text-center text-lg tabular-nums" dir="ltr"><thead><tr className="border-b-2 border-petrol"><th scope="col" className="py-1 font-medium">A</th>{!one && <th scope="col" className="font-medium">B</th>}<th scope="col" className="border-s-2 border-petrol text-sm font-medium"><span dir="auto">{T.ui.output}</span></th></tr></thead><tbody>{rows.map((r) => { const v = gate(k, r[0], r[1] ?? 0), on = r[0] === a && (one || r[1] === b); return <tr key={r.join('')} className={`border-b border-line ${on ? 'bg-warm font-semibold' : 'font-light'}`}>{r.map((x, i) => <td key={i} className="h-9">{x}</td>)}<td className="border-s-2 border-petrol"><span className="inline-flex items-center gap-2">{v}<Bulb v={v} /></span></td></tr>; })}</tbody></table></div></div>
  </section>;
}
export default function Academy() {
  const T = useT(), go = useGame((s) => s.go);
  return <div className="min-h-dvh"><header className="on-dark bg-petrol text-white"><div className="mx-auto flex max-w-5xl items-center gap-3 px-3 py-2 sm:px-6"><button className="icon-btn" aria-label={T.ui.home} onClick={() => go('home')}><Icon n="back" /></button><h1 className="flex-1 text-2xl leading-tight font-light">{T.ui.academy}</h1><LangSwitch dark /></div></header>
    <main className="mx-auto max-w-5xl px-5 pb-6 sm:px-8"><Bits /><Gates />
      <dl className="mt-10 grid gap-x-12 md:grid-cols-2">{T.topics.map(([name, what, trap]) => <div key={name} className="border-t border-line py-5"><dt className="text-lg leading-snug font-medium">{name}</dt><dd className="mt-1 leading-relaxed">{what}</dd><dd className="mt-2 flex gap-2 text-sm leading-relaxed text-mute"><Icon n="warn" className="mt-0.5 size-5 text-ember" />{trap}</dd></div>)}</dl>
      <p className="border-t border-line py-5 text-sm leading-relaxed text-mute">{T.ui.honest}</p>
    </main></div>;
}
