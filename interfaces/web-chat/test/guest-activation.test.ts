import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { BunSchedulerBackend } from "@brains/scheduler";
import { TestSchedulerBackend } from "@brains/scheduler/test";
import {
  createPluginHarness,
  type PluginTestHarness,
  recordStudioWorkspaces,
} from "@brains/plugins/test";
import {
  SitePageResponse,
  type IRuntimeStateNamespace,
  type IRuntimeStateStore,
  type InteractionInfo,
} from "@brains/plugins";
import {
  ASK_BOX_STATE_KEY,
  askBoxAvailabilityState,
  sharedStateNamespace,
  siteBuildRequestContract,
  type AskBoxAvailability,
} from "@brains/contracts";
import { publicPagePolicy } from "@brains/utils/page-policy";
import { createWebChatPlugin, type WebChatPlugin } from "./web-chat-plugin";
import { FakeGuestSpend } from "./guest-spend-fake";
import { testGuestPolicy } from "./fixtures/guest-policy";
import { GuestUsageRecord } from "../src/guest-usage-record";
import {
  guestIssuanceNamespace,
  guestIssuanceStateSchema,
} from "../src/guest-issuance";
import {
  guestAdmissionNamespace,
  guestAdmissionStateSchema,
  type GuestAdmissionState,
} from "../src/guest-admission-state";

const harnesses: PluginTestHarness<WebChatPlugin>[] = [];
/** Every fixture's guest-maintenance daemon runs on this clock. */
let scheduler = new TestSchedulerBackend();
let scheduled: ReturnType<typeof spyOn> | undefined;
beforeEach(() => {
  scheduler = new TestSchedulerBackend();
  scheduled = spyOn(
    BunSchedulerBackend.prototype,
    "scheduleInterval",
  ).mockImplementation((interval, callback) =>
    scheduler.scheduleInterval(interval, callback),
  );
});
afterEach(async () => {
  for (const harness of harnesses.splice(0)) await harness.reset();
  scheduled?.mockRestore();
});

interface Fixture {
  send(
    path: string,
    body?: unknown,
    headers?: Record<string, string>,
    origin?: string,
  ): Promise<Response>;
  ledger: IRuntimeStateStore<GuestAdmissionState>;
  calls(): number;
  previewPaths: string[];
  askBox(): Promise<AskBoxAvailability | null>;
  /** The Ask box record as each site build request found it. */
  buildRequests: (AskBoxAvailability | null)[];
  /** Runtime state shared by every process of one deployment, across restarts. */
  state: IRuntimeStateNamespace;
  /** The brain's budget, which the owner sets under Brain → Spending. */
  spend: FakeGuestSpend;
  /** The owner sets the brain's budget under Brain → Spending; a maintenance cycle follows. */
  budget(monthlyUsd: number): Promise<void>;
  /** One guest-maintenance cycle, as each minute brings. */
  cycle(): Promise<void>;
  /** The public Ask door Web Chat advertises, as the brain lists it. */
  askDoor(): InteractionInfo | undefined;
}

async function fixture(
  role: "public" | "trusted" | "admin" = "admin",
  domain: string | null = "rizom.ai",
  options: {
    profileAvailable?: boolean;
    disabled?: boolean;
    guest?: "local-test";
    guestPolicy?: typeof testGuestPolicy;
    now?: () => number;
    studio?: boolean;
    /** Whether the brain has a site builder to hear build requests. */
    siteBuilder?: boolean;
    /** The deployment's state from an earlier run, as after a restart. */
    state?: IRuntimeStateNamespace;
    /** The brain's budget; none is set unless a test sets one. */
    spend?: FakeGuestSpend;
  } = {},
): Promise<Fixture> {
  const spend = options.spend ?? new FakeGuestSpend();
  const harness = createPluginHarness<WebChatPlugin>(domain ? { domain } : {});
  harnesses.push(harness);
  if (options.state)
    spyOn(harness.getMockShell(), "getRuntimeState").mockReturnValue(
      options.state,
    );
  let calls = 0;
  harness.getMockShell().setAgentService({
    guestReady: options.profileAvailable !== false,
    chat: async (): Promise<never> => {
      calls++;
      throw new Error("Activation must not call the model");
    },
    confirmPendingAction: async (): Promise<never> => {
      throw new Error("No agent action expected");
    },
    invalidateAgent: (): void => {},
  });
  const plugin = createWebChatPlugin(
    options.disabled
      ? { guest: false }
      : options.guest
        ? { guest: options.guest }
        : {},
    {
      resolveAuthSession: async (): Promise<boolean> => role !== "public",
      resolvePermissionLevel: async (): Promise<typeof role> => role,
      ...(options.guestPolicy ? { guestPolicy: options.guestPolicy } : {}),
      guestHttp: { spend, ...(options.now ? { now: options.now } : {}) },
    },
  );
  recordStudioWorkspaces(harness.getMockShell(), { host: () => "/studio" });
  const askBox = (): Promise<AskBoxAvailability | null> =>
    harness
      .getMockShell()
      .getRuntimeState()
      .scoped({
        // The record Web Chat shares, as `@brains/web-chat:ask-box`.
        namespace: sharedStateNamespace("@brains/web-chat:ask-box"),
        schema: askBoxAvailabilityState.schema,
      })
      .get(ASK_BOX_STATE_KEY);
  const buildRequests: (AskBoxAvailability | null)[] = [];
  if (options.siteBuilder !== false)
    harness
      .getMockShell()
      .getMessageBus()
      .subscribe(siteBuildRequestContract.name, async () => {
        buildRequests.push(await askBox());
        return { success: true };
      });
  await harness.installPlugin(plugin);
  if (options.studio) {
    spyOn(harness.getMockShell(), "getPluginWebRoutes").mockReturnValue([
      {
        pluginId: "studio",
        fullPath: "/chat",
        definition: {
          path: "/chat",
          method: "GET",
          role: "studio-chat",
          handler: async (): Promise<Response> => new Response("Studio"),
        },
      },
    ]);
  }
  await plugin.ready();
  await harness.getMockShell().getDaemonRegistry().startPlugin("web-chat");
  const cycle = (): Promise<void> => scheduler.advanceBy(60_000);
  const ledger = harness.getMockShell().getRuntimeState().scoped({
    namespace: guestAdmissionNamespace,
    schema: guestAdmissionStateSchema,
  });
  const send = async (
    path: string,
    body?: unknown,
    headers: Record<string, string> = {},
    origin = "https://rizom.ai",
  ): Promise<Response> => {
    const method = body === undefined ? "GET" : "POST";
    const request = new Request(`${origin}${path}`, {
      method,
      headers: {
        Accept: "application/json",
        ...(body === undefined
          ? {}
          : { Origin: "https://rizom.ai", "Content-Type": "application/json" }),
        ...headers,
      },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const route = plugin
      .getWebRoutes()
      .find((r) => r.path === path && r.method === method);
    return route
      ? route.handler(request, { remoteAddress: "172.18.0.2" })
      : new Response("Not found", { status: 404 });
  };
  return {
    send,
    ledger,
    cycle,
    calls: (): number => calls,
    state: harness.getMockShell().getRuntimeState(),
    spend,
    budget: async (monthlyUsd): Promise<void> => {
      spend.monthlyMicroUsd = monthlyUsd * 1_000_000;
      await cycle();
    },
    askBox,
    askDoor: (): InteractionInfo | undefined =>
      harness
        .getMockShell()
        .listInteractions()
        .find(
          (interaction) =>
            interaction.pluginId === "web-chat" &&
            interaction.id === "public-ask",
        ),
    buildRequests,
    previewPaths: plugin
      .getWebRoutes()
      .filter((r) => r.preview === true)
      .map((r) => `${r.method} ${r.path}`)
      .sort(),
  };
}

describe("Ask box availability for site builds in any process", () => {
  it("records nothing served while the brain has no budget", async () => {
    const f = await fixture();
    expect(f.previewPaths).toContain("GET /ask/assets/box.js");
    expect(await f.askBox()).toEqual({ public: false, preview: false });
  });

  it("records the box served on the site and its preview with the brain's budget, and not once it is used up", async () => {
    const f = await fixture();
    await f.budget(10);
    expect(await f.askBox()).toEqual({ public: true, preview: true });
    f.spend.chargedMicroUsd = 10_000_000;
    await f.cycle();
    expect(await f.askBox()).toEqual({ public: false, preview: false });
  });

  it("asks for a site build only when the door changes, once the box record follows it", async () => {
    const f = await fixture();
    await f.cycle();
    expect(f.buildRequests).toEqual([]);
    await f.budget(10);
    await f.cycle();
    expect(f.buildRequests).toEqual([{ public: true, preview: true }]);
    f.spend.chargedMicroUsd = 10_000_000;
    await f.cycle();
    expect(f.buildRequests).toEqual([
      { public: true, preview: true },
      { public: false, preview: false },
    ]);
  });

  it("withdraws the box while the usage record is full and offers it again after cleanup", async () => {
    let now = Date.now();
    const clock = (): number => now;
    const bounds = { ...testGuestPolicy.usageRecord, maxRecords: 1 };
    const f = await fixture("public", "brain.test", {
      guestPolicy: { ...testGuestPolicy, usageRecord: bounds, budgeted: true },
      now: clock,
    });
    const usage = new GuestUsageRecord(f.state, bounds, clock);
    expect(f.askDoor()?.status).toBe("available");
    expect(await usage.open("a".repeat(64))).toBe("opened");
    await f.cycle();
    expect(await f.askBox()).toEqual({ public: false, preview: false });
    expect(f.askDoor()?.status).toBe("disabled");
    await f.cycle();
    now += bounds.retentionSeconds * 1000;
    await f.cycle();
    expect(f.askDoor()?.status).toBe("available");
    expect(f.buildRequests).toEqual([
      { public: false, preview: false },
      { public: true, preview: true },
    ]);
  });

  it("changes nothing while the brain's budget cannot be read", async () => {
    const f = await fixture();
    await f.budget(10);
    f.spend.reachable = false;
    await f.cycle();
    expect(await f.askBox()).toEqual({ public: true, preview: true });
    expect(f.buildRequests).toHaveLength(1);
  });

  it("records the box in a brain without a site builder", async () => {
    const f = await fixture("admin", "rizom.ai", { siteBuilder: false });
    await f.budget(10);
    expect(await f.askBox()).toEqual({ public: true, preview: true });
  });

  it("keeps the box served across a restart that begins before the guest profile is ready", async () => {
    const running = await fixture();
    await running.budget(10);
    // A deploy restarts the app; the search index is not ready at registration yet.
    const restarted = await fixture("admin", "rizom.ai", {
      profileAvailable: false,
      state: running.state,
      spend: running.spend,
    });
    expect(await restarted.askBox()).toEqual({ public: true, preview: true });
  });

  it("records a configured guest policy as served everywhere", async () => {
    const f = await fixture("admin", "rizom.ai", { guest: "local-test" });
    expect(await f.askBox()).toEqual({ public: true, preview: true });
  });

  it("records that it does not while guest chat is off", async () => {
    const f = await fixture("admin", "rizom.ai", { disabled: true });
    expect(f.previewPaths).not.toContain("GET /ask/assets/box.js");
    await f.budget(10);
    expect(await f.askBox()).toEqual({ public: false, preview: false });
  });
});

describe("the public Ask door", () => {
  it("is advertised, off, while the brain has no budget", async () => {
    const f = await fixture();
    expect(f.askDoor()).toMatchObject({
      label: "Ask",
      href: "/ask",
      kind: "human",
      visibility: "public",
      status: "disabled",
    });
  });

  it("opens with the brain's budget, closes when it is used up, and reopens when it is raised", async () => {
    const f = await fixture();
    await f.budget(10);
    expect(f.askDoor()?.status).toBe("available");
    f.spend.chargedMicroUsd = 10_000_000;
    await f.cycle();
    expect(f.askDoor()?.status).toBe("disabled");
    await f.budget(20);
    expect(f.askDoor()?.status).toBe("available");
  });

  it("stays open across a restart while the budget lasts", async () => {
    const running = await fixture();
    await running.budget(10);
    const restarted = await fixture("admin", "rizom.ai", {
      profileAvailable: false,
      state: running.state,
      spend: running.spend,
    });
    expect(restarted.askDoor()?.status).toBe("available");
  });

  it("is open with a configured guest policy, and off when guest chat is disabled", async () => {
    const configured = await fixture("admin", "rizom.ai", {
      guest: "local-test",
    });
    expect(configured.askDoor()?.status).toBe("available");
    const disabled = await fixture("admin", "rizom.ai", { disabled: true });
    expect(disabled.askDoor()?.status).toBe("disabled");
  });
});

describe("managed guest chat using deployment conventions", () => {
  for (const studio of [false, true]) {
    it(`keeps managed guest Ask separate from the operator redirect (studio=${studio})`, async () => {
      const f = await fixture("admin", "rizom.ai", { studio });
      await f.budget(10);
      const operator = await f.send("/ask/authenticated");
      expect(operator.status).toBe(studio ? 303 : 404);
      expect(operator.headers.get("Location")).toBe(studio ? "/chat" : null);
      expect(operator.headers.get("Cache-Control")).toBe("no-store");
      // Guest Ask stays a guest surface on the site and its preview, even for the owner.
      for (const origin of ["https://rizom.ai", "https://preview.rizom.ai"]) {
        const guest = await f.send("/ask", undefined, {}, origin);
        expect(guest).toBeInstanceOf(SitePageResponse);
        expect(guest.status).toBe(200);
        const policy = guest.headers.get("Content-Security-Policy") ?? "";
        const nonce = /'nonce-([\w-]{36})'/.exec(policy)?.[1];
        expect(policy).toBe(publicPagePolicy(nonce ?? ""));
        const html = await guest.text();
        expect(html).toContain("/ask/assets/ask.js");
        expect(html.match(/<script(?![^>]*\ssrc=)[^>]*>/g)).toEqual([
          `<script nonce="${nonce}">`,
        ]);
      }
      const elsewhere = await f.send(
        "/ask",
        undefined,
        {},
        "https://other.test",
      );
      expect(elsewhere).not.toBeInstanceOf(SitePageResponse);
      expect(f.calls()).toBe(0);
    });

    it(`redirects the explicit operator path with configured guest access (studio=${studio})`, async () => {
      const f = await fixture("public", "rizom.ai", {
        guest: "local-test",
        studio,
      });
      const response = await f.send("/ask/authenticated");
      expect(response.status).toBe(studio ? 303 : 404);
      expect(response.headers.get("Location")).toBe(studio ? "/chat" : null);
      expect(f.calls()).toBe(0);
    });
  }

  it("redirects /ask to Studio while the brain has no budget, and serves it once one is set", async () => {
    const f = await fixture("public", "rizom.ai", { studio: true });
    const closed = await f.send("/ask");
    expect(closed.status).toBe(303);
    expect(closed.headers.get("Location")).toBe("/chat");
    f.spend.monthlyMicroUsd = 10_000_000;
    // The page follows the budget at once; the box record follows within a cycle.
    expect(await f.send("/ask")).toBeInstanceOf(SitePageResponse);
    // A used-up budget keeps the page, which says it cannot answer.
    f.spend.chargedMicroUsd = 10_000_000;
    expect(await f.send("/ask")).toBeInstanceOf(SitePageResponse);
  });

  it("keeps the Ask page and its files while the brain's budget cannot be read, and spends nothing", async () => {
    const f = await fixture("public", "rizom.ai", { studio: true });
    await f.budget(10);
    f.spend.reachable = false;
    expect(await f.send("/ask")).toBeInstanceOf(SitePageResponse);
    expect((await f.send("/ask/assets/page.css")).status).toBe(200);
    expect((await f.send("/ask/assets/box.js")).status).toBe(200);
    expect((await f.send("/api/chat/guest/session", {})).status).toBe(503);
    expect(f.spend.leases.size).toBe(0);
    expect(f.calls()).toBe(0);
  });

  it("declares only the guest presentation and API routes for preview", async () => {
    const f = await fixture();
    expect(f.previewPaths).toEqual(
      [
        "DELETE /api/chat/guest/sessions",
        "GET /api/chat/guest/messages",
        "GET /ask",
        "GET /ask/assets/ask.css",
        "GET /ask/assets/ask.js",
        // The shared box loader every consuming site loads, the boot it loads
        // at the current version, and that version.
        "GET /ask/assets/boot.js",
        "GET /ask/assets/box.js",
        "GET /ask/assets/dashboard.css",
        "GET /ask/assets/dashboard.js",
        "GET /ask/assets/guest.css",
        "GET /ask/assets/guest.js",
        "GET /ask/assets/page.css",
        "GET /ask/assets/version",
        "POST /api/chat/guest",
        "POST /api/chat/guest/session",
      ].sort(),
    );
  });

  it("has no activation endpoint: the brain's budget is the only switch", async () => {
    const f = await fixture();
    expect((await f.send("/api/chat/guest/access")).status).toBe(404);
    expect(
      (await f.send("/api/chat/guest/access", { enabled: true })).status,
    ).toBe(404);
    expect(await f.ledger.list({ limit: 10 })).toHaveLength(0);
    expect(f.calls()).toBe(0);
  });

  it("serves scoped Ask styles without replacing the site chrome", async () => {
    const f = await fixture();
    await f.budget(10);
    const response = await f.send(
      "/ask/assets/page.css",
      undefined,
      {},
      "https://preview.rizom.ai",
    );
    expect(response.status).toBe(200);
    const css = await response.text();
    expect(css).toContain(".guest-ask");
    expect(css).not.toContain("guest-masthead");
    expect(css).not.toMatch(/(?:^|\n)body\s*\{/);
    expect(
      await f.send("/ask", undefined, {}, "https://preview.rizom.ai"),
    ).toBeInstanceOf(SitePageResponse);
    expect(await f.send("/ask")).toBeInstanceOf(SitePageResponse);
    const visitor = await fixture("public");
    expect((await visitor.send("/ask/assets/page.css")).status).toBe(404);
    expect(f.calls()).toBe(0);
  });

  it("opens sessions under changed session limits once the brain has a budget", async () => {
    const f = await fixture();
    // A deployment whose session ledger was written under earlier limits.
    await f.state
      .scoped({
        namespace: guestIssuanceNamespace,
        schema: guestIssuanceStateSchema,
      })
      .set("deployment", {
        version: 1,
        revision: 4,
        policy: "a".repeat(64),
        enabled: true,
        lastSeenAt: Date.now() - 60_000,
        attempts: [],
        slots: {},
      });
    await f.budget(10);
    expect(
      (
        await f.send(
          "/api/chat/guest/session",
          {},
          { Origin: "https://preview.rizom.ai" },
          "https://preview.rizom.ai",
        )
      ).status,
    ).toBe(200);
  });

  it("brings the session ledger to the current limits when it restarts", async () => {
    const running = await fixture();
    await running.budget(10);
    const sessions = running.state.scoped({
      namespace: guestIssuanceNamespace,
      schema: guestIssuanceStateSchema,
    });
    const ledger = await sessions.get("deployment");
    // As a deployment finds it after a release changed its session limits.
    await sessions.set("deployment", {
      ...(ledger ?? {
        version: 1,
        revision: 0,
        enabled: true,
        lastSeenAt: Date.now() - 60_000,
        attempts: [],
        slots: {},
      }),
      policy: "a".repeat(64),
    });
    const restarted = await fixture("admin", "rizom.ai", {
      state: running.state,
      spend: running.spend,
    });
    expect(
      (
        await restarted.send(
          "/api/chat/guest/session",
          {},
          { Origin: "https://preview.rizom.ai" },
          "https://preview.rizom.ai",
        )
      ).status,
    ).toBe(200);
  });

  it("opens with the brain's budget even where an earlier release stored the switch off", async () => {
    const running = await fixture();
    // Switched off, for this origin, before the budget was the door.
    await running.ledger.set(
      new Bun.CryptoHasher("sha256")
        .update(JSON.stringify(["guest-budget"]))
        .digest("hex"),
      {
        version: 1,
        revision: 3,
        policy: "a".repeat(64),
        enabled: false,
        lastSeenAt: Date.now() - 60_000,
        receipts: {},
        budget: { origin: "https://rizom.ai" },
      },
    );
    await running.budget(10);
    expect(running.askDoor()?.status).toBe("available");
    expect(
      (
        await running.send(
          "/api/chat/guest/session",
          {},
          { Origin: "https://rizom.ai" },
        )
      ).status,
    ).toBe(200);
  });

  it("never returns the brain's charge when its budget is used up", async () => {
    const f = await fixture();
    await f.budget(1);
    f.spend.chargedMicroUsd = 1_000_000;
    await f.cycle();
    await f.cycle();
    expect(f.spend.chargedMicroUsd).toBe(1_000_000);
    expect(await f.askBox()).toEqual({ public: false, preview: false });
    expect(
      (
        await f.send(
          "/api/chat/guest/session",
          {},
          { Origin: "https://rizom.ai" },
        )
      ).status,
    ).toBe(503);
    expect(f.calls()).toBe(0);
  });

  it.each([{ profileAvailable: false }, { disabled: true }])(
    "opens no guest session without a guest profile or with guest chat disabled, even with a budget: %j",
    async (options) => {
      const f = await fixture("admin", "rizom.ai", options);
      await f.budget(10);
      expect(
        (
          await f.send(
            "/api/chat/guest/session",
            {},
            { Origin: "https://rizom.ai" },
          )
        ).status,
      ).not.toBe(200);
      expect(f.calls()).toBe(0);
    },
  );

  it("opens guest sessions on the site and its preview with the brain's budget", async () => {
    const f = await fixture();
    const session = (host: string, origin: string): Promise<Response> =>
      f.send("/api/chat/guest/session", {}, { Origin: origin }, host);
    const site = "https://rizom.ai";
    const preview = "https://preview.rizom.ai";
    // Closed while the brain has no budget.
    expect((await session(site, site)).status).toBe(503);
    await f.budget(10);
    expect((await session(site, site)).status).toBe(200);
    expect((await session(preview, preview)).status).toBe(200);
    // Each host only accepts requests from its own pages.
    expect((await session(site, preview)).status).toBe(403);
    expect((await session(preview, site)).status).toBe(403);
    expect(
      (await session("https://other.test", "https://other.test")).status,
    ).toBe(403);
    expect(f.calls()).toBe(0);
  });

  it("fails closed when the deployment has no site origin", async () => {
    const f = await fixture("admin", null);
    await f.budget(10);
    expect(await f.askBox()).toEqual({ public: false, preview: false });
    expect(f.askDoor()?.status).toBe("disabled");
  });
});
