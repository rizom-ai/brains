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

async function fixture(state: Record<string, PersonState>): Promise<{
  workspace: StudioWorkspaceRegistration;
  view(userId: string): Promise<string>;
  act(userId: string, actionId: string): Promise<unknown>;
}> {
  const harness = createPluginHarness<Plugin>({ logContext: "matrix-test" });
  harnesses.push(harness);
  const shell = harness.getMockShell();
  shell.getAuthRegistry().bindBackend(createMockAuthBackend({}));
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
    view: async (userId): Promise<string> =>
      JSON.stringify(await workspace.dataProvider(actor(userId), {}, signal())),
    act: async (userId, actionId): Promise<unknown> => {
      if (!workspace.actionHandler) throw new Error("No actions");
      return workspace.actionHandler(
        { actionId, input: {} },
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
});
