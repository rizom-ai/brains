import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type {
  AuthPrincipal,
  CreateInvitationRequest,
  UserPasskeyRegistration,
} from "@brains/contracts";
import type {
  ChannelDeliveryProvider,
  ChannelDescriptor,
} from "@brains/plugins";
import { AuthService } from "../src";

const ORIGIN = "https://brain.example.com";
const PEER = "did:web:mira.example";
const EMAIL = { type: "email", subject: "mira@example.com" };
const INVITATION: CreateInvitationRequest = {
  idempotencyKey: "invite-mira",
  peerId: PEER,
  displayName: "Mira Reyes",
  role: "trusted",
  delivery: { ...EMAIL, mode: "manual" },
};

let storageDir: string;
let service: AuthService;
let actor: { actorUserId: string };

beforeEach(async () => {
  storageDir = await mkdtemp(join(tmpdir(), "brains-peer-reinvite-"));
  service = new AuthService({
    storageDir,
    issuer: ORIGIN,
    getInvitationDeliveryProvider: (channelType): ChannelDeliveryProvider => ({
      channelType,
      isAvailable: async () => true,
      send: async () => ({ status: "sent" }),
    }),
    getChannelDescriptor: (type): ChannelDescriptor => ({
      type,
      displayName: type,
      subjectLabel: "Address",
      manualDelivery: true,
    }),
  });
  const admin = await service.createUser({
    displayName: "Admin",
    role: "admin",
  });
  actor = { actorUserId: admin.userId };
});

afterEach(async () => {
  await service.close();
  await rm(storageDir, { recursive: true, force: true });
});

/** Whether a setup link lets its person create a passkey. */
async function opens(setupUrl: string): Promise<boolean> {
  const token = new URL(setupUrl).searchParams.get("token") ?? "";
  const response = await service.handleRequest(
    new Request(
      `${ORIGIN}/webauthn/register/options?setup_token=${encodeURIComponent(token)}`,
      { method: "POST", body: "{}" },
    ),
  );
  return response.status === 200;
}

/** A person whose peer an admin linked and who holds a link, not an invitation. */
async function holdsOnlyALink(): Promise<{
  user: AuthPrincipal;
  registration: UserPasskeyRegistration;
}> {
  const user = await service.createUser(
    { displayName: "Mira Reyes", role: "trusted", status: "invited" },
    actor,
  );
  await service.linkExternalPeer({ peerId: PEER, userId: user.userId }, actor);
  return {
    user,
    registration: await service.startPasskeyRegistrationForUser(
      user.userId,
      actor,
      EMAIL,
    ),
  };
}

describe("inviting a person from another brain", () => {
  it("makes an invitation like any other, which its link waits for", async () => {
    const created = await service.createInvitation(INVITATION, actor);
    if (!created.registration) throw new Error("Expected a setup link");
    const { setupUrl, deliveryAttemptId } = created.registration;

    expect(created.invitation.state).toBe("pending");
    expect(created.peer).toMatchObject({
      peerId: PEER,
      personId: created.user.personId,
      verificationStatus: "unverified",
    });
    expect(await opens(setupUrl)).toBe(false);

    await service.confirmManualInvitationDelivery(
      created.invitation.id,
      deliveryAttemptId,
      actor,
    );

    expect(await opens(setupUrl)).toBe(true);
  });

  it("records who linked the peer, without the link or the address", async () => {
    const created = await service.createInvitation(INVITATION, actor);

    const event = (await service.listAuditEvents()).find(
      ({ action }) => action === "auth.external_peer.invited",
    );

    expect(event).toMatchObject({
      actorUserId: actor.actorUserId,
      targetType: "external_peer",
      targetId: PEER,
      metadata: {
        personId: created.user.personId,
        userId: created.user.userId,
        role: "trusted",
      },
    });
    const audit = JSON.stringify(await service.listAuditEvents());
    expect(audit).not.toContain("token=");
    expect(audit).not.toContain("mira@example.com");
  });
});

describe("inviting an external peer again", () => {
  it("makes the invitation for a person who holds only a link", async () => {
    const before = await holdsOnlyALink();
    expect(await opens(before.registration.setupUrl)).toBe(true);

    const created = await service.createInvitation(INVITATION, actor);

    expect(created.user.userId).toBe(before.user.userId);
    expect(created.peer?.personId).toBe(before.user.personId);
    expect(await service.listUsers()).toHaveLength(2);
    expect(await service.listUserIdentities(before.user.userId)).toHaveLength(
      1,
    );
    expect(await opens(before.registration.setupUrl)).toBe(false);
    if (!created.registration) throw new Error("Expected a setup link");
    await service.confirmManualInvitationDelivery(
      created.invitation.id,
      created.registration.deliveryAttemptId,
      actor,
    );
    expect(await opens(created.registration.setupUrl)).toBe(true);
  });

  it("sends it to another address of that person", async () => {
    const { user } = await holdsOnlyALink();

    const created = await service.createInvitation(
      {
        ...INVITATION,
        delivery: { type: "email", subject: "mira@work.example" },
      },
      actor,
    );

    expect(created.user.userId).toBe(user.userId);
    expect(created.invitation.state).toBe("sent");
    expect(
      (await service.listUserIdentities(user.userId)).map(({ label }) => label),
    ).toEqual(["mira@example.com", "mira@work.example"]);
  });

  it("is refused at an address that is somebody else's", async () => {
    const { registration } = await holdsOnlyALink();
    await service.createInvitation(
      {
        idempotencyKey: "invite-other",
        displayName: "Somebody Else",
        role: "trusted",
        delivery: { type: "email", subject: "other@example.com" },
      },
      actor,
    );

    await expect(
      service.createInvitation(
        {
          ...INVITATION,
          delivery: { type: "email", subject: "other@example.com" },
        },
        actor,
      ),
    ).rejects.toThrow("Delivery identity is already connected");
    expect(await opens(registration.setupUrl)).toBe(true);
  });

  it("is refused once the person is in", async () => {
    const { user } = await holdsOnlyALink();
    await service.updateUserStatus(user.userId, "active", actor);

    await expect(service.createInvitation(INVITATION, actor)).rejects.toThrow(
      "External peer is already linked",
    );
  });

  it("is refused for a suspended person", async () => {
    const { user } = await holdsOnlyALink();
    await service.updateUserStatus(user.userId, "suspended", actor);

    await expect(service.createInvitation(INVITATION, actor)).rejects.toThrow(
      "External peer is already linked",
    );
  });

  it("is refused with another role", async () => {
    const { registration } = await holdsOnlyALink();

    await expect(
      service.createInvitation({ ...INVITATION, role: "admin" }, actor),
    ).rejects.toThrow("External peer is already linked");
    expect(await opens(registration.setupUrl)).toBe(true);
  });

  it("is refused for an invitation that can be resent", async () => {
    await service.createInvitation(INVITATION, actor);

    await expect(
      service.createInvitation(
        { ...INVITATION, idempotencyKey: "invite-again" },
        actor,
      ),
    ).rejects.toThrow("External peer is already linked");
  });
});
