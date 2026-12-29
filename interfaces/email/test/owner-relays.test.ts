import { expect, it, spyOn } from "bun:test";
import {
  createMockAuthBackend,
  createPluginHarness,
} from "@brains/plugins/test";
import { sha256Hex } from "@brains/utils/hash";
import { z } from "@brains/utils/zod";
import { createEmailPlugin } from "./email-plugin";
import type { EmailConfigInput, SmtpTransportFactory } from "../src";

const from = "sender@example.org";
const relay = { host: "smtp.example.org", port: 465 } as const;
const config = { ownerResend: true, ownerLettermint: true, ownerSmtp: relay };
const smtp = {
  from,
  provider: `smtp-${sha256Hex("smtp.example.org:465").slice(0, 24)}`,
  user: "fixture-user",
  password: " fixture-password ",
};
const lettermint = { from, provider: "lettermint", token: "fixture-token" };
const message = {
  recipient: "recipient@example.org",
  subject: "Hello",
  text: "Demo",
  idempotencyKey: "example",
  sensitivity: "secret" as const,
};
type Harness = ReturnType<typeof createPluginHarness>;
interface Fixture {
  harness: Harness;
  opened: Parameters<SmtpTransportFactory>[0][];
  events: string[];
  call(body?: unknown): Promise<Response>;
  send(): Promise<unknown>;
  available(): Promise<boolean>;
}
async function install(
  policy: EmailConfigInput,
  previous?: Harness,
): Promise<Fixture> {
  const harness = createPluginHarness({ encryptionKey: "s".repeat(32) });
  const shell = harness.getMockShell();
  if (previous)
    spyOn(shell, "getRuntimeState").mockReturnValue(
      previous.getMockShell().getRuntimeState(),
    );
  shell.getAuthRegistry().bindBackend(
    createMockAuthBackend({
      resolveSession: async () => ({
        userId: "owner",
        personId: "person",
        displayName: "Owner",
        status: "active",
        permissionLevel: "admin",
        role: "admin",
        isAnchor: true,
      }),
    }),
  );
  const opened: Fixture["opened"] = [];
  const events: string[] = [];
  const plugin = createEmailPlugin(policy, {
    fetchImpl: async () => {
      events.push("unexpected HTTP");
      throw new Error("Unexpected HTTP");
    },
    smtpTransportFactory: (options) => {
      opened.push(options);
      return {
        verify: async (): Promise<void> => {
          events.push("verify");
          if (options.auth.pass === "bad-token") throw new Error("bad-token");
        },
        sendMail: async (mail): Promise<{ messageId: string }> => {
          events.push(`send:${mail.from.address}`);
          return { messageId: "delivered" };
        },
        close: (): void => {
          events.push("close");
        },
      };
    },
  });
  await harness.installPlugin(plugin);
  await harness.finalizeRegistration();
  const delivery = shell.getChannelRegistry().getDeliveryProvider("email");
  if (!delivery) throw new Error("Missing email channel");
  return {
    harness,
    opened,
    events,
    available: () => delivery.isAvailable(),
    send: () => delivery.send(message),
    call: async (body?: unknown): Promise<Response> => {
      const method = body ? "POST" : "GET";
      const route = plugin
        .getWebRoutes?.()
        .find(
          (item) =>
            item.path === "/api/connections/mail" && item.method === method,
        );
      if (!route) throw new Error("Missing mail route");
      return route.handler(
        new Request(`https://brain.test${route.path}`, {
          method,
          headers: {
            origin: "https://brain.test",
            "content-type": "application/json",
          },
          ...(body ? { body: JSON.stringify(body) } : {}),
        }),
      );
    },
  };
}
const saved = { instanceId: "primary", revision: 1 };

it("reads the encrypted Resend account saved before provider selection without rewriting it", async () => {
  const app = await install(config);
  try {
    const shell = app.harness.getMockShell();
    const id = "connection.mail";
    const sealer = shell.getSealing().forPurpose(`owner-setting:${id}`);
    if (!sealer) throw new Error("Missing fixture encryption");
    const store = shell.getRuntimeState().scoped({
      namespace: "owner.settings",
      schema: z.object({ revision: z.number(), sealed: z.string() }),
    });
    const row = {
      revision: 7,
      sealed: sealer.seal(
        JSON.stringify({
          value: { config: { apiKey: "re_legacy", from }, paused: false },
          history: [],
        }),
        `${id}:7`,
      ),
    };
    await store.set(id, row);
    expect(await app.available()).toBe(true);
    expect(await (await app.call()).json()).toMatchObject({
      revision: 7,
      instances: [{ state: "saved", values: { provider: "resend", from } }],
    });
    expect(
      (
        await app.call({
          action: "save",
          instanceId: "primary",
          revision: 7,
          input: lettermint,
        })
      ).status,
    ).toBe(422);
    expect(app.events).toEqual([]);
    expect(await store.get(id)).toEqual(row);
  } finally {
    await app.harness.reset();
  }
});

it("verifies Lettermint on the fixed STARTTLS relay, rotates while paused and never tests by sending", async () => {
  const app = await install(config);
  try {
    expect(
      (await app.call({ action: "test", revision: 0, input: lettermint }))
        .status,
    ).toBe(200);
    expect(app.events).toEqual(["verify", "close"]);
    expect(await app.available()).toBe(false);
    expect(app.opened[0]).toMatchObject({
      host: "smtp.lettermint.co",
      port: 587,
      secure: false,
      requireTLS: true,
      forceAuth: true,
      auth: { user: "lettermint", pass: lettermint.token },
    });
    const result = await app.call({
      action: "save",
      revision: 0,
      input: lettermint,
    });
    expect(result.status).toBe(200);
    expect(await result.text()).not.toContain(lettermint.token);
    expect(await app.send()).toMatchObject({
      status: "sent",
      providerDeliveryId: "delivered",
    });
    expect(app.events).toEqual([
      "verify",
      "close",
      "verify",
      "close",
      `send:${from}`,
      "close",
    ]);
    const bad = await app.call({
      ...saved,
      action: "save",
      input: { ...lettermint, token: "bad-token" },
    });
    expect(bad.status).toBe(422);
    expect(await bad.text()).not.toContain("bad-token");
    expect(app.events.slice(-2)).toEqual(["verify", "close"]);
    expect(await app.send()).toMatchObject({ status: "sent" });
    expect(app.opened.at(-1)?.auth.pass).toBe(lettermint.token);
    expect(
      (await app.call({ ...saved, action: "test", input: smtp })).status,
    ).toBe(422);
    expect(
      (
        await app.call({
          ...saved,
          action: "save",
          input: { ...lettermint, host: "evil.example" },
        })
      ).status,
    ).toBe(400);
    expect((await app.call({ ...saved, action: "pause" })).status).toBe(200);
    expect(
      (
        await app.call({
          ...saved,
          revision: 2,
          action: "save",
          input: { ...lettermint, token: "rotation" },
        })
      ).status,
    ).toBe(200);
    expect(await app.available()).toBe(false);
    expect(await app.send()).toMatchObject({ status: "failed" });
    expect(
      (await app.call({ ...saved, revision: 3, action: "resume" })).status,
    ).toBe(200);
    expect(await app.send()).toMatchObject({ status: "sent" });
    expect(app.opened.at(-1)?.auth.pass).toBe("rotation");
  } finally {
    await app.harness.reset();
  }
});
it("binds SMTP login and even stale forms to one approved destination across policy changes", async () => {
  const app = await install(config);
  const change = { action: "save", revision: 0, input: smtp };
  expect((await app.call(change)).status).toBe(200);
  expect(await app.send()).toMatchObject({ status: "sent" });
  expect(app.opened[1]).toMatchObject({
    ...relay,
    secure: true,
    forceAuth: true,
    auth: { user: smtp.user, pass: smtp.password },
  });
  const view = await (await app.call()).text();
  expect(view).not.toContain(smtp.user);
  expect(view).not.toContain(smtp.password);
  const edit = await app.call({
    ...saved,
    action: "test",
    input: { provider: smtp.provider, from: "updated@example.org" },
  });
  expect(edit.status).toBe(200);
  expect(app.opened.at(-1)?.auth).toEqual({
    user: smtp.user,
    pass: smtp.password,
  });
  const other = {
    ...config,
    ownerSmtp: { ...relay, host: "another.example.org" },
  };
  const changed = await install(other, app.harness);
  const restored = await install(config, app.harness);
  try {
    expect(await (await changed.call()).json()).toMatchObject({
      instances: [{ state: "blocked", values: {} }],
    });
    expect(await changed.available()).toBe(false);
    expect(await changed.send()).toMatchObject({ status: "failed" });
    expect((await changed.call({ ...saved, action: "resume" })).status).toBe(
      403,
    );
    expect(
      (await changed.call({ ...saved, action: "test", input: smtp })).status,
    ).toBe(403);
    expect(await restored.available()).toBe(true);
    expect(
      (await changed.call({ ...saved, action: "disconnect" })).status,
    ).toBe(200);
    expect(await restored.available()).toBe(false);
    expect((await changed.call({ ...change, revision: 2 })).status).toBe(422);
    expect(changed.opened).toEqual([]);
  } finally {
    await changed.harness.reset();
    await restored.harness.reset();
    await app.harness.reset();
  }
});
it("does not widen Resend-only permission or replace a deployment-managed sender", async () => {
  const limited = await install({ ownerResend: true });
  const managed = await install({ ...config, apiKey: "re_operator", from });
  try {
    expect(
      (await limited.call({ action: "test", revision: 0, input: lettermint }))
        .status,
    ).toBe(422);
    expect(
      (await managed.call({ action: "save", revision: 0, input: lettermint }))
        .status,
    ).toBe(403);
    expect(limited.events).toEqual([]);
    expect(managed.events).toEqual([]);
  } finally {
    await limited.harness.reset();
    await managed.harness.reset();
  }
});
