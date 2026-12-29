import { describe, expect, it } from "bun:test";
import {
  countryName,
  shares,
  trafficHeadline,
} from "../src/lib/traffic-headline";

// One sentence on how the period went, against the one before.
describe("the Traffic headline", () => {
  it("counts readers over the period and compares them with the one before", () => {
    expect(
      trafficHeadline({
        period: "30",
        visits: 1240,
        change: 12,
        startDate: "2026-10-29",
      }),
    ).toBe(
      "1,240 readers in the last 30 days, 12% more than the month before.",
    );
    expect(
      trafficHeadline({
        period: "7",
        visits: 80,
        change: -5,
        startDate: "2026-11-21",
      }),
    ).toBe("80 readers in the last 7 days, 5% fewer than the week before.");
    expect(
      trafficHeadline({
        period: "90",
        visits: 3000,
        change: 0,
        startDate: "2026-08-30",
      }),
    ).toBe("3,000 readers in the last 90 days, as many as the 90 days before.");
  });

  it("says only the count when there is nothing to compare with", () => {
    expect(
      trafficHeadline({
        period: "30",
        visits: 1,
        change: null,
        startDate: "2026-10-29",
      }),
    ).toBe("1 reader in the last 30 days.");
    expect(
      trafficHeadline({
        period: "all",
        visits: 52,
        change: 40,
        startDate: "2026-10-01",
      }),
    ).toBe("52 readers since 1 Oct.");
  });
});

describe("shares of a whole", () => {
  it("are whole percentages of the total, largest first as given", () => {
    expect(
      shares(
        [
          { id: "a", count: 38 },
          { id: "b", count: 27 },
        ],
        100,
      ),
    ).toEqual([
      { id: "a", share: 38 },
      { id: "b", share: 27 },
    ]);
    expect(shares([{ id: "a", count: 1 }], 3)).toEqual([
      { id: "a", share: 33 },
    ]);
    expect(shares([{ id: "a", count: 0 }], 0)).toEqual([{ id: "a", share: 0 }]);
  });
});

describe("a country's name", () => {
  it("reads a region code as its English name, and keeps what it cannot read", () => {
    expect(countryName("NL")).toBe("Netherlands");
    expect(countryName("TW")).toBe("Taiwan");
    expect(countryName("XX")).toBe("XX");
    expect(countryName("unknown")).toBe("unknown");
  });
});
