import { describe, expect, it } from "bun:test";
import { createMockLogger, waitUntil } from "@brains/test-utils";

import {
  type EmailImapConfig,
  type InboundEmailClient,
  type InboundEmailMailboxStatus,
  type InboundEmailSourceMessage,
} from "../src";
import {
  inboundEmailHeldRetryMs,
  InboundEmailSupervisor,
  type InboundEmailSleep,
} from "../src/inbound-supervisor";

const config: EmailImapConfig = {
  host: "imap.example.com",
  port: 993,
  user: "inbox-user",
  password: "inbox-password",
  mailbox: "INBOX",
  pollMode: "idle",
  pollIntervalMs: 25_000,
};

interface Timer {
  readonly milliseconds: number;
  readonly signal: AbortSignal;
  readonly fire: () => void;
}

/** A clock whose timers fire only when the test says so. */
function fakeClock(): { sleep: InboundEmailSleep; timers: Timer[] } {
  const timers: Timer[] = [];
  const sleep: InboundEmailSleep = (milliseconds, signal) =>
    new Promise<void>((resolve, reject) => {
      signal.addEventListener("abort", () => reject(signal.reason), {
        once: true,
      });
      timers.push({ milliseconds, signal, fire: resolve });
    });
  return { sleep, timers };
}

interface QuietMailbox {
  readonly client: InboundEmailClient;
  /** How many times the loop went back to waiting for mail. */
  readonly waits: () => number;
  /** A new email arrives: the current wait ends. */
  readonly deliver: () => void;
}

/**
 * A mailbox where nothing arrives on its own: like IMAP IDLE, the wait
 * settles only for a new email, a wake, or an abort.
 */
function quietMailbox(): QuietMailbox {
  let waits = 0;
  let deliver = (): void => undefined;
  const client: InboundEmailClient = {
    connect: async (): Promise<void> => undefined,
    selectMailbox: async (): Promise<InboundEmailMailboxStatus> => ({
      uidValidity: "1",
      uidNext: 1,
    }),
    findFirstUidSince: async (): Promise<number | undefined> => undefined,
    fetchMessages: async function* (): AsyncGenerator<
      InboundEmailSourceMessage,
      void,
      unknown
    > {},
    waitForChanges: (signal, wake): Promise<void> =>
      new Promise<void>((resolve, reject) => {
        waits += 1;
        deliver = resolve;
        wake?.addEventListener("abort", () => resolve(), { once: true });
        signal.addEventListener("abort", () => reject(signal.reason), {
          once: true,
        });
      }),
    disconnect: async (): Promise<void> => undefined,
  };
  return { client, waits: () => waits, deliver: () => deliver() };
}

function supervise(options: {
  mailbox: QuietMailbox;
  sleep: InboundEmailSleep;
  /** Whether each intake, in order, ends held; past the list, none does. */
  heldAfterIntake: boolean[];
  processedPerIntake?: number[];
}): { supervisor: InboundEmailSupervisor; intakes: () => number } {
  let intakes = 0;
  let held = false;
  const supervisor = new InboundEmailSupervisor({
    config,
    createClient: (): InboundEmailClient => options.mailbox.client,
    intake: async (): Promise<number> => {
      held = options.heldAfterIntake[intakes] ?? false;
      const processed = options.processedPerIntake?.[intakes] ?? 0;
      intakes += 1;
      return processed;
    },
    isHeld: (): boolean => held,
    logger: createMockLogger(),
    sleep: options.sleep,
  });
  return { supervisor, intakes: () => intakes };
}

describe("inbound email held-mail retry", () => {
  it("retries a held email without any new email arriving", async () => {
    const mailbox = quietMailbox();
    const clock = fakeClock();
    const { supervisor, intakes } = supervise({
      mailbox,
      sleep: clock.sleep,
      heldAfterIntake: [true, true, false],
    });

    await supervisor.start();
    await waitUntil(() => clock.timers.length === 1, "the first retry timer");
    expect(intakes()).toBe(1);

    clock.timers[0]?.fire();
    await waitUntil(() => clock.timers.length === 2, "the second retry timer");
    expect(intakes()).toBe(2);

    clock.timers[1]?.fire();
    await waitUntil(() => mailbox.waits() === 3, "the wait after the retry");
    expect(intakes()).toBe(3);
    // The email went through: the loop waits for mail again, with no timer.
    expect(clock.timers.map((timer) => timer.milliseconds)).toEqual([
      inboundEmailHeldRetryMs(0),
      inboundEmailHeldRetryMs(1),
    ]);
    // A timer that fired ends the wait it raced, so no wait is left behind.
    expect(clock.timers.every((timer) => timer.signal.aborted)).toBe(true);

    await supervisor.stop();
  });

  it("sets no timer while nothing is held", async () => {
    const mailbox = quietMailbox();
    const clock = fakeClock();
    const { supervisor, intakes } = supervise({
      mailbox,
      sleep: clock.sleep,
      heldAfterIntake: [false, false],
    });

    await supervisor.start();
    await waitUntil(() => mailbox.waits() === 1, "the first wait");
    mailbox.deliver();
    await waitUntil(() => mailbox.waits() === 2, "the second wait");

    expect(intakes()).toBe(2);
    expect(clock.timers).toEqual([]);

    await supervisor.stop();
  });

  it("cancels the retry timer when a new email ends the wait first", async () => {
    const mailbox = quietMailbox();
    const clock = fakeClock();
    const { supervisor, intakes } = supervise({
      mailbox,
      sleep: clock.sleep,
      heldAfterIntake: [true, false],
    });

    await supervisor.start();
    await waitUntil(() => clock.timers.length === 1, "the retry timer");
    mailbox.deliver();
    await waitUntil(() => mailbox.waits() === 2, "the wait after new mail");

    expect(intakes()).toBe(2);
    expect(clock.timers).toHaveLength(1);
    expect(clock.timers[0]?.signal.aborted).toBe(true);

    await supervisor.stop();
  });

  it("starts the backoff over once a retry gets an email through", async () => {
    const mailbox = quietMailbox();
    const clock = fakeClock();
    const { supervisor } = supervise({
      mailbox,
      sleep: clock.sleep,
      heldAfterIntake: [true, true, true, true],
      // The third intake gets one email through and stops at the next.
      processedPerIntake: [0, 0, 1, 0],
    });

    await supervisor.start();
    await waitUntil(() => clock.timers.length === 1, "the first retry timer");
    clock.timers[0]?.fire();
    await waitUntil(() => clock.timers.length === 2, "the second retry timer");
    clock.timers[1]?.fire();
    await waitUntil(() => clock.timers.length === 3, "the third retry timer");

    expect(clock.timers.map((timer) => timer.milliseconds)).toEqual([
      inboundEmailHeldRetryMs(0),
      inboundEmailHeldRetryMs(1),
      inboundEmailHeldRetryMs(0),
    ]);

    await supervisor.stop();
  });

  it("caps the held-mail retry backoff at five minutes", () => {
    expect(inboundEmailHeldRetryMs(0)).toBe(5_000);
    expect(inboundEmailHeldRetryMs(1)).toBe(10_000);
    expect(inboundEmailHeldRetryMs(5)).toBe(160_000);
    expect(inboundEmailHeldRetryMs(6)).toBe(300_000);
    expect(inboundEmailHeldRetryMs(1_000)).toBe(300_000);
  });

  it("stops a held wait promptly", async () => {
    const mailbox = quietMailbox();
    const clock = fakeClock();
    const { supervisor, intakes } = supervise({
      mailbox,
      sleep: clock.sleep,
      heldAfterIntake: [true, true],
    });

    await supervisor.start();
    await waitUntil(() => clock.timers.length === 1, "the retry timer");
    await supervisor.stop();

    expect(clock.timers[0]?.signal.aborted).toBe(true);
    expect(supervisor.isRunning()).toBe(false);
    expect(intakes()).toBe(1);
  });

  it("starts once connected, leaving the backlog to the loop", async () => {
    const mailbox = quietMailbox();
    const clock = fakeClock();
    let finishBacklog = (): void => undefined;
    const backlog = new Promise<void>((resolve) => {
      finishBacklog = resolve;
    });
    let intakes = 0;
    const supervisor = new InboundEmailSupervisor({
      config,
      createClient: (): InboundEmailClient => mailbox.client,
      intake: async (): Promise<number> => {
        intakes += 1;
        await backlog;
        return 0;
      },
      isHeld: (): boolean => false,
      logger: createMockLogger(),
      sleep: clock.sleep,
    });

    // Resolves while the backlog is still being read.
    await supervisor.start();
    expect(supervisor.isConnected()).toBe(true);
    await waitUntil(() => intakes === 1, "the backlog intake to begin");
    expect(mailbox.waits()).toBe(0);

    finishBacklog();
    await waitUntil(() => mailbox.waits() === 1, "the wait after the backlog");
    await supervisor.stop();
  });
});
