import { describe, expect, it } from "bun:test";
import { aboutWait, guestRefusalOutcome } from "./guest-refusal";

describe("guestRefusalOutcome", () => {
  it("sends a conversation at its length to a new conversation", () => {
    const outcome = guestRefusalOutcome({ error: "conversation-limit" });
    expect(outcome.state).toBe("conversation-limit");
    expect(outcome.status).toContain("Start a new conversation");
    expect(outcome.waitSeconds).toBeUndefined();
  });

  it.each([
    ["visitor-busy", "still running"],
    ["deployment-busy", "still running"],
    ["visitor-rate-limit", "Too many questions"],
    ["deployment-rate-limit", "Too many questions"],
    ["network-busy", "from your network are still running"],
    ["network-rate-limit", "Too many questions came from your network"],
  ] as const)("pauses for %s until the time the brain gave", (error, words) => {
    const outcome = guestRefusalOutcome({ error, retryAfterSeconds: 90 });
    expect(outcome.state).toBe("paused");
    expect(outcome.waitSeconds).toBe(90);
    expect(outcome.status).toContain(words);
    expect(outcome.status).toContain("about 2 minutes");
  });

  it("closes for an allowance that is used up, with no time to wait for", () => {
    const outcome = guestRefusalOutcome({
      error: "budget-exhausted",
      retryAfterSeconds: 60,
    });
    expect(outcome.state).toBe("closed");
    expect(outcome.status).toContain("closed for now");
    expect(outcome.waitSeconds).toBeUndefined();
  });

  it.each([undefined, { error: "visitor-busy" } as const])(
    "reports a limit of some kind where no reason or no time is known",
    (refusal) => {
      const outcome = guestRefusalOutcome(refusal);
      expect(outcome.state).toBe("limit");
      expect(outcome.status).toContain("Nothing will be retried");
    },
  );
});

describe("aboutWait", () => {
  it.each([
    [1, "less than a minute"],
    [60, "less than a minute"],
    [61, "about 2 minutes"],
    [3540, "about 59 minutes"],
    [3600, "about 1 hour"],
    [86_280, "about 24 hours"],
  ])("words %d seconds as %s", (seconds, words) => {
    expect(aboutWait(seconds)).toBe(words);
  });
});
