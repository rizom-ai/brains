import { describe, expect, it } from "bun:test";
import { formatAmount, parseAmount, sumAmounts } from "../src/amount";

describe("reading an amount as one sum", () => {
  it.each([
    ["€60k", { currency: "EUR", value: 60_000 }],
    ["€60K", { currency: "EUR", value: 60_000 }],
    ["€ 60k", { currency: "EUR", value: 60_000 }],
    ["€2.5k", { currency: "EUR", value: 2_500 }],
    ["€150,000", { currency: "EUR", value: 150_000 }],
    ["€150.000", { currency: "EUR", value: 150_000 }],
    ["€1,250,000", { currency: "EUR", value: 1_250_000 }],
    ["€1.2M", { currency: "EUR", value: 1_200_000 }],
    ["€1m", { currency: "EUR", value: 1_000_000 }],
    ["€36000", { currency: "EUR", value: 36_000 }],
    ["$75k", { currency: "USD", value: 75_000 }],
    ["£40k", { currency: "GBP", value: 40_000 }],
    ["60k €", { currency: "EUR", value: 60_000 }],
    ["EUR 50,000", { currency: "EUR", value: 50_000 }],
    ["50k EUR", { currency: "EUR", value: 50_000 }],
    ["USD 75k", { currency: "USD", value: 75_000 }],
    ["  €60k  ", { currency: "EUR", value: 60_000 }],
    ["€60k.", { currency: "EUR", value: 60_000 }],
  ] as const)("reads %p", (written, expected) => {
    expect(parseAmount(written)).toEqual(expected);
  });

  it.each([
    // No currency: a number alone could be anything.
    "60k",
    "150000",
    // Ranges and bounds are not one sum.
    "≤ €50k",
    "≥ €50k",
    "< €50k",
    "up to €50k",
    "€20–50k",
    "€20k-€50k",
    "€20k to €50k",
    // A rate is not a sum.
    "€2.5k/month",
    "€2.5k per month",
    "€500 a week",
    // Something besides the money.
    "€25k + mentoring",
    "€20k + 6% equity",
    "6 months stipend",
    "6–12 months living expenses",
    "€25k and mentoring",
    "approx. €50k",
    "~€50k",
    // Two currencies, or none that is known.
    "€50k $20k",
    "¥50k",
    "€",
    "",
    "   ",
    "€0",
  ])("leaves %p unread", (written) => {
    expect(parseAmount(written)).toBeUndefined();
  });
});

describe("summing amounts", () => {
  it("sums per currency, the largest first, and counts what it could not read or was not written", () => {
    expect(
      sumAmounts([
        "€60k",
        "€150,000",
        "$75k",
        "≤ €50k",
        undefined,
        "€2.5k/month",
        "$25k",
        undefined,
      ]),
    ).toEqual({
      sums: [
        { currency: "EUR", value: 210_000 },
        { currency: "USD", value: 100_000 },
      ],
      unclear: 2,
      missing: 2,
    });
  });

  it("sums nothing when nothing reads as a sum", () => {
    expect(sumAmounts([])).toEqual({ sums: [], unclear: 0, missing: 0 });
    expect(sumAmounts(["6 months stipend"])).toEqual({
      sums: [],
      unclear: 1,
      missing: 0,
    });
  });
});

describe("writing a sum", () => {
  it.each([
    [{ currency: "EUR", value: 0 }, "€0"],
    [{ currency: "EUR", value: 900 }, "€900"],
    [{ currency: "EUR", value: 2_500 }, "€2.5k"],
    [{ currency: "EUR", value: 60_000 }, "€60k"],
    [{ currency: "EUR", value: 305_000 }, "€305k"],
    [{ currency: "EUR", value: 1_000_000 }, "€1M"],
    [{ currency: "EUR", value: 4_250_000 }, "€4.25M"],
    [{ currency: "USD", value: 75_000 }, "$75k"],
    [{ currency: "GBP", value: 40_000 }, "£40k"],
  ] as const)("writes %p as %p", (sum, written) => {
    expect(formatAmount(sum)).toBe(written);
  });
});
