import { describe, expect, it } from "bun:test";
import { createServicePluginContext } from "@brains/plugins";
import { newsletterSubscribersContract } from "@brains/contracts";
import { createPluginHarness, expectSuccess } from "@brains/plugins/test";
import { createResendPlugin } from "./newsletter-plugins";
import type { ResendFetch } from "../src/provider/resend/resend-client";

let fetchFn: ResendFetch = () =>
  Promise.reject(new Error("fetch called without a stub"));
const delegatingFetch: ResendFetch = (url, init) => fetchFn(url, init);

function stubFetch(handler: ResendFetch): void {
  fetchFn = handler;
}

describe("Resend newsletter subscriber tool", () => {
  it("subscribes through the canonical newsletter tool", async () => {
    stubFetch((url) => {
      if (String(url).endsWith("/contacts/reader%40example.com")) {
        return Promise.resolve({
          ok: false,
          status: 404,
          json: () => Promise.resolve({ message: "Contact not found" }),
        });
      }
      return Promise.resolve({
        ok: true,
        status: 201,
        json: () => Promise.resolve({ id: "contact-1" }),
      });
    });
    const harness = createPluginHarness();
    await harness.installPlugin(
      createResendPlugin(
        {
          apiKey: "resend-key",
          segmentId: "segment-1",
          from: "Rizom <newsletter@example.com>",
        },
        { fetch: delegatingFetch },
      ),
    );

    const result = await harness.executeTool("newsletter_subscribers", {
      action: "subscribe",
      email: "reader@example.com",
      name: "Reader Example",
    });

    expectSuccess(result);
    expect(result.data).toMatchObject({
      subscriberId: "contact-1",
      email: "reader@example.com",
      status: "regular",
      message: "subscribed",
    });
    await harness.reset();
  });

  it("keeps the public signup tool subscribe-only", async () => {
    const urls: string[] = [];
    stubFetch((url) => {
      urls.push(String(url));
      if (String(url).endsWith("/contacts/public%40example.com")) {
        return Promise.resolve({
          ok: false,
          status: 404,
          json: () => Promise.resolve({ message: "Contact not found" }),
        });
      }
      return Promise.resolve({
        ok: true,
        status: 201,
        json: () => Promise.resolve({ id: "contact-public" }),
      });
    });
    const harness = createPluginHarness();
    await harness.installPlugin(
      createResendPlugin(
        {
          apiKey: "resend-key",
          segmentId: "segment-1",
          from: "Rizom <newsletter@example.com>",
        },
        { fetch: delegatingFetch },
      ),
    );

    const result = await harness.executeTool("newsletter_signup", {
      email: "public@example.com",
      action: "list",
    });

    expectSuccess(result);
    expect(result.data).toMatchObject({
      subscriberId: "contact-public",
      message: "subscribed",
    });
    expect(urls).toEqual([
      "https://api.resend.com/contacts/public%40example.com",
      "https://api.resend.com/contacts",
    ]);
    await harness.reset();
  });
});

describe("the newsletter's list, changed from another plugin", () => {
  it("adds and takes off a reader when another plugin asks", async () => {
    const calls: string[] = [];
    stubFetch((url, init) => {
      calls.push(`${init.method ?? "GET"} ${String(url)}`);
      if (
        (init.method ?? "GET") === "GET" &&
        String(url).endsWith("/contacts/reader%40example.com")
      ) {
        return Promise.resolve({
          ok: false,
          status: 404,
          json: () => Promise.resolve({ message: "Contact not found" }),
        });
      }
      return Promise.resolve({
        ok: true,
        status: 200,
        json: () => Promise.resolve({ id: "contact-1" }),
      });
    });
    const harness = createPluginHarness();
    await harness.installPlugin(
      createResendPlugin(
        {
          apiKey: "resend-key",
          segmentId: "segment-1",
          from: "Rizom <newsletter@example.com>",
        },
        { fetch: delegatingFetch },
      ),
    );
    const messaging = createServicePluginContext(
      harness.getMockShell(),
      "paperstage-paste",
    ).messaging;

    const added = await messaging.request(newsletterSubscribersContract, {
      action: "subscribe",
      email: "reader@example.com",
    });
    expect(added).toMatchObject({
      status: "answered",
      data: { status: "done" },
    });
    expect(calls.some((call) => call.startsWith("POST"))).toBe(true);

    calls.length = 0;
    const removed = await messaging.request(newsletterSubscribersContract, {
      action: "unsubscribe",
      email: "reader@example.com",
    });
    expect(removed).toMatchObject({
      status: "answered",
      data: { status: "done" },
    });
    expect(calls.length).toBeGreaterThan(0);
  });

  it("answers nothing when the provider is not set up", async () => {
    const harness = createPluginHarness();
    await harness.installPlugin(createResendPlugin({ apiKey: "resend-key" }));
    const messaging = createServicePluginContext(
      harness.getMockShell(),
      "paperstage-paste",
    ).messaging;
    const asked = await messaging.request(newsletterSubscribersContract, {
      action: "subscribe",
      email: "reader@example.com",
    });
    expect(asked.status).not.toBe("answered");
  });
});
