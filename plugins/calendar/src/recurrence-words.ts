const UNITS: Readonly<Record<string, string>> = {
  DAILY: "day",
  WEEKLY: "week",
  MONTHLY: "month",
  YEARLY: "year",
};

const WEEKDAYS: Readonly<Record<string, string>> = {
  MO: "Monday",
  TU: "Tuesday",
  WE: "Wednesday",
  TH: "Thursday",
  FR: "Friday",
  SA: "Saturday",
  SU: "Sunday",
};

/** The parts of a rule these words cover; a rule with others is shown as it is. */
const SPOKEN = new Set(["FREQ", "INTERVAL", "BYDAY", "COUNT", "WKST"]);

const listed = new Intl.ListFormat("en-GB", { type: "conjunction" });

/** How an event repeats, in words: "Every 2 weeks on Monday, 6 times". */
export function recurrenceWords(rule: string): string {
  const parts = new Map(
    rule
      .trim()
      .toUpperCase()
      .split(";")
      .map((part): [string, string] => {
        const [name = "", value = ""] = part.split("=");
        return [name, value];
      }),
  );
  const unit = UNITS[parts.get("FREQ") ?? ""];
  const days = (parts.get("BYDAY") ?? "").split(",").filter(Boolean);
  const names = days.flatMap((day) => WEEKDAYS[day] ?? []);
  if (
    !unit ||
    names.length !== days.length ||
    [...parts.keys()].some((name) => !SPOKEN.has(name))
  ) {
    return rule;
  }
  const every = Number(parts.get("INTERVAL") ?? "1");
  const count = parts.get("COUNT");
  return [
    every === 1 ? `Every ${unit}` : `Every ${every} ${unit}s`,
    ...(names.length > 0 ? [` on ${listed.format(names)}`] : []),
    ...(count ? [count === "1" ? ", once" : `, ${count} times`] : []),
  ].join("");
}
