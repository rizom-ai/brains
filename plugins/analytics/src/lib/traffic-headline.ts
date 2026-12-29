import { shortDate } from "./short-date";

/** The period Traffic shows: a listed number of days, or every recorded day. */
export type TrafficPeriod = "7" | "30" | "90" | "all";

const BEFORE: Record<Exclude<TrafficPeriod, "all">, string> = {
  "7": "the week before",
  "30": "the month before",
  "90": "the 90 days before",
};

/** How the period went, in one sentence, against the one before it. */
export function trafficHeadline(input: {
  period: TrafficPeriod;
  visits: number;
  /** The change on the period before, in whole percent; none without one. */
  change: number | null;
  startDate: string;
}): string {
  const readers = `${input.visits.toLocaleString("en-GB")} ${input.visits === 1 ? "reader" : "readers"}`;
  if (input.period === "all")
    return `${readers} since ${shortDate(input.startDate)}.`;
  const span = `${readers} in the last ${input.period} days`;
  if (input.change === null) return `${span}.`;
  const before = BEFORE[input.period];
  if (input.change === 0) return `${span}, as many as ${before}.`;
  return `${span}, ${Math.abs(input.change)}% ${input.change > 0 ? "more" : "fewer"} than ${before}.`;
}

/** Each count as a whole percentage of the total. */
export function shares<T extends { id: string; count: number }>(
  items: readonly T[],
  total: number,
): Array<{ id: string; share: number }> {
  return items.map((item) => ({
    id: item.id,
    share: total > 0 ? Math.round((item.count / total) * 100) : 0,
  }));
}

const regions = new Intl.DisplayNames(["en"], {
  type: "region",
  fallback: "code",
});

/** A two-letter region code as its English name; anything else as given. */
export function countryName(code: string): string {
  if (!/^[A-Z]{2}$/.test(code)) return code;
  try {
    return regions.of(code) ?? code;
  } catch {
    return code;
  }
}
