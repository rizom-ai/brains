import type { Plugin } from "@brains/plugins";
import { afterEach, describe, expect, it } from "bun:test";
import { authServiceOf, authServicePlugin } from "@brains/auth-service";
import { toSdkError } from "@brains/contracts";
import type { StudioWorkspaceActor } from "@brains/plugins";
import { createMockShell, createTempDataDir } from "@brains/plugins/test";

import {
  actionRequest,
  administrationTab,
  adminActor,
  captureAdminWorkspaces,
  findAction,
  resultField,
  trustedActor,
} from "./studio-workspace-test-helpers";

const authPlugins: Plugin[] = [];

afterEach(async () => {
  for (const plugin of authPlugins.splice(0)) await plugin.shutdown?.();
});

function actorFor(
  base: StudioWorkspaceActor,
  user: { userId: string },
): StudioWorkspaceActor {
  return {
    ...base,
    userId: user.userId,
    actor: { kind: "user", userId: user.userId },
  };
}

function findById(value: unknown, id: string): unknown {
  if (value === null || typeof value !== "object") return undefined;
  if (Reflect.get(value, "id") === id) return value;
  for (const child of Object.values(value)) {
    const result = findById(child, id);
    if (result !== undefined) return result;
  }
  return undefined;
}

describe("Administration People tab", () => {
  it("owns roster detail and attributed access administration through the shared registration contract", async () => {
    const shell = createMockShell({ domain: "brain.test" });
    shell.getChannelRegistry().registerDescriptor("test", {
      type: "manual-test",
      displayName: "Manual test",
      subjectLabel: "Address",
      manualDelivery: true,
    });
    shell.getChannelRegistry().finalize();
    const auth = authServicePlugin({
      storageDir: await createTempDataDir("brains-admin-people-"),
    });
    authPlugins.push(auth);
    await auth.register(shell);
    const service = authServiceOf(shell.getAuthRegistry());
    await service.initialize();
    const admin = await service.createUser({
      displayName: "Ada Admin",
      role: "admin",
    });
    const member = await service.createUser({
      displayName: "Tess Trusted",
      role: "trusted",
    });
    const actor = actorFor(adminActor, admin);
    const deniedActor = actorFor(trustedActor, member);
    const identity = await service.attachIdentity(
      {
        userId: member.userId,
        type: "manual-test",
        subject: "tess@example.test",
        label: "Tess private address",
        verifiedAt: Date.now(),
        source: { kind: "admin" },
      },
      { actorUserId: admin.userId },
    );

    const registrations = await captureAdminWorkspaces(shell);
    const workspace = administrationTab(registrations, "people");
    expect(workspace).toMatchObject({
      id: "admin:administration",
      pluginId: "admin",
      rendererName: "DeclarativeOperatorWorkspace",
      permission: "admin",
      urlQuery: true,
    });
    expect(await workspace.accessHandler(actor)).toBe(true);
    expect(await workspace.accessHandler(deniedActor)).toBe(false);

    const initial = await workspace.dataProvider(actor, {
      selected: member.userId,
    });
    expect(initial).toMatchObject({
      view: {
        title: "Administration",
        blocks: [{ type: "tabs", defaultTab: "people" }],
      },
    });
    expect(findById(initial, "people-roster")).toMatchObject({
      type: "list",
      presentation: "standard",
      items: [
        {
          id: admin.userId,
          title: "Ada Admin",
          description: "Admin · Active · You",
          metadata: ["No linked identities"],
          link: { kind: "detail", itemId: admin.userId },
          links: [
            {
              label: "Account →",
              target: {
                kind: "launch",
                launch: { target: "account-settings" },
              },
            },
          ],
        },
        {
          id: member.userId,
          title: "Tess Trusted",
          description: "Trusted · Active",
          metadata: ["One linked identity"],
          links: [
            {
              label: "Manage person",
              target: { kind: "detail", itemId: member.userId },
            },
          ],
        },
      ],
    });
    expect(findById(initial, "person-identities")).toMatchObject({
      rows: [
        {
          id: identity.id,
          compact: {
            title: "Tess private address",
            metadata: ["Manual test"],
            badges: [{ label: "Verified", tone: "good" }],
          },
        },
      ],
    });
    // The People tab offers adding a person, with the Invitations form.
    expect(initial).toMatchObject({
      view: {
        primaryAction: { actionId: "create-invitation", label: "Add a person" },
      },
    });
    expect(JSON.stringify(initial)).toContain("Tess Trusted");
    expect(findById(initial, "brain-anchor")).toMatchObject({
      presentation: "disclosure",
      label: "Access reference",
    });
    expect(JSON.stringify(initial)).toContain("Tess private address");
    expect(findAction(initial, "Revoke all sessions")).toBeDefined();
    const self = await workspace.dataProvider(actor, {
      selected: admin.userId,
    });
    expect(JSON.stringify(self)).toContain(
      "Manage your own credentials and sessions",
    );
    expect(findAction(self, "Revoke all sessions")).toBeUndefined();

    const changeRole = findAction(initial, "Change role");
    expect(changeRole).toMatchObject({
      actionId: "update-person-role",
      form: { submitLabel: "Change role" },
    });
    const prepared = await workspace.actionHandler?.(
      actionRequest(
        changeRole,
        { userId: member.userId, role: "public" },
        { mode: "prepare" },
      ),
      actor,
    );
    const token = resultField(prepared, "token");
    if (typeof token !== "string") throw new Error("Expected role token");
    await workspace.actionHandler?.(
      actionRequest(
        changeRole,
        { userId: member.userId, role: "public" },
        { mode: "execute", token },
      ),
      actor,
    );
    expect(
      (await service.listAdminUsers()).find(
        (candidate) => candidate.userId === member.userId,
      )?.role,
    ).toBe("public");

    const afterRole = await workspace.dataProvider(actor, {
      selected: member.userId,
    });
    const setup = findAction(afterRole, "Create setup link");
    const setupResponse = await workspace.actionHandler?.(
      actionRequest(setup),
      actor,
    );
    const setupUrl = resultField(setupResponse, "setupUrl");
    if (typeof setupUrl !== "string") throw new Error("Expected setup URL");
    expect(setupUrl).toContain("token=");
    expect(
      JSON.stringify(
        await workspace.dataProvider(actor, { selected: member.userId }),
      ),
    ).not.toContain(setupUrl);

    const detach = findAction(afterRole, "Detach identity");
    expect(detach).toBeDefined();
    const detachPrepared = await workspace.actionHandler?.(
      actionRequest(
        detach,
        {
          userId: member.userId,
          identityId: identity.id,
        },
        { mode: "prepare" },
      ),
      actor,
    );
    const detachToken = resultField(detachPrepared, "token");
    if (typeof detachToken !== "string") {
      throw new Error("Expected detach token");
    }
    await workspace.actionHandler?.(
      actionRequest(
        detach,
        { userId: member.userId, identityId: identity.id },
        { mode: "execute", token: detachToken },
      ),
      actor,
    );
    const attach = findAction(afterRole, "Attach channel");
    await workspace.actionHandler?.(
      actionRequest(attach, {
        userId: member.userId,
        type: "manual-test",
        subject: "tess-new@example.test",
        label: "Tess replacement address",
      }),
      actor,
    );

    const suspend = findAction(afterRole, "Suspend person");
    const suspendPrepared = await workspace.actionHandler?.(
      actionRequest(
        suspend,
        { userId: member.userId, status: "suspended" },
        { mode: "prepare" },
      ),
      actor,
    );
    const suspendToken = resultField(suspendPrepared, "token");
    if (typeof suspendToken !== "string") {
      throw new Error("Expected suspension token");
    }
    await workspace.actionHandler?.(
      actionRequest(
        suspend,
        { userId: member.userId, status: "suspended" },
        { mode: "execute", token: suspendToken },
      ),
      actor,
    );
    const suspended = await workspace.dataProvider(actor, {
      selected: member.userId,
    });
    expect(findAction(suspended, "Reactivate person")).toBeDefined();
    expect(findAction(suspended, "Delete person")).toBeDefined();
    expect(findAction(suspended, "Change role")).toBeUndefined();

    const audit = await service.listAuditEvents();
    for (const action of [
      "auth.user.role_updated",
      "auth.passkey.registration_started",
      "auth.identity.detached",
      "auth.identity.attached",
      "auth.user.status_updated",
    ]) {
      expect(audit.find((event) => event.action === action)?.actorUserId).toBe(
        admin.userId,
      );
    }
  });

  it("says what ends with a linked brain, and keeps the only way in", async () => {
    const shell = createMockShell({ domain: "brain.test" });
    shell.getChannelRegistry().finalize();
    const auth = authServicePlugin({
      storageDir: await createTempDataDir("brains-admin-linked-brain-"),
    });
    authPlugins.push(auth);
    await auth.register(shell);
    const service = authServiceOf(shell.getAuthRegistry());
    await service.initialize();
    const admin = await service.createUser({
      displayName: "Ada Admin",
      role: "admin",
    });
    const member = await service.createUser({
      displayName: "Tess Trusted",
      role: "trusted",
    });
    const linkBrain = (host: string): Promise<{ id: string }> =>
      service.attachIdentity({
        userId: member.userId,
        type: "oauth",
        issuer: `https://${host}`,
        subject: "usr_tess",
        label: `tess@${host}`,
        verifiedAt: Date.now(),
        source: { kind: "provider", id: `https://${host}` },
      });
    const home = await linkBrain("home.example");
    const actor = actorFor(adminActor, admin);
    const workspace = administrationTab(
      await captureAdminWorkspaces(shell),
      "people",
    );
    const view = await workspace.dataProvider(actor, {
      selected: member.userId,
    });
    expect(JSON.stringify(findById(view, "person-identities"))).toContain(
      "Linked brain",
    );
    const input = { userId: member.userId, identityId: home.id };
    const detach = async (): Promise<unknown> => {
      const action = findAction(view, "Detach identity");
      const prepared = await workspace.actionHandler?.(
        actionRequest(action, input, { mode: "prepare" }),
        actor,
      );
      const said = JSON.stringify(prepared);
      expect(said).toContain("tess@home.example");
      expect(said).toContain("app passwords");
      const token = resultField(prepared, "token");
      if (typeof token !== "string") throw new Error("Expected a token");
      return workspace.actionHandler?.(
        actionRequest(action, input, { mode: "execute", token }),
        actor,
      );
    };

    const refusal = await detach().then(
      () => "removed",
      (error: unknown) => toSdkError(error).toJSON().message,
    );
    expect(refusal).toContain("only way to sign in");

    await linkBrain("work.example");
    await detach();
    const left = (await service.listUserIdentities(member.userId))
      .filter((identity) => !identity.revokedAt)
      .map((identity) => identity.label);
    expect(left).toEqual(["tess@work.example"]);
  });
});
