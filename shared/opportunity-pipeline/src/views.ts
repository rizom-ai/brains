import {
  OPEN_STATUSES,
  type OpportunityKind,
  type OpportunityStatus,
} from "./schema";

/** The part of an opportunity the pipeline views read. */
export interface OpportunityRow {
  readonly id: string;
  readonly title: string;
  readonly kind: OpportunityKind;
  readonly status: OpportunityStatus;
  readonly applicant: string;
  readonly deadline?: string | undefined;
  readonly decisionBy?: string | undefined;
}

/** A row in a view, with whether its date has already passed. */
export type DatedRow = OpportunityRow & {
  readonly date: string;
  readonly overdue: boolean;
};

/** A moment as the calendar date (UTC) the views compare against. */
export function today(now: Date = new Date()): string {
  return now.toISOString().slice(0, 10);
}

/** How far ahead "due" looks, in days. */
export const DUE_WINDOW_DAYS = 30;

/**
 * A deadline within this many days, or missed, is to act on now: the
 * agenda's first section and the count Home's Needs you takes.
 */
export const ACT_NOW_DAYS = 14;

function addDays(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

function byDate(a: DatedRow, b: DatedRow): number {
  return a.date.localeCompare(b.date);
}

/**
 * What is due: records not yet submitted or decided whose deadline falls
 * within the window, a missed one first and flagged, then soonest first.
 */
export function dueSoon(
  rows: readonly OpportunityRow[],
  today: string,
  windowDays: number = DUE_WINDOW_DAYS,
): DatedRow[] {
  const until = addDays(today, windowDays);
  return rows
    .filter((row) => OPEN_STATUSES.includes(row.status))
    .flatMap((row) =>
      row.deadline !== undefined && row.deadline <= until
        ? [{ ...row, date: row.deadline, overdue: row.deadline < today }]
        : [],
    )
    .sort(byDate);
}

/**
 * What we are waiting on: submitted records, the earliest expected
 * decision first, one past due flagged, and undated ones last.
 */
export function waitingOn(
  rows: readonly OpportunityRow[],
  today: string,
): DatedRow[] {
  const submitted = rows.filter((row) => row.status === "submitted");
  const dated = submitted
    .flatMap((row) =>
      row.decisionBy !== undefined
        ? [{ ...row, date: row.decisionBy, overdue: row.decisionBy < today }]
        : [],
    )
    .sort(byDate);
  const undated = submitted
    .filter((row) => row.decisionBy === undefined)
    .map((row) => ({ ...row, date: "", overdue: false }));
  return [...dated, ...undated];
}

/**
 * The date that matters for a record's status: its deadline while open, its
 * decision date once submitted. `days` is how far it is from today, negative
 * once missed; `soon` holds a date not yet missed within `soonDays`.
 */
export interface StatusDate {
  readonly field: "deadline" | "decisionBy";
  readonly date?: string;
  readonly days?: number;
  readonly overdue: boolean;
  readonly soon: boolean;
}

const DAY_MS = 86_400_000;

function daysBetween(from: string, to: string): number {
  return Math.round(
    (Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / DAY_MS,
  );
}

/** The date that matters for the row's status; none once it is decided. */
export function statusDate(
  row: Pick<OpportunityRow, "status" | "deadline" | "decisionBy">,
  today: string,
  soonDays: number,
): StatusDate | undefined {
  const field = OPEN_STATUSES.includes(row.status)
    ? "deadline"
    : row.status === "submitted"
      ? "decisionBy"
      : undefined;
  if (field === undefined) return undefined;
  const date = row[field];
  if (date === undefined) return { field, overdue: false, soon: false };
  const overdue = date < today;
  return {
    field,
    date,
    days: daysBetween(today, date),
    overdue,
    soon: !overdue && date <= addDays(today, soonDays),
  };
}
