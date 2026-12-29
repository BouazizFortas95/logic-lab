import { progress, TIERS, type Tier } from '../engine/tiers';
import { useGame } from '../store/game';
import { say } from '../i18n';
import { Holes, useT } from './common';

/** The six tiers on one strip of punched tape. The holes are the number of the tier in bits, and they light up when it is complete. */
export function Ladder({ open, names = 'max-sm:hidden', onPick }: { open?: Tier; names?: string; onPick: (t: Tier) => void }) {
  const T = useT(), { lang, best, look } = useGame();
  return <ol className="grid grid-cols-6">{TIERS.map((t) => { const p = progress(t, best, look); return <li key={t} className="min-w-0"><button className="group flex h-full w-full flex-col text-start text-white" aria-current={open === t ? 'step' : undefined} aria-label={`${say(lang, T.ui.level, { n: t })}: ${T.tiers[t].name}. ${say(lang, T.ui.levelOf, p)}`} onClick={() => onPick(t)}>
    <span className="grid h-10 place-items-center border-e border-dashed border-deep/35 bg-tape transition-[filter] group-hover:brightness-105 sm:h-11"><Holes v={t} bits={4} lit={p.n === p.of} size="size-2 sm:size-3" gap="gap-[3px] sm:gap-1.5" /></span>
    <span className={`flex items-baseline gap-2 border-t-4 px-1.5 pt-1.5 pb-1 max-sm:justify-center ${open === t ? 'border-orange' : 'border-transparent group-hover:border-white/40'}`}><span className="text-lg leading-tight font-light tabular-nums">{t}</span><span className={`text-sm leading-tight ${names} ${open === t ? 'font-medium' : 'text-white/85'}`}>{T.tiers[t].name}</span></span></button></li>; })}</ol>;
}
