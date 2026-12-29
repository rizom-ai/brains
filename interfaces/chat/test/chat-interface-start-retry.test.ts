import { beforeEach, describe, expect, it } from "bun:test";
import { matrixBotCredentialsContract } from "@brains/contracts";
import { createMockAuthBackend } from "@brains/plugins/test";
import { createMockLogger, waitUntil } from "@brains/test-utils";
import { ChatConfigurationError } from "../src/chat-start-errors";
import type { RetrySchedule } from "../src/retrying-start";
import {
  MockChatSdk,
  baseMatrixConfig,
  baseSlackConfig,
  createChatPlugin,
  failNextInitializations,
  setupChatInterfaceTest,
  socketSlackConfig,
  type ChatInterfaceInstance,
} from "./harness/chat-interface-harness";

interface Timer {
  readonly delayMs: number;
  readonly run: () => void;
  canceled: boolean;
}

/** A clock whose timers fire only when the test says so. */
function fakeClock(): { schedule: RetrySchedule; timers: Timer[] } {
  const timers: Timer[] = [];
  const schedule: RetrySchedule = (run, delayMs) => {
    const timer: Timer = { delayMs, run, canceled: false };
    timers.push(timer);
    return (): void => {
      timer.canceled = true;
    };
  };
  return { schedule, timers };
}

interface HealthReport {
  status: string;
  message?: string | undefined;
}
type Health = () => Promise<HealthReport | undefined>;

const RETRYING = {
  status: "error",
  message: "Chat not connected; retrying",
};
const RUNNING = { status: "healthy", message: "Chat SDK app running" };

describe("ChatInterface start retry", () => {
  const warnings: string[] = [];
  const warningContexts: Array<Record<string, unknown> | undefined> = [];
  const logger = {
    ...createMockLogger(),
    warn: (message: string, context?: Record<string, unknown>): void => {
      warnings.push(message);
      warningContexts.push(context);
    },
  };
  logger.child = (): typeof logger => logger;
  const suite = setupChatInterfaceTest({ logger });
  beforeEach(() => {
    warnings.length = 0;
    warningContexts.length = 0;
  });

  async function install(plugin: ChatInterfaceInstance): Promise<{
    start: () => Promise<void>;
    stop: () => Promise<void>;
    health: Health;
  }> {
    await suite.harness.installPlugin(plugin);
    const registry = suite.harness.getMockShell().getDaemonRegistry();
    return {
      start: (): Promise<void> => registry.startPlugin("chat"),
      stop: (): Promise<void> => registry.stopPlugin("chat"),
      health: async (): Promise<HealthReport | undefined> =>
        (await registry.checkHealth("chat:chat")) ?? undefined,
    };
  }

  /** Fires the latest timer and waits for the try it starts to settle. */
  async function fire(
    timers: Timer[],
    health: Health,
    expected: HealthReport,
  ): Promise<void> {
    const before = timers.length;
    timers.at(-1)?.run();
    const deadline = Date.now() + 2_000;
    const settled = async (): Promise<boolean> =>
      timers.length > before ||
      (await health())?.message === expected.message ||
      (Date.now() < deadline && (await Bun.sleep(1), settled()));
    await settled();
  }

  it("keeps trying a platform that could not start, with capped backoff, until it starts", async () => {
    const clock = fakeClock();
    const chat = await install(
      createChatPlugin(
        {
          adapters: { slack: socketSlackConfig },
          gatewayRestartDelayMs: 1_000,
        },
        undefined,
        { scheduleRetry: clock.schedule },
      ),
    );
    failNextInitializations(
      new Error("socket hang up"),
      new Error("socket hang up"),
    );

    // The daemon starts: a platform that is down is not a failed boot.
    await chat.start();
    expect(await chat.health()).toMatchObject(RETRYING);
    expect(clock.timers.map((timer) => timer.delayMs)).toEqual([1_000]);

    await fire(clock.timers, chat.health, RUNNING);
    expect(await chat.health()).toMatchObject(RETRYING);
    expect(clock.timers.map((timer) => timer.delayMs)).toEqual([1_000, 2_000]);

    await fire(clock.timers, chat.health, RUNNING);
    expect(await chat.health()).toMatchObject(RUNNING);
    expect(clock.timers).toHaveLength(2);
    // One warning for each failed try.
    expect(
      warnings.filter(
        (message) => message === "Chat could not start yet; trying again",
      ),
    ).toHaveLength(2);
    // Each warning says why the start failed, so an operator can act on it.
    expect(
      warningContexts
        .filter((context) => context?.["retryInMs"] !== undefined)
        .map((context) => context?.["error"]),
    ).toEqual([
      expect.objectContaining({ message: "socket hang up" }),
      expect.objectContaining({ message: "socket hang up" }),
    ]);
    // The Chat SDK keeps a failed initialization, so each try got a new app
    // and the failed ones were shut down.
    expect(MockChatSdk.instances).toHaveLength(3);
    expect(MockChatSdk.instances[0]?.shutdown).toHaveBeenCalledTimes(1);
    expect(MockChatSdk.instances[1]?.shutdown).toHaveBeenCalledTimes(1);
    expect(MockChatSdk.instances[2]?.initialize).toHaveBeenCalledTimes(1);
    expect(MockChatSdk.instances[2]?.shutdown).not.toHaveBeenCalled();
    // The app that started is the one whose handlers answer.
    expect(MockChatSdk.instances[2]?.handlers.mentions).toHaveLength(1);

    await chat.stop();
  });

  it("caps the wait between tries at five minutes", async () => {
    const clock = fakeClock();
    const chat = await install(
      createChatPlugin(
        { adapters: { slack: baseSlackConfig }, gatewayRestartDelayMs: 60_000 },
        undefined,
        { scheduleRetry: clock.schedule },
      ),
    );
    failNextInitializations(
      ...Array.from({ length: 5 }, () => new Error("unreachable")),
    );

    await chat.start();
    await fire(clock.timers, chat.health, RUNNING);
    await fire(clock.timers, chat.health, RUNNING);
    await fire(clock.timers, chat.health, RUNNING);
    await fire(clock.timers, chat.health, RUNNING);

    expect(clock.timers.map((timer) => timer.delayMs)).toEqual([
      60_000, 120_000, 240_000, 300_000, 300_000,
    ]);
    await chat.stop();
  });

  it("stops trying when the interface stops", async () => {
    const clock = fakeClock();
    const chat = await install(
      createChatPlugin(
        { adapters: { slack: baseSlackConfig }, gatewayRestartDelayMs: 1_000 },
        undefined,
        { scheduleRetry: clock.schedule },
      ),
    );
    failNextInitializations(new Error("unreachable"));

    await chat.start();
    await chat.stop();
    const built = MockChatSdk.instances.length;
    clock.timers[0]?.run();
    await Bun.sleep(5);

    expect(clock.timers[0]?.canceled).toBe(true);
    expect(MockChatSdk.instances).toHaveLength(built);
    expect(MockChatSdk.instances.at(-1)?.initialize).not.toHaveBeenCalled();
    expect(await chat.health()).toMatchObject({
      status: "error",
      message: "Chat SDK app stopped",
    });
  });

  it("does not retry a token Slack refuses", async () => {
    const clock = fakeClock();
    const chat = await install(
      createChatPlugin(
        {
          adapters: { slack: socketSlackConfig },
          gatewayRestartDelayMs: 1_000,
        },
        undefined,
        { scheduleRetry: clock.schedule },
      ),
    );
    failNextInitializations(
      Object.assign(new Error("An API error occurred: invalid_auth"), {
        code: "slack_webapi_platform_error",
        data: { ok: false, error: "invalid_auth" },
      }),
    );

    const failure = await chat.start().then(
      (): undefined => undefined,
      (error: unknown): unknown => error,
    );

    expect(String(failure)).toContain("check the platform credentials");
    expect(clock.timers).toEqual([]);
  });

  it("retries a registered homeserver that could not supply its credentials yet", async () => {
    const clock = fakeClock();
    const { password: _, ...matrix } = baseMatrixConfig;
    let attempts = 0;
    suite.harness
      .getMockShell()
      .getMessageBus()
      .subscribe(matrixBotCredentialsContract.name, async () => {
        attempts += 1;
        return attempts === 1
          ? { success: false, error: "Homeserver not ready" }
          : {
              success: true,
              data: { userId: matrix.userId, password: "ready" },
            };
      });
    const chat = await install(
      createChatPlugin({ adapters: { matrix } }, undefined, {
        scheduleRetry: clock.schedule,
        fetch: async () => Response.json({ access_token: "t" }),
      }),
    );
    await chat.start();
    expect(await chat.health()).toMatchObject(RETRYING);
    await fire(clock.timers, chat.health, RUNNING);
    expect(await chat.health()).toMatchObject(RUNNING);
    expect(attempts).toBe(2);
    await chat.stop();
  });

  it("does not retry a Matrix bot that has no password to log in with", async () => {
    const clock = fakeClock();
    const { password: _, ...matrixWithoutPassword } = baseMatrixConfig;
    const chat = await install(
      createChatPlugin(
        {
          adapters: { matrix: matrixWithoutPassword },
          gatewayRestartDelayMs: 1_000,
        },
        undefined,
        { scheduleRetry: clock.schedule },
      ),
    );

    const failure = await chat.start().then(
      (): undefined => undefined,
      (error: unknown): unknown => error,
    );

    expect(failure).toBeInstanceOf(Error);
    expect(clock.timers).toEqual([]);
  });
});

describe("delegated chat connection start retry", () => {
  const origin = "https://brain.example";
  const suite = setupChatInterfaceTest({ encryptionKey: "r".repeat(32) });
  const auth = createMockAuthBackend({
    resolveSession: async () => ({
      userId: "ada",
      personId: "person-ada",
      displayName: "Ada",
      role: "admin",
      permissionLevel: "admin",
      status: "active",
      isAnchor: false,
    }),
  });

  const applicationId = "123456789012345678";
  const room = "234567890123456789";

  /** A brain with one saved Discord bot, stopped. */
  async function savedDiscordBot(schedule: RetrySchedule): Promise<{
    start: () => Promise<void>;
    stop: () => Promise<void>;
    health: Health;
    call: (body?: unknown) => Promise<Response>;
  }> {
    const plugin = createChatPlugin({ ownerDiscord: true }, () => undefined, {
      scheduleRetry: schedule,
      fetch: async (url): Promise<Response> =>
        Response.json(
          String(url).endsWith("@me")
            ? { id: applicationId, name: "Bot", verify_key: "a".repeat(64) }
            : { id: room, type: 0, guild_id: "guild" },
        ),
    });
    await suite.harness.installPlugin(plugin);
    const shell = suite.harness.getMockShell();
    shell.getAuthRegistry().bindBackend(auth);
    const registry = shell.getDaemonRegistry();
    const path = "/api/connections/discord";
    const bot = {
      start: (): Promise<void> => registry.startPlugin("chat"),
      stop: (): Promise<void> => registry.stopPlugin("chat"),
      health: async (): Promise<HealthReport | undefined> =>
        (await registry.checkHealth("chat:chat")) ?? undefined,
      call: async (body?: unknown): Promise<Response> => {
        const method = body ? "POST" : "GET";
        const route = plugin
          .getWebRoutes()
          .find((r) => r.method === method && r.path === path);
        if (!route) throw new Error("missing connection route");
        return route.handler(
          new Request(`${origin}${path}`, {
            method,
            headers: {
              cookie: "session=admin",
              origin,
              "content-type": "application/json",
            },
            ...(body ? { body: JSON.stringify(body) } : {}),
          }),
        );
      },
    };
    await bot.start();
    const saved = await bot.call({
      action: "save",
      revision: 0,
      input: {
        botToken: "synthetic-secret",
        allowedChannels: [room],
        requireMention: true,
        allowDMs: false,
        useThreads: true,
        captureUrls: false,
      },
    });
    expect(saved.status).toBe(200);
    await bot.stop();
    return bot;
  }

  it("starts a saved Discord bot once whatever kept it from starting has passed", async () => {
    const clock = fakeClock();
    const bot = await savedDiscordBot(clock.schedule);
    failNextInitializations(new Error("socket hang up"));
    await bot.start();

    expect(await bot.health()).toMatchObject(RETRYING);
    expect(clock.timers.map((timer) => timer.delayMs)).toEqual([1_000]);
    clock.timers[0]?.run();
    await Bun.sleep(5);

    expect(await bot.health()).toMatchObject(RUNNING);
    expect(await (await bot.call()).json()).toMatchObject({
      instances: [{ state: "started" }],
    });
    expect(clock.timers).toHaveLength(1);
    await bot.stop();
  });

  it("does not try a Discord bot again whose settings are wrong", async () => {
    const clock = fakeClock();
    const bot = await savedDiscordBot(clock.schedule);
    failNextInitializations(new ChatConfigurationError("No bot token"));
    await bot.start();

    expect(clock.timers).toEqual([]);
    expect(await bot.health()).toMatchObject({
      status: "error",
      message: "Chat SDK app stopped",
    });
    await bot.stop();
  });

  it.each(["pause", "disconnect", "stop"])(
    "stops trying a Discord bot after a %s",
    async (end) => {
      const clock = fakeClock();
      const bot = await savedDiscordBot(clock.schedule);
      failNextInitializations(new Error("socket hang up"));
      await bot.start();
      if (end === "stop") await bot.stop();
      else
        expect(
          (
            await bot.call({
              action: end,
              revision: 1,
              instanceId: applicationId,
            })
          ).status,
        ).toBe(200);
      const built = MockChatSdk.instances.length;
      expect(clock.timers[0]?.canceled).toBe(true);
      clock.timers[0]?.run();
      await Bun.sleep(5);
      expect(MockChatSdk.instances).toHaveLength(built);
      if (end !== "stop") await bot.stop();
    },
  );

  /** A Slack bot an Admin manages, with Studio's form for it. */
  async function managedSlack(schedule: RetrySchedule): Promise<{
    call: (body?: unknown) => Promise<Response>;
    registry: ReturnType<
      ReturnType<typeof suite.harness.getMockShell>["getDaemonRegistry"]
    >;
    healthy: () => Promise<boolean>;
  }> {
    const plugin = createChatPlugin({ ownerSlack: true }, () => undefined, {
      scheduleRetry: schedule,
      fetch: async (): Promise<Response> =>
        Response.json({
          ok: true,
          team_id: "T1",
          bot_id: "B1",
          user_id: "U1",
          bot: { app_id: "A1" },
          channel: { id: "C0123456789", is_member: true, is_archived: false },
        }),
    });
    await suite.harness.installPlugin(plugin);
    const shell = suite.harness.getMockShell();
    shell.getAuthRegistry().bindBackend(auth);
    const registry = shell.getDaemonRegistry();
    const path = "/api/connections/slack";
    const call = async (body?: unknown): Promise<Response> => {
      const method = body ? "POST" : "GET";
      const route = plugin
        .getWebRoutes()
        .find((r) => r.method === method && r.path === path);
      if (!route) throw new Error("missing connection route");
      return route.handler(
        new Request(`${origin}${path}`, {
          method,
          headers: {
            cookie: "session=admin",
            origin,
            "content-type": "application/json",
          },
          ...(body ? { body: JSON.stringify(body) } : {}),
        }),
      );
    };
    const deadline = Date.now() + 2_000;
    const healthy = async (): Promise<boolean> =>
      (await registry.checkHealth("chat:chat"))?.status === "healthy" ||
      (Date.now() < deadline && (await Bun.sleep(1), healthy()));
    return { call, registry, healthy };
  }

  const settings = {
    requireMention: true,
    allowDMs: false,
    captureUrls: false,
    allowedChannels: ["C0123456789"],
    botToken: "xoxb-test",
    appToken: "xapp-test",
  };

  it("listens again on its own after a change Slack was not there for", async () => {
    const clock = fakeClock();
    const { call, registry, healthy } = await managedSlack(clock.schedule);
    await registry.startPlugin("chat");
    await call({ action: "save", revision: 0, input: settings });

    // Slack drops out for the new settings, the saved ones and the first retry.
    failNextInitializations(
      new Error("socket hang up"),
      new Error("socket hang up"),
      new Error("socket hang up"),
    );
    const changed = await call({
      action: "save",
      revision: 1,
      instanceId: "primary",
      input: { ...settings, allowDMs: true },
    });
    expect(changed.status).toBe(503);
    await waitUntil(() => clock.timers.length > 0, "the next try");
    expect(await registry.checkHealth("chat:chat")).toMatchObject({
      message: "Chat not connected; retrying",
    });

    clock.timers[0]?.run();
    expect(await healthy()).toBe(true);
    expect(await (await call()).json()).toMatchObject({
      instances: [{ state: "started", values: { allowDMs: false } }],
    });

    await registry.stopPlugin("chat");
  });

  it("stays stopped when a change fails while the brain stops", async () => {
    const clock = fakeClock();
    const { call, registry } = await managedSlack(clock.schedule);
    await registry.startPlugin("chat");
    await call({ action: "save", revision: 0, input: settings });

    failNextInitializations(
      new Error("socket hang up"),
      new Error("socket hang up"),
    );
    const changing = call({
      action: "save",
      revision: 1,
      instanceId: "primary",
      input: { ...settings, allowDMs: true },
    });
    await registry.stopPlugin("chat");
    expect((await changing).status).toBe(503);
    await Bun.sleep(5);

    expect(await (await call()).json()).toMatchObject({
      instances: [{ state: "stopped" }],
    });
    expect(clock.timers.filter((timer) => !timer.canceled)).toEqual([]);
  });

  it("restores a saved Slack connection once Slack is reachable again", async () => {
    const clock = fakeClock();
    const { call, registry, healthy } = await managedSlack(clock.schedule);
    await registry.startPlugin("chat");
    const saved = await call({ action: "save", revision: 0, input: settings });
    expect(saved.status).toBe(200);
    await registry.stopPlugin("chat");

    // The brain restarts while Slack cannot be reached.
    failNextInitializations(new Error("socket hang up"));
    await registry.startPlugin("chat");

    expect(await registry.checkHealth("chat:chat")).toMatchObject({
      status: "error",
      message: "Chat not connected; retrying",
    });
    expect(clock.timers.map((timer) => timer.delayMs)).toEqual([1_000]);

    clock.timers[0]?.run();
    expect(await healthy()).toBe(true);
    expect(await (await call()).json()).toMatchObject({
      instances: [{ state: "started" }],
    });
    expect(clock.timers).toHaveLength(1);

    await registry.stopPlugin("chat");
  });
});
