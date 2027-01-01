import { DAY_MS, utcDay, type CalendarEntry, type Occurrence } from "./model";
import { seriesTimes, zoneOfSeries, type StepAllowance } from "./recurrence";
import { instantOf, wallTimeAsUtc, type WallTime } from "./zone";

export interface OccurrenceWindow {
  readonly from: Date;
  readonly to: Date;
  readonly limit?: number | undefined;
}

/**
 * When an entry happens within a window: once, or, for a repeating one, each
 * time its rule gives, at the same wall time in its zone. Throws when the
 * rule cannot be followed to the end of the window. A cancelled entry still
 * happens here; who lists decides whether to show it.
 */
export function occurrencesOf(
  entry: CalendarEntry,
  window: OccurrenceWindow,
  shared?: StepAllowance,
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
  if (!entry.recurrence) {
    return overlaps(entry.start) ? [occurrence(entry.start)] : [];
  }

  // The rule runs over wall times, as the event's zone shows them, so a
  // weekly 10:00 stays at 10:00 when the clocks change.
  const startOf = (wall: WallTime): Date =>
    entry.allDay
      ? new Date(wallTimeAsUtc(wall))
      : instantOf(wall, zoneOfSeries(entry));
  const excluded = new Set(entry.excludedDates);
  // A zone is less than a day from UTC: only times that near the window are
  // worked out in it.
  const starts = seriesTimes(
    entry,
    entry.recurrence,
    (wall) => wallTimeAsUtc(wall) < window.to.getTime() + DAY_MS,
    shared,
  )
    .filter(
      (wall) => wallTimeAsUtc(wall) + length + DAY_MS >= window.from.getTime(),
    )
    .filter((wall) => !excluded.has(utcDay(new Date(wallTimeAsUtc(wall)))))
    .map(startOf)
    .filter(overlaps);
  return starts.slice(0, window.limit ?? starts.length).map(occurrence);
}
