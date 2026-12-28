/**
 * Date utilities for API calls and data processing
 */

/**
 * Format a Date as YYYY-MM-DD string (ISO date without time)
 *
 * @example
 * toISODateString(new Date("2025-01-15T10:30:00Z")) // "2025-01-15"
 */
export function toISODateString(date: Date): string {
  const isoString = date.toISOString();
  return isoString.substring(0, isoString.indexOf("T"));
}

/**
 * Get yesterday's date
 *
 * @example
 * getYesterday() // Date object for yesterday
 */
export function getYesterday(): Date {
  const date = new Date();
  date.setDate(date.getDate() - 1);
  return date;
}

/**
 * Get a date N days ago
 *
 * @example
 * getDaysAgo(7) // Date object for 7 days ago
 */
export function getDaysAgo(days: number): Date {
  const date = new Date();
  date.setDate(date.getDate() - days);
  return date;
}

/**
 * Current Unix time in whole seconds (epoch / 1000, floored).
 *
 * @example
 * nowSeconds() // 1735732800
 */
export function nowSeconds(): number {
  return Math.floor(Date.now() / 1000);
}

const SHORT_MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];

/**
 * A day as "28 Nov", day first as Studio writes every date, read in UTC.
 * Text that is no date is returned as written.
 */
export function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getUTCDate()} ${SHORT_MONTHS[d.getUTCMonth()]}`;
}

/**
 * A day as "Friday 2027-01-01", for a person to check: a date that was meant
 * for another weekday shows. Text that is no date is returned as written.
 */
export function dateWithWeekday(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" })} ${iso}`;
}
