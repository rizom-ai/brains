import { describe, expect, it } from "bun:test";
import { pageVisit } from "../src/page-visit";

const at = (time: string): Date => new Date(`2026-12-24T${time}:00.000Z`);

describe("a visit to a page", () => {
  it("finds nothing new the first time", () => {
    expect(pageVisit(null, at("09:00"))).toEqual({
      since: "2026-12-24T09:00:00.000Z",
      visitedAt: "2026-12-24T09:00:00.000Z",
    });
  });

  it("keeps what was new while the reader looks around", () => {
    const first = pageVisit(null, at("09:00"));
    const back = pageVisit(first, at("11:00"));
    expect(back.since).toBe("2026-12-24T09:00:00.000Z");
    // A view soon after is the same visit.
    expect(pageVisit(back, at("11:10"))).toEqual({
      since: "2026-12-24T09:00:00.000Z",
      visitedAt: "2026-12-24T11:10:00.000Z",
    });
  });

  it("moves the line once the reader has been away", () => {
    const back = pageVisit(pageVisit(null, at("09:00")), at("11:00"));
    expect(pageVisit(back, at("12:00")).since).toBe("2026-12-24T11:00:00.000Z");
  });
});
