import { describe, expect, it } from "bun:test";
import { createMemoryRuntimeStateNamespace } from "@brains/plugins/test";
import type {
  IRuntimeStateNamespace,
  IRuntimeStateStore,
  RuntimeStateScopeOptions,
} from "@brains/plugins";
import type { GuestTurnSettlement } from "@brains/contracts/chat";
import type { GuestHttpOptions } from "../src/guest-http";
import { guestDoor, type GuestDoor } from "./guest-door";

const unused = async (): Promise<never> => {
  throw new Error("Not part of asking a question");
};

/** Nothing ran, so nothing is held or charged and the visitor can ask again. */
async function expectNothingSpent(guest: GuestDoor): Promise<void> {
  expect(guest.calls).toBe(0);
  expect(guest.spend.heldMicroUsd).toBe(0);
  expect(guest.spend.chargedMicroUsd).toBe(0);
  expect(await guest.record()).toMatchObject({
    state: "failed",
    cost: { state: "known", microUsd: 0 },
  });
  guest.onStart = async (): Promise<void> => {};
  guest.onGet = async (): Promise<void> => {};
  const again = await guest.ask("second");
  expect(again.status).toBe(200);
  expect(await again.text()).toContain("Compost.");
}

describe("an admitted question that stops before the model is called", () => {
  it("costs nothing when its conversation cannot be started", async () => {
    const guest = await guestDoor();
    guest.onStart = async (): Promise<void> => {
      throw new Error("The database is locked");
    };
    expect((await guest.ask("first")).status).toBe(503);
    await expectNothingSpent(guest);
  });

  it("costs nothing when the owner's record cannot keep it", async () => {
    const guest = await guestDoor({}, withoutUsageUpdates());
    expect((await guest.ask("first")).status).toBe(503);
    expect(guest.calls).toBe(0);
    expect(guest.spend.heldMicroUsd).toBe(0);
    expect(guest.spend.chargedMicroUsd).toBe(0);
  });

  it("costs nothing when its conversation cannot be read back", async () => {
    const guest = await guestDoor();
    guest.onGet = async (): Promise<void> => {
      throw new Error("The database is locked");
    };
    expect((await guest.ask("first")).status).toBe(503);
    await expectNothingSpent(guest);
  });

  it("costs nothing when the visitor leaves before the answer starts", async () => {
    const guest = await guestDoor();
    const visit = new AbortController();
    guest.onGet = async (): Promise<void> => visit.abort();
    await (await guest.ask("first", visit.signal)).text();
    await expectNothingSpent(guest);
    const retried = await guest.ask("first");
    expect(await retried.json()).toMatchObject({ state: "interrupted" });
  });

  it("costs nothing when the site's words or subjects cannot be read", async () => {
    const failures: GuestHttpOptions[] = [
      { subjects: failingOnce() },
      { presentation: failingAfter(1) },
    ];
    await Promise.all(
      failures.map(async (options) => {
        const guest = await guestDoor(options);
        expect(await (await guest.ask("first")).text()).toContain(
          "Guest response unavailable",
        );
        await expectNothingSpent(guest);
      }),
    );
  });
});

const measured: GuestTurnSettlement = {
  usage: {
    modelCalls: 2,
    inputTokens: 1200,
    cachedInputTokens: 0,
    outputTokens: 80,
    reasoningTokens: 0,
    embeddingTokens: 0,
  },
  cost: { state: "known", microUsd: 4_000, pricing: "test" },
};
type Answer = Awaited<ReturnType<GuestDoor["chat"]>>;
const usage = { promptTokens: 1, completionTokens: 1, totalTokens: 2 };

describe("a question whose model call started", () => {
  it("is charged what it cost when the visitor leaves during it", async () => {
    const guest = await guestDoor();
    const visit = new AbortController();
    const writing = Promise.withResolvers<void>();
    // As the runtime does, a stopped call fails without a measured cost.
    guest.chat = async (_text, _id, _context, signal): Promise<Answer> => {
      visit.abort();
      await writing.promise;
      signal?.throwIfAborted();
      return { text: "Compost.", usage, guestSettlement: measured };
    };
    await (await guest.ask("first", visit.signal)).text();
    writing.resolve();
    await Bun.sleep(1);
    expect(guest.spend.heldMicroUsd).toBe(0);
    expect(guest.spend.chargedMicroUsd).toBe(4_000);
    expect(await guest.record()).toMatchObject({
      state: "completed",
      cost: { state: "known", microUsd: 4_000 },
    });
    // The answer was finished for them: asking again does not repeat it.
    expect(await (await guest.ask("first")).json()).toMatchObject({
      state: "completed",
    });
  });

  it("is charged what it cost when it fails, and tells the visitor it failed", async () => {
    const guest = await guestDoor();
    guest.chat = async (): Promise<Answer> => ({
      text: "",
      error: "PRIVATE provider detail",
      usage,
      guestSettlement: measured,
    });
    const answer = await (await guest.ask("first")).text();
    expect(answer).toContain("Guest response unavailable");
    expect(answer).not.toContain("PRIVATE");
    expect(guest.spend.heldMicroUsd).toBe(0);
    expect(guest.spend.chargedMicroUsd).toBe(4_000);
    expect(await guest.record()).toMatchObject({
      state: "failed",
      cost: { state: "known", microUsd: 4_000 },
    });
  });

  it("is charged the cap when nobody knows what it cost", async () => {
    const guest = await guestDoor();
    guest.chat = async (): Promise<never> => {
      throw new Error("The provider did not answer");
    };
    await (await guest.ask("first")).text();
    expect(guest.spend.heldMicroUsd).toBe(0);
    expect(guest.spend.chargedMicroUsd).toBe(100_000);
    expect(await guest.record()).toMatchObject({
      state: "failed",
      cost: { state: "unknown" },
    });
  });
});

/** A usage record that takes a question's place and then cannot admit it. */
function withoutUsageUpdates(): IRuntimeStateNamespace {
  const kept = createMemoryRuntimeStateNamespace();
  return {
    scoped: <T, TInput = T>(
      options: RuntimeStateScopeOptions<T, TInput>,
    ): IRuntimeStateStore<T, TInput> =>
      options.namespace === "web-chat.guest-usage.events"
        ? { ...kept.scoped(options), compareAndSet: unused }
        : kept.scoped(options),
  };
}

function failingAfter<T>(succeeding: number): () => Promise<T | undefined> {
  const calls = { made: 0 };
  return async () => {
    calls.made += 1;
    if (calls.made === succeeding + 1) throw new Error("Unreadable");
    return undefined;
  };
}

function failingOnce(): () => Promise<string[]> {
  const fail = failingAfter<string[]>(0);
  return async () => (await fail()) ?? [];
}
