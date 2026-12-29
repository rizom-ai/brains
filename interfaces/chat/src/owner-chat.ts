import {
  OwnerConnection,
  type InterfaceRuntime,
  type WebRouteDefinition,
  type ChannelDeliveryInput,
  type ChannelDeliveryResult,
} from "@brains/sdk/internal/interface-runtime";
import { z } from "@brains/utils/zod";
import type { ChatFetch } from "./chat-input-builder";
import type { ChatSdkApp, LeftWaiting } from "./chat-sdk-app";
import {
  slackAdapterConfigSchema,
  matrixAdapterConfigSchema,
  type ChatConfig,
  type MatrixChatAdapterConfig,
  type SlackChatAdapterConfig,
} from "./config";
import { matrixType, slackType } from "./connection-types";
import type { ConnectionDetails } from "@brains/contracts/owner-connection";
import { MatrixDelivery } from "./matrix-delivery";
import {
  CHAT_START_RETRY_MAX_MS,
  isChatConfigurationError,
} from "./chat-start-errors";
import { RetryingStart, type RetrySchedule } from "./retrying-start";

const options = {
  requireMention: z.boolean(),
  allowDMs: z.boolean(),
  captureUrls: z.boolean(),
};
const slackInput = z.strictObject({
  ...options,
  allowedChannels: z
    .array(z.string().regex(/^[CG][A-Z0-9]{8,19}$/))
    .min(1)
    .max(20),
  teamChannels: z
    .array(z.string().regex(/^[CG][A-Z0-9]{8,19}$/))
    .max(20)
    .optional(),
  botToken: z
    .string()
    .regex(/^xoxb-[\w-]+$/)
    .max(512)
    .optional(),
  appToken: z
    .string()
    .regex(/^xapp-[\w-]+$/)
    .max(512)
    .optional(),
});
const slackSchema = z.object({
  adapter: slackAdapterConfigSchema,
  teamId: z.string(),
  botUserId: z.string(),
  appId: z.string(),
});
export interface OwnerSlack {
  adapter: SlackChatAdapterConfig;
  teamId: string;
  botUserId: string;
  appId: string;
}
const matrixInput = z.strictObject({
  ...options,
  allowedChannels: z
    .array(z.string().regex(/^![^\s,:]+:[a-zA-Z0-9.-]+(:\d+)?$/))
    .min(1)
    .max(20),
  password: z.string().min(1).max(1024).optional(),
});

async function verifySlack(
  input: z.output<typeof slackInput>,
  previous: OwnerSlack | null,
  fetcher: ChatFetch,
): Promise<OwnerSlack> {
  const botToken = input.botToken ?? previous?.adapter.botToken;
  const appToken = input.appToken ?? previous?.adapter.appToken;
  if (!botToken || !appToken) throw new Error("Both Slack tokens are required");
  const signal = AbortSignal.timeout(15000);
  async function call(
    method: string,
    token: string,
    params: Record<string, string> = {},
  ): Promise<unknown> {
    const result = await fetcher(`https://slack.com/api/${method}`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}` },
      body: new URLSearchParams(params),
      redirect: "error",
      signal,
    });
    if (!result.ok) throw new Error("Slack API unavailable");
    const scopes = result.headers.get("x-oauth-scopes");
    if (method === "auth.test" && scopes) {
      const granted = new Set(scopes.split(",").map((scope) => scope.trim()));
      const required = [
        "chat:write",
        "users:read",
        ...(input.requireMention ? ["app_mentions:read"] : []),
        ...(input.allowDMs ? ["im:history"] : []),
      ];
      if (required.some((scope) => !granted.has(scope)))
        throw new Error("Missing Slack bot permissions");
    }
    const body: unknown = await result.json();
    z.object({ ok: z.literal(true) }).parse(body);
    return body;
  }
  const identity = z
    .object({
      team_id: z.string().min(1),
      user_id: z.string().min(1),
      bot_id: z.string().min(1),
    })
    .parse(await call("auth.test", botToken));
  const { bot } = z
    .object({ bot: z.object({ app_id: z.string().min(1) }) })
    .parse(await call("bots.info", botToken, { bot: identity.bot_id }));
  if (
    previous &&
    (identity.team_id !== previous.teamId ||
      previous.appId !== bot.app_id ||
      identity.user_id !== previous.botUserId)
  )
    throw new Error("Disconnect first");
  for (const channel of new Set(input.allowedChannels)) {
    z.object({
      channel: z.object({
        id: z.literal(channel),
        is_member: z.literal(true),
        is_archived: z.literal(false),
        is_mpim: z.literal(false).optional(),
      }),
    }).parse(await call("conversations.info", botToken, { channel }));
  }
  // Reject a mismatched app when the token carries Slack's versioned app ID.
  // The authoritative check is on each socket event, even for opaque tokens.
  const tokenApp = /^xapp-1-(A[A-Z0-9]+)-/.exec(appToken)?.[1];
  if (tokenApp && tokenApp !== bot.app_id)
    throw new Error("Different Slack apps");
  // Slack issues a short-lived URL, not a workspace identity. Do not open or store it.
  await call("apps.connections.open", appToken);
  return {
    teamId: identity.team_id,
    botUserId: identity.user_id,
    appId: bot.app_id,
    adapter: slackAdapterConfigSchema.parse({
      ...input,
      botToken,
      appToken,
      mode: "socket",
    }),
  };
}

async function verifyMatrix(
  input: z.output<typeof matrixInput>,
  policy: ChatConfig["ownerMatrix"],
  previous: MatrixChatAdapterConfig | null,
  fetcher: ChatFetch,
): Promise<MatrixChatAdapterConfig> {
  if (!policy || (previous && !matchesPolicy(previous, policy)))
    throw new Error("Matrix policy changed");
  const password = input.password ?? previous?.password;
  if (!password) throw new Error("Missing bot password");
  const url = `${policy.baseUrl.replace(/\/$/, "")}/_matrix/client/v3`;
  const login = await fetcher(`${url}/login`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      type: "m.login.password",
      identifier: { type: "m.id.user", user: policy.userId },
      password,
      initial_device_display_name: "Brain connection check",
    }),
    redirect: "error",
    signal: AbortSignal.timeout(12000),
  });
  if (!login.ok) throw new Error("Matrix login refused");
  const session = z
    .object({ user_id: z.string(), access_token: z.string().min(1) })
    .parse(await login.json());
  const headers = { Authorization: `Bearer ${session.access_token}` };
  let closed: boolean;
  try {
    if (session.user_id !== policy.userId)
      throw new Error("Wrong Matrix account");
    const result = await fetcher(`${url}/joined_rooms`, {
      headers,
      redirect: "error",
      signal: AbortSignal.timeout(8000),
    });
    if (!result.ok) throw new Error("Matrix rooms unavailable");
    const rooms = z
      .object({ joined_rooms: z.array(z.string()) })
      .parse(await result.json());
    if (input.allowedChannels.some((id) => !rooms.joined_rooms.includes(id)))
      throw new Error("Join selected rooms first");
  } finally {
    const logout = await fetcher(`${url}/logout`, {
      method: "POST",
      headers,
      redirect: "error",
      signal: AbortSignal.timeout(5000),
    });
    closed = logout.ok;
  }
  if (!closed) throw new Error("Could not close Matrix check");
  return matrixAdapterConfigSchema.parse({ ...input, ...policy, password });
}
function matchesPolicy(
  value: MatrixChatAdapterConfig,
  policy: ChatConfig["ownerMatrix"],
): boolean {
  return policy?.baseUrl === value.baseUrl && policy.userId === value.userId;
}

/**
 * A delegated listener that did not start. It names no cause: what a
 * platform said about a saved credential stays out of the log. It does say
 * whether another try could work.
 */
export class ChatListenerStartError extends Error {
  readonly retryable: boolean;
  constructor(retryable: boolean) {
    super("Could not start chat listener");
    this.name = "ChatListenerStartError";
    this.retryable = retryable;
  }
}

export interface ChatSession {
  app: ChatSdkApp;
  waiting: LeftWaiting;
  listener?: { start(): void; stop(): Promise<void>; isRunning(): boolean };
}
export class ChatSlot<T> {
  private session: ChatSession | undefined;
  private readonly build: (value: T) => ChatSession;
  private readonly clear: () => void;
  value: T | undefined;
  constructor(build: (value: T) => ChatSession, clear: () => void) {
    this.build = build;
    this.clear = clear;
  }
  get app(): ChatSdkApp | undefined {
    return this.session?.app;
  }
  async leave(): Promise<void> {
    await this.session?.waiting.leave();
  }
  running(): boolean {
    return this.session?.listener?.isRunning() ?? Boolean(this.session);
  }
  async apply(value: T | null): Promise<void> {
    const previous = this.session;
    this.session = undefined;
    this.value = undefined;
    if (previous) {
      try {
        await previous.waiting.leave();
        await previous.listener?.stop();
      } finally {
        this.clear();
        await previous.app.shutdown();
      }
    }
    if (!value) return;
    const candidate = this.build(value);
    try {
      await candidate.app.initialize();
      candidate.listener?.start();
    } catch (error) {
      await candidate.app.shutdown();
      throw new ChatListenerStartError(!isChatConfigurationError(error));
    }
    this.session = candidate;
    this.value = value;
    void candidate.waiting.answerLeftWaiting();
  }
}

function describe(
  adapter: MatrixChatAdapterConfig | OwnerSlack["adapter"],
  identity: string,
): ConnectionDetails {
  return {
    identity,
    values: {
      allowedChannels: adapter.allowedChannels,
      ...("botToken" in adapter && {
        teamChannels: adapter.teamChannels ?? [],
      }),
      requireMention: adapter.requireMention,
      allowDMs: adapter.allowDMs,
      captureUrls: adapter.captureUrls,
    },
  };
}
function matrixConnection(
  runtime: InterfaceRuntime,
  config: ChatConfig,
  fetcher: ChatFetch,
  slot?: ChatSlot<MatrixChatAdapterConfig>,
): OwnerConnection<MatrixChatAdapterConfig, z.output<typeof matrixInput>> {
  const policy = config.ownerMatrix;
  return new OwnerConnection(runtime, {
    surface: matrixType,
    delegated: Boolean(policy && !config.adapters.matrix),
    prerequisite: policy ? `${policy.userId} at ${policy.baseUrl}` : undefined,
    input: matrixInput,
    schema: matrixAdapterConfigSchema,
    prepare: (input, old) => verifyMatrix(input, policy, old, fetcher),
    describe: (value) => describe(value, value.userId),
    ...(slot
      ? {
          listener: {
            running: () => slot.running(),
            apply: async (
              value: MatrixChatAdapterConfig | null,
            ): Promise<void> => {
              if (value && !matchesPolicy(value, policy))
                throw new Error("Disconnect previous Matrix bot first");
              await slot.apply(value);
            },
          },
        }
      : {}),
  });
}
export function ownerMatrixDelivery(
  runtime: InterfaceRuntime,
  config: ChatConfig,
  fetcher: ChatFetch,
): {
  isAvailable(): Promise<boolean>;
  send(input: ChannelDeliveryInput): Promise<ChannelDeliveryResult>;
} {
  const connection = matrixConnection(runtime, config, fetcher);
  let last: { password: string; delivery: MatrixDelivery } | undefined;
  async function current(): Promise<MatrixDelivery | undefined> {
    const value = await connection.active();
    if (
      !value?.password ||
      !value.allowDMs ||
      !matchesPolicy(value, config.ownerMatrix)
    ) {
      last = undefined;
      return undefined;
    }
    if (last?.password !== value.password)
      last = {
        password: value.password,
        delivery: new MatrixDelivery({
          ...value,
          password: value.password,
          fetch: (url, init): Promise<Response> =>
            fetcher(url, { ...init, redirect: "error" }),
        }),
      };
    return last.delivery;
  }
  return {
    isAvailable: async () => Boolean(await current()),
    send: async (input): Promise<ChannelDeliveryResult> => {
      const delivery = await current();
      return delivery
        ? delivery.send(input)
        : { status: "failed", failureCode: "matrix:disabled" };
    },
  };
}
export interface ChatConnections {
  routes(): WebRouteDefinition[];
  start(): Promise<void>;
  stop(): Promise<void>;
  ready(): boolean;
  /** Whether a connection that failed to start is being tried again. */
  retrying(): boolean;
}
/** What chatConnections needs of one delegated connection. */
interface DelegatedConnection {
  routes(): WebRouteDefinition[];
  start(): Promise<void>;
  stop(): Promise<void>;
  ready(): boolean;
  onLeftStopped(notify: () => void): void;
}
export function chatConnections(
  runtime: InterfaceRuntime,
  config: ChatConfig,
  fetcher: ChatFetch,
  slack: ChatSlot<OwnerSlack>,
  matrix: ChatSlot<MatrixChatAdapterConfig>,
  schedule?: RetrySchedule,
): ChatConnections {
  const connections: DelegatedConnection[] = [];
  if (config.ownerSlack)
    connections.push(
      new OwnerConnection(runtime, {
        surface: slackType,
        delegated: !config.adapters.slack,
        input: slackInput,
        schema: slackSchema,
        prepare: (input, previous): Promise<OwnerSlack> =>
          verifySlack(input, previous, fetcher),
        describe: (value): ReturnType<typeof describe> =>
          describe(value.adapter, `${value.teamId} · ${value.botUserId}`),
        listener: slack,
      }),
    );
  if (config.ownerMatrix)
    connections.push(matrixConnection(runtime, config, fetcher, matrix));
  // A saved connection whose listener cannot start, because its platform or
  // homeserver is unreachable, is restored again later. One whose settings
  // cannot be read or are refused is reported once, as before.
  const starts = connections.map((connection) => {
    let restored = false;
    const start = new RetryingStart({
      attempt: async (): Promise<void> => {
        if (connection.ready()) return;
        // A connection that failed to start still counts as started to
        // itself; stopping it first lets it read its settings again.
        if (restored) await connection.stop();
        restored = true;
        await connection.start();
      },
      baseDelayMs: Math.max(1, config.gatewayRestartDelayMs),
      maxDelayMs: CHAT_START_RETRY_MAX_MS,
      isPermanent: (error): boolean =>
        !(error instanceof ChatListenerStartError && error.retryable),
      onFailure: (_error, retryInMs): void =>
        runtime.logger.warn(
          retryInMs === undefined
            ? "Could not restore a delegated chat connection. Check its settings and encryption key."
            : "Could not start a delegated chat connection yet; trying again",
          retryInMs === undefined ? undefined : { retryInMs },
        ),
      schedule,
    });
    connection.onLeftStopped(() => {
      // The brain is stopping, and the connection with it.
      if (start.status === "stopped") return;
      start.stop();
      void start.start();
    });
    return start;
  });
  return {
    routes: () => connections.flatMap((connection) => connection.routes()),
    ready: () => connections.every((connection) => connection.ready()),
    retrying: () => starts.some((start) => start.status === "retrying"),
    start: async (): Promise<void> => {
      for (const start of starts) await start.start();
    },
    stop: async (): Promise<void> => {
      for (const start of starts) start.stop();
      // A retry can be restoring a session while shutdown starts.
      await Promise.all(starts.map((start) => start.settled()));
      for (const connection of connections)
        await connection
          .stop()
          .catch(() =>
            runtime.logger.warn(
              "Could not stop a delegated chat connection cleanly.",
            ),
          );
    },
  };
}
