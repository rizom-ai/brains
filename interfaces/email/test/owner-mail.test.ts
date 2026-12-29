import { expect, it } from "bun:test";
import {
  createPluginHarness,
  createMockAuthBackend,
} from "@brains/plugins/test";
import { createEmailPlugin } from "./email-plugin";

it("reads active mail credentials per delivery and never sends a verification email", async () => {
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
  const sent: string[] = [];
  const plugin = createEmailPlugin(
    { ownerResend: true },
    {
      fetchImpl: async (url, init) => {
        if (String(url) === "https://api.resend.com/domains")
          return Response.json({
            data: [{ name: "example.org", status: "verified" }],
          });
        sent.push(new Headers(init?.headers).get("authorization") ?? "");
        return Response.json({ id: "123" });
      },
    },
  );
  await harness.installPlugin(plugin);
  await harness.finalizeRegistration();
  const provider = shell.getChannelRegistry().getDeliveryProvider("email");
  const post = plugin
    .getWebRoutes?.()
    .find(
      (route) =>
        route.method === "POST" && route.path === "/api/connections/mail",
    );
  if (!provider || !post) throw new Error("missing owner delivery or settings");
  const change = async (
    action: string,
    revision: number,
    input?: unknown,
  ): Promise<Response> =>
    post.handler(
      new Request("https://brain.test/api/connections/mail", {
        method: "POST",
        headers: {
          origin: "https://brain.test",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          action,
          revision,
          input,
          instanceId: revision ? "primary" : undefined,
        }),
      }),
      { remoteAddress: "127.0.0.1" },
    );
  const mail = {
    provider: "resend",
    from: "sender@example.org",
    apiKey: "re_fixture",
  };
  const message = {
    recipient: "recipient@example.org",
    subject: "Example",
    text: "A test",
    idempotencyKey: "message-1",
    sensitivity: "secret" as const,
  };
  expect(await provider.isAvailable()).toBe(false);
  expect((await change("test", 0, mail)).status).toBe(200);
  expect(await provider.isAvailable()).toBe(false);
  expect(
    (await change("save", 0, { ...mail, from: "sender@another.org" })).status,
  ).toBe(422);
  expect(await (await change("save", 0, mail)).text()).not.toContain(
    "re_fixture",
  );
  expect(sent).toEqual([]);
  expect(await provider.isAvailable()).toBe(true);
  expect(await provider.send(message)).toMatchObject({ status: "sent" });
  expect((await change("pause", 1)).status).toBe(200);
  expect(await provider.send(message)).toMatchObject({ status: "failed" });
  expect(
    (await change("save", 2, { ...mail, apiKey: "re_rotated" })).status,
  ).toBe(200);
  expect(await provider.isAvailable()).toBe(false);
  expect((await change("resume", 3)).status).toBe(200);
  expect(
    await provider.send({ ...message, idempotencyKey: "message-2" }),
  ).toMatchObject({ status: "sent" });
  expect(sent).toEqual(["Bearer re_fixture", "Bearer re_rotated"]);
  expect((await change("disconnect", 4)).status).toBe(200);
  expect(await provider.isAvailable()).toBe(false);
  await harness.reset();
});
