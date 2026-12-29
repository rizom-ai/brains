import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { assignableMembers, type AuthPrincipal } from "@brains/contracts";
import type {
  ChannelDeliveryInput,
  ChannelDeliveryProvider,
  ChannelDeliveryResult,
  ChannelDescriptor,
} from "@brains/plugins";
import type { OnboardingDetails } from "../src/onboarding-emails";
import { AuthService } from "../src/auth-service";

const issuer = "https://team.example.test";
const address = "reader@example.test";
const target = {
  entityId: "secret-budget",
  entityType: "note",
  sharingKey: crypto.randomUUID(),
};
const current = async (): Promise<boolean> => true;

describe("private sharing notices", () => {
  let service: AuthService;
  let dir: string;
  let admin: AuthPrincipal;
  let reader: AuthPrincipal;
  let deliveries: ChannelDeliveryInput[];
  let available: ChannelDeliveryProvider["isAvailable"];
  let deliver: ChannelDeliveryProvider["send"];
  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "grant-notices-"));
    deliveries = [];
    available = current;
    deliver = async (input): Promise<ChannelDeliveryResult> => {
      deliveries.push(input);
      return { status: "sent" };
    };
    service = new AuthService({
      storageDir: dir,
      issuer,
      getOnboardingDetails: async (): Promise<OnboardingDetails> => ({
        links: { studio: "/tools/studio/" },
      }),
      getChannelDescriptor: (type): ChannelDescriptor => ({
        type,
        displayName: type,
        subjectLabel: type,
      }),
      getInvitationDeliveryProvider: (
        channelType,
      ): ChannelDeliveryProvider => ({
        channelType,
        isAvailable: available,
        send: deliver,
      }),
    });
    admin = await service.createUser({ displayName: "Admin", role: "admin" });
    reader = await service.createUser({
      displayName: "Reader",
      role: "public",
    });
  });
  afterEach(async () => {
    await service.close();
    await rm(dir, { recursive: true, force: true });
  });

  const grant = (
    operationId: string,
    check = current,
  ): ReturnType<typeof service.entityReadGrants.apply> =>
    service.entityReadGrants.apply(
      admin.userId,
      { action: "grant", operationId, ...target, personId: reader.personId },
      check,
    );
  const verify = (
    type = "email",
    subject = address,
  ): ReturnType<AuthService["attachIdentity"]> =>
    service.attachIdentity({
      userId: reader.userId,
      type,
      subject,
      verifiedAt: Date.now(),
    });

  it("activates an invited Public account without a grant or assignment rights, then notifies once per new grant", async () => {
    const invitation = await service.createInvitation(
      {
        displayName: "Invited reader",
        role: "public",
        delivery: { type: "email", subject: address },
        idempotencyKey: "invite",
      },
      { actorUserId: admin.userId },
    );
    reader = invitation.user;
    expect(reader.status).toBe("invited");
    expect(assignableMembers([reader])).toEqual([]);
    await expect(grant("too-soon")).rejects.toThrow("active recipient");
    const registration = invitation.registration;
    if (!registration) throw new Error("Missing setup");
    const token = new URL(registration.setupUrl).searchParams.get("token");
    spyOn(
      service["runtime"].passkeyService,
      "verifyRegistrationResponse",
    ).mockResolvedValue({
      verified: true,
      subject: reader.userId,
      passkey: {
        id: "cred-id",
        userId: reader.userId,
        publicKey: "public-key",
        counter: 0,
        credentialBackedUp: false,
      },
    });
    const accepted = await service.handleRequest(
      new Request(`${issuer}/webauthn/register/verify?setup_token=${token}`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          id: "cred-id",
          rawId: "cred-id",
          type: "public-key",
          clientExtensionResults: {},
          response: {
            clientDataJSON: "data",
            attestationObject: "attestation",
          },
        }),
      }),
    );
    expect(accepted.status).toBe(200);
    const users = await service.listUsers();
    expect(
      users.find((user) => user.personId === reader.personId),
    ).toMatchObject({ status: "active", role: "public" });
    expect(
      assignableMembers(users).some(({ id }) => id === reader.userId),
    ).toBe(false);
    expect(await service.entityReadGrants.forPerson(reader.personId)).toEqual(
      [],
    );
    expect(deliveries).toHaveLength(1);
    deliveries.length = 0;
    const [first, second] = await Promise.all([grant("one"), grant("two")]);
    expect(first.grantId).toBe(second.grantId);
    expect([first, second].filter((outcome) => outcome.notified)).toHaveLength(
      1,
    );
    expect(deliveries).toEqual([
      {
        recipient: address,
        subject: "Something was shared with you",
        text: `Sign in to view Library → Shared with me:\n${issuer}/tools/studio/workspaces/studio%3Ashared`,
        idempotencyKey: first.grantId,
        sensitivity: "secret",
      },
    ]);
    await service.entityReadGrants.apply(admin.userId, {
      ...target,
      action: "revoke",
      operationId: "remove",
      grantId: first.grantId,
    });
    expect((await grant("one")).replayed).toBe(true);
    expect(deliveries).toHaveLength(1);
    expect((await grant("again")).notified).toBe(true);
    expect(deliveries).toHaveLength(2);
    expect(deliveries[1]?.idempotencyKey).not.toBe(first.grantId);
  });

  it("ignores unverified, revoked, mismatched and room destinations and never uses a default recipient", async () => {
    await service.attachIdentity({
      userId: reader.userId,
      type: "email",
      subject: "asserted@example.test",
    });
    await service.detachIdentity((await verify()).id);
    await service.attachIdentity({
      userId: reader.userId,
      type: "email",
      subject: "verified@example.test",
      deliverySubject: "other@example.test",
      verifiedAt: Date.now(),
    });
    await verify("matrix", "!room:example.test");
    await verify("other", "some-channel");
    expect((await grant("one")).notified).toBe(false);
    expect(deliveries).toEqual([]);
    expect(
      await service.entityReadGrants.forPerson(reader.personId),
    ).toHaveLength(1);
  });

  it("tells each member of a group once, and no one who has left it", async () => {
    await verify();
    const second = await service.createUser({
      displayName: "Second reader",
      role: "public",
    });
    await service.attachIdentity({
      userId: second.userId,
      type: "email",
      subject: "second@example.test",
      verifiedAt: Date.now(),
    });
    const left = await service.createUser({
      displayName: "Former member",
      role: "public",
    });
    await service.attachIdentity({
      userId: left.userId,
      type: "email",
      subject: "left@example.test",
      verifiedAt: Date.now(),
    });
    const unreachable = await service.createUser({
      displayName: "No channel",
      role: "public",
    });
    const group = await service.peopleGroups.apply(admin.userId, {
      action: "create",
      name: "Board",
    });
    for (const { personId } of [reader, second, left, unreachable])
      await service.peopleGroups.apply(admin.userId, {
        action: "add-member",
        groupId: group.id,
        personId,
      });
    await service.peopleGroups.apply(admin.userId, {
      action: "remove-member",
      groupId: group.id,
      personId: left.personId,
    });
    const share = (
      operationId: string,
    ): ReturnType<typeof service.entityReadGrants.apply> =>
      service.entityReadGrants.apply(
        admin.userId,
        { action: "grant-group", operationId, ...target, groupId: group.id },
        current,
      );
    const shared = await share("board");
    expect(shared.notified).toBe(true);
    expect(
      deliveries.map(({ recipient, idempotencyKey }) => ({
        recipient,
        idempotencyKey,
      })),
    ).toEqual([
      {
        recipient: address,
        idempotencyKey: `${shared.grantId}:${reader.personId}`,
      },
      {
        recipient: "second@example.test",
        idempotencyKey: `${shared.grantId}:${second.personId}`,
      },
    ]);
    expect((await share("board")).replayed).toBe(true);
    expect((await share("board-again")).notified).toBeUndefined();
    expect(deliveries).toHaveLength(2);
  });

  it("uses a verified Matrix user ID for private delivery", async () => {
    await verify("matrix", "@reader:example.test");
    expect((await grant("one")).notified).toBe(true);
    expect(deliveries[0]?.recipient).toBe("@reader:example.test");
  });

  it.each(["throw", "failure", "unavailable"])(
    "keeps the grant after delivery %s",
    async (failure) => {
      await verify();
      available = async (): Promise<boolean> => failure !== "unavailable";
      deliver = async (input): Promise<ChannelDeliveryResult> => {
        deliveries.push(input);
        if (failure === "throw") throw new Error("transport rejected");
        return { status: "failed", failureCode: "failed" };
      };
      expect((await grant("once")).notified).toBe(false);
      expect((await grant("once")).replayed).toBe(true);
      expect(deliveries).toHaveLength(failure === "unavailable" ? 0 : 1);
      expect(
        await service.entityReadGrants.forPerson(reader.personId),
      ).toHaveLength(1);
    },
  );

  it.each(["revoke", "suspend", "detach", "replace"])(
    "rechecks after a delay: %s before delivery",
    async (change) => {
      const claim = await verify();
      available = async (): Promise<boolean> => {
        const [live] = await service.entityReadGrants.forPerson(
          reader.personId,
        );
        if (!live) throw new Error("Grant not committed");
        if (change === "revoke")
          await service.entityReadGrants.apply(admin.userId, {
            ...target,
            action: "revoke",
            operationId: "remove",
            grantId: live.grantId,
          });
        if (change === "suspend") await service.suspendUser(reader.userId);
        if (change === "detach") await service.detachIdentity(claim.id);
        return true;
      };
      expect(
        (await grant("one", async () => change !== "replace")).notified,
      ).toBe(false);
      expect(deliveries).toEqual([]);
      if (change === "revoke" || change === "suspend")
        expect(
          await service.entityReadGrants.forPerson(reader.personId),
        ).toEqual([]);
    },
  );
});
