/**
 * Client-side state of the homepage listing, shared by the toolbar, the list
 * panels and the calendar. Components never read each other's DOM; they
 * change this state and subscribe to it.
 */
import { hasCalendar, TABS, type Tab } from '../lib/tabs';

export interface HomeState {
  tab: Tab;
  view: 'list' | 'calendar';
  /** Selected filter keys per tab (see `lib/filters`). Empty = no filter. */
  filters: Readonly<Record<Tab, ReadonlySet<string>>>;
  /** Set when arriving from a map popup (`?event=<id>[,<id>]`). Empty = no focus. */
  eventIds: readonly string[];
}

export interface ChangeMeta {
  /** False for initial/deep-link state, which should apply without animation. */
  animate: boolean;
}

type Listener = (state: HomeState, previous: HomeState, meta: ChangeMeta) => void;

let state: HomeState = {
  tab: 'socials',
  view: 'list',
  filters: Object.fromEntries(TABS.map((tab) => [tab, new Set()])) as unknown as HomeState['filters'],
  eventIds: [],
};
const listeners = new Set<Listener>();

export const getState = (): HomeState => state;

export function setState(patch: Partial<HomeState>, meta: ChangeMeta = { animate: true }) {
  const previous = state;
  state = { ...state, ...patch };
  if (!hasCalendar(state.tab)) state.view = 'list';
  for (const listener of listeners) listener(state, previous, meta);
}

/**
 * Registers a listener and immediately calls it with the current state, so
 * the order in which component scripts run does not matter.
 */
export function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  listener(state, state, { animate: false });
  return () => listeners.delete(listener);
}

/** Toggles a filter of the active tab. */
export function toggleFilter(key: string) {
  const selected = new Set(state.filters[state.tab]);
  if (!selected.delete(key)) selected.add(key);
  setState({ filters: { ...state.filters, [state.tab]: selected } });
}
