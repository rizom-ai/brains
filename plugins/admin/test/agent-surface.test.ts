import { afterEach, describe, expect, it } from "bun:test";
import { authServicePlugin } from "@brains/auth-service";
import type { Plugin } from "@brains/plugins";
import { createMockShell, createTempDataDir } from "@brains/plugins/test";
import {
  captureAdminWorkspaces,
  workspaceByLabel,
} from "./studio-workspace-test-helpers";

const authPlugins: Plugin[] = [];

afterEach(async () => {
  for (const plugin of authPlugins.splice(0)) await plugin.shutdown?.();
});

// A setup link signs a person in: it is shown to the admin in Studio and
// never handed to the brain's agent, whose words leave the brain.
describe("Administration as the brain's agent sees it", () => {
  it("offers no action whose output is a setup link", async () => {
    const shell = createMockShell({ domain: "brain.test" });
    const auth = authServicePlugin({
      storageDir: await createTempDataDir("brains-admin-agent-surface-"),
    });
    authPlugins.push(auth);
    await auth.register(shell);

    const offered = workspaceByLabel(
      await captureAdminWorkspaces(shell),
      "Administration",
    ).agent?.actions.map((action) => action.name);

    expect(offered).toBeDefined();
    expect(offered).not.toContain("start-person-passkey-registration");
    expect(offered).not.toContain("create-invitation");
    expect(offered).not.toContain("resend-invitation");
    expect(offered).not.toContain("invite-external-peer-person");
    expect(offered).toContain("update-person-role");
  });
});
