import { describe, expect, it } from "bun:test";
import {
  dueSoon,
  statusDate,
  today as todayOf,
  waitingOn,
  type OpportunityRow,
} from "../src/views";

function row(
  id: string,
  status: OpportunityRow["status"],
  dates: Partial<Pick<OpportunityRow, "deadline" | "decisionBy">> = {},
): OpportunityRow {
  return { id, title: id, status, kind: "grant", applicant: "bv", ...dates };
}

const today = "2026-12-10";

describe("what is due", () => {
  it("holds open records whose deadline falls within 30 days, soonest first", () => {
    const due = dueSoon(
      [
        row("later", "in", { deadline: "2026-12-30" }),
        row("sooner", "watch", { deadline: "2026-12-15" }),
        row("edge", "drafting", { deadline: "2027-01-09" }),
        row("beyond", "in", { deadline: "2027-01-10" }),
        row("undated", "in"),
      ],
      today,
    );
    expect(due.map((entry) => entry.id)).toEqual(["sooner", "later", "edge"]);
  });

  it("leaves out records already submitted or decided", () => {
    const due = dueSoon(
      (["submitted", "won", "lost", "passed"] as const).map((status) =>
        row(status, status, { deadline: "2026-12-12" }),
      ),
      today,
    );
    expect(due).toEqual([]);
  });

  it("puts a missed deadline first, flagged", () => {
    const due = dueSoon(
      [
        row("soon", "in", { deadline: "2026-12-11" }),
        row("missed", "drafting", { deadline: "2026-12-01" }),
      ],
      today,
    );
    expect(due.map((entry) => [entry.id, entry.overdue])).toEqual([
      ["missed", true],
      ["soon", false],
    ]);
  });
});

describe("what we are waiting on", () => {
  it("holds submitted records, earliest expected decision first, undated last", () => {
    const waiting = waitingOn(
      [
        row("undated", "submitted"),
        row("feb", "submitted", { decisionBy: "2027-02-28" }),
        row("jan", "submitted", { decisionBy: "2027-01-15" }),
        row("not-submitted", "in", { decisionBy: "2027-01-01" }),
      ],
      today,
    );
    expect(waiting.map((entry) => entry.id)).toEqual(["jan", "feb", "undated"]);
  });

  it("flags a decision that is past due", () => {
    const [late] = waitingOn(
      [row("late", "submitted", { decisionBy: "2026-11-30" })],
      today,
    );
    expect(late?.overdue).toBe(true);
  });
});

describe("the date that matters for a status", () => {
  it("is the deadline while open, with how many days away it is", () => {
    for (const status of ["watch", "in", "drafting"] as const) {
      expect(
        statusDate(row("a", status, { deadline: "2026-12-30" }), today, 14),
      ).toEqual({
        field: "deadline",
        date: "2026-12-30",
        days: 20,
        overdue: false,
        soon: false,
      });
    }
  });

  it("is the decision date once submitted", () => {
    expect(
      statusDate(
        row("a", "submitted", {
          deadline: "2026-11-01",
          decisionBy: "2026-12-20",
        }),
        today,
        14,
      ),
    ).toEqual({
      field: "decisionBy",
      date: "2026-12-20",
      days: 10,
      overdue: false,
      soon: true,
    });
  });

  it("flags a missed date overdue, not soon", () => {
    expect(
      statusDate(row("a", "in", { deadline: "2026-12-07" }), today, 14),
    ).toMatchObject({ days: -3, overdue: true, soon: false });
    expect(
      statusDate(
        row("a", "submitted", { decisionBy: "2026-12-01" }),
        today,
        14,
      ),
    ).toMatchObject({ overdue: true, soon: false });
  });

  it("counts today and the last day of the window as soon", () => {
    expect(
      statusDate(row("a", "in", { deadline: today }), today, 14),
    ).toMatchObject({ days: 0, overdue: false, soon: true });
    expect(
      statusDate(row("a", "in", { deadline: "2026-12-24" }), today, 14),
    ).toMatchObject({ days: 14, soon: true });
    expect(
      statusDate(row("a", "in", { deadline: "2026-12-25" }), today, 14),
    ).toMatchObject({ days: 15, soon: false });
  });

  it("names the field and nothing more when the record holds no date", () => {
    expect(statusDate(row("a", "watch"), today, 14)).toEqual({
      field: "deadline",
      overdue: false,
      soon: false,
    });
    expect(statusDate(row("a", "submitted"), today, 14)).toEqual({
      field: "decisionBy",
      overdue: false,
      soon: false,
    });
  });

  it("has none once decided", () => {
    for (const status of ["won", "lost", "passed"] as const) {
      expect(
        statusDate(row("a", status, { deadline: "2026-12-12" }), today, 14),
      ).toBeUndefined();
    }
  });
});

describe("today", () => {
  it("is the moment's calendar date in UTC", () => {
    expect(todayOf(new Date("2026-12-10T23:30:00.000Z"))).toBe("2026-12-10");
  });
});
