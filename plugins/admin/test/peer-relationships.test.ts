import type { Plugin } from "@brains/plugins";
import { afterEach, describe, expect, it } from "bun:test";
import { authServiceOf, authServicePlugin } from "@brains/auth-service";
import type {
  ChannelDeliveryInput,
  StudioWorkspaceActor,
} from "@brains/plugins";
import { createMockShell, createTempDataDir } from "@brains/plugins/test";

import { selectPeerTabSections } from "../src/peer-tab-provider";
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

/** An admin's Invitations tab, with a channel by hand and one that sends. */
async function invitationsTab(): Promise<{
  service: ReturnType<typeof authServiceOf>;
  sent: ChannelDeliveryInput[];
  invite: (input: {
    deliveryType: string;
    deliveryMode: string;
    peerId?: string;
  }) => Promise<unknown>;
  review: () => Promise<unknown>;
  run: (control: unknown) => Promise<unknown>;
  open: (tab: "people" | "invitations") => Promise<unknown>;
}> {
  const sent: ChannelDeliveryInput[] = [];
  const shell = createMockShell({ domain: "brain.test" });
  const channels = shell.getChannelRegistry();
  channels.registerDescriptor("test", {
    type: "by-hand",
    displayName: "By hand",
    subjectLabel: "Address",
    manualDelivery: true,
  });
  channels.registerDescriptor("test", {
    type: "sending",
    displayName: "Sending",
    subjectLabel: "Address",
  });
  channels.registerDeliveryProvider("test", {
    channelType: "sending",
    isAvailable: async () => true,
    send: async (input) => {
      sent.push(input);
      return { status: "sent" };
    },
  });
  channels.finalize();
  const auth = authServicePlugin({
    storageDir: await createTempDataDir("brains-admin-peer-invitations-"),
  });
  authPlugins.push(auth);
  await auth.register(shell);
  const service = authServiceOf(shell.getAuthRegistry());
  const admin = await service.createUser({
    displayName: "Ada Admin",
    role: "admin",
  });
  const actor = actorFor(adminActor, admin);
  const workspaces = await captureAdminWorkspaces(shell);
  const tab = administrationTab(workspaces, "invitations");
  return {
    service,
    sent,
    invite: async (input): Promise<unknown> => {
      const control = findAction(
        await tab.dataProvider(actor, {
          peerId: "did:web:grace.example",
          displayName: "Grace Hopper",
        }),
        "Invite peer person",
      );
      if (control === null || typeof control !== "object")
        throw new Error("Expected the peer invitation");
      return tab.actionHandler?.(
        actionRequest(control, {
          ...Reflect.get(control, "input"),
          role: "trusted",
          deliverySubject: "grace@example.test",
          ...input,
        }),
        actor,
      );
    },
    review: async (): Promise<unknown> => {
      const [invited] = (await service.listAdminUsers()).filter(
        (user) => user.displayName === "Grace Hopper",
      );
      return tab.dataProvider(actor, {
        ...(invited?.invitation ? { selected: invited.invitation.id } : {}),
      });
    },
    run: async (control) => tab.actionHandler?.(actionRequest(control), actor),
    open: async (name) =>
      administrationTab(workspaces, name).dataProvider(actor),
  };
}

describe("inviting a person from another brain", () => {
  it("waits under Invitations until the link is confirmed as delivered", async () => {
    const { service, sent, invite, review, run } = await invitationsTab();

    const invited = await invite({
      deliveryType: "by-hand",
      deliveryMode: "manual",
    });

    expect(resultField(invited, "status")).toContain("Confirm delivered");
    expect(sent).toHaveLength(0);
    const pending = await review();
    expect(findAction(pending, "Resend")).toBeDefined();
    expect(findAction(pending, "Cancel")).toBeDefined();
    const setupUrl = resultField(invited, "setupUrl");
    if (typeof setupUrl !== "string") throw new Error("Expected setup URL");
    expect(JSON.stringify(pending)).not.toContain(setupUrl);

    await run(findAction(pending, "Confirm delivered"));

    const [grace] = (await service.listAdminUsers()).filter(
      (user) => user.displayName === "Grace Hopper",
    );
    expect(grace).toMatchObject({
      role: "trusted",
      status: "invited",
      invitation: { state: "sent" },
      externalPeers: [{ peerId: "did:web:grace.example" }],
    });
  });

  it("is sent by a channel that sends", async () => {
    const { sent, invite } = await invitationsTab();

    const invited = await invite({
      deliveryType: "sending",
      deliveryMode: "automatic",
    });

    expect(resultField(invited, "status")).toBe(
      "Delivery provider accepted the invitation.",
    );
    expect(sent.map(({ recipient }) => recipient)).toEqual([
      "grace@example.test",
    ]);
  });

  it("is refused, and makes nobody, where the channel cannot send", async () => {
    const { service, invite } = await invitationsTab();

    await expect(
      invite({ deliveryType: "by-hand", deliveryMode: "automatic" }),
    ).rejects.toThrow('"invite-external-peer-person" failed');

    expect(await service.listUsers()).toHaveLength(1);
  });
});

describe("a peer whose id has a stray percent sign", () => {
  const MALFORMED = "did:web:100%.example";

  it("is listed as it is written, and can be unlinked", async () => {
    const { service, open } = await invitationsTab();
    const [admin] = await service.listUsers();
    if (!admin) throw new Error("Expected the admin");
    await service.linkExternalPeer(
      { peerId: MALFORMED, userId: admin.userId },
      { actorUserId: admin.userId },
    );

    expect(findById(await open("people"), "peers")).toMatchObject({
      rows: [{ compact: { title: MALFORMED } }],
    });
    expect(findById(await open("invitations"), "invitations")).toBeDefined();

    await service.unlinkExternalPeer(
      { peerId: MALFORMED, userId: admin.userId },
      { actorUserId: admin.userId },
    );
    expect(JSON.stringify(await open("people"))).not.toContain(MALFORMED);
  });

  it("is refused when an admin types it", async () => {
    const { service, invite } = await invitationsTab();

    await expect(
      invite({
        deliveryType: "by-hand",
        deliveryMode: "manual",
        peerId: MALFORMED,
      }),
    ).rejects.toThrow();

    expect(await service.listUsers()).toHaveLength(1);
  });
});

describe("Administration peer relationships", () => {
  it("passes on what the peers table has no room for", () => {
    const note = {
      type: "notice",
      text: "The first 500 of 501 are shown.",
    } as const;
    const text = (id: string): { type: "text"; id: string; text: string } => ({
      type: "text",
      id,
      text: id,
    });
    const sections = selectPeerTabSections([
      note,
      text("peers"),
      text("link-peer"),
      text("invite-peer"),
    ]);
    expect(sections.people[0]).toEqual(note);
  });

  it("fails loudly when a required peer composition block disappears", () => {
    expect(() => selectPeerTabSections([])).toThrow(
      'Peer tab composition requires block "peers"',
    );
  });

  it("lists, links, and invites peers without retaining setup output", async () => {
    const shell = createMockShell({ domain: "brain.test" });
    shell.getChannelRegistry().registerDescriptor("test", {
      type: "manual-test",
      displayName: "Manual test",
      subjectLabel: "Address",
      manualDelivery: true,
    });
    shell.getChannelRegistry().finalize();
    const auth = authServicePlugin({
      storageDir: await createTempDataDir("brains-admin-peers-"),
    });
    authPlugins.push(auth);
    await auth.register(shell);
    const service = authServiceOf(shell.getAuthRegistry());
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

    const registrations = await captureAdminWorkspaces(shell);
    const workspace = administrationTab(registrations, "people");
    const invitations = administrationTab(registrations, "invitations");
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
      peerId: "did:web:grace.example",
      displayName: "Grace Hopper",
    });
    const peerInvitation = await invitations.dataProvider(actor, {
      peerId: "did:web:grace.example",
      displayName: "Grace Hopper",
    });
    expect(findAction(peerInvitation, "Invite peer person")).toMatchObject({
      input: {
        peerId: "did:web:grace.example",
        displayName: "Grace Hopper",
      },
      form: {
        presentation: "disclosure",
        submitLabel: "Invite peer person",
      },
    });
    const link = findAction(initial, "Link an existing person");
    const prepared = await workspace.actionHandler?.(
      actionRequest(
        link,
        { peerId: "did:web:tess.example", userId: member.userId },
        { mode: "prepare" },
      ),
      actor,
    );
    const token = resultField(prepared, "token");
    if (typeof token !== "string") throw new Error("Expected link token");
    await workspace.actionHandler?.(
      actionRequest(
        link,
        { peerId: "did:web:tess.example", userId: member.userId },
        { mode: "execute", token },
      ),
      actor,
    );
    const linked = await workspace.dataProvider(actor);
    expect(JSON.stringify(linked)).toContain("did:web:tess.example");
    expect(findById(linked, "peers")).toMatchObject({
      rows: [
        {
          compact: {
            title: "tess.example",
            metadata: ["Tess Trusted", "Trusted", expect.any(String)],
            badges: [{ label: "Unverified", tone: "warn" }],
          },
        },
      ],
    });

    const invite = findAction(peerInvitation, "Invite peer person");
    if (invite === null || typeof invite !== "object")
      throw new Error("Expected the peer invitation");
    const invited = await invitations.actionHandler?.(
      actionRequest(invite, {
        ...Reflect.get(invite, "input"),
        peerId: "did:web:grace.example",
        displayName: "Grace Hopper",
        role: "trusted",
        deliveryType: "manual-test",
        deliverySubject: "grace@example.test",
        deliveryLabel: "Grace private address",
        deliveryMode: "manual",
      }),
      actor,
    );
    const setupUrl = resultField(invited, "setupUrl");
    if (typeof setupUrl !== "string") throw new Error("Expected setup URL");
    expect(setupUrl).toContain("token=");
    const refreshed = await workspace.dataProvider(actor, {
      selected: member.userId,
    });
    expect(JSON.stringify(refreshed)).toContain("did:web:grace.example");
    expect(JSON.stringify(refreshed)).not.toContain(setupUrl);

    const unlink = findAction(refreshed, "Unlink peer");
    const unlinkPrepared = await workspace.actionHandler?.(
      actionRequest(unlink, undefined, { mode: "prepare" }),
      actor,
    );
    const unlinkToken = resultField(unlinkPrepared, "token");
    if (typeof unlinkToken !== "string")
      throw new Error("Expected unlink token");
    await workspace.actionHandler?.(
      actionRequest(unlink, undefined, {
        mode: "execute",
        token: unlinkToken,
      }),
      actor,
    );
    expect(JSON.stringify(await workspace.dataProvider(actor))).not.toContain(
      "did:web:tess.example",
    );

    const audit = await service.listAuditEvents();
    for (const action of [
      "auth.external_peer.linked",
      "auth.external_peer.invited",
      "auth.external_peer.unlinked",
    ]) {
      expect(audit.find((event) => event.action === action)?.actorUserId).toBe(
        admin.userId,
      );
    }
  });
});
