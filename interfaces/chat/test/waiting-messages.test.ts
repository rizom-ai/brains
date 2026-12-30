import { createMockShell } from "@brains/plugins/test";
import {
  INSTANCE_BEAT_MS,
  INSTANCE_STALE_MS,
} from "@brains/utils/live-instances";
import { describe, expect, it } from "bun:test";
import type { QueueEntry } from "chat";
import {
  LEAVE_NOTICES_MS,
  LEAVE_TURN_MS,
  YIELD_MS,
  WaitingMessages,
  createWaitingMessageStores,
  type WaitingMessageActions,
  type WaitingMessageStores,
  type WaitingMessagesDeps,
} from "../src/waiting-messages";

const THREAD = "slack:C123:1712345678.000100";
const TTL = 1_000;

function queued(
  id: string,
  text: string,
  threadId = THREAD,
  userId = "U-ONE",
): QueueEntry["message"] {
  // eslint-disable-next-line @typescript-eslint/consistent-type-assertions -- the queue reads no more of a message than this
  return { id, threadId, text, author: { userId } } as QueueEntry["message"];
}

type RuntimeState = ReturnType<
  ReturnType<typeof createMockShell>["getRuntimeState"]
>;

interface Suite {
  waiting: WaitingMessages;
  stores: WaitingMessageStores;
  /** What the sender saw, in order: "+id" marked, "-id" unmarked, "!id" told. */
  seen: string[];
  warnings: string[];
  clock: { now: number };
  arrive(id: string, threadId?: string, userId?: string): Promise<number>;
  kept(): Promise<string[]>;
  /** What the instance does each time its timer fires. */
  beat(): Promise<void>;
  /** Lets every wait of this length pass. */
  pass(ms: number): Promise<void>;
}

function setUp(
  overrides: Partial<Omit<WaitingMessagesDeps, "actions" | "stores">> & {
    actions?: Partial<WaitingMessageActions>;
    stores?: Partial<WaitingMessageStores>;
    runtimeState?: RuntimeState;
    clock?: { now: number };
    seen?: string[];
  } = {},
): Suite {
  const {
    actions,
    stores: replaced,
    runtimeState = createMockShell().getRuntimeState(),
    clock = { now: 0 },
    seen = [],
    ...deps
  } = overrides;
  const warnings: string[] = [];
  const timers = new Set<() => void>();
  const waits: { ms: number; resolve: () => void }[] = [];
  const stores = { ...createWaitingMessageStores(runtimeState), ...replaced };
  const note =
    (sign: string) =>
    async ({ messageId }: { messageId: string }): Promise<undefined> => {
      seen.push(`${sign}${messageId}`);
    };
  const waiting = new WaitingMessages({
    stores,
    actions: {
      addReaction: note("+"),
      removeReaction: note("-"),
      reply: note("!"),
      ...actions,
    },
    instance: "one",
    bots: { slack: "slack" },
    expectsTurn: (): Promise<boolean> => Promise.resolve(true),
    now: (): number => clock.now,
    wait: (ms): Promise<void> =>
      new Promise((resolve) => waits.push({ ms, resolve })),
    every: (_ms, run): (() => void) => {
      timers.add(run);
      return (): void => {
        timers.delete(run);
      };
    },
    warn: (message): void => {
      warnings.push(message);
    },
    ...deps,
  });
  return {
    waiting,
    stores,
    seen,
    warnings,
    clock,
    arrive: (id, threadId = THREAD, userId) =>
      waiting.enqueue(
        THREAD,
        {
          enqueuedAt: clock.now,
          expiresAt: clock.now + TTL,
          message: queued(id, `text of ${id}`, threadId, userId),
        },
        5,
      ),
    kept: async () =>
      (await stores.waiting.list({ keyPrefix: "" })).map(
        ({ value }) => value.messageId,
      ),
    beat: async (): Promise<void> => {
      timers.forEach((run) => run());
      await settle();
    },
    pass: async (ms): Promise<void> => {
      waits
        .filter((wait) => wait.ms === ms)
        .forEach(({ resolve }) => resolve());
      await settle();
    },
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

  it("hands over one person's messages at a time, in the order they came", async () => {
    const { waiting, seen, arrive, kept } = setUp({
      expectsTurn: async ({ id }) => !id.startsWith("chatter"),
    });
    await arrive("chatter-1", THREAD, "U-THREE");
    await arrive("ada-1", THREAD, "U-ADA");
    await arrive("ada-2", THREAD, "U-ADA");
    await arrive("chatter-2", THREAD, "U-GIL");
    await arrive("gil-1", THREAD, "U-GIL");
    await settle();

    expect(await drain(waiting)).toEqual([
      "chatter-1",
      "ada-1",
      "ada-2",
      "chatter-2",
    ]);
    await settle();
    // Still waiting while the first turn runs, and kept if the brain stops.
    expect(seen).not.toContain("-gil-1");
    expect(await kept()).toEqual(["gil-1"]);

    await arrive("ada-3", THREAD, "U-ADA");
    expect(await drain(waiting)).toEqual(["gil-1"]);
    expect(await drain(waiting)).toEqual(["ada-3"]);
    expect(await drain(waiting)).toEqual([]);
    await settle();
    expect(seen.filter((entry) => entry.startsWith("!"))).toEqual([]);
    expect(await kept()).toEqual([]);
  });

  it("keeps two people apart when it cannot yet tell who wants an answer", async () => {
    const { waiting, arrive } = setUp({
      expectsTurn: () => Promise.withResolvers<boolean>().promise,
    });
    await arrive("ada", THREAD, "U-ADA");
    await arrive("gil", THREAD, "U-GIL");
    expect(await drain(waiting)).toEqual(["ada"]);
    expect(await drain(waiting)).toEqual(["gil"]);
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

  it("does not take a message that is waiting now for one left behind", async () => {
    const { waiting, seen, arrive, kept } = setUp();
    await arrive("one");
    await settle();
    await waiting.start();
    await waiting.answerLeftWaiting();
    await settle();
    expect(seen).toEqual(["+one"]);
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
      stores: {
        waiting: {
          set: refuse,
          setIfNotExists: refuse,
          compareAndSet: refuse,
          delete: refuse,
          list: refuse,
        },
      },
      actions: { reply: refuse },
    });
    await waiting.start();
    await waiting.answerLeftWaiting();
    await arrive("one");
    clock.now = TTL + 1;
    await arrive("two");
    expect(await drain(waiting)).toEqual(["one", "two"]);
    await settle();
    expect(warnings).toContain("Could not answer for a crashed instance");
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

describe("two instances of a brain, side by side in a deploy", () => {
  interface Pair {
    /** What the senders saw of each instance. */
    old: Suite;
    next: Suite;
    another(instance: string): Suite;
    clock: { now: number };
  }
  const setUpPair = async (
    oldOverrides: Parameters<typeof setUp>[0] = {},
  ): Promise<Pair> => {
    const shared = {
      runtimeState: createMockShell().getRuntimeState(),
      clock: { now: 0 },
      bots: { discord: "discord:1", slack: "slack" },
    };
    const another = (instance: string): Suite => setUp({ ...shared, instance });
    const old = setUp({ ...shared, instance: "old", ...oldOverrides });
    await old.waiting.start();
    return { old, next: another("next"), another, clock: shared.clock };
  };
  const connect = async ({ waiting }: Suite): Promise<void> => {
    await waiting.start();
    await waiting.answerLeftWaiting();
    await settle();
  };
  /** The time passes in beats of the instances that are alive. */
  const live = async (
    clock: { now: number },
    beats: number,
    suites: Suite[],
  ): Promise<void> => {
    if (beats === 0) return;
    clock.now += INSTANCE_BEAT_MS;
    await suites.reduce(
      (previous, suite) => previous.then(() => suite.beat()),
      Promise.resolve(),
    );
    await live(clock, beats - 1, suites);
  };
  const told = ({ seen }: Suite): string[] =>
    seen.filter((entry) => entry.startsWith("!")).sort();

  it("sends no notice for a message whose instance still runs", async () => {
    const { old, next, clock } = await setUpPair();
    await old.arrive("one");
    await settle();
    await connect(next);
    await live(clock, 30, [old, next]);
    expect(next.seen).toEqual([]);
    expect(old.seen).toEqual(["+one"]);
    expect(await old.kept()).toEqual(["one"]);
  });

  it("has an instance that is leaving take nothing over, until it runs again", async () => {
    const { old, next, clock } = await setUpPair();
    await old.arrive("one");
    await settle();
    // The old one crashed long ago, and the next one is on its way out.
    clock.now += 30 * INSTANCE_BEAT_MS;
    await next.waiting.leave();
    await next.waiting.answerLeftWaiting();
    await settle();
    expect(told(next)).toEqual([]);
    expect(await old.kept()).toEqual(["one"]);

    await connect(next);
    expect(told(next)).toEqual(["!one"]);
  });

  it("has an instance that stops tell its own senders, once its turn ended", async () => {
    const { old, next, clock } = await setUpPair();
    await old.arrive("one");
    await connect(next);
    // Queued with the next instance already running.
    await old.arrive("two");
    await settle();

    const left = old.waiting.leave();
    await settle();
    await next.beat();
    expect(told(old)).toEqual([]);
    // The turn ends, and the waiting messages get none.
    expect(await old.waiting.dequeue(THREAD)).toBeNull();
    await left;
    expect(told(old)).toEqual(["!one", "!two"]);
    expect(old.seen).toContain("-one");
    expect(old.seen).toContain("-two");
    expect(await old.kept()).toEqual([]);
    expect(await old.stores.instances.list({ keyPrefix: "slack/" })).toEqual([
      expect.objectContaining({ key: "slack/next" }),
    ]);

    await live(clock, 30, [next]);
    expect(next.seen).toEqual([]);
  });

  it("does not wait for a long turn: the notices go out at the deadline", async () => {
    const { old, next, clock } = await setUpPair();
    await old.arrive("one");
    await settle();
    const left = old.waiting.leave();
    await old.pass(LEAVE_TURN_MS);
    await left;
    expect(told(old)).toEqual(["!one"]);
    // The turn that ended later finds nothing more to answer.
    expect(await old.waiting.dequeue(THREAD)).toBeNull();
    await connect(next);
    await live(clock, 30, [next]);
    expect(next.seen).toEqual([]);
  });

  it("answers for an instance that crashed, once it is stale", async () => {
    const { old, next, clock } = await setUpPair();
    await old.arrive("one");
    await old.arrive("two");
    await settle();
    await connect(next);
    await live(clock, INSTANCE_STALE_MS / INSTANCE_BEAT_MS, [next]);
    expect(next.seen).toEqual([]);
    await live(clock, 1, [next]);
    expect(told(next)).toEqual(["!one", "!two"]);
    expect(next.seen).toContain("-one");
    expect(next.seen).toContain("-two");
    await live(clock, 30, [next]);
    expect(told(next)).toHaveLength(2);
    expect(told(old)).toEqual([]);
    expect(await next.kept()).toEqual([]);
  });

  it("sends one notice when two instances find the same crash", async () => {
    const { old, next, another, clock } = await setUpPair();
    const third = another("third");
    await old.arrive("one");
    await old.arrive("two");
    await settle();
    clock.now = INSTANCE_STALE_MS + 1;
    await Promise.all([connect(next), connect(third)]);
    expect([...told(next), ...told(third)].sort()).toEqual(["!one", "!two"]);
  });

  it("sends one notice when an instance taken for crashed stops after all", async () => {
    const { old, next, clock } = await setUpPair();
    await old.arrive("one");
    await settle();
    clock.now = INSTANCE_STALE_MS + 1;
    await connect(next);
    const left = old.waiting.leave();
    await old.waiting.dequeue(THREAD);
    await left;
    expect([...told(old), ...told(next)]).toEqual(["!one"]);
  });

  it("leaves a notice that could not be sent any more to the next instance", async () => {
    const { old, next } = await setUpPair({
      actions: { reply: () => Promise.reject(new Error("Connection closed")) },
    });
    await old.arrive("one");
    await settle();
    const left = old.waiting.leave();
    await old.waiting.dequeue(THREAD);
    await left;
    expect(await old.kept()).toEqual(["one"]);
    await connect(next);
    expect(told(next)).toEqual(["!one"]);
  });

  it("leaves a notice that failed beside a newer instance to that one", async () => {
    const { old, next, clock } = await setUpPair({
      actions: { reply: () => Promise.reject(new Error("Unauthorized")) },
    });
    await old.arrive("late");
    await settle();
    clock.now = TTL + 1;
    await connect(next);
    // Left out before the older one is asked to stop.
    await old.waiting.dequeue(THREAD);
    await settle();
    expect(await old.kept()).toEqual(["late"]);
    await next.beat();
    expect(told(next)).toEqual([]);

    await old.waiting.leave();
    await next.beat();
    expect(told(next)).toEqual(["!late"]);
    expect(await next.kept()).toEqual([]);
  });

  it("does not keep a notice that failed while no newer instance runs", async () => {
    const { old, clock } = await setUpPair({
      actions: { reply: () => Promise.reject(new Error("Room is gone")) },
    });
    await old.arrive("late");
    await settle();
    clock.now = TTL + 1;
    await old.waiting.dequeue(THREAD);
    await settle();
    expect(await old.kept()).toEqual([]);
  });

  it("gives a notice still on its way time to arrive before another sends it", async () => {
    const { old, next, clock } = await setUpPair({
      actions: { reply: () => new Promise<void>(() => {}) },
    });
    await old.arrive("one");
    await settle();
    const left = old.waiting.leave();
    await old.waiting.dequeue(THREAD);
    await settle();
    await old.pass(LEAVE_NOTICES_MS);
    await left;
    await connect(next);
    expect(told(next)).toEqual([]);
    await live(clock, INSTANCE_STALE_MS / INSTANCE_BEAT_MS + 1, [next]);
    expect(told(next)).toEqual(["!one"]);
  });

  it("tells the sender of a message that arrives during the stop", async () => {
    const { old } = await setUpPair();
    await old.waiting.leave();
    await old.arrive("one");
    await settle();
    expect(told(old)).toEqual(["!one"]);
    expect(await old.kept()).toEqual([]);
  });

  /** Both receive a message; the answer is who takes it, of [old, next]. */
  const receive = async (
    { old, next }: Pick<Pair, "old" | "next">,
    id: string,
  ): Promise<boolean[]> => {
    const claims = Promise.all([
      old.waiting.claim("discord", id, TTL),
      next.waiting.claim("discord", id, TTL),
    ]);
    await settle();
    await Promise.all([old.pass(YIELD_MS), next.pass(YIELD_MS)]);
    return claims;
  };

  it("gives a new message to the newer one, though the older received it first", async () => {
    const { old, next, clock } = await setUpPair();
    clock.now += 1;
    await connect(next);
    const older = old.waiting.claim("discord", "one", TTL);
    await settle();
    expect(await next.waiting.claim("discord", "one", TTL)).toBe(true);
    await old.pass(YIELD_MS);
    expect(await older).toBe(false);
  });

  it("gives a message to the older one while no newer one is alive", async () => {
    const { old, next, clock } = await setUpPair();
    clock.now += 1;
    expect(await old.waiting.claim("discord", "one", TTL)).toBe(true);
    // The newer one receives it as well, once it runs.
    await connect(next);
    expect(await next.waiting.claim("discord", "one", TTL)).toBe(false);
    // A newer one that crashed is not waited for.
    clock.now += INSTANCE_STALE_MS + 1;
    expect(await old.waiting.claim("discord", "two", TTL)).toBe(true);
  });

  it("has the older one take a message the newer one does not receive", async () => {
    const { old, next, clock } = await setUpPair();
    clock.now += 1;
    // Alive, but not connected yet.
    await next.waiting.start();
    const older = old.waiting.claim("discord", "one", TTL);
    await settle();
    await old.pass(YIELD_MS);
    expect(await older).toBe(true);
    expect(await next.waiting.claim("discord", "one", TTL)).toBe(false);
  });

  it("has exactly one take a message that arrives at both at once", async () => {
    const pair = await setUpPair();
    // Started in the same millisecond, too.
    await connect(pair.next);
    const taken = await receive(pair, "one");
    expect(taken.filter(Boolean)).toHaveLength(1);
    await live(pair.clock, 1, [pair.old, pair.next]);
    expect(await pair.next.stores.received.list({ keyPrefix: "" })).toEqual([]);
  });

  it("lets the older one finish what it has, and gives a follow-up to the newer", async () => {
    const pair = await setUpPair();
    const { old, next, clock } = pair;
    await old.arrive("waiting");
    clock.now += 1;
    await connect(next);
    expect(await receive(pair, "follow-up")).toEqual([false, true]);
    // The older one's turn ends, and its queue gets the next one there.
    expect(await drain(old.waiting)).toEqual(["waiting"]);
    await settle();
    expect(told(old)).toEqual([]);
    expect(next.seen).toEqual([]);
  });

  it("takes a Slack message at once, which no other one received", async () => {
    const { old, next, clock } = await setUpPair();
    clock.now += 1;
    await connect(next);
    expect(await old.waiting.claim("slack", "one", TTL)).toBe(true);
  });

  it("leaves a new message to the other one when it is stopping", async () => {
    const { old, next, clock } = await setUpPair();
    clock.now += 1;
    await connect(next);
    // The newer one: a deploy that is taken back.
    await next.waiting.leave();
    expect(await next.waiting.claim("slack", "slack", TTL)).toBe(true);
    const stopping = next.waiting.claim("discord", "one", TTL);
    await settle();
    expect(await old.waiting.claim("discord", "one", TTL)).toBe(true);
    await next.pass(YIELD_MS);
    expect(await stopping).toBe(false);
  });

  it("does not stop before a message it left to the other one is taken", async () => {
    const { old, next, clock } = await setUpPair();
    clock.now += 1;
    await next.waiting.start();
    const claim = old.waiting.claim("discord", "one", TTL);
    await settle();
    let stopped = false;
    const left = old.waiting.leave().then(() => {
      stopped = true;
    });
    await settle();
    expect(stopped).toBe(false);
    await old.pass(YIELD_MS);
    await left;
    expect(await claim).toBe(true);
  });

  it("hands on the id of the mark it leaves", async () => {
    const { old, clock } = await setUpPair({
      actions: { addReaction: () => Promise.resolve("$reaction") },
    });
    await old.arrive("one");
    await settle();
    const unmarked: unknown[] = [];
    const next = setUp({
      instance: "next",
      stores: old.stores,
      clock,
      actions: {
        removeReaction: async ({ reactionId }): Promise<void> => {
          unmarked.push(reactionId);
        },
      },
    });
    clock.now = INSTANCE_STALE_MS + 1;
    await connect(next);
    expect(unmarked).toEqual(["$reaction"]);
  });

  it("leaves another bot's messages for that bot", async () => {
    const { old, clock } = await setUpPair();
    await old.arrive("one");
    await settle();
    clock.now = INSTANCE_STALE_MS + 1;
    const other = setUp({
      instance: "next",
      stores: old.stores,
      clock,
      bots: { slack: "slack:T2:U2" },
    });
    await connect(other);
    expect(other.seen).toEqual([]);
    expect(await other.kept()).toEqual(["one"]);
  });
});
