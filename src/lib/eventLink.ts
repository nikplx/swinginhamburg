/** Event IDs of a `?event=<id>[,<id>]` link; empty when there are none. */
export const parseEventIds = (value: string | null): string[] =>
  (value ?? '').split(',').filter(Boolean);
