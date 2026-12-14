import { describe, expect, it } from "bun:test";
import { createMockAuthBackend } from "@brains/plugins/test";
import { DISCORD_CONNECTION_PATH } from "@brains/contracts/chat";
import {
  baseDiscordConfig,
  baseSlackConfig,
  createChatPlugin,
  createMessage,
  createThread,
  MockChatSdk,
  lastAdapter,
  setupChatInterfaceTest,
  type ChatInterfaceInstance,
} from "./harness/chat-interface-harness";

const origin = "https://brain.example";
const applicationId = "123456789012345678";
const room = "234567890123456789";
const options = {
  allowedChannels: [room],
  requireMention: true,
  allowDMs: false,
  useThreads: true,
  captureUrls: false,
};
const save = {
  action: "save",
  revision: 0,
  botToken: "synthetic-secret",
  options,
};
const auth = createMockAuthBackend({
  resolveSession: async (request) => {
    const cookie = request.headers.get("cookie");
    if (!cookie) return undefined;
    const role = cookie === "session=admin" ? "admin" : "trusted";
    return {
      userId: "ada",
      personId: "person-ada",
      displayName: "Ada",
      role,
      permissionLevel: role,
      status: "active",
      isAnchor: false,
    };
  },
});
async function call(
  plugin: ChatInterfaceInstance,
  body?: unknown,
  cookie = "session=admin",
  from = origin,
): Promise<Response> {
  const method = body ? "POST" : "GET";
  const route = plugin
    .getWebRoutes()
    .find((r) => r.method === method && r.path === DISCORD_CONNECTION_PATH);
  if (!route) throw new Error("missing connection route");
  return route.handler(
    new Request(`${origin}${DISCORD_CONNECTION_PATH}`, {
      method,
      headers: { cookie, origin: from, "content-type": "application/json" },
      ...(body ? { body: JSON.stringify(body) } : {}),
    }),
  );
}

describe("Studio Discord connection", () => {
  const suite = setupChatInterfaceTest({ encryptionKey: "k".repeat(32) });
  it("checks the browser session and origin before provider access; never grants all channels by omission", async () => {
    const plugin = createChatPlugin({ ownerDiscord: true });
    await suite.harness.installPlugin(plugin);
    suite.harness.getMockShell().getAuthRegistry().bindBackend(auth);
    expect((await call(plugin, undefined, "")).status).toBe(403);
    expect((await call(plugin, save, "session=trusted")).status).toBe(403);
    expect(
      (await call(plugin, save, "session=admin", "https://other.example"))
        .status,
    ).toBe(403);
    expect(
      (
        await call(plugin, {
          ...save,
          options: { ...options, allowedChannels: [] },
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await call(plugin, {
          ...save,
          options: { ...options, allowedChannels: ["../users"] },
        })
      ).status,
    ).toBe(400);
  });
  it("does not supersede a deployment connection", async () => {
    const plugin = createChatPlugin({
      ownerDiscord: true,
      adapters: { discord: baseDiscordConfig },
    });
    await suite.harness.installPlugin(plugin);
    suite.harness.getMockShell().getAuthRegistry().bindBackend(auth);
    const view = await call(plugin);
    expect(view.headers.get("cache-control")).toBe("no-store");
    const text = await view.text();
    expect(text).not.toContain(baseDiscordConfig.botToken);
    expect(JSON.parse(text)).toMatchObject({ management: "operator" });
    expect((await call(plugin, save)).status).toBe(403);
  });
  it("verifies, activates, rotates and disconnects without stopping Slack; restores only the saved revision", async () => {
    const tokens: string[] = [];
    const plugin = createChatPlugin(
      { ownerDiscord: true, adapters: { slack: baseSlackConfig } },
      () => undefined,
      {
        fetch: async (input, init) => {
          const token = new Headers(init?.headers).get("authorization") ?? "";
          tokens.push(token);
          if (token === "Bot rejected-secret") throw new Error(token);
          if (String(input).endsWith("/oauth2/applications/@me"))
            return Response.json({
              id: applicationId,
              name: "Field notes",
              verify_key: "a".repeat(64),
            });
          if (String(input).endsWith(`/channels/${room}`))
            return Response.json({ id: room, guild_id: "123", type: 0 });
          return new Response(null, { status: 403 });
        },
      },
    );
    await suite.harness.installPlugin(plugin);
    const shell = suite.harness.getMockShell();
    shell.getAuthRegistry().bindBackend(auth);
    const registry = shell.getDaemonRegistry();
    await registry.startPlugin("chat");
    const slack = MockChatSdk.instances[0];
    if (!slack) throw new Error("Missing Slack app");
    expect(
      await (await call(plugin, { ...save, action: "test" })).json(),
    ).toMatchObject({
      verifiedApplication: "Field notes",
      listening: false,
      revision: 0,
    });
    expect(MockChatSdk.instances).toHaveLength(1);
    const results = await Promise.all([call(plugin, save), call(plugin, save)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const view = await (await call(plugin)).text();
    expect(view).not.toContain(save.botToken);
    expect(JSON.parse(view)).toMatchObject({
      applicationId,
      listening: true,
      revision: 1,
      options,
    });
    const old = MockChatSdk.instances[1];
    if (!old) throw new Error("Missing Discord app");
    const allowed = createThread({
      id: `discord:guild:${room}`,
      channelId: `discord:guild:${room}`,
    });
    const mention = old.handlers.mentions[0];
    if (!mention) throw new Error("Missing Discord mention handler");
    await mention(createThread(), createMessage());
    await mention(createThread({ isDM: true }), createMessage());
    expect(suite.agentService.chat).not.toHaveBeenCalled();
    await mention(allowed, createMessage());
    expect(suite.agentService.chat).toHaveBeenCalledTimes(1);
    const failure = await call(plugin, {
      ...save,
      revision: 1,
      botToken: "rejected-secret",
    });
    expect(failure.status).toBe(422);
    expect(await failure.text()).not.toContain("rejected-secret");
    expect(old.shutdown).not.toHaveBeenCalled();
    expect(
      (
        await call(plugin, {
          action: "save",
          revision: 1,
          options: { ...options, allowDMs: true },
        })
      ).status,
    ).toBe(200);
    expect(tokens.at(-1)).toBe(`Bot ${save.botToken}`);
    await MockChatSdk.instances[2]?.handlers.mentions[0]?.(
      createThread({ isDM: true }),
      createMessage(),
    );
    expect(suite.agentService.chat).toHaveBeenCalledTimes(2);
    expect(old.shutdown).toHaveBeenCalledTimes(1);
    expect(
      (await call(plugin, { ...save, revision: 2, botToken: "rotated-secret" }))
        .status,
    ).toBe(200);
    expect(tokens.at(-1)).toBe("Bot rotated-secret");
    expect(slack.shutdown).not.toHaveBeenCalled();
    await registry.stopPlugin("chat");
    await registry.startPlugin("chat");
    await Bun.sleep(0);
    expect(lastAdapter.discord?.startGatewayListener).toHaveBeenCalled();
    expect(await (await call(plugin)).json()).toMatchObject({
      listening: true,
      revision: 3,
    });
    expect(
      (await call(plugin, { action: "disconnect", revision: 3 })).status,
    ).toBe(200);
    await registry.stopPlugin("chat");
    await registry.startPlugin("chat");
    expect(await (await call(plugin)).json()).toMatchObject({
      listening: false,
      revision: 4,
      options: null,
    });
    await registry.stopPlugin("chat");
  });
});

describe("without an encryption key", () => {
  const suite = setupChatInterfaceTest();
  it("reports the missing prerequisite without persisting a token", async () => {
    const plugin = createChatPlugin({ ownerDiscord: true });
    await suite.harness.installPlugin(plugin);
    suite.harness.getMockShell().getAuthRegistry().bindBackend(auth);
    expect(await (await call(plugin)).json()).toMatchObject({
      management: "missing-key",
    });
    expect((await call(plugin, save)).status).toBe(403);
  });
});
