const DAY_MS = 24 * 60 * 60 * 1000;

function weekdayOf(day: Date): string {
  return day.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
}

/** A UTC day as "October 31, 2026 (2026-10-31)": as a reply writes it, and as
 * a tool takes it. */
function writtenDate(day: Date): string {
  const written = day.toLocaleDateString("en-US", {
    dateStyle: "long",
    timeZone: "UTC",
  });
  return `${written} (${day.toISOString().slice(0, 10)})`;
}

/**
 * Today, and each weekday's coming date. Without them the model dates
 * "Friday" or "next week" from its training. Told only to look forward, it
 * still read "by Friday" on a Saturday as the day before. Given only the
 * dates, it put January 1 on last year's weekday, in replies and in what it
 * saved: hence each date written both ways, and first the weekday the message
 * names, then what the new year moves.
 */
export function dateInstructions(now: Date, message = ""): string {
  const week = Array.from(
    { length: 7 },
    (_, offset) => new Date(now.getTime() + offset * DAY_MS),
  );
  return [
    `Today is ${weekdayOf(now)}, ${writtenDate(now)}, UTC.`,
    ...week
      .filter((day) => namedWeekdays(message).has(day.getUTCDay()))
      .map((day) => `The coming ${weekdayOf(day)} is ${writtenDate(day)}.`),
    newYearInstruction(now),
    'Resolve relative dates ("Friday", "next week") from it.',
    lastWeekInstruction(now),
    'A bare weekday ("Friday", "by Friday") is its next date on or after today, never a past one.',
    ...week.map((day) => `${weekdayOf(day)} means ${writtenDate(day)}.`),
    "When you name a weekday with its date, copy the pair from this list; do not work it out.",
  ].join(" ");
}

/** The last whole week. On a Monday the model took the one before it. */
function lastWeekInstruction(now: Date): string {
  const sinceSunday = now.getUTCDay() || 7;
  const sunday = new Date(now.getTime() - sinceSunday * DAY_MS);
  const monday = new Date(sunday.getTime() - 6 * DAY_MS);
  return `"Last week" means Monday, ${writtenDate(monday)} through Sunday, ${writtenDate(sunday)}.`;
}

/** The coming January 1's weekday, against the one the model remembers. */
function newYearInstruction(now: Date): string {
  const yesterday = new Date(now.getTime() - DAY_MS);
  const year = yesterday.getUTCFullYear();
  const last = new Date(Date.UTC(year, 0, 1));
  const next = new Date(Date.UTC(year + 1, 0, 1));
  const shift = (next.getUTCDay() - last.getUTCDay() + 7) % 7;
  const before = new Date(next.getTime() - shift * DAY_MS);
  const day = (date: Date): string =>
    date.toLocaleDateString("en-US", { dateStyle: "long", timeZone: "UTC" });
  return `Weekdays shift every year. January 1 was a ${weekdayOf(last)} in ${year}, but ${day(next)} is a ${weekdayOf(next)} and the ${weekdayOf(last)} before it is ${day(before)}.`;
}

/** Each weekday's name in the languages people write to their brain in. */
const WEEKDAY_NAMES: ReadonlyMap<string, number> = new Map(
  ["en", "nl", "de", "fr", "es"].flatMap((language) =>
    Array.from({ length: 7 }, (_, weekday): [string, number] => [
      // January 1, 2023 was a Sunday, weekday 0.
      new Date(Date.UTC(2023, 0, 1 + weekday))
        .toLocaleDateString(language, { weekday: "long", timeZone: "UTC" })
        .toLowerCase(),
      weekday,
    ]),
  ),
);

function namedWeekdays(message: string): ReadonlySet<number> {
  const words = message.toLowerCase().match(/\p{L}+/gu) ?? [];
  return new Set(words.flatMap((word) => WEEKDAY_NAMES.get(word) ?? []));
}
