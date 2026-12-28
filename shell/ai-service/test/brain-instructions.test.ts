import { describe, expect, it } from "bun:test";
import { buildInstructions } from "../src/brain-instructions";

const identity = {
  name: "Team Brain",
  role: "Team memory",
  purpose: "Keep the team's work together",
  values: ["clarity"],
};

/** The instructions for a message sent on Monday, December 28, 2026. */
function onMonday(userText?: string): string {
  return buildInstructions(
    identity,
    "admin",
    undefined,
    undefined,
    undefined,
    undefined,
    false,
    new Date("2026-12-28T09:00:00.000Z"),
    undefined,
    userText,
  );
}

describe("brain instructions", () => {
  it("tell the agent today's date, so it can resolve relative dates", () => {
    const instructions = buildInstructions(
      identity,
      "trusted",
      undefined,
      undefined,
      undefined,
      undefined,
      false,
      new Date("2026-10-24T16:00:00.000Z"),
    );

    expect(instructions).toContain(
      "Today is Saturday, October 24, 2026 (2026-10-24), UTC.",
    );
  });

  // On a Saturday the model read "by Friday" as the day before, even when
  // told to look forward, so it gets the dates instead of the arithmetic.
  it("date each bare weekday forward from today, never into the past", () => {
    const instructions = buildInstructions(
      identity,
      "trusted",
      undefined,
      undefined,
      undefined,
      undefined,
      false,
      new Date("2026-10-31T16:00:00.000Z"),
    );

    expect(instructions).toContain(
      'A bare weekday ("Friday", "by Friday") is its next date on or after today, never a past one. Saturday means October 31, 2026 (2026-10-31). Sunday means November 1, 2026 (2026-11-01). Monday means November 2, 2026 (2026-11-02). Tuesday means November 3, 2026 (2026-11-03). Wednesday means November 4, 2026 (2026-11-04). Thursday means November 5, 2026 (2026-11-05). Friday means November 6, 2026 (2026-11-06).',
    );
  });

  // Left to work it out, the model took "last week" on a Monday for the week
  // before the one that had just ended, and reported that one's traffic.
  it.each([
    [
      "a Monday",
      "2026-12-28",
      "December 21, 2026 (2026-12-21) through Sunday, December 27, 2026 (2026-12-27)",
    ],
    [
      "a Sunday",
      "2026-12-27",
      "December 14, 2026 (2026-12-14) through Sunday, December 20, 2026 (2026-12-20)",
    ],
    [
      "a new year",
      "2027-01-06",
      "December 28, 2026 (2026-12-28) through Sunday, January 3, 2027 (2027-01-03)",
    ],
  ])("date last week as the last whole one, on %s", (_, today, week) => {
    const instructions = buildInstructions(
      identity,
      "admin",
      undefined,
      undefined,
      undefined,
      undefined,
      false,
      new Date(`${today}T16:00:00.000Z`),
    );

    expect(instructions).toContain(`"Last week" means Monday, ${week}.`);
  });

  // The model remembers January 1 as last year's weekday: in the last week of
  // 2026 it put "Thursday" on January 1, 2027, a Friday, and saved that date.
  it("tell which weekday the coming January 1 falls on", () => {
    const on = (day: string): string =>
      buildInstructions(
        identity,
        "trusted",
        undefined,
        undefined,
        undefined,
        undefined,
        false,
        new Date(`${day}T12:00:00.000Z`),
      );

    const lastWeek = on("2026-12-28");
    expect(lastWeek).toContain(
      "Thursday means December 31, 2026 (2026-12-31). Friday means January 1, 2027 (2027-01-01).",
    );
    const newYear =
      "January 1 was a Thursday in 2026, but January 1, 2027 is a Friday and the Thursday before it is December 31, 2026.";
    expect(lastWeek).toContain(newYear);
    expect(on("2027-01-01")).toContain(newYear);
    // A leap year moves it two days on.
    expect(on("2028-12-28")).toContain(
      "January 1 was a Saturday in 2028, but January 1, 2029 is a Monday and the Saturday before it is December 30, 2028.",
    );
  });

  // With every weekday listed, it still put "Thursday" on January 1 in some
  // replies. Told the one that was asked about, it did not.
  it.each([
    ["Check back on Thursday.", "The coming Thursday is December 31, 2026"],
    [
      "Zet de deadline op donderdag.",
      "The coming Thursday is December 31, 2026",
    ],
    ["Bis Mittwoch, bitte.", "The coming Wednesday is December 30, 2026"],
    ["On se voit vendredi ?", "The coming Friday is January 1, 2027"],
    ["Lo vemos el sábado.", "The coming Saturday is January 2, 2027"],
  ])("say the date of the weekday named in %p", (message, expected) => {
    expect(onMonday(message)).toContain(expected);
  });

  it("say each named weekday once, and nothing for a message without one", () => {
    const coming = (message?: string): number =>
      onMonday(message).split("The coming").length - 1;

    expect(coming("Monday or Friday? Friday is better.")).toBe(2);
    expect(coming("What is on the Board?")).toBe(0);
    expect(coming()).toBe(0);
  });

  // The system tools' Entity CRUD rules say how a write is confirmed; a second
  // copy here was resent on every step.
  // Told only in the tool rules that deletion is Admin-only, a Trusted
  // caller read the target before refusing; Public, told in its own line
  // that it cannot delete, never did.
  it("tell a Trusted caller it cannot delete, so it refuses without a lookup", () => {
    const instructions = buildInstructions(identity, "trusted");

    expect(instructions).toContain(
      "Trusted access cannot delete: refuse a delete request directly, without reading or searching for the target.",
    );
  });

  it("tell a Public caller to refuse unauthorized writes without a lookup", () => {
    const instructions = buildInstructions(identity, "public");

    expect(instructions).toContain(
      "Public access cannot write shared or private content.",
    );
    expect(instructions).toContain(
      "refuse immediately without searching or calling any tool.",
    );
  });

  it("separates general advice from member lookups without changing visitor grounding", () => {
    for (const level of ["trusted", "admin"] as const) {
      const instructions = buildInstructions(identity, level);
      expect(instructions).toContain(
        "general advice without searching personal records",
      );
      expect(instructions).toContain("run independent searches together");
    }
    expect(buildInstructions(identity, "public")).not.toContain(
      "general advice without searching",
    );
  });

  it("does not expand a member's local lookup across record types or out to peers", () => {
    for (const level of ["trusted", "admin"] as const) {
      const instructions = buildInstructions(identity, level);
      expect(instructions).toContain("one broad search per topic");
      expect(instructions).toContain("never ask peers for a local lookup");
    }
    expect(buildInstructions(identity, "public")).not.toContain(
      "never ask peers for a local lookup",
    );
  });

  it("grounds each requested detail in the right subject or event", () => {
    for (const level of ["trusted", "admin"] as const) {
      const instructions = buildInstructions(identity, level);
      expect(instructions).toContain(
        "only facts explicitly linked to the requested subject",
      );
      expect(instructions).toContain(
        "If asked only for one person's number, give just that number",
      );
      expect(instructions).toContain("Include all requested details");
      expect(instructions).toContain("omit unrequested contacts");
      expect(instructions).toContain(
        "Never transfer a date or time between events",
      );
      expect(instructions).toContain("label each missing detail as not stated");
    }
    expect(buildInstructions(identity, "public")).not.toContain(
      "If asked only for one person's number",
    );
  });

  it("leave write confirmation to the system tool rules", () => {
    const instructions = buildInstructions(identity, "admin");

    expect(instructions).not.toContain("confirmation in prose");
    expect(instructions).not.toContain("self-confirm");
    expect(instructions).toContain(
      "If a tool returns a permission denial, report it concisely",
    );
  });
});

describe("the anchor in the brain's instructions", () => {
  it("gives the email an anchor lists only among its links", () => {
    const instructions = buildInstructions(identity, "public", undefined, {
      name: "The Fourth",
      socialLinks: [
        { platform: "email", url: "mailto:hello@example.com" },
        { platform: "linkedin", url: "https://www.linkedin.com/company/x" },
      ],
    });
    expect(instructions).toContain("**Email:** hello@example.com");
  });

  it("names no email when the anchor gives none", () => {
    const instructions = buildInstructions(identity, "public", undefined, {
      name: "The Fourth",
    });
    expect(instructions).not.toContain("**Email:**");
  });
});
