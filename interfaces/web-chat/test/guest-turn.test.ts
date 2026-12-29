import { describe, expect, it } from "bun:test";
import { createMemoryRuntimeStateNamespace } from "@brains/plugins/test";
import { createChatApiPaths, guestInterfaceType } from "@brains/contracts/chat";
import type {
  IRuntimeStateNamespace,
  IRuntimeStateStore,
  RuntimeStateScopeOptions,
} from "@brains/plugins";
import type { WebChatConversation } from "../src/conversation-access";
import { GuestHttpHandlers, type GuestHttpOptions } from "../src/guest-http";
import type {
  GuestUsageEvent,
  GuestUsageRecord,
} from "../src/guest-usage-record";
import { FakeGuestSpend } from "./guest-spend-fake";
import { testGuestPolicy } from "./fixtures/guest-policy";

const now = Date.parse("2026-09-01T12:00:00Z");
const { origin } = testGuestPolicy;
const path = `${createChatApiPaths("/api/chat").stream}/guest`;

type Services = ConstructorParameters<typeof GuestHttpHandlers>[0];
type Chat = Services["agent"]["chat"];

interface Door {
  spend: FakeGuestSpend;
  calls: number;
  /** Runs before a conversation is started, and before one is read. */
  onStart: () => Promise<void>;
  onGet: () => Promise<void>;
  chat: Chat;
  ask: (id: string, signal?: AbortSignal) => Promise<Response>;
  record: () => Promise<GuestUsageEvent | undefined>;
}

const unused = async (): Promise<never> => {
  throw new Error("Not part of asking a question");
};

async function door(
  options: GuestHttpOptions = {},
  runtimeState = createMemoryRuntimeStateNamespace(),
): Promise<Door> {
  const conversations = new Map<string, WebChatConversation>();
  const spend = new FakeGuestSpend(10_000_000);
  const state: Omit<Door, "ask" | "record"> = {
    spend,
    calls: 0,
    onStart: async () => {},
    onGet: async () => {},
    chat: async () => ({
      text: "Compost.",
      usage: { promptTokens: 1, completionTokens: 1, totalTokens: 2 },
    }),
  };
  const handlers = new GuestHttpHandlers(
    {
      runtimeState,
      agent: {
        guestReady: true,
        chat: (...args): ReturnType<Chat> => {
          state.calls += 1;
          return state.chat(...args);
        },
        confirmPendingAction: unused,
      },
      conversations: {
        start: async (request): Promise<string> => {
          await state.onStart();
          const timestamp = new Date(now).toISOString();
          conversations.set(request.sessionId, {
            id: request.sessionId,
            sessionId: request.sessionId,
            channelId: request.channelId,
            interfaceType: guestInterfaceType,
            startedAt: timestamp,
            lastActiveAt: timestamp,
            createdAt: timestamp,
            updatedAt: timestamp,
            metadata: { ...request.metadata },
          });
          return request.sessionId;
        },
        get: async (id): Promise<WebChatConversation | null> => {
          if (conversations.has(id)) await state.onGet();
          return conversations.get(id) ?? null;
        },
        getMessages: unused,
        list: unused,
        addMessage: unused,
        updateMetadata: unused,
        delete: unused,
        forgetMessages: unused,
      },
    },
    { ...testGuestPolicy, budgeted: true },
    {
      ready: (): boolean => true,
      now: (): number => now,
      spend,
      ...options,
    },
  );
  const call = async (
    routePath: string,
    body: unknown,
    init: RequestInit = {},
  ): Promise<Response> => {
    const route = handlers
      .routes("/api/chat")
      .find((entry) => entry.path === routePath && entry.method === "POST");
    if (!route) throw new Error(`No route ${routePath}`);
    return route.handler(
      new Request(`${origin}${routePath}`, {
        method: "POST",
        body: JSON.stringify(body),
        ...init,
        headers: {
          Origin: origin,
          "Content-Type": "application/json",
          ...init.headers,
        },
      }),
    );
  };
  const opened = await call(`${path}/session`, {});
  const cookie = opened.headers.get("Set-Cookie")?.split(";")[0] ?? "";
  const usage = (): GuestUsageRecord => {
    const kept = handlers.usageRecord;
    if (!kept) throw new Error("Guest access is off");
    return kept.record;
  };
  return Object.assign(state, {
    ask: (id: string, signal?: AbortSignal): Promise<Response> =>
      call(
        path,
        {
          messages: [
            { id, role: "user", parts: [{ type: "text", text: "How?" }] },
          ],
        },
        { headers: { Cookie: cookie }, ...(signal ? { signal } : {}) },
      ),
    record: async () => (await usage().list(10)).at(0),
  });
}

/** Nothing ran, so nothing is held or charged and the visitor can ask again. */
async function expectNothingSpent(guest: Door): Promise<void> {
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
    const guest = await door();
    guest.onStart = async (): Promise<void> => {
      throw new Error("The database is locked");
    };
    expect((await guest.ask("first")).status).toBe(503);
    await expectNothingSpent(guest);
  });

  it("costs nothing when the owner's record cannot keep it", async () => {
    const guest = await door({}, withoutUsageUpdates());
    expect((await guest.ask("first")).status).toBe(503);
    expect(guest.calls).toBe(0);
    expect(guest.spend.heldMicroUsd).toBe(0);
    expect(guest.spend.chargedMicroUsd).toBe(0);
  });

  it("costs nothing when its conversation cannot be read back", async () => {
    const guest = await door();
    guest.onGet = async (): Promise<void> => {
      throw new Error("The database is locked");
    };
    expect((await guest.ask("first")).status).toBe(503);
    await expectNothingSpent(guest);
  });

  it("costs nothing when the visitor leaves before the answer starts", async () => {
    const guest = await door();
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
        const guest = await door(options);
        expect(await (await guest.ask("first")).text()).toContain(
          "Guest response unavailable",
        );
        await expectNothingSpent(guest);
      }),
    );
  });
});

describe("a question whose model call started", () => {
  it("keeps its hold charged at the cap when the call fails", async () => {
    const guest = await door();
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

  it("keeps its hold charged at the cap when the visitor leaves during it", async () => {
    const guest = await door();
    const visit = new AbortController();
    guest.chat = async (): Promise<never> => {
      visit.abort();
      throw new Error("Aborted");
    };
    await (await guest.ask("first", visit.signal)).text();
    await Bun.sleep(1);
    expect(guest.spend.chargedMicroUsd).toBe(100_000);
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
