import { afterEach, describe, expect, it } from "bun:test";
import {
  createMockAuthBackend,
  createPluginHarness,
  type PluginTestHarness,
} from "@brains/plugins/test";
import {
  instantiatePluginPackageDefinition,
  studioWorkspaceRegisterContract,
  type Plugin,
  type StudioWorkspaceActor,
  type StudioWorkspaceRegistration,
} from "@brains/plugins";
import { mkdtemp } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createMatrixServerPackage } from "../src";
import { personStateSchema, type PersonState } from "../src/person-devices";
import type { PendingApproval } from "../src/device-approvals";
import type { AuthIdentitySummary } from "@brains/contracts";
import { toSdkError } from "@brains/contracts";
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
): Promise<{
  workspace: StudioWorkspaceRegistration;
  sent: { to: string; body: string }[];
  unlinked: { userId: string; identityId: string }[];
  view(userId: string, query?: Record<string, string>): Promise<string>;
  act(
    userId: string,
    actionId: string,
    input?: Record<string, unknown>,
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
  const sent: { to: string; body: string }[] = [];
  const unlinked: { userId: string; identityId: string }[] = [];
  shell.getAuthRegistry().bindBackend(
    createMockAuthBackend({
      listUserIdentities: async (userId): Promise<AuthIdentitySummary[]> =>
        identities.filter((identity) => identity.userId === userId),
      detachOwnIdentity: async (input): Promise<void> => {
        unlinked.push(input);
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
  const workspaces: StudioWorkspaceRegistration[] = [];
  shell
    .getMessageBus()
    .subscribe<StudioWorkspaceRegistration>(
      studioWorkspaceRegisterContract.name,
      (message) => {
        workspaces.push(message.payload);
        return { success: true, data: { workspaceUrl: "/studio/matrix" } };
      },
    );
  const plugins = instantiatePluginPackageDefinition(
    createMatrixServerPackage({
      fetch: async (): Promise<Response> =>
        Response.json({ access_token: "t" }),
      sendMatrixMessage: async (to, body): Promise<void> => {
        sent.push({ to, body });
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
  for (const plugin of plugins) await harness.installPlugin(plugin);
  for (const plugin of plugins) await plugin.finalizeRegistration?.();
  const workspace = workspaces.find(
    (candidate) => candidate.label === "Matrix",
  );
  if (!workspace) throw new Error("No Matrix workspace");
  return {
    workspace,
    sent,
    unlinked,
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
  it("is there for every signed-in person", async () => {
    const { workspace } = await fixture({});

    expect(workspace.permission).toBe("public");
    expect(await workspace.accessHandler(actor("ada"))).toBe(true);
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

    expect(await state.view("ada")).toContain("elsewhere");
    expect(await refusal(state.act("ada", "show-recovery-key"))).toContain(
      "does not hold",
    );
    expect(await state.view("cleo")).toContain("Not set up yet");
    expect(await refusal(state.act("cleo", "show-recovery-key"))).toContain(
      "does not hold",
    );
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
});
