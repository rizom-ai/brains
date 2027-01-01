import ICAL from "ical.js";
import { truncateText } from "@brains/utils/string-utils";
import { z } from "@brains/utils/zod";
import type { CalendarEntry } from "./model";
import { wallTimeOf, type WallTime } from "./zone";

/** What the rule of a repeating event is followed from. */
export type Series = Pick<
  CalendarEntry,
  "start" | "allDay" | "timezone" | "recurrence"
>;

/** How far any rule is followed: five years of days, or far more months. */
const OWN_STEPS = 2_000;
/** How much further one that needs it is followed, to its second date. */
const TRIAL_STEPS = 50_000;
/** How much further one that needs it is followed, to list its dates. */
const LISTING_STEPS = 200_000;
/** What the rules of one calendar that need it may take together: some two thousand weekly events of ten years ago. */
const CALENDAR_STEPS = 10_000_000;
/** What finding the clock changes of one time zone may take. */
const ZONE_STEPS = 100_000;

const NO_DATE =
  "The calendar finds no next date that fits every part of the rule.";
const TOO_MANY = "It repeats too often to be followed this far.";

/** A rule that cannot be followed, and why, in words for whoever wrote it. */
class RuleError extends Error {}

/** A rule given up on: the steps it was allowed are spent. */
class SpentError extends RuleError {}

/** How many more steps a search for dates may take. */
export class StepAllowance {
  private left: number;
  private readonly spent: string;
  private readonly shared: StepAllowance | undefined;

  constructor(steps: number, spent: string = NO_DATE, shared?: StepAllowance) {
    this.left = steps;
    this.spent = spent;
    this.shared = shared;
  }

  /** A step is one day, month or weekday of a rule looked at. */
  spend(steps: number): void {
    this.left -= steps;
    // An interval too long to be a number of steps is too long as well.
    if (!(this.left >= 0)) throw new SpentError(this.spent);
    this.shared?.spend(steps);
  }
}

/** What the rules of one calendar share, so thousands of wrong ones end too. */
export function calendarAllowance(): StepAllowance {
  return new StepAllowance(CALENDAR_STEPS, TOO_MANY);
}

/**
 * Looks along a rule within the few steps every rule has for itself, and only
 * when those run out again with more of them, which a calendar's rules share:
 * those that are quickly followed never wait on one that is not.
 */
function lookAlong<T>(
  more: number,
  spent: string,
  shared: StepAllowance | undefined,
  look: (allowance: StepAllowance) => T,
): T {
  try {
    return look(new StepAllowance(OWN_STEPS));
  } catch (error) {
    if (!(error instanceof SpentError)) throw error;
    return look(new StepAllowance(more, spent, shared));
  }
}

interface SearchOptions {
  readonly rule: ICAL.Recur;
  readonly dtstart: ICAL.Time;
  readonly allowance: StepAllowance;
}

/**
 * The library's search for the dates of a rule, made to end. By itself it
 * looks for the next date until there is one, in one go on the thread the
 * whole brain runs on, so a rule no day fits stops the brain for good. Here
 * each way it moves on or compares takes from an allowance, and the search
 * ends when that is spent.
 */
class BoundedSearch extends ICAL.RecurIterator {
  // Set by fromData: the library's constructor calls it and searches at once.
  declare private allowance: StepAllowance;

  constructor(options: SearchOptions) {
    super(options);
  }

  override fromData(options: SearchOptions): void {
    this.allowance = options.allowance;
    super.fromData(options);
  }

  override check_contracting_rules(): boolean {
    this.allowance.spend(1);
    return super.check_contracting_rules();
  }

  override increment_monthday(days: number): void {
    this.allowance.spend(days);
    super.increment_monthday(days);
  }

  override increment_month(): void {
    this.allowance.spend(1);
    super.increment_month();
  }

  override increment_generic(
    by: number,
    unit: string,
    size: number,
    next: string,
  ): void {
    // A long interval is carried over to the days month by month.
    this.allowance.spend(by / size / 100);
    super.increment_generic(by, unit, size, next);
  }

  override expand_year_days(year: number): number {
    this.allowance.spend(10);
    return super.expand_year_days(year);
  }

  override expand_by_day(year: number): number[] {
    const days = super.expand_by_day(year);
    this.allowance.spend(days.length);
    return days;
  }

  override ruleDayOfWeek(
    ...weekday: Parameters<ICAL.RecurIterator["ruleDayOfWeek"]>
  ): ReturnType<ICAL.RecurIterator["ruleDayOfWeek"]> {
    this.allowance.spend(1);
    return super.ruleDayOfWeek(...weekday);
  }
}

/**
 * Bounds the rules by which a calendar's own time zone changes its clocks.
 * The library follows those by itself as soon as it is asked for an offset.
 */
export function boundZoneRules(zone: ICAL.Component): void {
  const allowance = new StepAllowance(ZONE_STEPS);
  zone.getAllSubcomponents().forEach((observance) => {
    const rule = observance.getFirstPropertyValue("rrule");
    if (!(rule instanceof ICAL.Recur)) return;
    rule.iterator = (dtstart): ICAL.RecurIterator =>
      new BoundedSearch({ rule, dtstart, allowance });
  });
}

/** What the library says is wrong, unless it tripped over it. */
function reasonOf(error: unknown): string {
  if (error instanceof Error && /^Same occurrence found/.test(error.message)) {
    return NO_DATE;
  }
  return error instanceof Error && !(error instanceof TypeError)
    ? `${error.message.replace(/\.$/, "")}.`
    : "A part of it has no value.";
}

const PROBLEM_LENGTH = 300;

/** Why a rule, or the event it is part of, could not be read or followed. */
export function problemOf(error: unknown): string {
  return truncateText(
    error instanceof RuleError ? error.message : reasonOf(error),
    PROBLEM_LENGTH,
  );
}

function parseRule(text: string): ICAL.Recur {
  if (!/(^|;)FREQ=/i.test(text)) {
    throw new RuleError("The rule names no FREQ, such as FREQ=WEEKLY.");
  }
  return ICAL.Recur.fromString(text.trim());
}

/** Why text does not read as a recurrence rule, for its field; nothing when it does. */
export function readingProblem(text: string): string | undefined {
  try {
    parseRule(text);
    return undefined;
  } catch (error) {
    return `${problemOf(error)} Write an iCalendar rule, such as FREQ=WEEKLY;BYDAY=MO or FREQ=MONTHLY;COUNT=6`;
  }
}

/**
 * Whether text is a recurrence rule ical.js reads, with a frequency. It may
 * still have no dates: a stored event with such a rule stays readable, so it
 * can be shown and corrected.
 */
export function isRecurrenceRule(text: string): boolean {
  return readingProblem(text) === undefined;
}

/** The end of a rule as its text has it, and as the library takes it apart. */
const UNTIL_FORMS: Record<"text" | "parsed", RegExp> = {
  text: /^(\d{4})(\d{2})(\d{2})(?:T(?:[01]\d|2[0-3])[0-5]\d[0-6]\dZ?)?$/,
  parsed: /^(\d{4})-(\d{2})-(\d{2})(?:T(?:[01]\d|2[0-3]):[0-5]\d:[0-6]\dZ?)?$/,
};

/** Refuses an end that is no day or time: the library reads any text as one. */
export function checkUntil(
  until: string,
  form: "text" | "parsed" = "text",
): void {
  const [whole, ...day] = UNTIL_FORMS[form].exec(until) ?? [];
  if (!whole || !z.iso.date().safeParse(day.join("-")).success) {
    throw new RuleError(
      "UNTIL is a day such as 20270601 or a time such as 20270601T215959Z, without dashes.",
    );
  }
}

/** The most days each month has. */
const MONTH_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

/** A weekday the rule counts past a number: 6MO is past five. */
function weekdayAbove(rule: ICAL.Recur, number: number): string | undefined {
  return rule
    .getComponent("BYDAY")
    .map(String)
    .find((day) => Math.abs(Number.parseInt(day, 10)) > number);
}

/** Reads a rule, and refuses one whose own parts show that it has no dates. */
function readRule(text: string): ICAL.Recur {
  const until = /(?:^|;)UNTIL=([^;]*)/i.exec(text)?.[1]?.trim();
  if (until !== undefined) checkUntil(until);
  const rule = parseRule(text);
  const months = rule.getComponent("BYMONTH").map(Number);
  const days = rule.getComponent("BYMONTHDAY").map(Number);
  const sixth = weekdayAbove(rule, 5);
  if (sixth && (rule.freq === "MONTHLY" || months.length > 0)) {
    throw new RuleError(
      `BYDAY=${sixth} never happens: a month has at most five of a weekday.`,
    );
  }
  const noSuchDay = months.every((month) =>
    days.every((day) => Math.abs(day) > (MONTH_DAYS[month - 1] ?? 0)),
  );
  if (months.length > 0 && days.length > 0 && noSuchDay) {
    throw new RuleError(
      `BYMONTH=${months.join(",")} has no day BYMONTHDAY=${days.join(",")}.`,
    );
  }
  return rule;
}

/** What is wrong with a rule such as FREQ=DAILY;BYDAY=1MO, meant for every first Monday. */
function countedWeekday(rule: ICAL.Recur): string | undefined {
  const day = weekdayAbove(rule, 0);
  if (!day || rule.freq === "MONTHLY" || rule.freq === "YEARLY") {
    return undefined;
  }
  return `BYDAY=${day} counts a weekday within a month or a year, which FREQ=${rule.freq} does not do. For that weekday of each month write FREQ=MONTHLY;BYDAY=${day}.`;
}

/** The zone whose clock a series follows. */
export function zoneOfSeries({ allDay, timezone }: Series): string {
  return allDay ? "UTC" : (timezone ?? "UTC");
}

function searchOf(
  series: Series,
  rule: ICAL.Recur,
  allowance: StepAllowance,
): BoundedSearch {
  return new BoundedSearch({
    rule,
    dtstart: new ICAL.Time(
      {
        ...wallTimeOf(series.start, zoneOfSeries(series)),
        isDate: series.allDay,
      },
      ICAL.Timezone.localTimezone,
    ),
    allowance,
  });
}

/** The rule's next time; none once it has run out, whatever its types say. */
function nextTime(search: BoundedSearch): ICAL.Time | undefined {
  return search.next();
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

/**
 * Why a series has no dates of its own; nothing when it has. It is followed
 * to its second date, or to its end when that is sooner: the library gives
 * the start of an event as its first date whether the rule fits it or not.
 */
export function seriesProblem(
  series: Series,
  shared?: StepAllowance,
): string | undefined {
  const { recurrence } = series;
  if (recurrence === undefined) return undefined;
  try {
    const rule = readRule(recurrence);
    return lookAlong(TRIAL_STEPS, NO_DATE, shared, (allowance) => {
      const search = searchOf(series, rule, allowance);
      if (rule.until && search.dtstart.compare(rule.until) > 0) {
        return "The rule ends before it starts: give a later UNTIL.";
      }
      const ends = rule.until !== null || rule.count === 1;
      const runs = nextTime(search) && (nextTime(search) ?? ends);
      return runs ? undefined : NO_DATE;
    });
  } catch (error) {
    return followingProblem(series, error);
  }
}

/** Why following a series failed: by the parts of its rule when they show it. */
export function followingProblem(
  { recurrence }: Pick<Series, "recurrence">,
  error: unknown,
): string {
  const counted =
    recurrence !== undefined && isRecurrenceRule(recurrence)
      ? countedWeekday(parseRule(recurrence))
      : undefined;
  return counted ?? problemOf(error);
}

/**
 * The wall times of a series in order, up to the first that is not `within`.
 * Throws when its rule cannot be followed that far.
 */
export function seriesTimes(
  series: Series,
  recurrence: string,
  within: (wall: WallTime) => boolean,
  shared?: StepAllowance,
): WallTime[] {
  const rule = readRule(recurrence);
  return lookAlong(LISTING_STEPS, TOO_MANY, shared, (allowance) => {
    const search = searchOf(series, rule, allowance);
    const done = { value: undefined, done: true } as const;
    const times: Iterable<WallTime> = {
      [Symbol.iterator]: () => ({
        next: (): IteratorResult<WallTime, undefined> => {
          allowance.spend(1);
          const time = nextTime(search);
          // Without an end it only runs out when there is no date to find.
          if (!time && !rule.isFinite()) throw new RuleError(NO_DATE);
          const wall = time && wallOf(time);
          return wall && within(wall) ? { value: wall, done: false } : done;
        },
      }),
    };
    return Array.from(times);
  });
}

/** The parts a rule is made of (RFC 5545). */
const PARTS = new Set([
  "FREQ",
  "UNTIL",
  "COUNT",
  "INTERVAL",
  "BYSECOND",
  "BYMINUTE",
  "BYHOUR",
  "BYDAY",
  "BYMONTHDAY",
  "BYYEARDAY",
  "BYWEEKNO",
  "BYMONTH",
  "BYSETPOS",
  "WKST",
]);

/**
 * Why a rule someone writes for an event is refused: it is no rule, has no
 * dates, or would be read as something its writer did not mean.
 */
export function writtenProblem(series: Series): string | undefined {
  const { recurrence } = series;
  if (recurrence === undefined) return undefined;
  const other = recurrence
    .split(";")
    .map((part) => part.split("=")[0]?.trim() ?? "")
    .find((name) => name !== "" && !PARTS.has(name.toUpperCase()));
  if (other !== undefined) {
    return `${truncateText(other, 40)} is no part of an iCalendar rule, such as FREQ=WEEKLY;BYDAY=MO.`;
  }
  const none = /(?:^|;)(COUNT|INTERVAL)=0*(?:;|$)/i.exec(recurrence)?.[1];
  if (none) return `${none.toUpperCase()} is at least 1.`;
  const unread = readingProblem(recurrence);
  if (unread) return `${unread}.`;
  return (
    seriesProblem(series) ??
    // FREQ=WEEKLY;BYDAY=1MO has dates, every Monday: not what was meant.
    countedWeekday(parseRule(recurrence))
  );
}
