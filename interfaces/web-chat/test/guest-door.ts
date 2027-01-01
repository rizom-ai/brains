import { createMemoryRuntimeStateNamespace } from "@brains/plugins/test";
import { createChatApiPaths, guestInterfaceType } from "@brains/contracts/chat";
import type { WebRouteTransportContext } from "@brains/sdk/internal/interface-runtime";
import type { WebChatConversation } from "../src/conversation-access";
import { GuestHttpHandlers, type GuestHttpOptions } from "../src/guest-http";
import type { EnabledGuestPolicy } from "../src/guest-policy";
import type {
  GuestUsageEvent,
  GuestUsageRecord,
} from "../src/guest-usage-record";
import { FakeGuestSpend } from "./guest-spend-fake";
import { testGuestPolicy } from "./fixtures/guest-policy";

const start = Date.parse("2026-09-01T12:00:00Z");
const path = `${createChatApiPaths("/api/chat").stream}/guest`;

type Services = ConstructorParameters<typeof GuestHttpHandlers>[0];
type Chat = Services["agent"]["chat"];
type RuntimeState = Services["runtimeState"];

/** One browser at the door, with the credential its session gave it. */
export interface GuestBrowser {
  /** What opening the session was answered with. */
  opened: Response;
  ask: (
    id: string,
    signal?: AbortSignal,
    headers?: Record<string, string>,
  ) => Promise<Response>;
}

/** The guest routes over a brain that has nothing else in it. */
export interface GuestDoor {
  spend: FakeGuestSpend;
  /** The door's clock, in epoch milliseconds. */
  now: number;
  calls: number;
  /** Runs before a conversation is started, and before one is read. */
  onStart: () => Promise<void>;
  onGet: () => Promise<void>;
  chat: Chat;
  /** A new browser, from the address the host resolved for it. */
  visit: (
    visitorAddress?: string,
    headers?: Record<string, string>,
  ) => Promise<GuestBrowser>;
  /** The door's first browser asks. */
  ask: GuestBrowser["ask"];
  record: () => Promise<GuestUsageEvent | undefined>;
  /** What the door does every minute. */
  maintain: () => Promise<void>;
}

const unused = async (): Promise<never> => {
  throw new Error("Not part of asking a question");
};

export async function guestDoor(
  options: GuestHttpOptions = {},
  runtimeState: RuntimeState = createMemoryRuntimeStateNamespace(),
  policy: EnabledGuestPolicy = { ...testGuestPolicy, budgeted: true },
): Promise<GuestDoor> {
  const { origin } = policy;
  const conversations = new Map<string, WebChatConversation>();
  const spend = new FakeGuestSpend(10_000_000);
  const state: Omit<GuestDoor, "ask" | "visit" | "record" | "maintain"> = {
    spend,
    now: start,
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
          const timestamp = new Date(state.now).toISOString();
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
    policy,
    {
      ready: (): boolean => true,
      now: (): number => state.now,
      spend,
      ...options,
    },
  );
  const call = async (
    routePath: string,
    body: unknown,
    init: RequestInit = {},
    transport?: WebRouteTransportContext,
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
      transport,
    );
  };
  const visit: GuestDoor["visit"] = async (visitorAddress, headers = {}) => {
    // Behind the brain's proxy every visitor has the same socket peer.
    const transport = {
      remoteAddress: "10.0.0.2",
      ...(visitorAddress ? { visitorAddress } : {}),
    };
    const opened = await call(`${path}/session`, {}, { headers }, transport);
    const cookie = opened.headers.get("Set-Cookie")?.split(";")[0] ?? "";
    return {
      opened,
      ask: (id, signal, extra = {}): Promise<Response> =>
        call(
          path,
          {
            messages: [
              { id, role: "user", parts: [{ type: "text", text: "How?" }] },
            ],
          },
          {
            headers: { ...headers, ...extra, Cookie: cookie },
            ...(signal ? { signal } : {}),
          },
          transport,
        ),
    };
  };
  const first = await visit();
  const usage = (): GuestUsageRecord => {
    const kept = handlers.usageRecord;
    if (!kept) throw new Error("Guest access is off");
    return kept.record;
  };
  return Object.assign(state, {
    visit,
    ask: first.ask,
    record: async () => (await usage().list(10)).at(0),
    maintain: async (): Promise<void> => handlers.maintainUsage(),
  });
}
