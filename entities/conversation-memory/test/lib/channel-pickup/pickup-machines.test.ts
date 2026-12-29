import { describe, expect, it } from "bun:test";
import { claimState } from "../../../src/lib/channel-pickup/claim-machine";
import {
  claimNotice,
  noticeState,
  settleNotice,
} from "../../../src/lib/channel-pickup/notice-machine";
import {
  passPickup,
  pickupState,
} from "../../../src/lib/channel-pickup/pickup-machine";

const now = new Date("2026-12-24T14:00:00.000Z");
const minutesAgo = (minutes: number): string =>
  new Date(now.getTime() - minutes * 60_000).toISOString();

describe("how far a conversation's pickup is", () => {
  const claim = { through: 4, jobId: "job-1", at: minutesAgo(1) };

  it("is read off the bookmark and the messages stored", () => {
    const stalled = { ...claim, at: minutesAgo(11) };
    expect(pickupState(null, 0, { now })).toBe("read");
    expect(pickupState(null, 1, { now })).toBe("behind");
    expect(pickupState({ processedThrough: 2, claim }, 4, { now })).toBe(
      "claimed",
    );
    expect(
      pickupState({ processedThrough: 2, claim: stalled }, 4, { now }),
    ).toBe("stalled");
  });

  it("moves on with everything else the bookmark holds", () => {
    const claimed = { processedThrough: 2, claim };
    const latest = { ...claimed, forget: ["$a"], rejected: ["card-1"] };
    expect(passPickup(latest, claimed, 4)).toEqual({
      processedThrough: 4,
      forget: ["$a"],
      rejected: ["card-1"],
    });
  });

  it("does not move on once another run took the claim over", () => {
    const claimed = { processedThrough: 2, claim };
    const latest = {
      processedThrough: 2,
      claim: { ...claim, at: now.toISOString() },
    };
    expect(passPickup(latest, claimed, 4)).toBeUndefined();
  });
});

describe("where a notice is", () => {
  const notice = { key: "1-2", cards: [] };

  it("is read off what is stored of it", () => {
    const failed = { ...notice, failedAt: minutesAgo(5) };
    expect(noticeState(notice, now)).toBe("pending");
    expect(noticeState(failed, now)).toBe("failed");
    expect(noticeState({ ...failed, postingAt: minutesAgo(1) }, now)).toBe(
      "posting",
    );
    expect(noticeState({ ...notice, postingAt: minutesAgo(3) }, now)).toBe(
      "lost",
    );
    expect(noticeState({ ...notice, postedMessageId: "$n" }, now)).toBe(
      "posted",
    );
  });

  it("records only what the drain that holds it says", () => {
    const held = claimNotice(notice, now);
    if (!held) throw new Error("Not claimed");
    expect(claimNotice(held, now)).toBeUndefined();
    expect(settleNotice(held, minutesAgo(3), { step: "fail" })).toBeUndefined();
    expect(settleNotice(held, now.toISOString(), { step: "fail" })).toEqual({
      ...notice,
      failedAt: now.toISOString(),
    });
  });
});

describe("how a picked up claim stands", () => {
  const stored = {
    contentHash: "a",
    metadata: { status: "superseded" as const },
  };

  it("is a person's once it no longer reads as the pickup wrote it", () => {
    expect(claimState(stored, "a")).toBe("superseded");
    expect(claimState(stored, "b")).toBe("personal");
    expect(claimState(stored, undefined)).toBe("personal");
    expect(claimState(null, "a")).toBe("removed");
  });
});
