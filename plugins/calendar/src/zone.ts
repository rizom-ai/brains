/** A date and time as a clock in some zone shows it. */
export interface WallTime {
  readonly year: number;
  readonly month: number;
  readonly day: number;
  readonly hour: number;
  readonly minute: number;
  readonly second: number;
}

const formatters = new Map<string, Intl.DateTimeFormat>();

function formatterOf(timeZone: string): Intl.DateTimeFormat {
  const cached = formatters.get(timeZone);
  if (cached) return cached;
  const formatter = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
  });
  formatters.set(timeZone, formatter);
  return formatter;
}

/** Whether a name is an IANA time zone this runtime knows. */
export function isTimeZone(name: string): boolean {
  if (!name) return false;
  try {
    formatterOf(name);
    return true;
  } catch {
    return false;
  }
}

/** The wall time an instant has in a zone. */
export function wallTimeOf(instant: Date, timeZone: string): WallTime {
  const parts = Object.fromEntries(
    formatterOf(timeZone)
      .formatToParts(instant)
      .map((part) => [part.type, Number(part.value)]),
  );
  return {
    year: parts["year"] ?? 0,
    month: parts["month"] ?? 0,
    day: parts["day"] ?? 0,
    hour: parts["hour"] ?? 0,
    minute: parts["minute"] ?? 0,
    second: parts["second"] ?? 0,
  };
}

/** A wall time read as if it were UTC, in milliseconds. */
export function wallTimeAsUtc(wall: WallTime): number {
  return Date.UTC(
    wall.year,
    wall.month - 1,
    wall.day,
    wall.hour,
    wall.minute,
    wall.second,
  );
}

/** How far a zone is ahead of UTC at an instant, in milliseconds. */
export function offsetAt(instant: Date, timeZone: string): number {
  const whole = Math.floor(instant.getTime() / 1000) * 1000;
  return wallTimeAsUtc(wallTimeOf(new Date(whole), timeZone)) - whole;
}

/**
 * The instant a wall time names in a zone. A time the clocks skip is read
 * with the offset from before the change; one they repeat is its first.
 */
export function instantOf(wall: WallTime, timeZone: string): Date {
  const asUtc = wallTimeAsUtc(wall);
  const first = asUtc - offsetAt(new Date(asUtc), timeZone);
  const second = asUtc - offsetAt(new Date(first), timeZone);
  if (first === second) return new Date(first);
  // Around a change the two guesses differ: the one whose wall time reads
  // back is right, and a skipped time has none, so the earlier offset holds.
  const reads = (guess: number): boolean =>
    wallTimeAsUtc(wallTimeOf(new Date(guess), timeZone)) === asUtc;
  const right = [first, second].filter(reads);
  if (right.length > 0) return new Date(Math.min(...right));
  return new Date(Math.max(first, second));
}
