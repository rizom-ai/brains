import { createMockShell } from "@brains/plugins/test";
import { describe, expect, it } from "bun:test";
import type { QueueEntry } from "chat";
import {
  WaitingMessages,
  createWaitingMessageStore,
  type WaitingMessageActions,
  type WaitingMessagesDeps,
} from "../src/waiting-messages";

const THREAD = "slack:C123:1712345678.000100";
const TTL = 1_000;

function queued(
  id: string,
  text: string,
  threadId = THREAD,
): QueueEntry["message"] {
  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- the queue reads no more of a message than this
  return { id, threadId, text } as QueueEntry["message"];
}

interface Suite {
  waiting: WaitingMessages;
  /** What the sender saw, in order: "+id" marked, "-id" unmarked, "!id" told. */
  seen: string[];
  warnings: string[];
  clock: { now: number };
  arrive(id: string, threadId?: string): Promise<number>;
  kept(): Promise<string[]>;
}

function setUp(
  overrides: Partial<Omit<WaitingMessagesDeps, "actions">> & {
    actions?: Partial<WaitingMessageActions>;
    runtimeState?: ReturnType<
      ReturnType<typeof createMockShell>["getRuntimeState"]
    >;
  } = {},
): Suite {
  const { actions, runtimeState, ...deps } = overrides;
  const seen: string[] = [];
  const warnings: string[] = [];
  const clock = { now: 0 };
  const store = createWaitingMessageStore(
    runtimeState ?? createMockShell().getRuntimeState(),
  );
  const note =
    (sign: string) =>
    async ({ messageId }: { messageId: string }): Promise<void> => {
      seen.push(`${sign}${messageId}`);
    };
  const waiting = new WaitingMessages({
    store,
    actions: {
      addReaction: note("+"),
      removeReaction: note("-"),
      reply: note("!"),
      ...actions,
    },
    bots: { slack: "slack" },
    expectsTurn: (): Promise<boolean> => Promise.resolve(true),
    now: (): number => clock.now,
    warn: (message): void => {
      warnings.push(message);
    },
    ...deps,
  });
  return {
    waiting,
    seen,
    warnings,
    clock,
    arrive: (id, threadId = THREAD) =>
      waiting.enqueue(
        THREAD,
        {
          enqueuedAt: clock.now,
          expiresAt: clock.now + TTL,
          message: queued(id, `text of ${id}`, threadId),
        },
        5,
      ),
    kept: async () =>
      (await store.list({ keyPrefix: "" })).map(({ value }) => value.messageId),
  };
}

/** Lets the work a message left in the background finish. */
const settle = (): Promise<void> => Bun.sleep(5);

async function drain(waiting: WaitingMessages): Promise<string[]> {
  const entry = await waiting.dequeue(THREAD);
  return entry ? [entry.message.id, ...(await drain(waiting))] : [];
}

describe("WaitingMessages", () => {
  it("marks a waiting message and unmarks it when it is picked up", async () => {
    const { waiting, seen, arrive, kept } = setUp();
    await arrive("one");
    await settle();
    expect(seen).toEqual(["+one"]);
    expect(await kept()).toEqual(["one"]);

    expect(await drain(waiting)).toEqual(["one"]);
    await settle();
    expect(seen).toEqual(["+one", "-one"]);
    expect(await kept()).toEqual([]);
  });

  it("sends no notice for the messages picked up together", async () => {
    const { waiting, seen, arrive } = setUp();
    await arrive("one");
    await arrive("two");
    await arrive("three");
    await settle();
    expect(await drain(waiting)).toEqual(["one", "two", "three"]);
    await settle();
    expect(seen.filter((entry) => entry.startsWith("!"))).toEqual([]);
    expect(seen.filter((entry) => entry.startsWith("-"))).toHaveLength(3);
  });

  it("tells the sender of the oldest message when a sixth pushes it out, once", async () => {
    const { waiting, seen, arrive, kept } = setUp();
    await ["1", "2", "3", "4", "5"].reduce<Promise<unknown>>(
      (previous, id) => previous.then(() => arrive(id)),
      Promise.resolve(),
    );
    await settle();
    expect(await arrive("6")).toBe(5);
    await settle();
    expect(seen.filter((entry) => entry.startsWith("!"))).toEqual(["!1"]);
    expect(seen).toContain("-1");
    expect((await kept()).sort()).toEqual(["2", "3", "4", "5", "6"]);

    expect(await drain(waiting)).toEqual(["2", "3", "4", "5", "6"]);
    await settle();
    expect(seen.filter((entry) => entry.startsWith("!"))).toEqual(["!1"]);
  });

  it("tells the sender of an expired message when the turn ends, not before", async () => {
    const { waiting, seen, clock, arrive, kept } = setUp();
    await arrive("late");
    clock.now = TTL + 1;
    await arrive("fresh");
    await settle();
    expect(seen).toEqual(["+late", "+fresh"]);

    const expired = await waiting.dequeue(THREAD);
    // Handed over past its time, so the SDK skips it too.
    expect(expired?.message.id).toBe("late");
    expect(expired?.expiresAt).toBeLessThan(clock.now);
    const picked = await waiting.dequeue(THREAD);
    expect(picked?.message.id).toBe("fresh");
    expect(picked?.expiresAt).toBe(Number.POSITIVE_INFINITY);
    await settle();
    expect(seen.slice(2).sort()).toEqual(["!late", "-fresh", "-late"]);
    expect(await kept()).toEqual([]);
  });

  it("answers the messages a stop left waiting on the next start, and forgets them", async () => {
    const runtimeState = createMockShell().getRuntimeState();
    const before = setUp({ runtimeState });
    await before.arrive("one");
    await before.arrive("two");
    await settle();
    before.waiting.close();
    expect(await before.waiting.dequeue(THREAD)).toBeNull();

    const after = setUp({ runtimeState });
    await after.waiting.answerLeftWaiting();
    expect(after.seen.sort()).toEqual(["!one", "!two", "-one", "-two"]);
    expect(await after.kept()).toEqual([]);

    await after.waiting.answerLeftWaiting();
    expect(after.seen).toHaveLength(4);
    expect(before.seen).toEqual(["+one", "+two"]);
  });

  it("does not take a message that is waiting now for one left behind", async () => {
    const { waiting, seen, arrive, kept } = setUp();
    await arrive("one");
    await settle();
    await waiting.answerLeftWaiting();
    expect(seen).toEqual(["+one"]);
    expect(await kept()).toEqual(["one"]);
  });

  it("leaves another bot's messages for that bot", async () => {
    const runtimeState = createMockShell().getRuntimeState();
    const before = setUp({ runtimeState, bots: { slack: "slack:T1:U1" } });
    await before.arrive("one");
    await settle();
    before.waiting.close();

    const other = setUp({ runtimeState, bots: { slack: "slack:T2:U2" } });
    await other.waiting.answerLeftWaiting();
    expect(other.seen).toEqual([]);
    expect(await other.kept()).toEqual(["one"]);
  });

  it("keeps a message whose notice the stop cut off", async () => {
    const reply = Promise.withResolvers<void>();
    const { waiting, clock, arrive, kept } = setUp({
      actions: { reply: () => reply.promise },
    });
    await arrive("one");
    clock.now = TTL + 1;
    await waiting.dequeue(THREAD);
    await settle();
    waiting.close();
    reply.reject(new Error("The connection closed"));
    await settle();
    expect(await kept()).toEqual(["one"]);
  });

  it("neither marks nor answers a message the brain only listens to", async () => {
    const { waiting, seen, clock, arrive, kept } = setUp({
      expectsTurn: () => Promise.resolve(false),
    });
    await arrive("chatter");
    await settle();
    expect(await kept()).toEqual([]);
    clock.now = TTL + 1;
    await waiting.dequeue(THREAD);
    await settle();
    expect(seen).toEqual([]);
  });

  it("does not mark a message picked up before it could be", async () => {
    const expected = Promise.withResolvers<boolean>();
    const { waiting, seen, arrive, kept } = setUp({
      expectsTurn: () => expected.promise,
    });
    await arrive("one");
    expect(await drain(waiting)).toEqual(["one"]);
    expected.resolve(true);
    await settle();
    expect(seen).toEqual([]);
    expect(await kept()).toEqual([]);
  });

  it("hands messages over when the platform refuses the reaction, and still sends the notice", async () => {
    const { waiting, seen, warnings, clock, arrive } = setUp({
      actions: {
        addReaction: () => Promise.reject(new Error("Missing permission")),
      },
    });
    await arrive("one");
    await settle();
    expect(await drain(waiting)).toEqual(["one"]);
    await arrive("two");
    await settle();
    clock.now = TTL + 1;
    expect((await waiting.dequeue(THREAD))?.message.id).toBe("two");
    await settle();
    // No reaction to take away again, and nothing posted for waiting.
    expect(seen).toEqual(["!two"]);
    expect(warnings).toEqual([
      "Could not mark a waiting message",
      "Could not mark a waiting message",
    ]);
  });

  it("hands messages over when they cannot be kept or replied to", async () => {
    const refuse = (): Promise<never> => Promise.reject(new Error("Refused"));
    const { waiting, warnings, clock, arrive } = setUp({
      store: { set: refuse, delete: refuse, list: refuse },
      actions: { reply: refuse },
    });
    await waiting.answerLeftWaiting();
    await arrive("one");
    clock.now = TTL + 1;
    await arrive("two");
    expect(await drain(waiting)).toEqual(["one", "two"]);
    await settle();
    expect(warnings).toContain("Could not read the waiting messages");
    expect(warnings).toContain("Could not keep a waiting message");
    expect(warnings).toContain(
      "Could not reply to a message that was left out",
    );
  });

  it("quotes only plain opening words", async () => {
    const replies: string[] = [];
    const { waiting, clock } = setUp({
      actions: {
        reply: async ({ excerpt }): Promise<void> => {
          replies.push(excerpt);
        },
      },
    });
    await waiting.enqueue(
      THREAD,
      {
        enqueuedAt: 0,
        expiresAt: TTL,
        message: queued(
          "one",
          `<!channel> **ask** @mira\n${"about it ".repeat(20)}`,
        ),
      },
      5,
    );
    clock.now = TTL + 1;
    await waiting.dequeue(THREAD);
    await settle();
    expect(replies[0]).toStartWith("!channel ask @\u200bmira about it about");
    expect(replies[0]).toEndWith("…");
  });
});
