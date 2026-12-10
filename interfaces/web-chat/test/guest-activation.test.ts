import { toSdkError } from "@brains/contracts";
import { afterEach, describe, expect, it, spyOn } from "bun:test";
import {
  createPluginHarness,
  type PluginTestHarness,
} from "@brains/plugins/test";
import {
  SitePageResponse,
  studioWorkspaceRegisterContract,
  type IRuntimeStateNamespace,
  type IRuntimeStateStore,
  type InteractionInfo,
  type StudioWorkspaceRegistration,
} from "@brains/plugins";
import { z } from "@brains/utils/zod";
import {
  ASK_BOX_STATE_KEY,
  askBoxAvailabilityState,
  sharedStateNamespace,
  siteBuildRequestContract,
  type AskBoxAvailability,
} from "@brains/contracts";
import { createWebChatPlugin, type WebChatPlugin } from "./web-chat-plugin";
import { FakeGuestSpend } from "./guest-spend-fake";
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
afterEach(async () => {
  for (const harness of harnesses.splice(0)) await harness.reset();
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
  /** The owner sets the brain's budget, then opens guest chat in Studio. */
  budget(monthlyUsd: number): Promise<void>;
  /** A Studio action request on the guest chat monitor, as the owner. */
  studio(request: Record<string, unknown>): Promise<unknown>;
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
      guestHttp: { spend },
    },
  );
  const workspaces: StudioWorkspaceRegistration[] = [];
  harness
    .getMockShell()
    .getMessageBus()
    .subscribe<StudioWorkspaceRegistration>(
      studioWorkspaceRegisterContract.name,
      (registration) => {
        workspaces.push(registration.payload);
        return { success: true, data: { workspaceUrl: "/studio" } };
      },
    );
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
  const studio = async (request: Record<string, unknown>): Promise<unknown> => {
    const monitor = workspaces.find((w) => w.id.endsWith(":guest-chat"));
    if (!monitor?.actionHandler)
      throw new Error("Guest chat monitor was not registered");
    return monitor.actionHandler(
      request,
      {
        interfaceType: "studio",
        userId: "owner",
        actor: { kind: "user", userId: "owner" },
        userPermissionLevel: "admin",
        visibilityScope: "restricted",
        isAnchor: true,
      },
      new AbortController().signal,
    );
  };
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
    studio,
    calls: (): number => calls,
    state: harness.getMockShell().getRuntimeState(),
    spend,
    budget: async (monthlyUsd): Promise<void> => {
      spend.monthlyMicroUsd = monthlyUsd * 1_000_000;
      const input = {};
      const { token } = z
        .object({ token: z.string() })
        .parse(await studio({ actionId: "switch-on", input, mode: "prepare" }));
      await studio({ actionId: "switch-on", input, confirmationToken: token });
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

const access = "/api/chat/guest/access";
describe("Ask box availability for site builds in any process", () => {
  it("records nothing served until the owner activates managed guest chat", async () => {
    const f = await fixture();
    expect(f.previewPaths).toContain("GET /ask/assets/box.js");
    expect(await f.askBox()).toEqual({ public: false, preview: false });
  });

  it("records the box served on the site and its preview once activated, and not after deactivation", async () => {
    const f = await fixture();
    await f.budget(10);
    expect(await f.askBox()).toEqual({ public: true, preview: true });
    expect((await f.send(access, { enabled: false })).status).toBe(200);
    expect(await f.askBox()).toEqual({ public: false, preview: false });
  });

  it("asks for a site build after each switch, once the box record follows it", async () => {
    const f = await fixture();
    expect(f.buildRequests).toEqual([]);
    await f.budget(10);
    expect(f.buildRequests).toEqual([{ public: true, preview: true }]);
    expect((await f.send(access, { enabled: false })).status).toBe(200);
    expect(f.buildRequests).toEqual([
      { public: true, preview: true },
      { public: false, preview: false },
    ]);
  });

  it("switches and records the box in a brain without a site builder", async () => {
    const f = await fixture("admin", "rizom.ai", { siteBuilder: false });
    await f.budget(10);
    expect(await f.askBox()).toEqual({ public: true, preview: true });
    expect((await f.send(access, { enabled: false })).status).toBe(200);
    expect(await f.askBox()).toEqual({ public: false, preview: false });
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
    expect(await f.askBox()).toEqual({ public: false, preview: false });
  });
});

describe("the public Ask door", () => {
  it("is advertised, off, until the owner switches guest chat on", async () => {
    const f = await fixture();
    expect(f.askDoor()).toMatchObject({
      label: "Ask",
      href: "/ask",
      kind: "human",
      visibility: "public",
      status: "disabled",
    });
  });

  it("opens with the budget form and closes with the switch, once each", async () => {
    const f = await fixture();
    await f.budget(10);
    expect(f.askDoor()?.status).toBe("available");
    expect((await f.send(access, { enabled: false })).status).toBe(200);
    expect(f.askDoor()?.status).toBe("disabled");
    expect((await f.send(access, { enabled: true })).status).toBe(200);
    expect(f.askDoor()?.status).toBe("available");
    await f.studio({ actionId: "switch-off", input: {} });
    expect(f.askDoor()?.status).toBe("disabled");
  });

  it("stays open across a restart, as the owner left it", async () => {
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

describe("admin guest activation using deployment conventions", () => {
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
        expect(await guest.text()).toContain("/ask/assets/ask.js");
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

  it("derives the site origin and shared limits without activating or allocating on read", async () => {
    const f = await fixture();
    const response = await f.send(access);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      authorized: false,
      enabled: false,
      origin: "https://rizom.ai",
      budgetMicroUsd: 0,
      chargedMicroUsd: 0,
      answerCapMicroUsd: 50_000,
    });
    expect(await f.ledger.list({ limit: 10 })).toHaveLength(0);
    expect(f.calls()).toBe(0);
  });

  it.each(["public", "trusted"] as const)(
    "rejects activation by %s callers before writing any authorization",
    async (role) => {
      const f = await fixture(role);
      const response = await f.send(access, { enabled: true });
      expect(response.status).toBe(role === "public" ? 401 : 403);
      expect(await f.ledger.list({ limit: 10 })).toHaveLength(0);
      expect(f.calls()).toBe(0);
    },
  );

  it("rejects cross-origin activation even for an authenticated admin", async () => {
    const f = await fixture();
    const response = await f.send(
      access,
      { enabled: true },
      {
        Origin: "https://attacker.test",
        "Sec-Fetch-Site": "cross-site",
      },
    );
    expect(response.status).toBe(403);
    expect(await f.ledger.list({ limit: 10 })).toHaveLength(0);
  });

  it("reopens only with the owner's budget, ignoring forwarding claims when deriving its target", async () => {
    const f = await fixture();
    expect((await f.send(access, { enabled: true })).status).toBe(409);
    expect(await f.ledger.list({ limit: 10 })).toHaveLength(0);
    await f.budget(10);
    expect((await f.send(access, { enabled: false })).status).toBe(200);
    const response = await f.send(
      access,
      { enabled: true },
      {
        "X-Forwarded-Host": "attacker.test",
        Forwarded: "host=attacker.test;proto=https",
      },
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      enabled: true,
      origin: "https://rizom.ai",
    });
    const records = await f.ledger.list({ limit: 10 });
    expect(records).toHaveLength(1);
    expect(records[0]?.value).toMatchObject({
      enabled: true,
      budget: { origin: "https://rizom.ai" },
    });
    expect(f.calls()).toBe(0);
  });

  it("adopts changed session limits when the owner switches guest chat on", async () => {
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
    const session = (): Promise<Response> =>
      f.send(
        "/api/chat/guest/session",
        {},
        { Origin: "https://preview.rizom.ai" },
        "https://preview.rizom.ai",
      );
    await f.budget(10);
    expect((await session()).status).toBe(200);
    // Reopening through the endpoint adopts them too.
    expect((await f.send(access, { enabled: false })).status).toBe(200);
    expect((await f.send(access, { enabled: true })).status).toBe(200);
    expect((await session()).status).toBe(200);
  });

  it("brings the session ledger to the limits the owner approved when it restarts", async () => {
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

  it("never returns the brain's charge when toggled or retried", async () => {
    const f = await fixture();
    await f.budget(1);
    // The brain's month is spent: guest chat stays switched on, but closed.
    f.spend.chargedMicroUsd = 1_000_000;
    for (const enabled of [false, true, true]) {
      const response = await f.send(access, { enabled });
      expect(response.status).toBe(200);
      expect(await response.json()).toMatchObject({
        enabled: false,
        budgetMicroUsd: 1_000_000,
        chargedMicroUsd: 1_000_000,
      });
    }
    expect(f.spend.chargedMicroUsd).toBe(1_000_000);
    expect(await f.askBox()).toEqual({ public: false, preview: false });
    expect(f.calls()).toBe(0);
  });

  it("does not accept hostname, budget or reset overrides through activation", async () => {
    const f = await fixture();
    for (const extra of [
      { origin: "https://attacker.test" },
      { allowance: { requests: 99, usd: 100 } },
      { monthlyUsd: 100 },
      { reset: true },
    ]) {
      expect((await f.send(access, { enabled: true, ...extra })).status).toBe(
        400,
      );
    }
    expect(await f.ledger.list({ limit: 10 })).toHaveLength(0);
  });

  it.each([{ profileAvailable: false }, { disabled: true }])(
    "cannot activate an unavailable or explicitly disabled runtime: %j",
    async (options) => {
      const f = await fixture("admin", "rizom.ai", options);
      expect((await f.send(access, { enabled: true })).status).toBe(503);
      expect(await f.ledger.list({ limit: 10 })).toHaveLength(0);
      expect(f.calls()).toBe(0);
    },
  );

  it("opens guest sessions on the site and its preview with one switch", async () => {
    const f = await fixture();
    const session = (host: string, origin: string): Promise<Response> =>
      f.send("/api/chat/guest/session", {}, { Origin: origin }, host);
    const site = "https://rizom.ai";
    const preview = "https://preview.rizom.ai";
    // Closed until the owner switches guest chat on.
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

  it("tells the owner why guest chat cannot open, by the code Studio answers with", async () => {
    const f = await fixture("admin", "rizom.ai", { profileAvailable: false });
    const input = {};
    // Without the brain's budget, it does not even offer the confirmation.
    expect(
      await f.studio({ actionId: "switch-on", input, mode: "prepare" }).then(
        () => "prepared",
        (error: unknown) => toSdkError(error).toJSON(),
      ),
    ).toEqual({
      code: "conflict",
      message: "Set a budget in Brain → Spending first",
    });
    f.spend.monthlyMicroUsd = 5_000_000;
    const { token } = z
      .object({ token: z.string() })
      .parse(await f.studio({ actionId: "switch-on", input, mode: "prepare" }));

    expect(
      await f
        .studio({ actionId: "switch-on", input, confirmationToken: token })
        .then(
          () => "opened",
          (error: unknown) => toSdkError(error).toJSON(),
        ),
    ).toEqual({ code: "conflict", message: "Guest profile unavailable" });
  });

  it("fails closed when the deployment has no site origin", async () => {
    const f = await fixture("admin", null);
    expect((await f.send(access, { enabled: true })).status).toBe(503);
    expect(await f.ledger.list({ limit: 10 })).toHaveLength(0);
  });
});
