import {
  DISCORD_CONNECTION_PATH,
  discordChangeSchema,
  discordConnectionViewSchema,
  type DiscordChange,
  type DiscordConnectionView,
} from "@brains/contracts/chat";
import {
  isLoopbackIssuer,
  issuerFromRequest,
  requireSameOriginJson,
  type InterfaceRuntime,
  type WebRouteDefinition,
} from "@brains/sdk/internal/interface-runtime";
import { SerialQueue } from "@brains/utils/serial-queue";
import { z } from "@brains/utils/zod";
import type { ChatFetch } from "./chat-input-builder";
import type { ChatSdkApp } from "./chat-sdk-app";
import {
  discordAdapterConfigSchema,
  type ChatConfig,
  type DiscordChatAdapterConfig,
} from "./config";

export interface DiscordSession {
  app: ChatSdkApp;
  listener: { start(): void; stop(): Promise<void>; isRunning(): boolean };
}

interface ConnectionContext {
  runtime: Pick<InterfaceRuntime, "auth" | "ownerSetting" | "logger">;
  config: ChatConfig;
  operatorListening(): boolean;
  build(config: DiscordChatAdapterConfig): DiscordSession;
  clearThreads(): void;
  fetch?: ChatFetch | undefined;
}

const application = z.object({
  id: z.string().regex(/^\d{17,20}$/),
  name: z.string().min(1),
  verify_key: z.string().regex(/^[0-9a-f]{64}$/i),
});
const channel = z.object({
  id: z.string(),
  guild_id: z.string(),
  type: z.union([z.literal(0), z.literal(5)]),
});

function reply(
  body: DiscordConnectionView | { error: string },
  status = 200,
): Response {
  return Response.json(
    "error" in body ? body : discordConnectionViewSchema.parse(body),
    { status, headers: { "Cache-Control": "no-store" } },
  );
}

/** Read-only checks against Discord itself. Do not accept destinations or signing keys from the form. */
async function verify(
  fetcher: ChatFetch,
  token: string,
  ids: string[],
): Promise<z.output<typeof application>> {
  const signal = AbortSignal.timeout(12_000);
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
  for (const id of new Set(ids)) {
    const room = channel.parse(await get(`channels/${id}`));
    if (room.id !== id) throw new Error("Channel mismatch");
  }
  return app;
}

/** Only the web process runs this lifecycle. A replacement has its own SDK app:
 * changing Discord must not log Matrix out or interrupt the Slack socket. */
export class DiscordConnection {
  private readonly queue = new SerialQueue();
  private readonly setting;
  private readonly ctx: ConnectionContext;
  private session: DiscordSession | undefined;
  private revision = 0;
  private running = false;
  private failed = false;
  private current: DiscordChatAdapterConfig | undefined;

  constructor(ctx: ConnectionContext) {
    this.ctx = ctx;
    this.setting =
      ctx.config.ownerDiscord && !ctx.config.adapters.discord
        ? ctx.runtime.ownerSetting("chat.discord", discordAdapterConfigSchema)
        : undefined;
  }

  /** Daemon readiness, not proof of Discord authentication or delivery. */
  get ready(): boolean {
    return (
      this.running &&
      !this.failed &&
      (!this.session || this.session.listener.isRunning())
    );
  }

  get app(): ChatSdkApp | undefined {
    return this.session?.app;
  }
  get adapter(): DiscordChatAdapterConfig | undefined {
    return this.current;
  }

  start(): Promise<void> {
    return this.queue.run(async () => {
      if (this.running) return;
      this.running = true;
      if (!this.setting) return;
      try {
        const saved = await this.setting.read();
        this.revision = saved.revision;
        if (saved.value) {
          const prepared = await this.prepare(saved.value);
          this.activate(prepared, saved.value);
        }
        this.failed = false;
      } catch {
        this.failed = true;
        this.ctx.runtime.logger.warn(
          "Could not restore Discord. Check the Brain encryption key and connection state.",
        );
      }
    });
  }

  stop(): Promise<void> {
    return this.queue.run(async () => {
      this.running = false;
      await this.retire();
    });
  }

  private async prepare(
    value: DiscordChatAdapterConfig,
  ): Promise<DiscordSession> {
    const session = this.ctx.build(value);
    try {
      await session.app.initialize();
      return session;
    } catch {
      await session.app.shutdown();
      throw new Error("Discord initialization failed");
    }
  }

  private activate(
    session: DiscordSession,
    value: DiscordChatAdapterConfig,
  ): void {
    this.current = value;
    this.session = session;
    session.listener.start();
  }

  private async retire(): Promise<void> {
    const session = this.session;
    this.session = undefined;
    this.current = undefined;
    if (!session) return;
    try {
      await session.listener.stop();
    } finally {
      this.ctx.clearThreads();
      await session.app.shutdown();
    }
  }

  private view(): DiscordConnectionView {
    const operator = this.ctx.config.adapters.discord;
    const adapter = operator ?? this.current;
    return {
      management:
        operator || !this.ctx.config.ownerDiscord
          ? "operator"
          : !this.setting
            ? "missing-key"
            : this.failed || !this.running
              ? "unavailable"
              : "owner",
      listening: operator
        ? this.ctx.operatorListening()
        : (this.session?.listener.isRunning() ?? false),
      revision: this.revision,
      applicationId: adapter?.applicationId ?? null,
      options: adapter
        ? {
            allowedChannels: adapter.allowedChannels,
            allowDMs: adapter.allowDMs,
            requireMention: adapter.requireMention,
            useThreads: adapter.useThreads,
            captureUrls: adapter.captureUrls,
          }
        : null,
    };
  }

  routes(): WebRouteDefinition[] {
    return (["GET", "POST"] as const).map((method) => ({
      method,
      path: DISCORD_CONNECTION_PATH,
      public: true,
      handler: async (request: Request): Promise<Response> => {
        try {
          const principal = await this.ctx.runtime
            .auth()
            ?.resolveSession(request);
          if (principal?.permissionLevel !== "admin")
            return reply({ error: "Admin session required." }, 403);
          if (method === "GET")
            return await this.queue.run(() => reply(this.view()));
          const denied = requireSameOriginJson(request);
          if (denied) return denied;
          const origin = issuerFromRequest(request);
          if (!origin.startsWith("https://") && !isLoopbackIssuer(origin))
            return reply({ error: "Use HTTPS for connections." }, 403);
          const input = discordChangeSchema.safeParse(
            await request.json().catch(() => null),
          );
          if (!input.success)
            return reply(
              {
                error: "Enter a valid token and 1–20 Discord text channel IDs.",
              },
              400,
            );
          return await this.queue.run(() =>
            this.change(input.data, principal.userId),
          );
        } catch {
          // Provider errors, invalid payloads and SDK exceptions may contain credentials.
          return reply(
            {
              error:
                "Discord settings could not be applied. Reload to check the current connection.",
            },
            503,
          );
        }
      },
    }));
  }

  private async change(input: DiscordChange, actor: string): Promise<Response> {
    if (!this.setting || this.view().management !== "owner")
      return reply({ error: "This connection cannot be changed here." }, 403);
    const conflict = (): Response =>
      reply({ error: "The connection changed. Reload before editing." }, 409);
    if (input.revision !== this.revision) return conflict();
    let value: DiscordChatAdapterConfig | null = null;
    let name: string | undefined;
    if (input.action !== "disconnect") {
      const botToken = input.botToken ?? this.current?.botToken;
      if (!botToken) return reply({ error: "Enter a bot token." }, 400);
      let app;
      try {
        app = await verify(
          this.ctx.fetch ?? fetch,
          botToken,
          input.options.allowedChannels,
        );
      } catch {
        return reply(
          {
            error:
              "Could not verify the bot and channels. Check the token, invite and channel permissions.",
          },
          422,
        );
      }
      if (this.current && app.id !== this.current.applicationId)
        return reply(
          {
            error: "Disconnect the current bot before switching applications.",
          },
          409,
        );
      name = app.name;
      if (input.action === "test")
        return reply({ ...this.view(), verifiedApplication: name });
      value = discordAdapterConfigSchema.parse({
        ...input.options,
        botToken,
        applicationId: app.id,
        publicKey: app.verify_key,
      });
    }
    const candidate = value ? await this.prepare(value) : undefined;
    let committed = false;
    try {
      const saved = await this.setting.replace(input.revision, actor, value);
      if (!saved) return conflict();
      this.revision = saved.revision;
      try {
        await this.retire();
      } catch {
        this.failed = true;
        return reply(
          {
            error:
              "Saved, but Discord could not stop cleanly. Restart the Brain.",
          },
          503,
        );
      }
      if (candidate && value) this.activate(candidate, value);
      committed = true;
      return reply({ ...this.view(), verifiedApplication: name });
    } finally {
      if (!committed) await candidate?.app.shutdown();
    }
  }
}
