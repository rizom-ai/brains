import ICAL from "ical.js";
import { utcDay, type CalendarEntry, type Occurrence } from "./model";
import { instantOf, wallTimeAsUtc, wallTimeOf, type WallTime } from "./zone";

/** How many times a repeating event is stepped through before giving up. */
const MAX_STEPS = 20_000;

/** Whether text is a recurrence rule ical.js reads, with a frequency. */
export function isRecurrenceRule(rule: string): boolean {
  if (!/(^|;)FREQ=/i.test(rule)) return false;
  try {
    ICAL.Recur.fromString(rule.trim());
    return true;
  } catch {
    return false;
  }
}

function wallOf(time: ICAL.Time): WallTime {
  return {
    year: time.year,
    month: time.month,
    day: time.day,
    hour: time.hour,
    minute: time.minute,
    second: time.second,
  };
}

export interface OccurrenceWindow {
  readonly from: Date;
  readonly to: Date;
  readonly limit?: number | undefined;
}

/** The rule's next time; none once it has run out, whatever its types say. */
function nextTime(iterator: ICAL.RecurIterator): ICAL.Time | undefined {
  return iterator.next();
}

/** A rule's wall times in order, for as long as `within` holds. */
function ruleTimes(
  iterator: ICAL.RecurIterator,
  within: (wall: WallTime) => boolean,
): Iterable<WallTime> {
  let steps = 0;
  const done = { value: undefined, done: true } as const;
  return {
    [Symbol.iterator]: () => ({
      next: (): IteratorResult<WallTime, undefined> => {
        steps += 1;
        const next = steps > MAX_STEPS ? null : nextTime(iterator);
        if (!next) return done;
        const wall = wallOf(next);
        return within(wall) ? { value: wall, done: false } : done;
      },
    }),
  };
}

/**
 * When an entry happens within a window: once, or, for a repeating one, each
 * time its rule gives, at the same wall time in its zone. A cancelled entry
 * still happens here; who lists decides whether to show it.
 */
export function occurrencesOf(
  entry: CalendarEntry,
  window: OccurrenceWindow,
): Occurrence[] {
  const length = entry.end.getTime() - entry.start.getTime();
  const overlaps = (start: Date): boolean =>
    start.getTime() < window.to.getTime() &&
    (start.getTime() + length > window.from.getTime() ||
      start.getTime() >= window.from.getTime());
  const occurrence = (start: Date): Occurrence => ({
    entry,
    start,
    end: new Date(start.getTime() + length),
  });
  if (!entry.recurrence || !isRecurrenceRule(entry.recurrence)) {
    return overlaps(entry.start) ? [occurrence(entry.start)] : [];
  }

  // The rule runs over wall times, as the event's zone shows them, so a
  // weekly 10:00 stays at 10:00 when the clocks change.
  const zone = entry.allDay ? "UTC" : (entry.timezone ?? "UTC");
  const startOf = (wall: WallTime): Date =>
    entry.allDay ? new Date(wallTimeAsUtc(wall)) : instantOf(wall, zone);
  const iterator = ICAL.Recur.fromString(entry.recurrence.trim()).iterator(
    new ICAL.Time(
      { ...wallTimeOf(entry.start, zone), isDate: entry.allDay },
      ICAL.Timezone.localTimezone,
    ),
  );
  const excluded = new Set(entry.excludedDates);
  const starts = Array.from(
    ruleTimes(
      iterator,
      (wall) => startOf(wall).getTime() < window.to.getTime(),
    ),
  )
    .filter((wall) => !excluded.has(utcDay(new Date(wallTimeAsUtc(wall)))))
    .map(startOf)
    .filter(overlaps);
  return starts.slice(0, window.limit ?? starts.length).map(occurrence);
}
