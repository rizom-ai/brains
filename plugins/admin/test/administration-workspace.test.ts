import type { Plugin } from "@brains/plugins";
import { afterEach, describe, expect, it } from "bun:test";
import { authServiceOf, authServicePlugin } from "@brains/auth-service";
import type { StudioWorkspaceActor } from "@brains/plugins";
import { createMockShell, createTempDataDir } from "@brains/plugins/test";

import { toSdkError } from "@brains/contracts";
import { z } from "@brains/utils/zod";
import {
  adminActor,
  captureAdminWorkspaces,
  trustedActor,
  workspaceByLabel,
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

/**
 * The shape these assertions read out of an opaque workspace view. Declared
 * as a schema so the blocks are checked on the way out rather than assumed.
 */
interface ViewBlockLike {
  readonly type?: string | undefined;
  readonly id?: string | undefined;
  readonly primary?: readonly ViewBlockLike[] | undefined;
  readonly aside?: readonly ViewBlockLike[] | undefined;
}

const viewBlockSchema: z.ZodType<ViewBlockLike> = z.lazy(() =>
  z.looseObject({
    type: z.string().optional(),
    id: z.string().optional(),
    primary: z.array(viewBlockSchema).optional(),
    aside: z.array(viewBlockSchema).optional(),
  }),
);

const viewBlockListSchema = z.array(viewBlockSchema);

function parseBlocks(value: unknown): ViewBlockLike[] {
  const parsed = viewBlockListSchema.safeParse(value);
  return parsed.success ? parsed.data : [];
}

function viewBlocks(value: unknown): ViewBlockLike[] {
  if (value === null || typeof value !== "object") return [];
  const view = Reflect.get(value, "view");
  if (view === null || typeof view !== "object") return [];
  const blocks = Reflect.get(view, "blocks");
  return parseBlocks(blocks);
}

function peopleTabBlocks(value: unknown): ViewBlockLike[] {
  const tabs = viewBlocks(value).find((block) => block.type === "tabs");
  const entries = tabs ? Reflect.get(tabs, "tabs") : undefined;
  if (!Array.isArray(entries)) return [];
  const people = entries.find(
    (tab) => tab !== null && typeof tab === "object" && tab.id === "people",
  );
  const blocks = people ? Reflect.get(people, "blocks") : undefined;
  return parseBlocks(blocks);
}

function headBlockIds(value: unknown): string[] {
  return viewBlocks(value).flatMap((block) => (block.id ? [block.id] : []));
}

function blockIds(blocks: readonly ViewBlockLike[] | undefined): string[] {
  return (blocks ?? []).flatMap((block) => (block.id ? [block.id] : []));
}

function tabIds(value: unknown): string[] {
  if (value === null || typeof value !== "object") return [];
  if (Reflect.get(value, "type") === "tabs") {
    const tabs = Reflect.get(value, "tabs");
    if (!Array.isArray(tabs)) return [];
    return tabs.flatMap((tab) => {
      if (tab === null || typeof tab !== "object") return [];
      const id = Reflect.get(tab, "id");
      return typeof id === "string" ? [id] : [];
    });
  }
  for (const child of Object.values(value)) {
    const found = tabIds(child);
    if (found.length > 0) return found;
  }
  return [];
}

describe("Admin-owned Studio Administration workspace", () => {
  it("loads only the selected tab and aggregates administration attention", async () => {
    const shell = createMockShell({ domain: "brain.test" });
    shell.getChannelRegistry().registerDescriptor("test", {
      type: "manual-test",
      displayName: "Manual test",
      subjectLabel: "Address",
      manualDelivery: true,
    });
    shell.getChannelRegistry().finalize();
    const auth = authServicePlugin({
      storageDir: await createTempDataDir("brains-administration-workspace-"),
    });
    authPlugins.push(auth);
    await auth.register(shell);
    const service = authServiceOf(shell.getAuthRegistry());
    const admin = await service.createUser({
      displayName: "Ada Admin",
      role: "admin",
    });
    const suspended = await service.createUser({
      displayName: "Sam Suspended",
      role: "trusted",
    });
    await service.updateUserStatus(suspended.userId, "suspended", {
      actorUserId: admin.userId,
    });
    await service.createInvitation(
      {
        idempotencyKey: "administration-attention",
        displayName: "Ivy Invited",
        role: "trusted",
        delivery: {
          type: "manual-test",
          subject: "ivy@example.test",
          mode: "manual",
        },
      },
      { actorUserId: admin.userId },
    );

    const actor = actorFor(adminActor, admin);
    const deniedActor = actorFor(trustedActor, suspended);
    const originalListAdminUsers = service.listAdminUsers.bind(service);
    let rosterLoads = 0;
    service.listAdminUsers = async (): Promise<
      Awaited<ReturnType<typeof originalListAdminUsers>>
    > => {
      rosterLoads += 1;
      return originalListAdminUsers();
    };

    const workspace = workspaceByLabel(
      await captureAdminWorkspaces(shell),
      "Administration",
    );
    expect(await workspace.accessHandler(actor)).toBe(true);
    expect(await workspace.accessHandler(deniedActor)).toBe(false);

    const audit = await workspace.dataProvider(actor, { tab: "audit" });
    expect(audit).toMatchObject({
      view: {
        title: "Administration",
        description:
          "Manage people, invitations, and access to this brain. Use Account for your own profile, sign-in security, and personal settings.",
        blocks: [
          {
            type: "tabs",
            defaultTab: "audit",
            tabs: [
              { id: "people", label: "People" },
              { id: "groups", label: "Groups" },
              { id: "invitations", label: "Invitations" },
              { id: "audit", label: "Access activity" },
            ],
          },
        ],
      },
    });
    expect(audit).not.toHaveProperty("view.status");
    expect(tabIds(audit)).toEqual(["people", "groups", "invitations", "audit"]);
    expect(rosterLoads).toBe(0);

    const people = await workspace.dataProvider(actor, { tab: "people" });
    expect(people).toMatchObject({
      view: {
        title: "Administration",
        blocks: [{ type: "tabs", defaultTab: "people" }],
      },
    });
    expect(people).not.toHaveProperty("view.status");
    // Adding a person is offered where people are listed, as on Invitations.
    expect(people).toMatchObject({
      view: {
        primaryAction: { actionId: "create-invitation", label: "Add a person" },
      },
    });
    expect(audit).not.toHaveProperty("view.primaryAction");
    expect(rosterLoads).toBeGreaterThan(0);
    expect(await workspace.badgeProvider?.(actor)).toBe(2);
    // Home lists each kind of waiting account with the tab that clears it.
    expect(await workspace.attentionProvider?.(actor)).toEqual([
      {
        id: "invitations",
        title: "1 invitation waiting",
        detail: "Not yet accepted.",
        severity: "info",
        action: { label: "Review invitations", query: { tab: "invitations" } },
      },
      {
        id: "suspended",
        title: "1 person suspended",
        severity: "info",
        action: { label: "Review people", query: { tab: "people" } },
      },
    ]);

    const peopleTab = peopleTabBlocks(people);
    expect(blockIds(peopleTab)).toEqual([
      "people",
      "people-peers",
      "brain-anchor",
    ]);
    expect(peopleTab[1]).toMatchObject({
      type: "card",
      presentation: "disclosure",
      label: "External brains",
    });
    expect(peopleTab[2]).toMatchObject({
      type: "card",
      presentation: "disclosure",
      blocks: [{ id: "people-summary" }, { type: "key-values" }],
    });
    expect(
      peopleTab.some(
        (block) => block.type === "columns" || block.type === "stats",
      ),
    ).toBe(false);
    expect(headBlockIds(people)).not.toContain("people-summary");
  });

  it("refuses an action it does not route by a code Studio publishes", async () => {
    const shell = createMockShell({ domain: "brain.test" });
    const auth = authServicePlugin({
      storageDir: await createTempDataDir("brains-administration-refusals-"),
    });
    authPlugins.push(auth);
    await auth.register(shell);
    const admin = await authServiceOf(shell.getAuthRegistry()).createUser({
      displayName: "Ada Admin",
      role: "admin",
    });
    const workspace = workspaceByLabel(
      await captureAdminWorkspaces(shell),
      "Administration",
    );
    const refusal = async (request: unknown): Promise<unknown> =>
      Promise.resolve(
        workspace.actionHandler?.(request, actorFor(adminActor, admin)),
      ).then(
        () => {
          throw new Error("Expected a refusal");
        },
        (error: unknown) => toSdkError(error).toJSON(),
      );

    expect(await refusal({ input: {} })).toEqual({
      code: "invalid_input",
      message: "Administration action id is required",
    });
    expect(await refusal({ actionId: "promote-everyone", input: {} })).toEqual({
      code: "not_found",
      message: "Unknown Administration action: promote-everyone",
    });
  });
});
