import {
  OPEN_STATUSES,
  type OpportunityKind,
  type OpportunityStatus,
} from "../schemas/opportunity";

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

/** How far ahead "due" looks, in days. */
export const DUE_WINDOW_DAYS = 30;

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
