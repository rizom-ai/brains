import type { CalendarEntry } from "../model";
import {
  BRAIN_EVENT,
  BRAIN_HASH,
  brainEventOf,
  entriesOfGoogle,
  googleBodyOf,
  hashOf,
  type GoogleEvent,
  type GoogleEventBody,
} from "./events";

/** The calendar calls a sync makes. */
export interface GoogleCalendar {
  list(): Promise<GoogleEvent[]>;
  insert(
    body: GoogleEventBody,
    properties: Record<string, string>,
  ): Promise<void>;
  patch(
    id: string,
    body: GoogleEventBody,
    properties: Record<string, string>,
  ): Promise<void>;
  remove(id: string): Promise<void>;
}

export interface GoogleSyncResult {
  /** What the person planned in Google themselves. */
  entries: CalendarEntry[];
  added: number;
  changed: number;
  removed: number;
}

/**
 * Bring a Google calendar and the brain's events in step. The brain's events
 * are copied to Google, each marked as the brain's with the version it holds:
 * a new one is added, a changed one is rewritten, and a copy whose event the
 * brain no longer plans is taken away. Everything else in the calendar is the
 * person's own, and is returned for the brain to show.
 */
export async function syncGoogle(
  calendar: GoogleCalendar,
  planned: readonly CalendarEntry[],
): Promise<GoogleSyncResult> {
  const events = await calendar.list();
  const copies = events.flatMap((event): [string, GoogleEvent][] => {
    const id = brainEventOf(event);
    return id && event.status !== "cancelled" ? [[id, event]] : [];
  });
  const copyOf = new Map(copies);
  const wanted = new Map(
    planned
      .filter((entry) => !entry.cancelled)
      .map((entry) => [entry.uid, googleBodyOf(entry)] as const),
  );

  const writes = [...wanted].flatMap(
    ([uid, body]): { kind: "added" | "changed"; run(): Promise<void> }[] => {
      const properties = { [BRAIN_EVENT]: uid, [BRAIN_HASH]: hashOf(body) };
      const copy = copyOf.get(uid);
      if (!copy) {
        return [
          { kind: "added", run: () => calendar.insert(body, properties) },
        ];
      }
      return copy.extendedProperties?.private?.[BRAIN_HASH] ===
        properties[BRAIN_HASH]
        ? []
        : [
            {
              kind: "changed",
              run: () => calendar.patch(copy.id, body, properties),
            },
          ];
    },
  );
  // A copy made twice, or of an event the brain no longer plans, goes.
  const stale = copies.filter(
    ([uid, event]) => !wanted.has(uid) || copyOf.get(uid) !== event,
  );

  // One at a time: Google limits how fast one account may write.
  await [
    ...writes.map(({ run }) => run),
    ...stale.map(
      ([, event]) =>
        (): Promise<void> =>
          calendar.remove(event.id),
    ),
  ].reduce((done, run) => done.then(run), Promise.resolve());

  return {
    entries: entriesOfGoogle(events.filter((event) => !brainEventOf(event))),
    added: writes.filter(({ kind }) => kind === "added").length,
    changed: writes.filter(({ kind }) => kind === "changed").length,
    removed: stale.length,
  };
}
