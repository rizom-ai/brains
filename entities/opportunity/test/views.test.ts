import { describe, expect, it } from "bun:test";
import { dueSoon, waitingOn, type OpportunityRow } from "../src/lib/views";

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
