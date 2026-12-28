import { z } from "@brains/utils/zod";

const WEEKDAYS = [
  "Sunday",
  "Monday",
  "Tuesday",
  "Wednesday",
  "Thursday",
  "Friday",
  "Saturday",
] as const;
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const DAY_MS = 24 * 60 * 60 * 1000;

type WeekdaySchema = z.ZodEnum<{
  Sunday: "Sunday";
  Monday: "Monday";
  Tuesday: "Tuesday";
  Wednesday: "Wednesday";
  Thursday: "Thursday";
  Friday: "Friday";
  Saturday: "Saturday";
}>;
export const weekdaySchema: WeekdaySchema = z.enum(WEEKDAYS);
export type Weekday = z.output<typeof weekdaySchema>;

/** A weekday with a date right after it, as "Friday (2027-01-01)",
 * "Friday, January 1, 2027" or "Friday 1 January". */
const month = MONTHS.join("|");
const DATED_WEEKDAY = new RegExp(
  `\\b(?<weekday>${WEEKDAYS.join("|")})[\\s,(*_]+(?:(?<iso>\\d{4}-\\d{2}-\\d{2})|(?:(?<monthFirst>${month}) (?<dayAfter>\\d{1,2})|(?<dayFirst>\\d{1,2}) (?<monthAfter>${month}))(?:,? (?<year>\\d{4}))?)`,
  "g",
);

function weekdayOf(day: Date): Weekday | undefined {
  return WEEKDAYS[day.getUTCDay()];
}

/** The date a match names; without a year, the one nearest to today. */
function datedOn(
  groups: Record<string, string | undefined>,
  today: Date,
): Date | undefined {
  if (groups["iso"]) return new Date(groups["iso"]);
  const monthIndex = MONTHS.indexOf(
    groups["monthFirst"] ?? groups["monthAfter"] ?? "",
  );
  const day = Number(groups["dayAfter"] ?? groups["dayFirst"]);
  if (groups["year"])
    return new Date(Date.UTC(Number(groups["year"]), monthIndex, day));
  return [-1, 0, 1]
    .map(
      (offset) =>
        new Date(Date.UTC(today.getUTCFullYear() + offset, monthIndex, day)),
    )
    .sort(
      (one, other) =>
        Math.abs(one.getTime() - today.getTime()) -
        Math.abs(other.getTime() - today.getTime()),
    )[0];
}

/** Each weekday in a reply that stands beside another day's date. */
export function mismatchedWeekdays(
  text: string,
  today: Date,
): { said: string; falls: Weekday }[] {
  return [...text.matchAll(DATED_WEEKDAY)].flatMap((match) => {
    const date = datedOn(match.groups ?? {}, today);
    const falls = date && weekdayOf(date);
    return falls && falls !== match.groups?.["weekday"]
      ? [{ said: match[0], falls }]
      : [];
  });
}

/** Whether a YYYY-MM-DD value is that weekday, from today to a week on. */
export function isComingWeekday(
  value: unknown,
  weekday: Weekday,
  today: string,
): boolean {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value))
    return false;
  const date = new Date(value);
  const ahead = (date.getTime() - new Date(today).getTime()) / DAY_MS;
  return weekdayOf(date) === weekday && ahead >= 0 && ahead <= 7;
}
