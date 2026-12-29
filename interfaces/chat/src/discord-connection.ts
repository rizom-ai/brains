import {
  connectionChangeSchema,
  connectionViewSchema,
  type ConnectionChange,
  type ConnectionInstance,
  type ConnectionView,
} from "@brains/contracts/owner-connection";
import {
  ownerRoutes,
  type InterfaceRuntime,
  type WebRouteDefinition,
} from "@brains/sdk/internal/interface-runtime";
import { SerialQueue } from "@brains/utils/serial-queue";
import { z } from "@brains/utils/zod";
import type { ChatFetch } from "./chat-input-builder";
import type { ChatSdkApp, LeftWaiting } from "./chat-sdk-app";
import {
  discordAdapterConfigSchema,
  type ChatConfig,
  type DiscordChatAdapterConfig,
} from "./config";
import { discordType } from "./connection-types";
import {
  CHAT_START_RETRY_MAX_MS,
  ChatListenerStartError,
  isChatConfigurationError,
  isListenerRefused,
} from "./chat-start-errors";
import {
  discordBotMachine,
  discordConnectionMachine,
  type DiscordConnectionState,
} from "./discord-machine";
import { getThreadIdParts } from "./discord-routing";
import { RetryingStart, type RetrySchedule } from "./retrying-start";

export interface DiscordSession {
  app: ChatSdkApp;
  waiting: LeftWaiting;
  listener: { start(): void; stop(): Promise<void>; isRunning(): boolean };
}
interface ConnectionContext {
  runtime: Pick<InterfaceRuntime, "auth" | "ownerSetting" | "logger">;
  config: ChatConfig;
  operatorListening(): boolean;
  build(config: DiscordChatAdapterConfig): DiscordSession;
  clearThreads(applicationId: string): void;
  fetch?: ChatFetch | undefined;
  schedule?: RetrySchedule | undefined;
}
const snowflake = z.string().regex(/^\d{17,20}$/);
const application = z.object({
  id: snowflake,
  name: z.string().min(1),
  verify_key: z.string().regex(/^[0-9a-f]{64}$/i),
});
const channel = z.object({
  id: snowflake,
  guild_id: z.string(),
  type: z.union([z.literal(0), z.literal(5)]),
});
const inputSchema = z.strictObject({
  botToken: z.string().trim().min(1).max(512).regex(/^\S+$/).optional(),
  allowedChannels: z.array(snowflake).min(1).max(20),
  teamChannels: z.array(snowflake).max(20).optional(),
  requireMention: z.boolean(),
  allowDMs: z.boolean(),
  useThreads: z.boolean(),
  captureUrls: z.boolean(),
});
const entry = z.strictObject({
  adapter: discordAdapterConfigSchema,
  paused: z.boolean(),
  name: z.string().min(1).max(100).optional(),
});
type Entry = z.output<typeof entry>;
// Read both pre-collection formats without changing a saved pause or re-verifying credentials.
const stored = z
  .union([
    z.array(entry).max(discordType.limit),
    z.strictObject({ paused: discordAdapterConfigSchema }),
    discordAdapterConfigSchema,
  ])
  .transform((value): Entry[] => {
    if (Array.isArray(value)) return value;
    if ("paused" in value) return [{ adapter: value.paused, paused: true }];
    return [{ adapter: value, paused: false }];
  });
function reply(
  body: ConnectionView | { error: string },
  status = 200,
): Response {
  return Response.json(
    "error" in body ? body : connectionViewSchema.parse(body),
    { status, headers: { "Cache-Control": "no-store" } },
  );
}
async function verify(
  fetcher: ChatFetch,
  token: string,
  ids: string[],
): Promise<z.output<typeof application>> {
  const signal = AbortSignal.timeout(12000);
  async function get(path: string): Promise<unknown> {
    const response = await fetcher(`https://discord.com/api/v10/${path}`, {
      headers: { Authorization: `Bot ${token}` },
      redirect: "error",
      signal,
    });
    if (!response.ok) throw new Error("Discord check failed");
    return response.json();
  }
  const app = application.parse(await get("oauth2/applications/@me"));
  for (const id of new Set(ids))
    if (channel.parse(await get(`channels/${id}`)).id !== id)
      throw new Error("Channel mismatch");
  return app;
}

function describe(
  { adapter, paused, name }: Entry,
  running: boolean,
): ConnectionInstance {
  const {
    applicationId,
    allowedChannels,
    teamChannels = [],
    allowDMs,
    requireMention,
    useThreads,
    captureUrls,
  } = adapter;
  return {
    id: applicationId,
    name: name ?? `Discord ${applicationId.slice(-4)}`,
    identity: `${allowedChannels.length || "All"} ${allowedChannels.length === 1 ? "channel" : "channels"} · ${allowDMs ? "DMs on" : "DMs off"}`,
    state: paused ? "paused" : running ? "started" : "stopped",
    values: {
      allowedChannels,
      teamChannels,
      allowDMs,
      requireMention,
      useThreads,
      captureUrls,
    },
  };
}

/** One atomic inventory reserves each bot and channel even when paused. The
 * application ID, verified by Discord, is the stable identity, never a label. */
export class DiscordConnection {
  private readonly queue = new SerialQueue();
  private readonly setting;
  private readonly ctx: ConnectionContext;
  /** The bots that run. */
  private readonly sessions = new Map<string, DiscordSession>();
  /** The starts of the saved bots, until a change or a stop ends them. */
  private readonly starts = new Map<string, RetryingStart>();
  private instances: Entry[] = [];
  private revision = 0;
  private state: DiscordConnectionState = "stopped";
  constructor(ctx: ConnectionContext) {
    this.ctx = ctx;
    this.setting =
      ctx.config.ownerDiscord && !ctx.config.adapters.discord
        ? ctx.runtime.ownerSetting("chat.discord", stored)
        : undefined;
  }
  get ready(): boolean {
    return (
      this.state === "running" &&
      this.instances.every(
        ({ adapter, paused }) =>
          paused ||
          this.sessions.get(adapter.applicationId)?.listener.isRunning(),
      )
    );
  }
  /** Whether a bot that could not start is tried again. */
  get retrying(): boolean {
    return [...this.starts.values()].some(
      (start) => start.status === "retrying",
    );
  }
  get active(): DiscordChatAdapterConfig | undefined {
    return this.instances.find(({ adapter }) =>
      this.sessions.has(adapter.applicationId),
    )?.adapter;
  }
  /** Every bot that runs. */
  get listening(): DiscordChatAdapterConfig[] {
    return this.instances.flatMap(({ adapter }) =>
      this.sessions.has(adapter.applicationId) ? [adapter] : [],
    );
  }
  /**
   * The bot that has this channel, or none. Throws while that bot is paused
   * or has yet to start: whoever asks can then try again.
   */
  botOf(channelId: string): DiscordChatAdapterConfig | undefined {
    if (this.state !== "running")
      throw new Error("The Discord bots have not started");
    const bot = this.instances.find(({ adapter }) =>
      adapter.allowedChannels.includes(channelId),
    )?.adapter;
    if (bot && !this.sessions.has(bot.applicationId))
      throw new Error("The Discord bot of this channel does not run");
    return bot;
  }
  adapter(id: string): DiscordChatAdapterConfig | undefined {
    return this.sessions.has(id)
      ? this.instances.find((item) => item.adapter.applicationId === id)
          ?.adapter
      : undefined;
  }
  forChannel(threadId: string): DiscordChatAdapterConfig | undefined {
    const { channelId } = getThreadIdParts(threadId);
    return channelId
      ? this.instances.find(
          ({ adapter }) =>
            this.sessions.has(adapter.applicationId) &&
            adapter.allowedChannels.includes(channelId),
        )?.adapter
      : undefined;
  }
  app(id: string): ChatSdkApp | undefined {
    return this.sessions.get(id)?.app;
  }
  // The unsigned application ID only chooses a candidate. Its SDK adapter must
  // still authenticate the original signed request with that bot's public key.
  async webhook(request: Request): Promise<ChatSdkApp | undefined> {
    if (!this.sessions.size) return undefined;
    const parsed = z.object({ application_id: snowflake }).safeParse(
      await request
        .clone()
        .json()
        .catch(() => null),
    );
    return parsed.success ? this.app(parsed.data.application_id) : undefined;
  }
  start(): Promise<void> {
    return this.queue.run(async () => {
      const running = discordConnectionMachine.next(this.state, "start");
      if (!running) return;
      this.state = running;
      if (!this.setting) return;
      try {
        const saved = await this.setting.read();
        this.instances = saved.value ?? [];
        this.revision = saved.revision;
      } catch {
        this.state = discordConnectionMachine.take(this.state, "fail");
        this.ctx.runtime.logger.warn(
          "Could not restore Discord. Check the Brain encryption key.",
        );
        return;
      }
      for (const { adapter, paused } of this.instances)
        if (!paused) await this.startSaved(adapter);
    });
  }
  stop(): Promise<void> {
    return this.queue.run(async () => {
      this.state =
        discordConnectionMachine.next(this.state, "stop") ?? this.state;
      this.instances = [];
      const ids = new Set([...this.sessions.keys(), ...this.starts.keys()]);
      const results = await Promise.allSettled(
        [...ids].map((id) => this.retire(id)),
      );
      if (results.some((result) => result.status === "rejected"))
        throw new Error("Discord shutdown incomplete");
    });
  }
  async leave(): Promise<void> {
    await Promise.all(
      [...this.sessions.values()].map(({ waiting }) => waiting.leave()),
    );
  }
  /**
   * Starts a saved bot, and tries again while it cannot start yet. A change
   * to the bot, or a stop, ends the tries.
   */
  private startSaved(adapter: DiscordChatAdapterConfig): Promise<void> {
    const id = adapter.applicationId;
    const start = new RetryingStart({
      attempt: async (signal): Promise<void> => {
        const session = await this.prepare(adapter);
        if (signal.aborted) await session.app.shutdown();
        else this.activate(id, session);
      },
      baseDelayMs: Math.max(1, this.ctx.config.gatewayRestartDelayMs),
      maxDelayMs: CHAT_START_RETRY_MAX_MS,
      isPermanent: isListenerRefused,
      onFailure: (_error, retryInMs): void =>
        this.ctx.runtime.logger.warn(
          retryInMs === undefined
            ? "A Discord listener could not start. Check its settings in Connections."
            : "A Discord listener could not start yet; trying again",
          retryInMs === undefined ? undefined : { retryInMs },
        ),
      schedule: this.ctx.schedule,
    });
    this.starts.set(id, start);
    return start.start();
  }
  private async prepare(
    value: DiscordChatAdapterConfig,
  ): Promise<DiscordSession> {
    const session = this.ctx.build(value);
    try {
      await session.app.initialize();
      return session;
    } catch (error) {
      await session.app.shutdown().catch((): undefined => undefined);
      throw new ChatListenerStartError(!isChatConfigurationError(error));
    }
  }
  private activate(id: string, session: DiscordSession): void {
    this.sessions.set(id, session);
    session.listener.start();
    void session.waiting.answerLeftWaiting();
  }
  private async retire(id: string): Promise<void> {
    const start = this.starts.get(id);
    this.starts.delete(id);
    start?.stop();
    const session = this.sessions.get(id);
    this.sessions.delete(id);
    // A try under way when it was stopped leaves nothing running.
    await start?.settled();
    if (!session) return;
    try {
      await session.waiting.leave();
      await session.listener.stop();
    } finally {
      this.ctx.clearThreads(id);
      await session.app.shutdown();
    }
  }
  private view(): ConnectionView {
    const operator = this.ctx.config.adapters.discord;
    return {
      management:
        operator || !this.ctx.config.ownerDiscord
          ? "operator"
          : !this.setting
            ? "missing-key"
            : this.state === "running"
              ? "owner"
              : "unavailable",
      revision: this.revision,
      instances: operator
        ? [
            describe(
              { adapter: operator, paused: false },
              this.ctx.operatorListening(),
            ),
          ]
        : this.instances.map((item) =>
            describe(
              item,
              this.sessions
                .get(item.adapter.applicationId)
                ?.listener.isRunning() ?? false,
            ),
          ),
    };
  }
  routes(): WebRouteDefinition[] {
    return ownerRoutes(
      this.ctx.runtime,
      discordType,
      async (actor, request) => {
        if (request.method === "GET")
          return this.queue.run(() => reply(this.view()));
        const input = connectionChangeSchema.safeParse(
          await request.json().catch(() => null),
        );
        if (!input.success) return reply({ error: "Invalid request." }, 400);
        return this.queue.run(() => this.change(input.data, actor));
      },
    );
  }
  private async change(
    change: ConnectionChange,
    actor: string,
  ): Promise<Response> {
    if (!this.setting || this.view().management !== "owner")
      return reply({ error: "This connection cannot be changed here." }, 403);
    const conflict = (): Response =>
      reply({ error: "Reload before editing." }, 409);
    const previous = this.instances.find(
      (item) => item.adapter.applicationId === change.instanceId,
    );
    if (change.revision !== this.revision || (change.instanceId && !previous))
      return conflict();
    let next: Entry | undefined;
    if ("input" in change) {
      const parsed = inputSchema.safeParse(change.input);
      if (!parsed.success)
        return reply({ error: "Check the bot token and channel IDs." }, 400);
      const { botToken = previous?.adapter.botToken, ...options } = parsed.data;
      if (!botToken) return reply({ error: "Enter a bot token." }, 400);
      let app;
      try {
        app = await verify(
          this.ctx.fetch ?? fetch,
          botToken,
          options.allowedChannels,
        );
      } catch {
        return reply(
          { error: "Check credentials and channel permissions." },
          422,
        );
      }
      if (
        (previous && previous.adapter.applicationId !== app.id) ||
        (!previous && this.instances.length >= discordType.limit) ||
        this.instances.some(
          (item) =>
            item !== previous &&
            (item.adapter.applicationId === app.id ||
              item.adapter.allowedChannels.some((id) =>
                options.allowedChannels.includes(id),
              )),
        )
      )
        return reply(
          { error: "Use a distinct bot and channels for each connection." },
          412,
        );
      if (change.action === "test")
        return reply({ ...this.view(), verified: app.name });
      next = {
        name: change.name ?? previous?.name ?? app.name,
        paused: previous?.paused ?? false,
        adapter: discordAdapterConfigSchema.parse({
          ...options,
          botToken,
          applicationId: app.id,
          publicKey: app.verify_key,
        }),
      };
    } else {
      if (!previous) return conflict();
      const state = discordBotMachine.take(
        previous.paused ? "paused" : "on",
        change.action,
      );
      if (state !== "removed")
        next = { ...previous, paused: state === "paused" };
    }
    const id = next?.adapter.applicationId ?? change.instanceId;
    if (!id) return conflict();
    const updated = this.instances.filter((item) => item !== previous);
    if (next)
      updated.splice(
        previous ? this.instances.indexOf(previous) : updated.length,
        0,
        next,
      );
    const candidate =
      next && !next.paused ? await this.prepare(next.adapter) : undefined;
    let committed = false;
    try {
      const saved = await this.setting.replace(
        this.revision,
        actor,
        updated.length ? updated : null,
      );
      if (!saved) return conflict();
      this.revision = saved.revision;
      this.instances = updated;
      try {
        await this.retire(id);
      } catch {
        this.state = discordConnectionMachine.take(this.state, "fail");
        return reply(
          {
            error:
              "Saved, but Discord could not stop cleanly. Restart the Brain.",
          },
          503,
        );
      }
      if (candidate) this.activate(id, candidate);
      committed = true;
      return reply(this.view());
    } finally {
      if (!committed) await candidate?.app.shutdown();
    }
  }
}
