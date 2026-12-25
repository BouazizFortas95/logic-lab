import { createPortal } from 'react-dom';
import { useEffect, useRef, type ReactNode } from 'react';
import type { Kind } from '../engine/types';
import { useGame } from '../store/game';
import { dicts } from '../i18n';
import { SYMBOL } from './symbols';

export const useT = () => dicts[useGame((s) => s.lang)];
export const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
const PATHS = {
  back: 'M15 5l-7 7 7 7', close: 'M6 6l12 12M18 6L6 18', more: 'M12 5.5v.01M12 12v.01M12 18.5v.01', sound: 'M4 9v6h4l5 4V5L8 9H4M16.5 8.5a5 5 0 0 1 0 7M19 6a9 9 0 0 1 0 12', mute: 'M4 9v6h4l5 4V5L8 9H4M17 9l5 6M22 9l-5 6', check: 'M5 12.5l4.5 4.5L19 7.5', plus: 'M12 5v14M5 12h14', minus: 'M5 12h14', warn: 'M12 4l9.5 16h-19zM12 10v4.5M12 17.300v.01',
  play: 'M8 5.5v13l10.5-6.5z', pause: 'M8.5 6v12M15.5 6v12', fast: 'M4 6.5v11l8-5.5zM12 6.5v11l8-5.5z', one: 'M6 5.5v13l8-6.5zM18 6v12', undo: 'M8 5L4 9l4 4M4 9h10a5.5 5.5 0 0 1 0 11h-3', power: 'M12 3.5v8M7 6.5a7.5 7.5 0 1 0 10 0',
  up: 'M6 15l6-6 6 6', down: 'M6 9l6 6 6-6', left: 'M15 6l-6 6 6 6', right: 'M9 6l6 6-6 6', centre: 'M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5', slow: 'M4 16.5c0-6 3-9 7-9s6.5 3 6.5 7v2M4 16.5h16.5M20.5 16.5c0-3-1-5-1-7a1.5 1.5 0 0 1 3 0M6 16.5v2.5M15 16.5v2.5M8 12.5c1.500-2 4.500-2 6 0', nums: 'M5 9l2.5-2v10M12 9a2.7 2.7 0 0 1 5.300.8c0 2.500-5.300 4.200-5.300 7.200h5.800',
};
export type IconName = keyof typeof PATHS;
export const Icon = ({ n, className = 'size-5' }: { n: IconName; className?: string }) => <svg viewBox="0 0 24 24" className={`shrink-0 ${className} ${n === 'back' || n === 'undo' ? 'rtl:-scale-x-100' : ''}`} fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={PATHS[n]} /></svg>;
/** The drawing that is also printed on the 3D part. Circuit diagrams run from left to right in Arabic too. */
export const Sign = ({ k, className = 'h-6 w-9' }: { k: Kind; className?: string }) => <svg viewBox="0 0 30 20" className={`shrink-0 ${className}`} fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d={SYMBOL[k]} /></svg>;
/** A signal: orange for 1, dark for 0. */
export const Bulb = ({ v, className = 'size-3.5' }: { v: number; className?: string }) => <span className={`bulb shrink-0 ${className}`} data-lit={v} aria-hidden />;
/** Rows of holes on paper tape, with the small holes for the wheel that pulls the tape. */
export const Holes = ({ v, bits, lit = false, size = 'size-4', gap = 'gap-2' }: { v: number; bits: number; lit?: boolean; size?: string; gap?: string }) => <span className={`flex items-center justify-center ${gap}`} dir="ltr" aria-hidden>{Array.from({ length: bits }, (_, i) => { const on = (v >> (bits - 1 - i)) & 1; return <span key={i} className="contents">{i === bits / 2 && <span className="hole size-1" />}<span className={`${size} grid place-items-center`}>{on ? <span className={`hole ${size}`} data-lit={lit ? 1 : 0} /> : null}</span></span>; })}</span>;
export function Stars({ n, big = false }: { n: number; big?: boolean }) {
  const T = useT();
  return <span role="img" aria-label={T.ui.stars.replace('{n}', String(n))} className="inline-flex gap-0.5">{[1, 2, 3].map((i) => <svg key={i} viewBox="0 0 24 24" className={big ? 'size-10' : 'size-4.5'} fill={i <= n ? '#ff7a2f' : '#dfe8e8'} stroke={i <= n ? '#a9430a' : '#a9bcbf'} strokeWidth={1.2} aria-hidden><path d="M12 3l2.700 5.800 6.300.8-4.600 4.300 1.200 6.200L12 17l-5.600 3.100 1.200-6.200L3 9.600l6.300-.8z" /></svg>)}</span>;
}
export const LangSwitch = ({ dark = false }: { dark?: boolean }) => { const { lang, set } = useGame(); return <button className={dark ? 'btn-dark' : 'btn'} lang={lang === 'en' ? 'ar' : 'en'} onClick={() => set({ lang: lang === 'en' ? 'ar' : 'en' })}>{lang === 'en' ? 'العربية' : 'English'}</button>; };
export const SoundSwitch = () => { const { sound, set } = useGame(), T = useT(); return <button className="icon-btn" aria-label={sound ? T.ui.mute : T.ui.sound} title={sound ? T.ui.mute : T.ui.sound} onClick={() => set({ sound: !sound })}><Icon n={sound ? 'sound' : 'mute'} /></button>; };

/** Focus for a panel that replaced the button that opened it. Leaves the focus alone if it is still somewhere. */
export function useLanding<T extends HTMLElement>() {
  const ref = useRef<T>(null);
  useEffect(() => { if (document.activeElement === document.body) ref.current?.focus({ preventScroll: true }); }, []);
  return ref;
}

/** Dialog that takes focus, keeps it inside, closes on Escape and gives focus back. */
export function Modal({ title, onClose, children, wide = false }: { title: string; onClose?: () => void; children: ReactNode; wide?: boolean }) {
  const T = useT(), ref = useRef<HTMLDivElement>(null), close = useRef(onClose); close.current = onClose;
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null; ref.current?.focus();
    const k = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && close.current) { e.stopPropagation(); close.current(); }
      if (e.key !== 'Tab') return;
      const f = [...ref.current!.querySelectorAll<HTMLElement>('button:not(:disabled),input,select,summary,a[href]')], a = document.activeElement;
      if (!f.length) { e.preventDefault(); return; }
      if (e.shiftKey ? a === f[0] || a === ref.current : a === f[f.length - 1]) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
    };
    window.addEventListener('keydown', k, true);
    return () => { window.removeEventListener('keydown', k, true); before?.focus?.(); };
  }, []);
  // Drawn in the page body, so a dialog opened from the dark bar does not take over its light text.
  return createPortal(<div className="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-deep/60 p-3">
    <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className={`rise max-h-[calc(100dvh-1.5rem)] w-full overflow-y-auto rounded-lg bg-card p-5 shadow-2xl outline-none sm:p-6 ${wide ? 'max-w-3xl' : 'max-w-md'}`}>
      <div className="mb-3 flex items-start justify-between gap-4"><h2 className="text-2xl leading-snug font-normal">{title}</h2>{onClose && <button className="icon-btn -me-2 -mt-1" onClick={onClose} aria-label={T.ui.close}><Icon n="close" /></button>}</div>
      {children}
    </div>
  </div>, document.body);
}
