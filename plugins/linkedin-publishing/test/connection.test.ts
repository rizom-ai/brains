import { afterEach, describe, expect, it } from "bun:test";
import {
  createMockAuthBackend,
  createPluginHarness,
  recordStudioWorkspaces,
  type PluginTestHarness,
} from "@brains/plugins/test";
import {
  createAgentCapabilityTools,
  instantiatePluginPackageDefinition,
  type AccountSettingsBackend,
  type AccountSettingsStorageIdentity,
  type AuthBackend,
  type Plugin,
  type StoredAccountSettings,
  type StudioWorkspaceActor,
  type StudioWorkspaceRegistration,
  type PluginCapabilities,
} from "@brains/plugins";
import {
  linkedInPublishingTokenContract,
  type LinkedInPublishingToken,
} from "@brains/contracts";
import { requestContract } from "@brains/messaging-service";
import { deferred } from "@brains/utils/deferred";
import { z } from "@brains/utils/zod";
import {
  createLinkedInPublishingPackage,
  type LinkedInPublishingDeps,
} from "../src";
import packageJson from "../package.json";

const harnesses: PluginTestHarness<Plugin>[] = [];
afterEach(async () => {
  for (const harness of harnesses.splice(0)) await harness.reset();
});

/** The LinkedIn app an Admin enters in Studio, posting as the Anchor or a page. */
const app = { clientId: "client-1", clientSecret: "secret-1" };
const page = { ...app, organizationId: "12345" };

type Session = Awaited<ReturnType<AuthBackend["resolveSession"]>>;

const owner: NonNullable<Session> = {
  userId: "owner",
  personId: "person-owner",
  displayName: "Ada",
  role: "admin",
  status: "active",
  permissionLevel: "admin",
  isAnchor: true,
};

const studioActor: StudioWorkspaceActor = {
  interfaceType: "studio",
  userId: "owner",
  actor: { kind: "user", userId: "owner" },
  userPermissionLevel: "admin",
  visibilityScope: "restricted",
  isAnchor: true,
};

class MemoryBackend implements AccountSettingsBackend {
  readonly records = new Map<string, StoredAccountSettings>();

  private key(identity: AccountSettingsStorageIdentity): string {
    return JSON.stringify([
      identity.packageName,
      identity.definitionId,
      identity.actorId,
    ]);
  }

  async read(
    identity: AccountSettingsStorageIdentity,
  ): Promise<StoredAccountSettings | null> {
    return this.records.get(this.key(identity)) ?? null;
  }

  async list(): Promise<never[]> {
    return [];
  }

  async write(
    identity: AccountSettingsStorageIdentity,
    values: StoredAccountSettings["values"],
  ): Promise<StoredAccountSettings> {
    const stored = {
      values,
      revision: (this.records.get(this.key(identity))?.revision ?? 0) + 1,
    };
    this.records.set(this.key(identity), stored);
    return stored;
  }

  async delete(identity: AccountSettingsStorageIdentity): Promise<boolean> {
    return this.records.delete(this.key(identity));
  }

  async deleteActor(): Promise<number> {
    return 0;
  }
}

/** LinkedIn's token endpoint, granting these scopes for an hour. */
const granting =
  (scope: string): NonNullable<LinkedInPublishingDeps["fetch"]> =>
  async () =>
    Response.json({ access_token: "member-token", expires_in: 3600, scope });

const CONNECTION = "/api/connections/linkedin-publishing";

interface Fixture {
  plugins: Plugin[];
  workspace: StudioWorkspaceRegistration | undefined;
  clock: { now: number };
  /** Studio's Connections form for the LinkedIn app. */
  changeApp(action: string, input?: unknown): Promise<Response>;
  get(path: string): Promise<Response>;
  token(): Promise<LinkedInPublishingToken | "unavailable">;
  view(): Promise<string>;
  act(request: Record<string, unknown>): Promise<unknown>;
  handOverAnchor(): void;
  tool(name: string, input: Record<string, unknown>): Promise<unknown>;
}

async function fixture(
  saved: Record<string, unknown> | null = app,
  scope = "openid,profile,w_member_social",
  fetch = granting(scope),
): Promise<Fixture> {
  const harness = createPluginHarness<Plugin>({
    logContext: "linkedin-publishing-test",
    encryptionKey: "a".repeat(32),
    domain: "brain.example",
  });
  harnesses.push(harness);
  const shell = harness.getMockShell();
  shell.getAccountSettingsRegistry().bindBackend(new MemoryBackend());
  let ownerIsAnchor = true;
  shell.getAuthRegistry().bindBackend(
    createMockAuthBackend({
      resolveSession: async () => owner,
      listUsers: async () => [{ ...owner, isAnchor: ownerIsAnchor }],
    }),
  );
  const { registered: workspaces } = recordStudioWorkspaces(shell, {
    host: () => "/studio/linkedin-publishing",
  });
  const clock = { now: Date.parse("2026-12-10T00:00:00.000Z") };
  const plugins = instantiatePluginPackageDefinition(
    createLinkedInPublishingPackage({
      fetch,
      now: () => clock.now,
    }),
    {},
    { name: packageJson.name, version: packageJson.version },
    { pluginId: "linkedin-publishing" },
  );
  const tools: PluginCapabilities["tools"] = [];
  for (const plugin of plugins)
    tools.push(...(await harness.installPlugin(plugin)).tools);
  for (const plugin of plugins) await plugin.finalizeRegistration?.();
  tools.push(...createAgentCapabilityTools(shell.getAgentCapabilityRegistry()));
  const workspace = workspaces.find(
    (registered) => registered.id === "linkedin-publishing:linkedin",
  );
  const signal = (): AbortSignal => new AbortController().signal;
  let revision = 0;
  const changeApp = async (
    action: string,
    input?: unknown,
  ): Promise<Response> => {
    const route = plugins
      .flatMap((plugin) => plugin.getWebRoutes?.() ?? [])
      .find(({ method, path }) => method === "POST" && path === CONNECTION);
    if (!route) throw new Error("No connection form");
    const changed = await route.handler(
      new Request(`https://brain.example${CONNECTION}`, {
        method: "POST",
        headers: {
          origin: "https://brain.example",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          action,
          revision,
          input,
          instanceId: revision > 0 ? "primary" : undefined,
        }),
      }),
      { remoteAddress: "127.0.0.1" },
    );
    if (changed.ok) revision += 1;
    return changed;
  };
  if (saved) expect((await changeApp("save", saved)).status).toBe(200);
  return {
    plugins,
    workspace,
    changeApp,
    clock,
    get: async (path): Promise<Response> => {
      const url = new URL(path, "https://brain.example");
      const route = plugins
        .flatMap((plugin) => plugin.getWebRoutes?.() ?? [])
        .find((candidate) => candidate.path === url.pathname);
      if (!route) return new Response("Not found", { status: 404 });
      return route.handler(new Request(url), { remoteAddress: "127.0.0.1" });
    },
    token: async (): Promise<LinkedInPublishingToken | "unavailable"> => {
      const asked = await requestContract(
        shell.getMessageBus(),
        linkedInPublishingTokenContract,
        {},
        "social-media",
      );
      return asked.status === "answered" ? asked.data : "unavailable";
    },
    view: async (): Promise<string> =>
      JSON.stringify(await workspace?.dataProvider(studioActor, {}, signal())),
    act: async (request): Promise<unknown> => {
      if (!workspace?.actionHandler) throw new Error("No workspace");
      return workspace.actionHandler(request, studioActor, signal());
    },
    handOverAnchor: (): void => {
      ownerIsAnchor = false;
    },
    tool: async (name, input): Promise<unknown> => {
      const tool = tools.find((candidate) => candidate.name === name);
      if (!tool) throw new Error(`No tool ${name}`);
      return tool.handler(input, {
        interfaceType: "mcp",
        actor: { kind: "user", userId: "owner" },
        userPermissionLevel: "admin",
        isAnchor: true,
      });
    },
  };
}

async function connect(state: Fixture): Promise<Response> {
  const start = await state.get("/linkedin/publishing/oauth/start");
  const consent = new URL(start.headers.get("Location") ?? "");
  const issued = consent.searchParams.get("state") ?? "";
  return state.get(
    `/linkedin/publishing/oauth/callback?code=code-1&state=${issued}`,
  );
}

describe("the LinkedIn publishing connection", () => {
  it("asks for the LinkedIn app until an Admin adds it in Studio", async () => {
    const state = await fixture(null);

    expect(await state.view()).toContain("Add the LinkedIn app");
    const start = await state.get("/linkedin/publishing/oauth/start");
    expect(start.headers.get("Location")).toContain("connection=failed");
    expect(await state.token()).toEqual({ status: "not-connected" });
    expect(await state.tool("linkedin-publishing_status", {})).toMatchObject({
      success: true,
      data: { status: "no-app" },
    });
  });

  it("sends the app's ID and this brain's callback to LinkedIn, never its secret", async () => {
    const state = await fixture();

    const start = await state.get("/linkedin/publishing/oauth/start");
    const consent = new URL(start.headers.get("Location") ?? "");

    expect(consent.searchParams.get("client_id")).toBe("client-1");
    expect(consent.searchParams.get("redirect_uri")).toBe(
      "https://brain.example/linkedin/publishing/oauth/callback",
    );
    expect(consent.toString()).not.toContain("secret-1");
  });

  it("shows the saved app in Connections without its secret", async () => {
    const state = await fixture(page);

    const view = await (await state.get(CONNECTION)).text();

    expect(view).toContain("LinkedIn page 12345");
    expect(view).toContain("client-1");
    expect(view).not.toContain("secret-1");
  });

  it("keeps the saved secret for the same app and asks for it with another", async () => {
    const state = await fixture();

    const edited = { clientId: "client-1", organizationId: "" };
    expect((await state.changeApp("save", edited)).status).toBe(200);
    expect(
      (await state.changeApp("save", { ...edited, clientId: "client-2" }))
        .status,
    ).toBe(422);
  });

  it("stops publishing while the app is paused", async () => {
    const state = await fixture();
    await connect(state);

    expect((await state.changeApp("pause")).status).toBe(200);
    expect(await state.token()).toEqual({ status: "not-connected" });
    expect((await state.changeApp("resume")).status).toBe(200);
    expect(await state.token()).toMatchObject({ status: "connected" });
  });

  it("asks to connect again after a switch from the profile to a page", async () => {
    const state = await fixture();
    await connect(state);

    expect((await state.changeApp("save", page)).status).toBe(200);

    expect(await state.token()).toEqual({ status: "not-connected" });
    expect(await state.view()).toContain("Connect LinkedIn");
  });

  it("keeps no token of the app that was replaced while LinkedIn issued it", async () => {
    const reached = deferred();
    const issue = deferred();
    const state = await fixture(app, undefined, async (input, init) => {
      reached.resolve();
      await issue.promise;
      return granting("openid,profile,w_member_social")(input, init);
    });
    const connecting = connect(state);
    await reached.promise;
    const other = { clientId: "client-2", clientSecret: "secret-2" };
    expect((await state.changeApp("save", other)).status).toBe(200);
    issue.resolve();

    expect((await connecting).headers.get("Location")).toContain(
      "connection=failed",
    );
    expect(await state.token()).toEqual({ status: "not-connected" });
  });

  it("asks LinkedIn for the publishing scopes", async () => {
    const state = await fixture();

    const start = await state.get("/linkedin/publishing/oauth/start");

    expect(
      new URL(start.headers.get("Location") ?? "").searchParams.get("scope"),
    ).toBe("openid profile w_member_social");
  });

  it("answers that LinkedIn is not connected until the Anchor connects", async () => {
    const state = await fixture();

    expect(await state.token()).toEqual({ status: "not-connected" });
  });

  it("answers the Anchor's token once they connect, without a restart", async () => {
    const state = await fixture();

    await connect(state);

    expect(await state.token()).toEqual({
      status: "connected",
      accessToken: "member-token",
    });
  });

  it("answers expired once the token's expiry passes", async () => {
    const state = await fixture();
    await connect(state);

    state.clock.now += 3600 * 1000;

    expect(await state.token()).toEqual({ status: "expired" });
  });

  it("answers not connected once the person who connected is no longer the Anchor", async () => {
    const state = await fixture();
    await connect(state);

    state.handOverAnchor();

    expect(await state.token()).toEqual({ status: "not-connected" });
  });

  it("shows Connect in Studio's Publish section, then the expiry and Disconnect", async () => {
    const state = await fixture();

    expect(state.workspace?.section).toBe("publish");
    expect(await state.view()).toContain(
      "https://brain.example/linkedin/publishing/oauth/start",
    );

    await connect(state);
    const connected = await state.view();

    expect(connected).toContain("2026-12-10T01:00:00.000Z");
    expect(connected).not.toContain("member-token");
  });

  it("forgets the token on Disconnect", async () => {
    const state = await fixture();
    await connect(state);

    await state.act({ actionId: "disconnect", input: {} });

    expect(await state.token()).toEqual({ status: "not-connected" });
  });
});

describe("publishing as an organization's page", () => {
  it("asks LinkedIn only for permission to post as the organization", async () => {
    const state = await fixture(page);

    const start = await state.get("/linkedin/publishing/oauth/start");

    expect(
      new URL(start.headers.get("Location") ?? "").searchParams.get("scope"),
    ).toBe("w_organization_social");
  });

  it("answers the token with the organization it posts as", async () => {
    const state = await fixture(page, "w_organization_social");

    await connect(state);

    expect(await state.token()).toEqual({
      status: "connected",
      accessToken: "member-token",
      organizationId: "12345",
    });
  });

  it("keeps no connection when LinkedIn grants only personal posting", async () => {
    const state = await fixture(page);

    const returned = await connect(state);

    expect(returned.headers.get("Location")).toContain("connection=failed");
    expect(await state.token()).toEqual({ status: "not-connected" });
  });

  it("says in Studio that posts appear on the organization's page", async () => {
    const state = await fixture(page, "w_organization_social");

    expect(await state.view()).toContain("an admin of the page");
    await connect(state);

    const connected = await state.view();
    expect(connected).toContain("your organization's page");
    expect(connected).not.toContain("appear as you");
  });

  it("refuses an organization id that is not LinkedIn's number", async () => {
    const state = await fixture(null);
    const refused = await state.changeApp("save", {
      ...app,
      organizationId: "rizom",
    });
    expect(refused.status).toBe(400);
  });
});

describe("the agent's LinkedIn publishing tools", () => {
  it("read the Anchor's connection and disconnect only after asking", async () => {
    const state = await fixture();

    expect(await state.tool("linkedin-publishing_status", {})).toMatchObject({
      success: true,
      data: { status: "disconnected" },
    });

    await connect(state);
    const status = await state.tool("linkedin-publishing_status", {});
    expect(status).toMatchObject({
      success: true,
      data: { status: "connected", expiresAt: expect.any(String) },
    });
    const request = { connection: "linkedin-publishing" };
    expect(await state.tool("system_connections", request)).toEqual(status);
    expect(JSON.stringify(status)).not.toContain("member-token");
    expect(
      await state.tool("linkedin-publishing_act", {
        action: "disconnect",
        items: [{}],
      }),
    ).toMatchObject({ needsConfirmation: true });
    const proposal = await state.tool("system_disconnect", {
      ...request,
      confirmed: true,
    });
    expect(proposal).toMatchObject({
      needsConfirmation: true,
      toolName: "system_disconnect",
      args: request,
    });
    expect(await state.token()).toMatchObject({ status: "connected" });
    const { args } = z
      .object({ args: z.record(z.string(), z.unknown()) })
      .parse(proposal);
    expect(await state.tool("system_disconnect", args)).toMatchObject({
      success: true,
      data: { done: 1 },
    });
    expect(await state.token()).toEqual({ status: "not-connected" });
    expect(await state.tool("system_disconnect", args)).toMatchObject({
      code: "conflict",
    });
  });
});
