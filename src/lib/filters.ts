/**
 * Homepage filters. Every tab has its own, following the metadata of its event
 * type in the CMS. Keys are `<group>:<value>` or just `<group>` for yes/no
 * filters. Used by the server render and by client scripts; keep it pure.
 */
import type { MusicStyle, PublicEventSummary } from '../../cms/src/lib/occurrences/types';
import type { Locale } from '../i18n';
import type { Tab } from './tabs';

export interface FilterOption {
  key: string;
  label: string;
}

/** Slowest first; the CMS slider uses the same order. */
export const TEMPOS: readonly MusicStyle[] = ['slow', 'mid', 'fast'];
export const TEMPO_LABELS: Record<MusicStyle, Record<Locale, string>> = {
  slow: { de: 'Langsam', en: 'Slow' },
  mid: { de: 'Mittel', en: 'Mid' },
  fast: { de: 'Schnell', en: 'Fast' },
};

export const FLAG_LABELS = {
  live: { de: 'Live-Musik', en: 'Live music' },
  festival: { de: 'Festival', en: 'Festival' },
  beginner: { de: 'Anfänger:innen', en: 'Beginners' },
} as const;
export type Flag = keyof typeof FLAG_LABELS;

/** The yes/no metadata that is set on an event. */
export const eventFlags = (event: PublicEventSummary): Flag[] => [
  ...(event.liveMusic ? (['live'] as const) : []),
  ...(event.festival ? (['festival'] as const) : []),
  ...(event.beginner ? (['beginner'] as const) : []),
];

export const danceFilterKey = (slug: string) => `dance:${slug}`;
const tempoFilterKey = (tempo: MusicStyle) => `tempo:${tempo}`;

/** Every filter key an event answers to. */
export const eventFilterKeys = (event: PublicEventSummary, danceKeys: string[]): string[] => [
  ...danceKeys.map(danceFilterKey),
  ...(event.musicStyle ? [tempoFilterKey(event.musicStyle)] : []),
  ...eventFlags(event),
];

/** Options of one tab; `dances` are the styles that occur in it. */
export function tabFilters(
  tab: Tab,
  dances: { slug: string; name: string }[],
  locale: Locale,
): FilterOption[] {
  const flag = (key: Flag): FilterOption => ({ key, label: FLAG_LABELS[key][locale] });
  if (tab === 'socials') {
    // Mid is the default; people look for the outliers (Blues, Balboa/Shag).
    return [
      ...TEMPOS.filter((tempo) => tempo !== 'mid').map((tempo) => ({
        key: tempoFilterKey(tempo),
        label: TEMPO_LABELS[tempo][locale],
      })),
      flag('live'),
    ];
  }
  return [
    flag(tab === 'events' ? 'festival' : 'beginner'),
    ...dances.map(({ slug, name }) => ({ key: danceFilterKey(slug), label: name })),
  ];
}

/**
 * Options of the same group widen the result (Lindy or Balboa), different
 * groups narrow it (Lindy and for beginners).
 */
export function matchesFilters(keys: string[], filters: ReadonlySet<string>): boolean {
  const groupOf = (key: string) => key.split(':')[0];
  const matched = new Set(keys.filter((key) => filters.has(key)).map(groupOf));
  return [...filters].every((key) => matched.has(groupOf(key)));
}
