import { afterEach, describe, expect, it } from "bun:test";
import {
  createMockAuthBackend,
  createPluginHarness,
  type PluginTestHarness,
  recordStudioWorkspaces,
} from "@brains/plugins/test";
import {
  instantiatePluginPackageDefinition,
  type Plugin,
  type StudioWorkspaceActor,
  type StudioWorkspaceRegistration,
} from "@brains/plugins";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createMatrixServerPackage } from "../src";
import { personStateSchema, type PersonState } from "../src/person-devices";
import { writtenRecoveryKey } from "../src/recovery-key";
import type { PendingApproval } from "../src/devices/protocol";
import type {
  AttachAuthIdentityInput,
  AuthIdentityLinkedPayload,
  AuthIdentitySummary,
  AuthPrincipal,
} from "@brains/contracts";
import { z } from "@brains/utils/zod";
import { authIdentityLinkedChannel, toSdkError } from "@brains/contracts";
import packageJson from "../package.json";

const harnesses: PluginTestHarness<Plugin>[] = [];
afterEach(async () => {
  for (const harness of harnesses.splice(0)) await harness.reset();
});

function actor(userId: string): StudioWorkspaceActor {
  return {
    interfaceType: "studio",
    userId,
    actor: { kind: "user", userId },
    userPermissionLevel: "public",
    visibilityScope: "restricted",
    isAnchor: false,
  };
}

const signal = (): AbortSignal => new AbortController().signal;

interface Approvals {
  pending: Map<string, PendingApproval>;
  confirmed: string[];
  declined: string[];
}

async function fixture(
  state: Record<string, PersonState>,
  approvals: Approvals = { pending: new Map(), confirmed: [], declined: [] },
  identities: AuthIdentitySummary[] = [],
  rooms: Record<string, string[]> = {},
): Promise<{
  workspace: StudioWorkspaceRegistration;
  attached: AttachAuthIdentityInput[];
  invites: { roomId: string; userId: string }[];
  get(path: string): Promise<Response>;
  /** Auth-service tells the brain an identity came with a linked brain. */
  announce(linked: AuthIdentityLinkedPayload): Promise<unknown>;
  /** What people did about the keys another app made. */
  otherKeys: string[];
  sent: { to: string; body: string }[];
  unlinked: { userId: string; identityId: string }[];
  view(userId: string, query?: Record<string, string>): Promise<string>;
  act(
    userId: string,
    actionId: string,
    input?: Record<string, unknown>,
  ): Promise<unknown>;
  tools: { name: string; actions: string[] }[];
  tool(
    userId: string,
    name: string,
    input: Record<string, unknown>,
  ): Promise<unknown>;
}> {
  const settle =
    (into: string[]) =>
    async (userId: string, id: string): Promise<void> => {
      if (approvals.pending.get(userId)?.id !== id) {
        throw new Error("No such device approval");
      }
      into.push(`${userId}:${id}`);
    };
  const harness = createPluginHarness<Plugin>({ logContext: "matrix-test" });
  harnesses.push(harness);
  const shell = harness.getMockShell();
  const otherKeys: string[] = [];
  const sent: { to: string; body: string }[] = [];
  const unlinked: { userId: string; identityId: string }[] = [];
  const attached: AttachAuthIdentityInput[] = [];
  const invites: { roomId: string; userId: string }[] = [];
  shell.getAuthRegistry().bindBackend(
    createMockAuthBackend({
      listUserIdentities: async (userId): Promise<AuthIdentitySummary[]> =>
        identities.filter((identity) => identity.userId === userId),
      detachOwnIdentity: async (input): Promise<void> => {
        unlinked.push(input);
      },
      resolveSession: async (): Promise<AuthPrincipal> => ({
        userId: "ada",
        personId: "prs_ada",
        displayName: "Ada",
        role: "trusted",
        status: "active",
        permissionLevel: "trusted",
        isAnchor: false,
      }),
      attachIdentity: async (input): Promise<unknown> => {
        attached.push(input);
        return { id: "idn_new" };
      },
    }),
  );
  const store = shell.getRuntimeState().scoped({
    namespace: "matrix-server.people",
    schema: personStateSchema,
  });
  for (const [userId, value] of Object.entries(state)) {
    await store.set(userId, value);
  }
  const { registered: workspaces } = recordStudioWorkspaces(shell, {
    host: () => "/studio/matrix",
  });
  const plugins = instantiatePluginPackageDefinition(
    createMatrixServerPackage({
      fetch: async (input, init): Promise<Response> => {
        const path = decodeURIComponent(
          new URL(String(input)).pathname,
        ).replace("/_matrix/client/v3", "");
        if (path === "/joined_rooms") {
          return Response.json({ joined_rooms: Object.keys(rooms) });
        }
        const members = /^\/rooms\/([^/]+)\/joined_members$/.exec(path)?.[1];
        if (members) {
          return Response.json({
            joined: Object.fromEntries(
              (rooms[members] ?? []).map((member) => [member, {}]),
            ),
          });
        }
        const invited = /^\/rooms\/([^/]+)\/invite$/.exec(path)?.[1];
        if (invited) {
          const body = z
            .object({ user_id: z.string() })
            .parse(JSON.parse(String(init?.body)));
          invites.push({ roomId: invited, userId: body.user_id });
          return Response.json({});
        }
        return Response.json({ access_token: "t" });
      },
      sendMatrixMessage: async (to, body): Promise<void> => {
        sent.push({ to, body });
      },
      otherKeys: {
        take: async (userId, recoveryKey): Promise<boolean> => {
          otherKeys.push(`${userId} ${recoveryKey}`);
          return recoveryKey === THEIR_KEY;
        },
        startOver: async (userId): Promise<void> => {
          otherKeys.push(`${userId} starts over`);
        },
      },
      approvals: {
        pending: (userId): PendingApproval | undefined =>
          approvals.pending.get(userId),
        confirm: settle(approvals.confirmed),
        decline: settle(approvals.declined),
      },
    }),
    {
      homeserverUrl: "http://homeserver.internal:8008",
      serverName: "brain.example.com",
      dataDir: await mkdtemp(join(tmpdir(), "brains-matrix-workspace-")),
    },
    { name: packageJson.name, version: packageJson.version },
    { pluginId: "matrix-server" },
  );
  const tools: { name: string; actions: string[] }[] = [];
  for (const plugin of plugins) {
    for (const tool of (await harness.installPlugin(plugin)).tools) {
      const action = tool.inputSchema["action"];
      tools.push({
        name: tool.name,
        actions: action
          ? [
              "approve-device",
              "decline-device",
              "unlink-account",
              "show-recovery-key",
              "enter-recovery-key",
              "start-over",
              "link-account",
            ].filter((name) => z.safeParse(action, name).success)
          : [],
      });
    }
  }
  for (const plugin of plugins) await plugin.finalizeRegistration?.();
  const workspace = workspaces.find(
    (candidate) => candidate.label === "Matrix",
  );
  if (!workspace) throw new Error("No Matrix workspace");
  return {
    workspace,
    tools,
    tool: (userId, name, input): Promise<unknown> =>
      harness.executeTool(name, input, {
        interfaceType: "mcp",
        actor: { kind: "user", userId },
        userPermissionLevel: "trusted",
      }),
    otherKeys,
    sent,
    unlinked,
    attached,
    invites,
    announce: (linked): Promise<unknown> =>
      shell.getMessageBus().send({
        type: authIdentityLinkedChannel.name,
        payload: linked,
        sender: "auth-service",
        broadcast: true,
      }),
    get: async (path): Promise<Response> => {
      const url = new URL(path, "https://brain.example.com");
      const route = plugins
        .flatMap((plugin) => plugin.getWebRoutes?.() ?? [])
        .find((candidate) => candidate.path === url.pathname);
      if (!route) return new Response("Not found", { status: 404 });
      return route.handler(new Request(url), { remoteAddress: "127.0.0.1" });
    },
    view: async (userId, query = {}): Promise<string> =>
      JSON.stringify(
        await workspace.dataProvider(actor(userId), query, signal()),
      ),
    act: async (userId, actionId, input = {}): Promise<unknown> => {
      if (!workspace.actionHandler) throw new Error("No actions");
      return workspace.actionHandler(
        { actionId, input },
        actor(userId),
        signal(),
      );
    },
  };
}

const THEIR_KEY = writtenRecoveryKey();
const HELD: PersonState = {
  keys: "held",
  matrixUserId: "@ada:brain.example.com",
  deviceId: "DEV",
  accessToken: "token",
  recoveryKey: "EsTc 1234 abcd",
};

/** The message an action fails with; fails the test if it succeeds. */
async function refusal(promise: Promise<unknown>): Promise<string> {
  const outcome = await promise.then(
    () => "succeeded",
    (error: unknown) => toSdkError(error).toJSON().message,
  );
  expect(outcome).not.toBe("succeeded");
  return outcome;
}

describe("the Matrix workspace", () => {
  it("is there for every signed-in person, on their Account", async () => {
    const { workspace } = await fixture({});

    expect(workspace.permission).toBe("public");
    expect(workspace.section).toBe("account");
    expect(await workspace.accessHandler(actor("ada"))).toBe(true);
  });

  it("never offers the brain's agent the recovery key or a session-bound link", async () => {
    const { workspace, tools } = await fixture({});

    expect(workspace.agent).toBeUndefined();
    expect(tools).toEqual([
      { name: "matrix-server_account", actions: [] },
      {
        name: "matrix-server_act",
        actions: ["approve-device", "decline-device", "unlink-account"],
      },
    ]);
  });

  it("refreshes while a device can arrive or the account is being set up, and not when the keys are elsewhere", async () => {
    const state = await fixture({
      ada: HELD,
      bob: { keys: "elsewhere", matrixUserId: "@bob:brain.example.com" },
    });
    const refresh = z.object({ refreshAfterMs: z.number().optional() });
    const after = async (userId: string): Promise<number | undefined> =>
      refresh.parse(JSON.parse(await state.view(userId))).refreshAfterMs;

    expect(await after("ada")).toBe(3000);
    expect(await after("new-person")).toBe(3000);
    expect(await after("bob")).toBeUndefined();
  });

  it("lets the agent read a person's own account and settle their device, asking first", async () => {
    const approvals: Approvals = {
      pending: new Map([
        [
          "ada",
          {
            id: "apr_1",
            deviceId: "NEWDEV",
            emoji: [{ symbol: "🐶", name: "Dog" }],
            receivedAt: Date.now(),
          },
        ],
      ]),
      confirmed: [],
      declined: [],
    };
    const state = await fixture({ ada: HELD }, approvals);

    expect(await state.tool("ada", "matrix-server_account", {})).toMatchObject({
      success: true,
      data: {
        keys: "held",
        matrixUserId: "@ada:brain.example.com",
        pending: { id: "apr_1", deviceId: "NEWDEV" },
      },
    });
    expect(
      JSON.stringify(await state.tool("ada", "matrix-server_account", {})),
    ).not.toContain("EsTc");
    expect(
      await state.tool("ada", "matrix-server_act", {
        action: "approve-device",
        items: [{ id: "apr_1" }],
      }),
    ).toMatchObject({ needsConfirmation: true });
    expect(approvals.confirmed).toEqual([]);
    expect(
      await state.tool("ada", "matrix-server_act", {
        action: "decline-device",
        items: [{ id: "apr_1" }],
      }),
    ).toMatchObject({ success: true, data: { done: 1 } });
    expect(approvals.declined).toEqual(["ada:apr_1"]);
  });

  it("shows a person their Matrix account and hands them their own recovery key", async () => {
    const state = await fixture({
      ada: HELD,
      bob: {
        ...HELD,
        matrixUserId: "@bob:brain.example.com",
        recoveryKey: "BOB KEY",
      },
    });

    expect(await state.view("ada")).toContain("@ada:brain.example.com");
    expect(await state.view("ada")).not.toContain("EsTc");
    expect(await state.act("ada", "show-recovery-key")).toEqual({
      recoveryKey: "EsTc 1234 abcd",
    });
    expect(await state.act("bob", "show-recovery-key")).toEqual({
      recoveryKey: "BOB KEY",
    });
  });

  it("has no key to show when another app set the keys up, or before the account exists", async () => {
    const state = await fixture({
      ada: { keys: "elsewhere", matrixUserId: "@ada:brain.example.com" },
    });

    expect(await state.view("ada")).toContain("Another Matrix app");
    expect(await refusal(state.act("ada", "show-recovery-key"))).toContain(
      "does not hold",
    );
    expect(await state.view("cleo")).toContain("Not set up yet");
    expect(await refusal(state.act("cleo", "show-recovery-key"))).toContain(
      "does not hold",
    );
  });

  describe("for someone whose keys another app made", () => {
    const elsewhere: PersonState = {
      keys: "elsewhere",
      matrixUserId: "@ada:brain.example.com",
    };

    it("takes their recovery key, however it was pasted", async () => {
      const state = await fixture({ ada: elsewhere });
      expect(await state.view("ada")).toContain("enter-recovery-key");
      expect(
        await state.act("ada", "enter-recovery-key", {
          recoveryKey: ` ${THEIR_KEY.replaceAll(" ", "\n")} `,
        }),
      ).toEqual({ opened: true });
      expect(state.otherKeys).toEqual([`ada ${THEIR_KEY}`]);
    });

    it("says so when the key is incomplete, or not the one", async () => {
      const state = await fixture({ ada: elsewhere });
      const enter = (recoveryKey: string): Promise<string> =>
        refusal(state.act("ada", "enter-recovery-key", { recoveryKey }));

      expect(await enter(THEIR_KEY.slice(0, 30))).toContain("not a complete");
      expect(state.otherKeys).toEqual([]);
      const another = writtenRecoveryKey();
      const answer = await enter(another);
      expect(answer).toContain("does not open your messages");
      expect(answer).not.toContain(another.slice(0, 4));
    });

    it("starts over only once they confirm that older messages may be lost", async () => {
      const state = await fixture({ ada: elsewhere });
      const view = await state.view("ada");
      expect(view).toContain("start-over");
      expect(view).toContain("This cannot be undone.");
      expect(await state.act("ada", "start-over")).toEqual({ started: true });
      expect(state.otherKeys).toEqual(["ada starts over"]);
    });

    it("offers neither to someone whose keys the brain holds or is making", async () => {
      const state = await fixture({
        ada: HELD,
        bob: {
          keys: "starting-over",
          matrixUserId: "@bob:brain.example.com",
          recoveryKey: "BOB KEY",
        },
      });
      for (const userId of ["ada", "bob", "new-person"]) {
        const view = await state.view(userId);
        expect(view).not.toContain("start-over");
        expect(view).not.toContain("BOB KEY");
        expect(await refusal(state.act(userId, "start-over"))).toContain(
          "Your brain has your keys",
        );
        const recoveryKey = THEIR_KEY;
        await refusal(state.act(userId, "enter-recovery-key", { recoveryKey }));
      }
      expect(state.otherKeys).toEqual([]);
      expect(await state.view("bob")).toContain("Not set up yet");
    });
  });

  it("shows a new device waiting for the person, with the emoji to compare, and settles it as they answer", async () => {
    const approvals: Approvals = {
      pending: new Map([
        [
          "ada",
          {
            id: "req-1",
            deviceId: "PHONE",
            emoji: [
              { symbol: "🚀", name: "Rocket" },
              { symbol: "🐟", name: "Fish" },
            ],
            receivedAt: 0,
          },
        ],
      ]),
      confirmed: [],
      declined: [],
    };
    const state = await fixture({ ada: HELD }, approvals);

    const view = await state.view("ada");
    expect(view).toContain("PHONE");
    expect(view).toContain("🚀 Rocket");
    expect(await state.view("bob")).not.toContain("PHONE");

    await state.act("ada", "approve-device", { id: "req-1" });
    expect(approvals.confirmed).toEqual(["ada:req-1"]);
    expect(
      await refusal(state.act("bob", "approve-device", { id: "req-1" })),
    ).not.toBe("");
    await state.act("ada", "decline-device", { id: "req-1" });
    expect(approvals.declined).toEqual(["ada:req-1"]);
  });

  it("sends a link to a Matrix account on another server, lists linked accounts and unlinks one", async () => {
    const linkedIdentity = (
      id: string,
      userId: string,
      label: string,
    ): AuthIdentitySummary => ({
      id,
      personId: `prs_${userId}`,
      userId,
      type: "matrix",
      visibility: "private",
      evidence: [],
      label,
      createdAt: 0,
    });
    const state = await fixture({ ada: HELD }, undefined, [
      linkedIdentity("idn_1", "ada", "@ada:other.org"),
      linkedIdentity("idn_2", "ada", "@ada:brain.example.com"),
      linkedIdentity("idn_3", "bob", "@bob:other.org"),
    ]);

    const view = await state.view("ada");
    expect(view).toContain("@ada:other.org");
    // The account on this brain's own server is theirs anyway, not linked.
    expect(view).not.toContain("idn_2");
    expect(view).not.toContain("@bob:other.org");

    await state.act("ada", "link-account", {
      matrixUserId: "@ada:elsewhere.net",
    });
    expect(state.sent.map((message) => message.to)).toEqual([
      "@ada:elsewhere.net",
    ]);
    expect(state.sent[0]?.body).toContain(
      "https://brain.example.com/matrix/link?token=",
    );

    await state.act("ada", "unlink-account", { id: "idn_1" });
    expect(state.unlinked).toEqual([{ userId: "ada", identityId: "idn_1" }]);

    expect(await state.view("ada", { link: "linked" })).toContain(
      "Your Matrix account is linked.",
    );
  });

  describe("an account that came with a linked brain", () => {
    const identity = (
      input: Pick<AuthIdentitySummary, "id" | "type" | "label"> & {
        sourceId: string;
        issuer?: string;
      },
    ): AuthIdentitySummary => ({
      id: input.id,
      personId: "prs_ada",
      userId: "ada",
      type: input.type,
      label: input.label,
      ...(input.issuer ? { issuer: input.issuer } : {}),
      visibility: "private",
      evidence: [
        {
          sourceKind: "provider",
          sourceId: input.sourceId,
          assurance: "verified",
          verifiedAt: 1,
        },
      ],
      createdAt: 0,
    });
    const brain = identity({
      id: "aid_brain",
      type: "oauth",
      label: "ada@home.example",
      sourceId: "https://home.example",
      issuer: "https://home.example",
    });
    const fromBrain = identity({
      id: "aid_matrix",
      type: "matrix",
      label: "@ada:home.example",
      sourceId: "aid_brain",
    });
    const own = identity({
      id: "aid_own",
      type: "matrix",
      label: "@ada:brain.example.com",
      sourceId: "matrix-homeserver",
    });

    it("names the brain, and goes only with it", async () => {
      const state = await fixture({ ada: HELD }, undefined, [brain, fromBrain]);

      const view = await state.view("ada");

      expect(view).toContain("home.example, the brain you linked");
      expect(view).toContain("not on a brain you linked");
      expect(view).not.toContain("aid_matrix");
      expect(
        await refusal(state.act("ada", "unlink-account", { id: "aid_matrix" })),
      ).toContain("Remove home.example under Account → Security");
      expect(state.unlinked).toEqual([]);
      expect(
        await state.tool("ada", "matrix-server_account", {}),
      ).toMatchObject({
        success: true,
        data: {
          linked: [
            {
              id: "aid_matrix",
              matrixUserId: "@ada:home.example",
              brain: "home.example",
            },
          ],
        },
      });
    });

    it("joins the rooms the person shares with the bot once it is linked", async () => {
      const state = await fixture(
        { ada: HELD },
        undefined,
        [brain, fromBrain, own],
        {
          "!team": [
            "@_brain:brain.example.com",
            "@ada:brain.example.com",
            "@cleo:brain.example.com",
          ],
          "!direct": ["@_brain:brain.example.com", "@ada:brain.example.com"],
        },
      );

      await state.announce({
        userId: "ada",
        identityId: "aid_matrix",
        type: "matrix",
      });
      await state.announce({
        userId: "ada",
        identityId: "aid_brain",
        type: "oauth",
      });

      expect(state.invites).toEqual([
        { roomId: "!team", userId: "@ada:home.example" },
      ]);
    });
  });

  it("records the account when the person opens the link, and invites it into the rooms they share with the bot", async () => {
    const own: AuthIdentitySummary = {
      id: "idn_own",
      personId: "prs_ada",
      userId: "ada",
      type: "matrix",
      visibility: "private",
      evidence: [],
      label: "@ada:brain.example.com",
      createdAt: 0,
    };
    const state = await fixture({ ada: HELD }, undefined, [own], {
      "!team": [
        "@_brain:brain.example.com",
        "@ada:brain.example.com",
        "@cleo:brain.example.com",
      ],
      "!direct": ["@_brain:brain.example.com", "@ada:brain.example.com"],
    });
    await state.act("ada", "link-account", { matrixUserId: "@ada:other.org" });
    const token = /token=([A-Za-z0-9_-]+)/.exec(state.sent[0]?.body ?? "")?.[1];

    const response = await state.get(`/matrix/link?token=${token ?? ""}`);

    expect(response.headers.get("location")).toContain("link=linked");
    expect(state.attached).toEqual([
      expect.objectContaining({
        userId: "ada",
        type: "matrix",
        subject: "@ada:other.org",
        source: { kind: "provider", id: "matrix-link" },
      }),
    ]);
    expect(state.invites).toEqual([
      { roomId: "!team", userId: "@ada:other.org" },
    ]);
  });
});
