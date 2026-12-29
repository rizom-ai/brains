import { describe, expect, it } from "bun:test";
import { createMockAuthBackend } from "@brains/plugins/test";
import { connectionPath } from "@brains/contracts/owner-connection";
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
  input: { botToken: "synthetic-secret", ...options },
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
  path = connectionPath("discord"),
): Promise<Response> {
  const method = body ? "POST" : "GET";
  const route = plugin
    .getWebRoutes()
    .find((r) => r.method === method && r.path === path);
  if (!route) throw new Error("missing connection route");
  return route.handler(
    new Request(`${origin}${path}`, {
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
    await suite.harness.getMockShell().getDaemonRegistry().startPlugin("chat");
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
          input: { ...save.input, allowedChannels: [] },
        })
      ).status,
    ).toBe(400);
    for (const bad of [
      { allowedChannels: ["../users"] },
      { teamChannels: ["../users"] },
    ])
      expect(
        (await call(plugin, { ...save, input: { ...save.input, ...bad } }))
          .status,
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
  it("keeps two bots separate across edits, pause, restart and disconnect", async () => {
    const second = "333333333333333333";
    const other = "444444444444444444";
    const plugin = createChatPlugin({ ownerDiscord: true }, () => undefined, {
      fetch: async (url, init) => {
        const id =
          new Headers(init?.headers).get("authorization") === "Bot second"
            ? second
            : applicationId;
        return Response.json(
          String(url).endsWith("@me")
            ? { id, name: "Bot", verify_key: "a".repeat(64) }
            : { id: String(url).split("/").at(-1), type: 0, guild_id: "guild" },
        );
      },
    });
    await suite.harness.installPlugin(plugin);
    const shell = suite.harness.getMockShell();
    shell.getAuthRegistry().bindBackend(auth);
    const registry = shell.getDaemonRegistry();
    await registry.startPlugin("chat");
    const community = await call(plugin, {
      ...save,
      name: "Community",
      input: { ...save.input, teamChannels: [room] },
    });
    expect(await community.json()).toMatchObject({
      instances: [{ values: { teamChannels: [room] } }],
    });
    const first = MockChatSdk.instances[0];
    if (!first) throw new Error("Missing first session");
    const add = {
      ...save,
      name: "Developers",
      revision: 1,
      input: { ...options, botToken: "second", allowedChannels: [other] },
    };
    expect(
      (
        await call(plugin, {
          ...add,
          input: { ...add.input, allowedChannels: [room] },
        })
      ).status,
    ).toBe(412);
    expect(
      (
        await call(plugin, {
          ...add,
          input: { ...add.input, botToken: "same" },
        })
      ).status,
    ).toBe(412);
    expect(await (await call(plugin, add)).json()).toMatchObject({
      instances: [
        { name: "Community", state: "started" },
        { name: "Developers", state: "started" },
      ],
    });
    const next = MockChatSdk.instances[1];
    if (!next) throw new Error("Missing second session");
    const mention = next.handlers.mentions[0];
    if (!mention) throw new Error("Missing handler");
    for (const id of [room, other])
      await mention(
        createThread({
          id: `discord:guild:${id}`,
          channelId: `discord:guild:${id}`,
        }),
        createMessage(),
      );
    expect(suite.agentService.chat).toHaveBeenCalledTimes(1);
    expect(
      (
        await call(plugin, {
          action: "pause",
          revision: 2,
          instanceId: applicationId,
        })
      ).status,
    ).toBe(200);
    expect(first.shutdown).toHaveBeenCalledTimes(1);
    expect(next.shutdown).not.toHaveBeenCalled();
    await registry.stopPlugin("chat");
    await registry.startPlugin("chat");
    expect(await (await call(plugin)).json()).toMatchObject({
      instances: [
        { id: applicationId, state: "paused" },
        { id: second, state: "started" },
      ],
    });
    expect(
      await (
        await call(plugin, {
          action: "disconnect",
          revision: 3,
          instanceId: applicationId,
        })
      ).json(),
    ).toMatchObject({ instances: [{ id: second, state: "started" }] });
    expect(
      (
        await call(plugin, {
          action: "disconnect",
          revision: 4,
          instanceId: applicationId,
        })
      ).status,
    ).toBe(409);
    await registry.stopPlugin("chat");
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
      verified: "Field notes",
      instances: [],
      revision: 0,
    });
    expect(MockChatSdk.instances).toHaveLength(1);
    const results = await Promise.all([call(plugin, save), call(plugin, save)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    const view = await (await call(plugin)).text();
    expect(view).not.toContain(save.input.botToken);
    expect(JSON.parse(view)).toMatchObject({
      instances: [{ id: applicationId, state: "started", values: options }],
      revision: 1,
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
      instanceId: applicationId,
      input: { ...options, botToken: "rejected-secret" },
    });
    expect(failure.status).toBe(422);
    expect(await failure.text()).not.toContain("rejected-secret");
    expect(old.shutdown).not.toHaveBeenCalled();
    expect(
      (
        await call(plugin, {
          action: "save",
          revision: 1,
          instanceId: applicationId,
          input: { ...options, allowDMs: true },
        })
      ).status,
    ).toBe(200);
    expect(tokens.at(-1)).toBe(`Bot ${save.input.botToken}`);
    await MockChatSdk.instances[2]?.handlers.mentions[0]?.(
      createThread({ isDM: true }),
      createMessage(),
    );
    expect(suite.agentService.chat).toHaveBeenCalledTimes(2);
    expect(old.shutdown).toHaveBeenCalledTimes(1);
    expect(
      (
        await call(plugin, {
          ...save,
          revision: 2,
          instanceId: applicationId,
          input: { ...options, botToken: "rotated-secret" },
        })
      ).status,
    ).toBe(200);
    expect(tokens.at(-1)).toBe("Bot rotated-secret");
    expect(slack.shutdown).not.toHaveBeenCalled();
    await registry.stopPlugin("chat");
    await registry.startPlugin("chat");
    await Bun.sleep(0);
    expect(lastAdapter.discord?.startGatewayListener).toHaveBeenCalled();
    expect(await (await call(plugin)).json()).toMatchObject({
      instances: [{ state: "started" }],
      revision: 3,
    });
    expect(
      (
        await call(plugin, {
          action: "pause",
          revision: 3,
          instanceId: applicationId,
        })
      ).status,
    ).toBe(200);
    await registry.stopPlugin("chat");
    await registry.startPlugin("chat");
    expect(await (await call(plugin)).json()).toMatchObject({
      instances: [{ state: "paused" }],
      revision: 4,
    });
    expect(
      await (
        await call(plugin, {
          action: "resume",
          revision: 4,
          instanceId: applicationId,
        })
      ).json(),
    ).toMatchObject({ instances: [{ state: "started" }], revision: 5 });
    expect(
      (
        await call(plugin, {
          action: "disconnect",
          revision: 5,
          instanceId: applicationId,
        })
      ).status,
    ).toBe(200);
    await registry.stopPlugin("chat");
    await registry.startPlugin("chat");
    expect(await (await call(plugin)).json()).toMatchObject({
      instances: [],
      revision: 6,
    });
    await registry.stopPlugin("chat");
  });
});

describe("delegated Slack and Matrix", () => {
  const suite = setupChatInterfaceTest({ encryptionKey: "z".repeat(32) });
  it("validates both Slack tokens, gates rooms, keeps Matrix independent, and applies pauses to the delivery channel", async () => {
    const urls: string[] = [];
    const home = "https://matrix.example.org";
    const userId = "@bot:example.org";
    const plugin = createChatPlugin(
      { ownerSlack: true, ownerMatrix: { baseUrl: home, userId } },
      () => undefined,
      {
        fetch: async (url, init) => {
          const path = String(url);
          urls.push(path);
          const token = new Headers(init?.headers).get("authorization");
          if (token === "Bearer xapp-wrong") throw new Error(token);
          if (token === "Bearer xoxb-limited")
            return Response.json(
              { ok: true, team_id: "T1", bot_id: "B1", user_id: "U1" },
              { headers: { "x-oauth-scopes": "users:read" } },
            );
          if (path.startsWith(home))
            return Response.json({
              user_id: userId,
              access_token: "private-session",
              joined_rooms: ["!room:example.org"],
            });
          return Response.json({
            ok: true,
            team_id: "T1",
            bot_id: "B1",
            user_id: "U1",
            bot: { app_id: "A1" },
            channel: { id: "C0123456789", is_member: true, is_archived: false },
          });
        },
      },
    );
    await suite.harness.installPlugin(plugin);
    const shell = suite.harness.getMockShell();
    shell.getAuthRegistry().bindBackend(auth);
    const registry = shell.getDaemonRegistry();
    await registry.startPlugin("chat");
    const send = (
      id: string,
      body?: { action: string; revision: number; input?: unknown },
    ): Promise<Response> =>
      call(
        plugin,
        body && { ...body, instanceId: body.revision ? "primary" : undefined },
        "session=admin",
        origin,
        `/api/connections/${id}`,
      );
    const { useThreads: _, ...chatOptions } = options;
    const slack = {
      ...chatOptions,
      allowedChannels: ["C0123456789"],
      teamChannels: ["C0123456789"],
      botToken: "xoxb-test",
      appToken: "xapp-test",
    };
    const matrix = {
      ...chatOptions,
      allowedChannels: ["!room:example.org"],
      allowDMs: true,
      password: "private-password",
    };
    shell.getChannelRegistry().finalize();
    const delivery = shell.getChannelRegistry().getDeliveryProvider("matrix");
    expect(await delivery?.isAvailable()).toBe(false);
    expect(
      (await send("slack", { action: "test", revision: 0, input: slack }))
        .status,
    ).toBe(200);
    expect(MockChatSdk.instances).toHaveLength(0);
    expect(
      (
        await send("slack", {
          action: "save",
          revision: 0,
          input: { ...slack, allowedChannels: [] },
        })
      ).status,
    ).toBe(400);
    const saved = await send("slack", {
      action: "save",
      revision: 0,
      input: slack,
    });
    expect(await saved.json()).toMatchObject({
      instances: [
        {
          state: "started",
          values: {
            allowedChannels: slack.allowedChannels,
            teamChannels: slack.teamChannels,
          },
        },
      ],
      revision: 1,
    });
    const old = MockChatSdk.instances[0];
    if (!old) throw new Error("Slack did not start");
    const rejected = await send("slack", {
      action: "save",
      revision: 1,
      input: { ...slack, appToken: "xapp-wrong" },
    });
    expect(rejected.status).toBe(422);
    expect(await rejected.text()).not.toContain("xapp-wrong");
    for (const override of [
      { appToken: "xapp-1-A2-other" },
      { botToken: "xoxb-limited" },
    ]) {
      expect(
        (
          await send("slack", {
            action: "save",
            revision: 1,
            input: { ...slack, ...override },
          })
        ).status,
      ).toBe(422);
    }
    expect(old.shutdown).not.toHaveBeenCalled();
    expect(
      (
        await send("matrix", {
          action: "save",
          revision: 0,
          input: { ...matrix, baseUrl: "https://other.test" },
        })
      ).status,
    ).toBe(400);
    expect(
      (await send("matrix", { action: "save", revision: 0, input: matrix }))
        .status,
    ).toBe(200);
    expect(urls.at(-1)).toBe(`${home}/_matrix/client/v3/logout`);
    expect(await delivery?.isAvailable()).toBe(true);
    expect(await (await send("matrix")).text()).not.toContain(
      "private-password",
    );
    expect(
      await (await send("matrix", { action: "pause", revision: 1 })).json(),
    ).toMatchObject({ instances: [{ state: "paused" }] });
    expect(await delivery?.isAvailable()).toBe(false);
    expect(old.shutdown).not.toHaveBeenCalled();
    expect(
      (await send("matrix", { action: "resume", revision: 1 })).status,
    ).toBe(409);
    await registry.stopPlugin("chat");
    await registry.startPlugin("chat");
    expect(await (await send("matrix")).json()).toMatchObject({
      instances: [{ state: "paused" }],
    });
    expect(await (await send("slack")).json()).toMatchObject({
      instances: [{ state: "started" }],
    });
    expect(
      await (await send("matrix", { action: "resume", revision: 2 })).json(),
    ).toMatchObject({ instances: [{ state: "started" }] });
    expect(await delivery?.isAvailable()).toBe(true);
    expect(
      (await send("matrix", { action: "disconnect", revision: 3 })).status,
    ).toBe(200);
    expect(await delivery?.isAvailable()).toBe(false);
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
