import { describe, expect, it } from "bun:test";
import { instantOf, isTimeZone, wallTimeOf } from "../src/zone";

describe("time zones", () => {
  it("knows a zone from a name that is none", () => {
    expect(isTimeZone("Europe/Amsterdam")).toBe(true);
    expect(isTimeZone("W. Europe Standard Time")).toBe(false);
    expect(isTimeZone("")).toBe(false);
  });

  it("reads the wall time an instant has in a zone", () => {
    expect(
      wallTimeOf(new Date("2027-07-01T08:30:00Z"), "Europe/Amsterdam"),
    ).toEqual({
      year: 2027,
      month: 7,
      day: 1,
      hour: 10,
      minute: 30,
      second: 0,
    });
    expect(wallTimeOf(new Date("2027-01-01T23:30:00Z"), "Asia/Taipei")).toEqual(
      { year: 2027, month: 1, day: 2, hour: 7, minute: 30, second: 0 },
    );
  });

  it("finds the instant of a wall time, in winter and in summer", () => {
    const at = (month: number): string =>
      instantOf(
        { year: 2027, month, day: 15, hour: 10, minute: 0, second: 0 },
        "Europe/Amsterdam",
      ).toISOString();
    expect(at(1)).toBe("2027-01-15T09:00:00.000Z");
    expect(at(7)).toBe("2027-07-15T08:00:00.000Z");
  });

  it("moves a wall time the clocks skip to the hour after", () => {
    // 02:30 on 28 March 2027 does not exist in Amsterdam.
    expect(
      instantOf(
        { year: 2027, month: 3, day: 28, hour: 2, minute: 30, second: 0 },
        "Europe/Amsterdam",
      ).toISOString(),
    ).toBe("2027-03-28T01:30:00.000Z");
  });
});
