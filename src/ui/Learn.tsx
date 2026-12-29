import { useState } from 'react';
import { afterJump, latchStory, longSum, QUESTIONS, TOPICS, type Topic } from '../engine/tiers';
import { asks, useGame, type Session } from '../store/game';
import { fill, say } from '../i18n';
import { Bulb, Icon, Modal, useT } from './common';

/** A sum of two numbers in bits, with the carries above it. Every digit comes from the running circuit. */
function LongSum({ P, Q, places }: { P: number; Q: number; places: number }) {
  const T = useT(), s = longSum(P, Q), cut = (l: number[]) => l.slice(5 - places), lines: [string, number[], string][] = [[T.ui.carryRow, s.carry, 'text-ember'], [String(P), s.a, ''], [`+ ${Q}`, s.b, ''], [`= ${P + Q}`, s.sum, 'border-t-2 border-petrol font-semibold']];
  return <table className="border-collapse text-center text-lg tabular-nums" dir="ltr"><thead><tr><td />{cut([16, 8, 4, 2, 1]).map((n) => <th key={n} scope="col" className="w-9 text-sm font-normal text-mute">{n}</th>)}</tr></thead>
    <tbody>{lines.map(([name, l, look], i) => <tr key={i} className={look}><th scope="row" className="pe-3 text-end text-sm font-normal text-mute"><bdi>{name}</bdi></th>{cut(l).map((v, k) => <td key={k} className="h-8">{i === 0 && !v ? '' : v}</td>)}</tr>)}</tbody></table>;
}
function Figure({ t }: { t: Topic }) {
  const T = useT(), lang = useGame((s) => s.lang), box = 'light mt-4 flex flex-wrap items-start justify-center gap-x-10 gap-y-4 rounded-lg bg-wash p-4';
  if (t === 'carry') return <div className={box}><LongSum P={1} Q={1} places={2} /><LongSum P={7} Q={5} places={4} /></div>;
  if (t === 'add') return <div className={box}><LongSum P={15} Q={1} places={5} /></div>;
  if (t === 'latch') return <ol className={`${box} !grid grid-cols-2 sm:grid-cols-4`}>{latchStory().map((x, i) => <li key={i} className="grid justify-items-center gap-2 text-center text-sm leading-tight"><span>{fill(i % 2 ? T.ui.letGo : T.ui.pressRow, { x: i < 2 ? 'S' : 'R' })}</span><Bulb v={x.L} className="size-7" /><span className="text-mute">{T.ui.lampRow} <span className="tabular-nums">{x.L}</span></span></li>)}</ol>;
  if (t === 'jump') return <dl className={`${box} !grid grid-cols-2`}>{[0, 3].map((v) => <div key={v} className="grid justify-items-center gap-1 text-center"><dt className="text-sm">{say(lang, T.ui.whenA, { v })}</dt><dd className="grid text-sm text-mute">{T.ui.nextLine}<span className="text-3xl font-light text-ink tabular-nums">{afterJump(v)}</span></dd></div>)}</dl>;
  return null;
}
/** One subject of the academy, on its own. */
export function TopicModal({ t, onClose }: { t: Topic; onClose: () => void }) {
  const T = useT(), [name, what, trap] = T.topics[TOPICS.indexOf(t)];
  return <Modal title={name} onClose={onClose}><p className="leading-relaxed">{what}</p><Figure t={t} /><p className="mt-4 flex gap-2 text-sm leading-relaxed text-mute"><Icon n="warn" className="mt-0.5 size-5 text-ember" /><span><span className="sr-only">{T.ui.trap}: </span>{trap}</span></p><button className="btn-main mt-5 min-h-11 w-full" onClick={onClose}>{T.ui.gotIt}</button></Modal>;
}
/** The question after a mission. Every answer gets its reply, and a wrong one can be corrected at once. */
export function Question({ s }: { s: Session }) {
  const T = useT(), answer = useGame((g) => g.answer), Q = T.question[s.ref], { options, right } = QUESTIONS[s.ref], open = asks(s), last = s.tried.at(-1), [shown] = useState(s.ref); if (shown !== s.ref) return null;
  return <section className="mt-4 border-t border-line pt-3"><h3 className="text-sm font-normal text-mute">{T.ui.question}</h3><p className="mt-0.5 leading-snug font-medium">{Q.ask}</p>
    <ul className="mt-2.5 grid gap-2">{options.map((o) => { const used = s.tried.includes(o), good = used && o === right; return <li key={o}><button className={`flex min-h-11 w-full items-center gap-2 rounded-md border-2 px-3 py-1.5 text-start text-[15px] leading-snug ${good ? 'border-ok bg-ok/10 !opacity-100' : used ? 'border-line !opacity-60' : 'border-petrol/25 hover:border-petrol'}`} disabled={used || !open} onClick={() => answer(o)}><span className="flex-1">{Q.options[o][0]}</span>{used && <Icon n={good ? 'check' : 'close'} className={`size-5 ${good ? 'text-ok' : 'text-bad'}`} />}</button></li>; })}</ul>
    <p role="status" className="mt-2.5 text-sm leading-relaxed">{last && <><span className={`font-semibold ${last === right ? 'text-ok' : 'text-bad'}`}>{last === right ? T.ui.yes : T.ui.no}</span> {Q.options[last][1]}</>}</p></section>;
}
