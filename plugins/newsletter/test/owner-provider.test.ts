import { expect, it } from "bun:test";
import {
  createServicePluginContext,
  instantiatePluginPackageDefinition,
  SYSTEM_CHANNELS,
} from "@brains/plugins";
import {
  isPublishNotSent,
  publishRefusalReason,
  newsletterSubscribersContract,
  publishRegisterContract,
  type PublishProvider,
} from "@brains/contracts";
import {
  createPluginHarness,
  createMockAuthBackend,
} from "@brains/plugins/test";
import { selectNewsletterPackages } from "../src";
import { ownerNewsletterPackage } from "../src/provider/owner-provider";

it("selects one provider and preserves the deployment's authority", () => {
  expect(selectNewsletterPackages({ ownerDelivery: true }).provider?.kind).toBe(
    "owner-newsletter",
  );
  expect(
    selectNewsletterPackages({
      ownerDelivery: true,
      provider: { type: "buttondown", apiKey: "fixture" },
    }).provider?.kind,
  ).toBe("buttondown");
});

it("a registered publisher follows the current key, refuses a cross-provider credential replay and observes a pause", async () => {
  const harness = createPluginHarness({ encryptionKey: "a".repeat(32) });
  const shell = harness.getMockShell();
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
  const calls: string[] = [];
  const buttondown: { answer: () => Response } = {
    answer: () => Response.json({ results: [], next: null }),
  };
  const [plugin] = instantiatePluginPackageDefinition(
    ownerNewsletterPackage(async (url, init) => {
      calls.push(new URL(String(url)).hostname);
      if (String(url).endsWith("/domains"))
        return Response.json({
          data: [{ name: "example.org", status: "verified" }],
        });
      if (String(url).includes("buttondown") && String(url).includes("/emails"))
        return buttondown.answer();
      if (init?.method === "POST") return Response.json({ id: "sent" });
      if (String(url).endsWith("/contacts/reader%40example.org"))
        return Response.json({
          id: "contact",
          email: "reader@example.org",
          unsubscribed: false,
        });
      if (String(url).includes("/contacts/reader%40example.org/segments"))
        return Response.json({ data: [{ id: "segment" }] });
      return Response.json({ id: "segment" });
    }),
    { autoSendOnPublish: false },
    { name: "@brains/newsletter", version: "0.0.0-test" },
    { pluginId: "owner-newsletter" },
  );
  if (!plugin) throw new Error("No newsletter provider");
  const providers: PublishProvider[] = [];
  harness.subscribe<{ provider: PublishProvider }>(
    publishRegisterContract.name,
    async (msg) => {
      providers.push(msg.payload.provider);
      return { success: true };
    },
  );
  await harness.installPlugin(plugin);
  const signup = plugin
    .getApiRoutes?.()
    .find((route) => route.path === "/subscribe");
  expect(await signup?.admit?.("192.0.2.1")).toBeNull();
  expect((await signup?.admit?.())?.status).toBe(403);
  await harness.sendMessage(
    SYSTEM_CHANNELS.pluginsRegistered,
    { timestamp: new Date().toISOString(), pluginCount: 1 },
    "shell",
    true,
  );
  const publisher = providers[0];
  const route = plugin
    .getWebRoutes?.()
    .find(
      (r) => r.method === "POST" && r.path === "/api/connections/newsletter",
    );
  if (!route || !publisher) throw new Error("Missing settings or publisher");
  const change = async (
    action: string,
    revision: number,
    input?: unknown,
  ): Promise<Response> =>
    route.handler(
      new Request("https://brain.test/api/connections/newsletter", {
        method: "POST",
        headers: {
          origin: "https://brain.test",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          action,
          revision,
          input,
          instanceId: [1, 2, 4].includes(revision) ? "primary" : undefined,
        }),
      }),
      { remoteAddress: "127.0.0.1" },
    );
  const save = {
    provider: "resend",
    sender: "news@example.org",
    segment: "segment",
    apiKey: "re_fixture",
  };
  expect(await publisher.validateCredentials?.()).toBe(false);
  expect((await change("save", 0, save)).status).toBe(200);
  expect(await publisher.validateCredentials?.()).toBe(true);
  // A plugin's sign-up for someone on the owner's list needs no mailed link.
  const asked = await createServicePluginContext(
    shell,
    "paperstage-paste",
  ).messaging.request(newsletterSubscribersContract, {
    action: "subscribe",
    email: "reader@example.org",
  });
  expect(asked).toMatchObject({ status: "answered", data: { status: "done" } });
  expect((await change("save", 1, { provider: "buttondown" })).status).toBe(
    422,
  );
  expect(calls.every((host) => host === "api.resend.com")).toBe(true);
  expect((await change("pause", 1)).status).toBe(200);
  expect(await publisher.validateCredentials?.()).toBe(false);
  expect((await change("disconnect", 2)).status).toBe(200);
  expect(
    (await change("save", 3, { provider: "buttondown", apiKey: "fixture" }))
      .status,
  ).toBe(200);
  expect(calls.at(-1)).toContain("buttondown");

  // Whether an issue went out survives, though why it did not is kept back.
  const attempt = {
    key: "attempt-1",
    firstTriedAt: "2026-06-04T12:00:00.000Z",
    lastTriedAt: "2026-06-04T12:00:00.000Z",
  };
  const failure = async (): Promise<unknown> =>
    publisher.publish("Hello", { subject: "Issue 1" }).then(
      () => "published",
      (error: unknown) => error,
    );
  expect(await publisher.findPublished?.(attempt, {})).toEqual({
    outcome: "not-sent",
  });
  buttondown.answer = (): Response =>
    Response.json({ detail: "Key fixture is wrong" }, { status: 401 });
  const refused = await failure();
  expect(isPublishNotSent(refused)).toBe(true);
  expect(String(refused)).toContain("Newsletter provider request failed");
  expect(publishRefusalReason(refused)).toBeUndefined();
  // Unless the brain itself refused it, which its owner can correct.
  const nameless = await publisher.publish("Hello", {}).then(
    () => "published",
    (error: unknown) => error,
  );
  expect(publishRefusalReason(nameless)).toBe(
    "Newsletter subject is required for publishing",
  );
  buttondown.answer = (): Response => Response.json({}, { status: 502 });
  expect(isPublishNotSent(await failure())).toBe(false);
  expect((await change("disconnect", 4)).status).toBe(200);
  expect(publishRefusalReason(await failure())).toBe(
    "Newsletter delivery is not active",
  );
  await harness.reset();
});
