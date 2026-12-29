import type { Board } from '../engine/types';
import { SPEC } from '../engine/parts';
import { LOOK, TIERS, TOPICS, type Tier, type Topic } from '../engine/tiers';
import type { Lang } from '../i18n';

export interface Saved { lang?: Lang; sound: boolean; best: Record<string, number>; lab: Board | null; /** Tier that is open in the ladder */ tier: Tier; /** Tasks of tier 0 that are done */ look: string[]; /** Explanations that have opened by themselves */ topics: Topic[] }
export const isTier = (t: unknown): t is Tier => TIERS.includes(t as Tier);
const only = <T extends string>(x: unknown, known: readonly T[]): T[] => (Array.isArray(x) ? known.filter((k) => x.includes(k)) : []);
const isBoard = (b: unknown): b is Board => { const x = b as Board | null; return !!x && Number.isFinite(x.w) && Number.isFinite(x.h) && Array.isArray(x.parts) && Array.isArray(x.wires) && x.parts.every((p) => p?.kind in SPEC); };

/**
 * Reads a saved game of any release. Version 1.0 knew nothing about tiers, and a save may be damaged: whatever is missing
 * or makes no sense gets a safe default, and the rest is kept.
 */
export function upgradeSave(raw: unknown): Saved {
  const s = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  return {
    ...(s.lang === 'ar' || s.lang === 'en' ? { lang: s.lang } : {}),
    sound: typeof s.sound === 'boolean' ? s.sound : true,
    best: Object.fromEntries(Object.entries(s.best && typeof s.best === 'object' ? s.best : {}).filter((x): x is [string, number] => Number.isFinite(x[1]))),
    lab: isBoard(s.lab) ? s.lab : null,
    tier: isTier(s.tier) ? s.tier : 0,
    look: only(s.look, LOOK.map((l) => l.id)),
    topics: only(s.topics, TOPICS),
  };
}
