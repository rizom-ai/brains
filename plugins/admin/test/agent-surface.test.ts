import { afterEach, describe, expect, it } from "bun:test";
import { authServiceOf, authServicePlugin } from "@brains/auth-service";
import type { Plugin } from "@brains/plugins";
import {
  createMockShell,
  createTempDataDir,
  type MockShell,
} from "@brains/plugins/test";
import { z } from "@brains/utils/zod";
import { createAdminPlugin } from "./admin-plugin";
import {
  captureAdminWorkspaces,
  workspaceByLabel,
} from "./studio-workspace-test-helpers";

const plugins: Plugin[] = [];

afterEach(async () => {
  for (const plugin of plugins.splice(0)) await plugin.shutdown?.();
});

const admin = {
  interfaceType: "mcp",
  actor: { kind: "user", userId: "admin-user" },
  userPermissionLevel: "admin",
} as const;

async function brainWithAuth(): Promise<MockShell> {
  const shell = createMockShell({ domain: "brain.test" });
  shell.getChannelRegistry().finalize();
  const auth = authServicePlugin({
    storageDir: await createTempDataDir("brains-admin-agent-surface-"),
  });
  plugins.push(auth);
  await auth.register(shell);
  return shell;
}

async function adminTools(
  shell: MockShell,
): Promise<Awaited<ReturnType<Plugin["register"]>>["tools"]> {
  const plugin = createAdminPlugin();
  plugins.push(plugin);
  const { tools } = await plugin.register(shell);
  await plugin.finalizeRegistration?.();
  return tools;
}

// A setup link signs a person in: it is shown to the admin in Studio and
// never handed to the brain's agent, whose words leave the brain.
describe("Administration as the brain's agent sees it", () => {
  it("offers no action whose output is a setup link", async () => {
    const tools = await adminTools(await brainWithAuth());
    expect(
      tools.filter((tool) => tool.agentSpecialty).map((tool) => tool.name),
    ).toEqual(["admin_act"]);
    const action = tools.find((tool) => tool.name === "admin_act")?.inputSchema[
      "action"
    ];
    if (!action) throw new Error("admin_act names no actions");
    const offers = (name: string): boolean => z.safeParse(action, name).success;

    expect(offers("update-person-role")).toBe(true);
    expect(offers("cancel-invitation")).toBe(true);
    expect(offers("link-external-peer")).toBe(true);
    for (const setupLink of [
      "start-person-passkey-registration",
      "create-invitation",
      "resend-invitation",
      "invite-external-peer-person",
    ]) {
      expect(offers(setupLink)).toBe(false);
    }
  });

  it("reads Administration through its own tools, not the workspace", async () => {
    const shell = await brainWithAuth();
    const tools = await adminTools(shell);
    const people = tools.find((tool) => tool.name === "admin_people");
    expect(await people?.handler({}, admin)).toMatchObject({
      success: true,
      data: { people: [], activeCount: 0 },
    });
    expect(
      workspaceByLabel(
        await captureAdminWorkspaces(await brainWithAuth()),
        "Administration",
      ).agent,
    ).toBeUndefined();
  });

  it("creates a group through the agent only for a registered active admin", async () => {
    const shell = await brainWithAuth();
    const auth = authServiceOf(shell.getAuthRegistry());
    const user = await auth.createUser({
      displayName: "Ada Admin",
      role: "admin",
    });
    const tools = await adminTools(shell);
    const act = tools.find((tool) => tool.name === "admin_act");
    const input = {
      action: "create-people-group",
      items: [{ name: "Orchard Readers" }],
    };
    expect(await act?.handler(input, admin)).toMatchObject({
      data: { done: 0, failed: 1 },
    });
    expect(await auth.peopleGroups.list()).toEqual([]);
    const caller = { ...admin, actor: { ...admin.actor, userId: user.userId } };
    expect(await act?.handler(input, caller)).toMatchObject({
      data: { done: 1, failed: 0 },
    });
    expect(await auth.peopleGroups.list()).toMatchObject([
      { name: "Orchard Readers" },
    ]);
  });

  it("asks before it changes a person's role", async () => {
    const tools = await adminTools(await brainWithAuth());
    const act = tools.find((tool) => tool.name === "admin_act");
    expect(
      await act?.handler(
        {
          action: "update-person-role",
          items: [{ userId: "someone", role: "trusted" }],
        },
        admin,
      ),
    ).toMatchObject({
      needsConfirmation: true,
      summary: "Change person’s role to Trusted?",
    });
  });
});
