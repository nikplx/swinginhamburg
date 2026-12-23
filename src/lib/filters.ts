/**
 * Homepage filters. Every tab has its own, following the metadata of its event
 * type in the CMS. Keys are `<group>:<value>` or just `<group>` for yes/no
 * filters. Used by the server render and by client scripts; keep it pure.
 */
import type { EventCategory, MusicStyle, PublicEventSummary } from '../../cms/src/lib/occurrences/types';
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
  mid: { de: 'Mittel', en: 'Medium' },
  fast: { de: 'Schnell', en: 'Fast' },
};

/** In filter order. */
export const CATEGORIES: readonly EventCategory[] = ['festival', 'workshop', 'other'];
const CATEGORY_LABELS: Record<EventCategory, Record<Locale, string>> = {
  festival: { de: 'Festival', en: 'Festival' },
  workshop: { de: 'Workshop', en: 'Workshop' },
  other: { de: 'Sonstiges', en: 'Other' },
};

const FLAG_LABELS = {
  live: { de: 'Live-Musik', en: 'Live music' },
  beginner: { de: 'Anfänger:innen', en: 'Beginners' },
} as const;
type Flag = keyof typeof FLAG_LABELS;

/** Tags of a social or event. "Other" says nothing, so it is only a filter. */
export const eventTags = (event: PublicEventSummary, locale: Locale): string[] => [
  ...(event.liveMusic ? [FLAG_LABELS.live[locale]] : []),
  ...(event.category && event.category !== 'other'
    ? [CATEGORY_LABELS[event.category][locale]]
    : []),
];

export const danceFilterKey = (slug: string) => `dance:${slug}`;
const tempoFilterKey = (tempo: MusicStyle) => `tempo:${tempo}`;
const categoryFilterKey = (category: EventCategory) => `category:${category}`;

/** Every filter key an event answers to. */
export const eventFilterKeys = (event: PublicEventSummary, danceKeys: string[]): string[] => [
  ...danceKeys.map(danceFilterKey),
  ...(event.musicStyle ? [tempoFilterKey(event.musicStyle)] : []),
  ...(event.category ? [categoryFilterKey(event.category)] : []),
  ...(event.liveMusic ? ['live'] : []),
  ...(event.beginner ? ['beginner'] : []),
];

/** Options of one tab; `dances` are the styles that occur in it. */
export function tabFilters(
  tab: Tab,
  dances: { slug: string; name: string }[],
  locale: Locale,
): FilterOption[] {
  const flag = (key: Flag): FilterOption => ({ key, label: FLAG_LABELS[key][locale] });
  if (tab === 'socials') {
    return [
      ...TEMPOS.map((tempo) => ({
        key: tempoFilterKey(tempo),
        label: TEMPO_LABELS[tempo][locale],
      })),
      flag('live'),
    ];
  }
  if (tab === 'events') {
    return CATEGORIES.map((category) => ({
      key: categoryFilterKey(category),
      label: CATEGORY_LABELS[category][locale],
    }));
  }
  return [
    flag('beginner'),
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
