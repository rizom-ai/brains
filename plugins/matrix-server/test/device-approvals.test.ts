import { describe, expect, it } from "bun:test";
import {
  DeviceApprovals,
  type SasLike,
  type VerificationRequestLike,
  type VerifierLike,
} from "../src/device-approvals";

/**
 * A verification request as matrix-js-sdk's looks from the brain's device:
 * the other device asks, the brain accepts, the other device starts the
 * emoji comparison (the verifier appears), and the result settles when both
 * sides confirm or either cancels.
 */
function request(options: { self?: boolean; deviceId?: string } = {}): {
  request: VerificationRequestLike;
  start(): void;
  accepted: () => boolean;
  confirmed: () => boolean;
  mismatched: () => boolean;
  cancelled: () => boolean;
} {
  let accepted = false;
  let confirmed = false;
  let mismatched = false;
  let cancelled = false;
  let showSas: ((sas: SasLike) => void) | undefined;
  let settle:
    { resolve: () => void; reject: (error: Error) => void } | undefined;
  const verifier: VerifierLike = {
    on: (_event, handler): void => {
      showSas = handler;
    },
    // The emoji show once the brain runs the verifier, as in matrix-js-sdk.
    verify: () =>
      new Promise<void>((resolve, reject) => {
        settle = { resolve, reject };
        queueMicrotask(() =>
          showSas?.({
            sas: {
              emoji: [
                ["🚀", "Rocket"],
                ["🐟", "Fish"],
              ],
            },
            confirm: async (): Promise<void> => {
              confirmed = true;
              settle?.resolve();
            },
            mismatch: (): void => {
              mismatched = true;
              settle?.reject(new Error("mismatch"));
            },
            cancel: (): void => {
              cancelled = true;
            },
          }),
        );
      }),
  };
  const fake: VerificationRequestLike = {
    isSelfVerification: options.self ?? true,
    otherDeviceId: options.deviceId ?? "PHONE",
    verifier: undefined,
    accept: async (): Promise<void> => {
      accepted = true;
    },
    cancel: async (): Promise<void> => {
      cancelled = true;
      settle?.reject(new Error("cancelled"));
    },
  };
  return {
    request: fake,
    start: (): void => {
      Object.assign(fake, { verifier });
    },
    accepted: () => accepted,
    confirmed: () => confirmed,
    mismatched: () => mismatched,
    cancelled: () => cancelled,
  };
}

const tick = (ms = 30): Promise<void> => new Promise((r) => setTimeout(r, ms));

function approvals(now = (): number => Date.now()): DeviceApprovals {
  return new DeviceApprovals({
    pollMs: 5,
    timeoutMs: 60_000,
    now,
    logger: { info: (): void => undefined, warn: (): void => undefined },
  });
}

describe("DeviceApprovals", () => {
  it("accepts a request from the person's own device and waits for them to compare emoji", async () => {
    const subject = approvals();
    const fake = request();

    subject.received("usr_ada", fake.request);
    await tick();
    expect(fake.accepted()).toBe(true);
    expect(subject.pending("usr_ada")).toBeUndefined();

    fake.start();
    await tick();
    expect(subject.pending("usr_ada")).toMatchObject({
      deviceId: "PHONE",
      emoji: [
        { symbol: "🚀", name: "Rocket" },
        { symbol: "🐟", name: "Fish" },
      ],
    });
  });

  it("completes the verification only when the person confirms the emoji match", async () => {
    const subject = approvals();
    const fake = request();
    subject.received("usr_ada", fake.request);
    fake.start();
    await tick();
    const pending = subject.pending("usr_ada");
    if (!pending) throw new Error("Expected a pending approval");
    expect(fake.confirmed()).toBe(false);

    await subject.confirm("usr_ada", pending.id);
    await tick();

    expect(fake.confirmed()).toBe(true);
    expect(subject.pending("usr_ada")).toBeUndefined();
  });

  it("refuses when the person says the emoji differ", async () => {
    const subject = approvals();
    const fake = request();
    subject.received("usr_ada", fake.request);
    fake.start();
    await tick();
    const pending = subject.pending("usr_ada");
    if (!pending) throw new Error("Expected a pending approval");

    await subject.decline("usr_ada", pending.id);
    await tick();

    expect(fake.mismatched()).toBe(true);
    expect(fake.confirmed()).toBe(false);
    expect(subject.pending("usr_ada")).toBeUndefined();
  });

  it("ignores requests from other people, and approvals are each person's own", async () => {
    const subject = approvals();
    const stranger = request({ self: false });

    subject.received("usr_ada", stranger.request);
    await tick();
    expect(stranger.accepted()).toBe(false);

    const fake = request();
    subject.received("usr_ada", fake.request);
    fake.start();
    await tick();
    const pending = subject.pending("usr_ada");
    if (!pending) throw new Error("Expected a pending approval");
    expect(subject.pending("usr_bob")).toBeUndefined();
    expect(
      await subject.confirm("usr_bob", pending.id).then(
        () => "ok",
        () => "refused",
      ),
    ).toBe("refused");
    expect(fake.confirmed()).toBe(false);
  });

  it("cancels a request nobody answers in time", async () => {
    let clock = 1_000;
    const subject = approvals(() => clock);
    const fake = request();
    subject.received("usr_ada", fake.request);
    fake.start();
    await tick();

    clock += 61_000;
    expect(subject.pending("usr_ada")).toBeUndefined();
    await tick();
    expect(fake.cancelled()).toBe(true);
    expect(fake.confirmed()).toBe(false);
  });
});
