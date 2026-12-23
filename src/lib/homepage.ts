/**
 * Shapes occurrences into what the homepage renders: list panels per tab, the
 * calendar dataset and the filters of each tab. Pure; no fetching, no DOM.
 */
import type { CalendarEntry, CalendarEventDetail } from '../components/calendar.astro';
import type { Locale } from '../i18n';
import {
  addDays,
  berlinWeekday,
  danceFilters,
  danceKeys,
  formatTime,
  timeRange,
  WEEKDAYS,
  type EventType,
  type OccurrenceView,
  type Weekday,
} from './occurrences';
import {
  eventFilterKeys,
  eventFlags,
  FLAG_LABELS,
  tabFilters,
  type FilterOption,
} from './filters';
import { TAB_TYPES, TABS, type Tab } from './tabs';
import { venueLine } from './location';

export interface ListEntry {
  occurrence: OccurrenceView;
  /** Comma-separated filter keys (see `eventFilterKeys`). */
  tags: string;
  /** Beyond the tab's horizon; only listed while this event is focused (`?event=`). */
  focusOnly: boolean;
}

export interface ListGroup {
  id: string;
  title: string;
  /** Highlight the section heading in the accent colour (e.g. today's date). */
  highlight?: boolean;
  isOpen: boolean;
  entries: ListEntry[];
}

export interface ListPanel {
  tab: Tab;
  groups: ListGroup[];
  /** Shown when the panel has no groups at all. */
  emptyText: string;
  /** Shown when filters hide every entry. */
  noMatchText: string;
  /** Shown inside a group without entries (only the always-present today group). */
  groupEmptyText: string;
}

export interface Homepage {
  panels: ListPanel[];
  calendar: {
    min: string;
    max: string;
    entries: CalendarEntry[];
    events: Record<string, CalendarEventDetail>;
  };
  filters: Record<Tab, FilterOption[]>;
  /** `?event=` was given but that event has no upcoming dates. */
  focusMissing: boolean;
}

/** Each tab has its own horizon: socials are short-term, classes run for a quarter. */
const HORIZON_DAYS: Record<EventType, number> = { social: 14, event: 30, class: 90 };

const WEEKDAY_LABELS: Record<Weekday, Record<Locale, string>> = {
  monday: { de: 'Montag', en: 'Monday' },
  tuesday: { de: 'Dienstag', en: 'Tuesday' },
  wednesday: { de: 'Mittwoch', en: 'Wednesday' },
  thursday: { de: 'Donnerstag', en: 'Thursday' },
  friday: { de: 'Freitag', en: 'Friday' },
  saturday: { de: 'Samstag', en: 'Saturday' },
  sunday: { de: 'Sonntag', en: 'Sunday' },
};

// Group headers keep the German date convention on both language versions.
const groupWeekday = new Intl.DateTimeFormat('de-DE', { timeZone: 'UTC', weekday: 'long' });
const groupDate = new Intl.DateTimeFormat('de-DE', {
  timeZone: 'UTC',
  day: '2-digit',
  month: '2-digit',
});
const formatGroupDate = (date: string) => groupDate.format(new Date(`${date}T12:00:00Z`));
const dateGroupTitle = (date: string) => {
  const value = new Date(`${date}T12:00:00Z`);
  return `${groupDate.format(value)} ${groupWeekday.format(value)}`;
};

const tagsFor = (occurrence: OccurrenceView) =>
  eventFilterKeys(occurrence.event, danceKeys(occurrence.event)).join(',');
const organizerNames = ({ event }: OccurrenceView) =>
  event.organizers
    .map((organizer) => organizer.name)
    .filter(Boolean)
    .join(' · ');
/** Courses are listed by school; their stored title only repeats the dance styles. */
const displayTitle = (occurrence: OccurrenceView) =>
  (occurrence.event.type === 'class' && organizerNames(occurrence)) || occurrence.event.title;
const byStart = (a: OccurrenceView, b: OccurrenceView) => a.start.localeCompare(b.start);

/**
 * Socials and events: one open group per date. Today's group is always
 * present, even when empty, so visitors see at once whether anything is on.
 */
function dateGroups(
  tab: Tab,
  occurrences: OccurrenceView[],
  today: string,
  todayPrefix: string,
  horizon: string,
): ListGroup[] {
  const byDate = new Map<string, OccurrenceView[]>([[today, []]]);
  for (const occurrence of occurrences) {
    const bucket = byDate.get(occurrence.date);
    if (bucket) bucket.push(occurrence);
    else byDate.set(occurrence.date, [occurrence]);
  }
  return [...byDate.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, items]) => {
      const isToday = date === today;
      return {
        id: `${tab}-${date}`,
        title: isToday ? `${todayPrefix} ${formatGroupDate(date)}` : dateGroupTitle(date),
        highlight: isToday,
        isOpen: true,
        entries: items.sort(byStart).map((occurrence) => ({
          occurrence,
          tags: tagsFor(occurrence),
          focusOnly: occurrence.date > horizon,
        })),
      };
    });
}

/**
 * Classes: a weekly schedule, one entry per class and weekday using the next
 * upcoming session, so recurring classes do not repeat every week. Only
 * weekdays with classes are listed, all of them open.
 */
function weekdayGroups(
  occurrences: OccurrenceView[],
  locale: Locale,
  horizon: string,
): ListGroup[] {
  const byWeekday = new Map<Weekday, OccurrenceView[]>();
  const seen = new Set<string>();
  for (const occurrence of occurrences) {
    const weekday = berlinWeekday(occurrence.start);
    const slot = `${occurrence.eventId}|${weekday}`;
    if (seen.has(slot)) continue;
    seen.add(slot);
    const bucket = byWeekday.get(weekday);
    if (bucket) bucket.push(occurrence);
    else byWeekday.set(weekday, [occurrence]);
  }

  return WEEKDAYS.filter((weekday) => byWeekday.has(weekday)).map((weekday) => ({
    id: weekday,
    title: WEEKDAY_LABELS[weekday][locale],
    isOpen: true,
    entries: byWeekday
      .get(weekday)!
      .sort((a, b) => displayTitle(a).localeCompare(displayTitle(b), locale))
      .map((occurrence) => ({
        occurrence,
        tags: tagsFor(occurrence),
        focusOnly: occurrence.date > horizon,
      })),
  }));
}

function calendarData(
  occurrences: OccurrenceView[],
  min: string,
  max: string,
  locale: Locale,
): Homepage['calendar'] {
  const entries: CalendarEntry[] = occurrences.map((occurrence) => ({
    date: occurrence.date,
    time: occurrence.allDay ? '' : formatTime(occurrence.start),
    timeRange: timeRange(occurrence) ?? '',
    title: displayTitle(occurrence),
    type: occurrence.event.type,
    eventId: String(occurrence.eventId),
    tags: tagsFor(occurrence),
    cancelled: occurrence.cancelled,
    note: occurrence.note ?? '',
  }));

  // Details are stored once per event, not repeated for every occurrence.
  const events: Record<string, CalendarEventDetail> = {};
  for (const occurrence of occurrences) {
    const { eventId, event } = occurrence;
    const key = String(eventId);
    if (events[key]) continue;
    events[key] = {
      title: displayTitle(occurrence),
      type: event.type,
      description: event.description,
      // Already the title of a class.
      organizers: event.type === 'class' ? '' : organizerNames(occurrence),
      location: venueLine(event.location),
      websites:
        event.type === 'class'
          ? event.organizers.flatMap(({ website }) => (website ? [website] : []))
          : [],
      musicStyle: event.musicStyle,
      tags: [
        ...eventFlags(event).map((flag) => FLAG_LABELS[flag][locale]),
        ...event.danceStyles.map((style) => style.shortName ?? style.name ?? ''),
      ].filter(Boolean),
    };
  }

  return { min: min.slice(0, 7), max: max.slice(0, 7), entries, events };
}

const TEXT = {
  socials: {
    empty: {
      de: 'Keine anstehenden Socials in den nächsten 14 Tagen.',
      en: 'No upcoming socials in the next 14 days.',
    },
    noMatch: {
      de: 'Keine Socials entsprechen den ausgewählten Filtern.',
      en: 'No socials match the selected filters.',
    },
  },
  events: {
    empty: {
      de: 'Keine anstehenden Events in den nächsten 30 Tagen.',
      en: 'No upcoming events in the next 30 days.',
    },
    noMatch: {
      de: 'Keine Events entsprechen den ausgewählten Filtern.',
      en: 'No events match the selected filters.',
    },
  },
  classes: {
    empty: {
      de: 'Keine anstehenden Kurse in den nächsten 90 Tagen.',
      en: 'No upcoming classes in the next 90 days.',
    },
    noMatch: {
      de: 'Keine Kurse entsprechen den ausgewählten Filtern.',
      en: 'No classes match the selected filters.',
    },
  },
  todayEmpty: { de: 'Heute gibt es keine Veranstaltung.', en: 'There is no event today.' },
  todayPrefix: { de: 'Heute,', en: 'Today,' },
} as const;

/**
 * @param occurrences everything in [calendarFrom, calendarTo]; the list
 *   horizons are subsets of that range.
 * @param options.focusEventId `?event=` from a map popup. The map covers a
 *   longer range than the socials/events lists, so the focused event's
 *   upcoming dates are listed even beyond the tab's horizon.
 */
export function buildHomepage(
  occurrences: OccurrenceView[],
  options: {
    locale: Locale;
    today: string;
    calendarFrom: string;
    calendarTo: string;
    focusEventId?: string | null;
  },
): Homepage {
  const { locale, today, calendarFrom, calendarTo, focusEventId } = options;

  const horizonOf = (type: EventType) => addDays(today, HORIZON_DAYS[type]);
  const upcoming = (type: EventType) => {
    const until = horizonOf(type);
    return occurrences.filter(
      (o) =>
        o.event.type === type &&
        o.date >= today &&
        (o.date <= until || String(o.eventId) === focusEventId),
    );
  };

  const panels: ListPanel[] = TABS.map((tab) => {
    const items = upcoming(TAB_TYPES[tab]);
    const horizon = horizonOf(TAB_TYPES[tab]);
    return {
      tab,
      groups:
        tab === 'classes'
          ? weekdayGroups(items, locale, horizon)
          : dateGroups(tab, items, today, TEXT.todayPrefix[locale], horizon),
      emptyText: TEXT[tab].empty[locale],
      noMatchText: TEXT[tab].noMatch[locale],
      groupEmptyText: TEXT.todayEmpty[locale],
    };
  });

  const focusMissing =
    Boolean(focusEventId) &&
    !panels.some((panel) =>
      panel.groups.some((group) =>
        group.entries.some((entry) => String(entry.occurrence.eventId) === focusEventId),
      ),
    );

  return {
    panels,
    calendar: calendarData(occurrences, calendarFrom, calendarTo, locale),
    filters: Object.fromEntries(
      TABS.map((tab) => [
        tab,
        tabFilters(
          tab,
          danceFilters(occurrences.filter(({ event }) => event.type === TAB_TYPES[tab])),
          locale,
        ),
      ]),
    ) as Homepage['filters'],
    focusMissing,
  };
}
