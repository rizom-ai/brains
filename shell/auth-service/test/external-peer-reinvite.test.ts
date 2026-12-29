import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type {
  ChannelDeliveryProvider,
  ChannelDescriptor,
} from "@brains/plugins";
import { AuthService } from "../src";

const ORIGIN = "https://brain.example.com";
const INVITATION = {
  peerId: "did:web:mira.example",
  displayName: "Mira Reyes",
  role: "trusted" as const,
  delivery: { type: "email", subject: "mira@example.com" },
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
      displayName: "Email",
      subjectLabel: "Email address",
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

/** Whether a setup link still offers to create a passkey. */
async function opens(setupUrl: string): Promise<boolean> {
  return (await service.handleRequest(new Request(setupUrl))).status === 200;
}

describe("inviting an external peer again", () => {
  it("gives a person who has not come in yet a new link", async () => {
    const first = await service.inviteExternalPeerPerson(INVITATION, actor);

    const second = await service.inviteExternalPeerPerson(INVITATION, actor);

    expect(second.user.userId).toBe(first.user.userId);
    expect(second.peer).toEqual(first.peer);
    expect(await opens(second.registration.setupUrl)).toBe(true);
    expect(await opens(first.registration.setupUrl)).toBe(false);
    expect(await service.listUsers()).toHaveLength(2);
  });

  it("is refused once the person is in", async () => {
    const { user } = await service.inviteExternalPeerPerson(INVITATION, actor);
    await service.updateUserStatus(user.userId, "active", actor);

    await expect(
      service.inviteExternalPeerPerson(INVITATION, actor),
    ).rejects.toThrow("External peer is already linked");
  });

  it("is refused with another role", async () => {
    await service.inviteExternalPeerPerson(INVITATION, actor);

    await expect(
      service.inviteExternalPeerPerson({ ...INVITATION, role: "admin" }, actor),
    ).rejects.toThrow("External peer is already linked");
  });

  it("is refused for an invitation that can be resent", async () => {
    await service.createInvitation(
      { ...INVITATION, idempotencyKey: "invite-mira" },
      actor,
    );

    await expect(
      service.inviteExternalPeerPerson(INVITATION, actor),
    ).rejects.toThrow("External peer is already linked");
  });
});
