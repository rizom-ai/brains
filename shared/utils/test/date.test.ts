import { describe, expect, it } from "bun:test";
import { formatShortDate } from "../src/date";

describe("formatShortDate", () => {
  it("writes a day as day and short month, as Studio writes every date", () => {
    expect(formatShortDate("2026-11-28")).toBe("28 Nov");
    expect(formatShortDate("2026-01-05T23:30:00.000Z")).toBe("5 Jan");
  });

  it("leaves text that is no date as written", () => {
    expect(formatShortDate("someday")).toBe("someday");
  });
});
