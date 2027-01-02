import { afterEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import type {
  ChannelDeliveryInput,
  ChannelDeliveryProvider,
  ChannelDeliveryResult,
  ChannelDescriptor,
} from "@brains/plugins";
import { AuthService, type AuthServiceOptions } from "../src";
import { installedRoutes } from "./installed-routes";
import { seedRuntimePasskeyCredential } from "./runtime-passkey-fixture";
import { z } from "@brains/utils/zod";

const ISSUER = "https://brain.example.com";
const tempDirs: string[] = [];

/*
 * Admin endpoint response shapes.
 *
 * These bodies cross a JSON boundary, so asserting a shape onto them checked
 * nothing: an endpoint that stopped returning `registration` read back as
 * `undefined` and the assertion that followed compared undefined to undefined.
 * `looseObject` keeps the schemas to what each test actually reads, while
 * still failing when a field it depends on goes missing or changes type.
 */
const invitationCreatedSchema = z.looseObject({
  invitation: z.looseObject({ id: z.string(), state: z.string() }),
  registration: z.looseObject({ deliveryAttemptId: z.string() }),
});

const userListSchema = z.looseObject({ users: z.array(z.unknown()) });

const invitedPeerSchema = invitationCreatedSchema.extend({
  user: z.looseObject({
    userId: z.string(),
    personId: z.string(),
    status: z.string(),
  }),
  peer: z.looseObject({
    peerId: z.string(),
    personId: z.string(),
    verificationStatus: z.string(),
  }),
  registration: z.looseObject({
    setupUrl: z.string(),
    expiresAt: z.number(),
    deliveryAttemptId: z.string(),
  }),
});

const rosterSchema = z.looseObject({
  users: z.array(
    z.looseObject({
      userId: z.string(),
      externalPeers: z.array(z.looseObject({ peerId: z.string() })),
    }),
  ),
});

const auditEventsSchema = z.looseObject({
  events: z.array(
    z.looseObject({
      actorUserId: z.string().optional(),
      action: z.string(),
      targetId: z.string().optional(),
    }),
  ),
});

const registrationResultSchema = z.looseObject({
  registration: z.looseObject({
    setupUrl: z.string(),
    expiresAt: z.number(),
  }),
});

const registrationOptionsSchema = z.looseObject({
  user: z.looseObject({ name: z.string(), displayName: z.string() }),
});

const createdUserSchema = z.looseObject({
  user: z.looseObject({ userId: z.string() }),
});

const rosterWithIdentitiesSchema = z.looseObject({
  users: z.array(
    z.looseObject({
      userId: z.string(),
      identities: z.array(
        z.looseObject({
          id: z.string(),
          type: z.string(),
          label: z.string().optional(),
        }),
      ),
      passkeys: z.array(z.unknown()),
    }),
  ),
});

function getEmailDeliveryProvider(
  send: (input: ChannelDeliveryInput) => Promise<ChannelDeliveryResult>,
  available = true,
): (channelType: string) => ChannelDeliveryProvider | undefined {
  const provider: ChannelDeliveryProvider = {
    channelType: "email",
    isAvailable: async () => available,
    send,
  };
  return (channelType) => (channelType === "email" ? provider : undefined);
}

function getTestChannelDescriptor(
  channelType: string,
): ChannelDescriptor | undefined {
  if (channelType === "email") {
    return {
      type: "email",
      displayName: "Email",
      subjectLabel: "Email address",
    };
  }
  if (channelType === "discord") {
    return {
      type: "discord",
      displayName: "Discord",
      subjectLabel: "Discord user ID",
      manualDelivery: true,
    };
  }
  return undefined;
}

async function createService(
  options: {
    withPasskey?: boolean;
    anchor?: "person" | "team" | "organization";
    profileName?: string;
    getInvitationDeliveryProvider?: AuthServiceOptions["getInvitationDeliveryProvider"];
    getChannelDescriptor?: AuthServiceOptions["getChannelDescriptor"];
    listChannelDescriptors?: AuthServiceOptions["listChannelDescriptors"];
  } = {},
): Promise<AuthService> {
  const storageDir = await mkdtemp(join(tmpdir(), "brains-auth-admin-"));
  tempDirs.push(storageDir);
  if (options.withPasskey) {
    await seedRuntimePasskeyCredential(storageDir, "anchor-credential");
  }
  const service = new AuthService({
    storageDir,
    issuer: ISSUER,
    ...(options.anchor ? { anchor: options.anchor } : {}),
    ...(options.profileName
      ? {
          resolveProfileDisplayName: async (): Promise<string | undefined> =>
            options.profileName,
        }
      : {}),
    ...(options.getInvitationDeliveryProvider
      ? {
          getInvitationDeliveryProvider: options.getInvitationDeliveryProvider,
        }
      : {}),
    getChannelDescriptor:
      options.getChannelDescriptor ?? getTestChannelDescriptor,
    ...(options.listChannelDescriptors
      ? { listChannelDescriptors: options.listChannelDescriptors }
      : {}),
  });
  await service.initialize();
  return service;
}

function cookieHeader(cookie: string): string {
  return cookie.split(";", 1)[0] ?? cookie;
}

function adminRequest(
  path: string,
  cookie?: string,
  body?: Record<string, unknown>,
  origin: string = ISSUER,
): Request {
  return new Request(`${ISSUER}${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      ...(cookie ? { cookie: cookieHeader(cookie) } : {}),
      ...(body ? { "content-type": "application/json", origin } : {}),
    },
    ...(body ? { body: JSON.stringify(body) } : {}),
  });
}

async function expectRejectsWithMessage(
  operation: Promise<unknown>,
  message: string,
): Promise<void> {
  try {
    await operation;
  } catch (error) {
    expect(error).toEqual(new Error(message));
    return;
  }
  throw new Error("Expected operation to reject");
}

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

describe("auth admin API", () => {
  it("registers only non-agent HTTP management routes", async () => {
    const routes = await installedRoutes();
    expect(routes).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ path: "/auth/admin/users", method: "GET" }),
        expect.objectContaining({ path: "/auth/admin/anchor", method: "GET" }),
        expect.objectContaining({
          path: "/auth/admin/mutations",
          method: "POST",
        }),
        expect.objectContaining({
          path: "/auth/admin/reconciliation",
          method: "POST",
        }),
      ]),
    );
    expect(routes.some((route) => route.path.includes("representations"))).toBe(
      false,
    );
    expect(
      routes.some((route) => route.path === "/auth/admin/interface-grants"),
    ).toBe(false);
  });

  it("requires an active admin session", async () => {
    const service = await createService();
    const anchor = await service.createUser({
      displayName: "Anchor",
      role: "admin",
    });
    const collaborator = await service.createUser({
      displayName: "Mira",
      role: "trusted",
    });
    const collaboratorSession = await service.createAuthSession(
      collaborator.userId,
    );

    const unauthenticated = await service.handleRequest(
      adminRequest("/auth/admin/users"),
    );
    const forbidden = await service.handleRequest(
      adminRequest("/auth/admin/users", collaboratorSession.cookie),
    );

    expect(unauthenticated.status).toBe(401);
    expect(forbidden.status).toBe(403);
    expect(await forbidden.json()).toEqual({ error: "Admin access required" });
    expect(anchor.permissionLevel).toBe("admin");
  });

  it("accepts registered channel identities and rejects unknown channel types", async () => {
    const slackDescriptor = {
      type: "slack",
      displayName: "Slack",
      subjectLabel: "Slack member ID",
      subjectPattern: { source: "^[UW][A-Z0-9]+$" },
      manualDelivery: true,
    };
    const service = await createService({
      getChannelDescriptor: (channelType) =>
        channelType === "slack" ? slackDescriptor : undefined,
    });
    const admin = await service.createUser({
      displayName: "Anchor",
      role: "admin",
    });
    const member = await service.createUser({
      displayName: "Mira",
      role: "trusted",
    });
    const session = await service.createAuthSession(admin.userId);

    const attached = await service.handleRequest(
      adminRequest("/auth/admin/mutations", session.cookie, {
        action: "attachIdentity",
        confirmation: "attachIdentity",
        userId: member.userId,
        type: "slack",
        subject: "U123ABC",
      }),
    );
    expect(attached.status).toBe(200);
    expect(await attached.json()).toMatchObject({
      identity: { type: "slack", label: "U123ABC" },
    });

    // A name for it is no substitute for the account itself.
    await service.attachIdentity({
      userId: member.userId,
      type: "slack",
      subject: "U456DEF",
      label: "Mira at work",
    });
    expect(await service.listUserIdentities(member.userId)).toMatchObject([
      { type: "slack", subject: "U123ABC", label: "U123ABC" },
      { type: "slack", subject: "U456DEF", label: "Mira at work" },
    ]);

    const invalidSubject = await service.handleRequest(
      adminRequest("/auth/admin/mutations", session.cookie, {
        action: "attachIdentity",
        confirmation: "attachIdentity",
        userId: member.userId,
        type: "slack",
        subject: "not-a-slack-id",
      }),
    );
    expect(invalidSubject.status).toBe(400);
    expect(await invalidSubject.json()).toEqual({
      error: 'Identity subject is invalid for channel: "slack"',
    });

    const unknown = await service.handleRequest(
      adminRequest("/auth/admin/mutations", session.cookie, {
        action: "attachIdentity",
        confirmation: "attachIdentity",
        userId: member.userId,
        type: "unknown-channel",
        subject: "subject",
      }),
    );
    expect(unknown.status).toBe(400);
    expect(await unknown.json()).toEqual({
      error: 'Unsupported auth identity type: "unknown-channel"',
    });
  });

  it("labels an identity that only carries its channel's generic label differently per surface", async () => {
    // The administration read surfaces (roster, identity list) fall back to
    // the generic channel label; the identity mutation responses omit it.
    const service = await createService();
    const admin = await service.createUser({
      displayName: "Anchor",
      role: "admin",
    });
    const member = await service.createUser({
      displayName: "Mira",
      role: "trusted",
    });
    const identity = await service.attachIdentity(
      {
        userId: member.userId,
        type: "discord",
        subject: "1442828818493735015",
        deliverySubject: "   ",
        label: "Discord user ID",
        verifiedAt: 1_735_689_600_000,
      },
      { actorUserId: admin.userId },
    );
    const session = await service.createAuthSession(admin.userId);

    expect(await service.listUserIdentities(member.userId)).toEqual([
      expect.objectContaining({ id: identity.id, label: "Discord user ID" }),
    ]);
    const roster = rosterWithIdentitiesSchema.parse(
      await (
        await service.handleRequest(
          adminRequest("/auth/admin/users", session.cookie),
        )
      ).json(),
    );
    expect(
      roster.users.find((user) => user.userId === member.userId)?.identities,
    ).toEqual([
      expect.objectContaining({ id: identity.id, label: "Discord user ID" }),
    ]);

    const detached = await service.handleRequest(
      adminRequest("/auth/admin/mutations", session.cookie, {
        action: "detachIdentity",
        confirmation: "detachIdentity",
        identityId: identity.id,
      }),
    );
    expect(detached.status).toBe(200);
    const body = z
      .looseObject({ identity: z.looseObject({ id: z.string() }) })
      .parse(await detached.json());
    expect(body.identity.id).toBe(identity.id);
    expect(body.identity).not.toHaveProperty("label");
  });

  it("shows retained verified email addresses to active Admins", async () => {
    const service = await createService();
    const admin = await service.createUser({
      displayName: "Anchor",
      role: "admin",
    });
    const member = await service.createUser({
      displayName: "Mira",
      role: "trusted",
    });
    await service.attachIdentity(
      {
        userId: member.userId,
        type: "email",
        subject: "mira@example.com",
        deliverySubject: "mira@example.com",
        label: "Email address",
        verifiedAt: 1_735_689_600_000,
        source: { kind: "provider", id: "email" },
      },
      { actorUserId: admin.userId },
    );
    const session = await service.createAuthSession(admin.userId);

    const response = await service.handleRequest(
      adminRequest("/auth/admin/users", session.cookie),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      users: expect.arrayContaining([
        expect.objectContaining({
          userId: member.userId,
          identities: [
            expect.objectContaining({
              type: "email",
              label: "mira@example.com",
            }),
          ],
        }),
      ]),
    });
  });

  it("invites and resends to Public readers without sharing or permitting a peer", async () => {
    const deliveries: ChannelDeliveryInput[] = [];
    const service = await createService({
      getInvitationDeliveryProvider: getEmailDeliveryProvider(async (input) => {
        deliveries.push(input);
        return { status: "sent" };
      }),
    });
    const admin = await service.createUser({
      displayName: "Admin",
      role: "admin",
    });
    const { cookie } = await service.createAuthSession(admin.userId);
    const invite = {
      displayName: "Reader",
      role: "public",
      delivery: { type: "email", subject: "reader@example.test" },
    };
    const mutate = (
      action: string,
      body: Record<string, unknown>,
    ): Promise<Response> =>
      service.handleRequest(
        adminRequest("/auth/admin/mutations", cookie, {
          action,
          confirmation: action,
          ...body,
        }),
      );
    const named = { ...invite, displayName: "R".repeat(161) };
    expect(
      (await mutate("createInvitation", { ...named, idempotencyKey: "long" }))
        .status,
    ).toBe(400);
    const peer = { ...invite, peerId: "peer:reader" };
    expect(
      (await mutate("createInvitation", { ...peer, idempotencyKey: "peer" }))
        .status,
    ).toBe(400);
    expect(deliveries).toHaveLength(0);
    const response = await mutate("createInvitation", {
      ...invite,
      idempotencyKey: "reader",
    });
    expect(response.status).toBe(200);
    const { invitation, user } = invitationCreatedSchema
      .extend({
        user: z.looseObject({
          personId: z.string(),
          status: z.literal("invited"),
          role: z.literal("public"),
        }),
      })
      .parse(await response.json());
    expect(
      (await mutate("resendInvitation", { invitationId: invitation.id }))
        .status,
    ).toBe(200);
    expect(deliveries).toHaveLength(2);
    for (const { text } of deliveries)
      expect(text).toContain("Nothing has been shared with you yet");
    expect(await service.entityReadGrants.forPerson(user.personId)).toEqual([]);
    expect(
      (await service.listUsers()).filter((person) => person.role === "public"),
    ).toHaveLength(1);
  });

  it("creates one invitation for concurrent requests with one idempotency key", async () => {
    const deliveries: string[] = [];
    const service = await createService({
      getInvitationDeliveryProvider: getEmailDeliveryProvider(async (input) => {
        deliveries.push(input.recipient);
        return { status: "sent", providerDeliveryId: "email_1" };
      }),
    });
    const admin = await service.createUser({
      displayName: "Anchor",
      role: "admin",
    });
    const session = await service.createAuthSession(admin.userId);
    const mutation = {
      action: "createInvitation",
      confirmation: "createInvitation",
      idempotencyKey: "request-1",
      displayName: "Mira",
      role: "trusted",
      delivery: { type: "email", subject: "mira@example.com" },
    };

    const responses = await Promise.all([
      service.handleRequest(
        adminRequest("/auth/admin/mutations", session.cookie, mutation),
      ),
      service.handleRequest(
        adminRequest("/auth/admin/mutations", session.cookie, mutation),
      ),
    ]);
    const bodies = await Promise.all(
      responses.map((response) => response.json()),
    );

    expect(responses.map((response) => response.status)).toEqual([200, 200]);
    expect(new Set(bodies.map((body) => body.invitation.id)).size).toBe(1);
    expect(
      (await service.listUsers()).filter((user) => user.status === "invited"),
    ).toHaveLength(1);
    const roster = await service.handleRequest(
      adminRequest("/auth/admin/users", session.cookie),
    );
    expect(await roster.json()).toMatchObject({
      users: expect.arrayContaining([
        expect.objectContaining({
          displayName: "Mira",
          invitation: expect.objectContaining({
            id: bodies[0].invitation.id,
            state: "sent",
          }),
        }),
      ]),
    });
    expect(deliveries).toEqual(["mira@example.com"]);

    const resent = await service.handleRequest(
      adminRequest("/auth/admin/mutations", session.cookie, {
        action: "resendInvitation",
        confirmation: "resendInvitation",
        invitationId: bodies[0].invitation.id,
      }),
    );
    expect(resent.status).toBe(200);
    expect(await resent.json()).toMatchObject({
      invitation: { state: "sent" },
      registration: { setupUrl: expect.stringContaining("/setup?token=") },
    });
    expect(deliveries).toEqual(["mira@example.com", "mira@example.com"]);

    const cancelled = await service.handleRequest(
      adminRequest("/auth/admin/mutations", session.cookie, {
        action: "cancelInvitation",
        confirmation: "cancelInvitation",
        invitationId: bodies[0].invitation.id,
      }),
    );
    expect(cancelled.status).toBe(200);
    expect(await cancelled.json()).toMatchObject({
      invitation: { state: "cancelled", cancelledAt: expect.any(Number) },
    });
  });

  it("requires an explicit audited confirmation for manual invitation delivery", async () => {
    const discordDescriptor = {
      type: "discord",
      displayName: "Discord",
      subjectLabel: "Discord user ID",
      manualDelivery: true,
    };
    const service = await createService({
      getChannelDescriptor: (channelType) =>
        channelType === "discord" ? discordDescriptor : undefined,
      listChannelDescriptors: () => [discordDescriptor],
    });
    const admin = await service.createUser({
      displayName: "Anchor",
      role: "admin",
    });
    const session = await service.createAuthSession(admin.userId);
    const channels = await service.handleRequest(
      adminRequest("/auth/admin/channels", session.cookie),
    );
    expect(channels.status).toBe(200);
    expect(await channels.json()).toEqual({
      channels: [
        {
          type: "discord",
          displayName: "Discord",
          subjectLabel: "Discord user ID",
          deliveryModes: ["manual"],
        },
      ],
    });

    const created = await service.handleRequest(
      adminRequest("/auth/admin/mutations", session.cookie, {
        action: "createInvitation",
        confirmation: "createInvitation",
        idempotencyKey: "manual-discord-request-1",
        displayName: "Mira",
        role: "trusted",
        delivery: {
          type: "discord",
          subject: "1442828818493735015",
          label: "@mira",
          mode: "manual",
        },
      }),
    );
    expect(created.status).toBe(200);
    const body = invitationCreatedSchema.parse(await created.json());
    expect(body.invitation.state).toBe("pending");

    const confirmed = await service.handleRequest(
      adminRequest("/auth/admin/mutations", session.cookie, {
        action: "confirmManualInvitationDelivery",
        confirmation: "confirmManualInvitationDelivery",
        invitationId: body.invitation.id,
        deliveryAttemptId: body.registration.deliveryAttemptId,
      }),
    );
    expect(confirmed.status).toBe(200);
    expect(await confirmed.json()).toMatchObject({
      invitation: { state: "sent" },
    });
    const replay = await service.handleRequest(
      adminRequest("/auth/admin/mutations", session.cookie, {
        action: "confirmManualInvitationDelivery",
        confirmation: "confirmManualInvitationDelivery",
        invitationId: body.invitation.id,
        deliveryAttemptId: body.registration.deliveryAttemptId,
      }),
    );
    expect(replay.status).toBe(200);
    expect(
      (await service.listAuditEvents()).filter(
        (event) => event.action === "auth.invitation.manual_delivery_confirmed",
      ),
    ).toHaveLength(1);
  });

  it("rejects an unavailable invitation provider without creating an account", async () => {
    const service = await createService({
      getInvitationDeliveryProvider: getEmailDeliveryProvider(
        async () => ({ status: "sent" }),
        false,
      ),
    });
    const admin = await service.createUser({
      displayName: "Anchor",
      role: "admin",
    });
    const session = await service.createAuthSession(admin.userId);

    const response = await service.handleRequest(
      adminRequest("/auth/admin/mutations", session.cookie, {
        action: "createInvitation",
        confirmation: "createInvitation",
        idempotencyKey: "unavailable-provider-request-1",
        displayName: "Mira",
        role: "trusted",
        delivery: { type: "email", subject: "mira@example.com" },
      }),
    );

    expect(response.status).toBe(400);
    expect(await response.json()).toEqual({
      error: "Invitation delivery provider is unavailable",
    });
    expect(await service.listUsers()).toHaveLength(1);
  });

  it("reads the config-declared Anchor with its Studio profile name", async () => {
    const service = await createService({
      anchor: "organization",
      profileName: "Rizom",
    });
    const firstSession = await service.createAuthSession();
    await service.createUser({ displayName: "Mira", role: "admin" });

    const response = await service.handleRequest(
      adminRequest("/auth/admin/anchor", firstSession.cookie),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      anchor: {
        kind: "collective",
        configuredKind: "organization",
        displayName: "Rizom",
        profileEntityId: "anchor-profile/anchor-profile",
        administeredBy: 2,
      },
    });
    expect((await service.listUsers()).map((user) => user.isAnchor)).toEqual([
      false,
      false,
    ]);
  });

  it("uses the Studio profile name for the personal Anchor roster entry", async () => {
    const service = await createService({
      anchor: "person",
      profileName: "Alice Morgan",
    });
    const session = await service.createAuthSession();

    const response = await service.handleRequest(
      adminRequest("/auth/admin/users", session.cookie),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      users: [
        {
          displayName: "Alice Morgan",
          isAnchor: true,
          profileEntityId: "anchor-profile/anchor-profile",
        },
      ],
    });
  });

  it("rejects runtime Anchor ownership mutations", async () => {
    const service = await createService({ anchor: "team" });
    const session = await service.createAuthSession();

    const response = await service.handleRequest(
      adminRequest("/auth/admin/mutations", session.cookie, {
        action: "updateBrainAnchor",
        confirmation: "updateBrainAnchor",
        kind: "person",
        userId: session.subject,
      }),
    );

    expect(response.status).toBe(400);
    expect((await service.getBrainAnchor()).configuredKind).toBe("team");
  });

  it("requires same-origin JSON and explicit action confirmation", async () => {
    const service = await createService();
    const anchor = await service.createUser({
      displayName: "Anchor",
      role: "admin",
    });
    const session = await service.createAuthSession(anchor.userId);
    const mutation = {
      action: "createUser",
      confirmation: "createUser",
      displayName: "Mira",
      role: "trusted",
    };

    const crossOrigin = await service.handleRequest(
      adminRequest(
        "/auth/admin/mutations",
        session.cookie,
        mutation,
        "https://evil.example",
      ),
    );
    const unconfirmed = await service.handleRequest(
      adminRequest("/auth/admin/mutations", session.cookie, {
        ...mutation,
        confirmation: "",
      }),
    );
    const crossOriginReconciliation = await service.handleRequest(
      adminRequest(
        "/auth/admin/reconciliation",
        session.cookie,
        { claims: [{ type: "did", subject: "did:example:mira" }] },
        "https://evil.example",
      ),
    );

    expect(crossOrigin.status).toBe(403);
    expect(crossOriginReconciliation.status).toBe(403);
    expect(unconfirmed.status).toBe(400);
    expect(await service.listUsers()).toHaveLength(1);
  });

  it("loads the admin roster without per-user query fan-out", async () => {
    const service = await createService();
    const anchor = await service.createUser({
      displayName: "Anchor",
      role: "admin",
    });
    await service.createUser({ displayName: "Mira", role: "trusted" });
    const session = await service.createAuthSession(anchor.userId);
    const listUserIdentities = service.listUserIdentities.bind(service);
    const listUserPasskeys = service.listUserPasskeys.bind(service);
    const listPersonExternalPeers =
      service.listPersonExternalPeers.bind(service);
    let perUserQueryCount = 0;
    service.listUserIdentities = async (
      userId,
    ): ReturnType<typeof listUserIdentities> => {
      perUserQueryCount += 1;
      return listUserIdentities(userId);
    };
    service.listUserPasskeys = async (
      userId,
    ): ReturnType<typeof listUserPasskeys> => {
      perUserQueryCount += 1;
      return listUserPasskeys(userId);
    };
    service.listPersonExternalPeers = async (
      personId,
    ): ReturnType<typeof listPersonExternalPeers> => {
      perUserQueryCount += 1;
      return listPersonExternalPeers(personId);
    };

    const response = await service.handleRequest(
      adminRequest("/auth/admin/users", session.cookie),
    );

    expect(response.status).toBe(200);
    expect(userListSchema.parse(await response.json()).users).toHaveLength(2);
    expect(perUserQueryCount).toBe(0);
  });

  it("previews exact verified matches without exposing canonical subjects", async () => {
    const service = await createService();
    const anchor = await service.createUser({
      displayName: "Anchor",
      role: "admin",
    });
    const mira = await service.createUser({
      displayName: "Mira Reyes",
      role: "trusted",
    });
    const jules = await service.createUser({
      displayName: "Jules Chen",
      role: "trusted",
    });
    await service.attachIdentity({
      userId: mira.userId,
      type: "did",
      subject: "did:example:mira",
      label: "Mira DID",
      verifiedAt: Date.now(),
    });
    await service.attachIdentity({
      userId: jules.userId,
      type: "email",
      subject: "jules@example.com",
      label: "Jules email",
      verifiedAt: Date.now(),
    });
    const session = await service.createAuthSession(anchor.userId);

    const unique = await service.handleRequest(
      adminRequest("/auth/admin/reconciliation", session.cookie, {
        claims: [
          {
            type: "did",
            subject: "did:example:mira",
            label: "Agent-carried DID",
          },
        ],
      }),
    );
    const uniqueText = await unique.text();

    expect(unique.status).toBe(200);
    expect(JSON.parse(uniqueText)).toEqual({
      state: "unique_verified_match",
      suggestedUserId: mira.userId,
      claims: [
        {
          index: 0,
          type: "did",
          label: "Agent-carried DID",
          state: "verified_match",
          owner: {
            personId: mira.personId,
            userId: mira.userId,
            displayName: "Mira Reyes",
            status: "active",
          },
        },
      ],
    });
    expect(uniqueText).not.toContain("did:example:mira");
    expect(uniqueText).not.toContain("identityKeyHash");

    const conflict = await service.handleRequest(
      adminRequest("/auth/admin/reconciliation", session.cookie, {
        claims: [
          { type: "did", subject: "did:example:mira", label: "DID" },
          {
            type: "email",
            subject: "jules@example.com",
            label: "Email",
          },
        ],
      }),
    );

    expect(conflict.status).toBe(200);
    expect(await conflict.json()).toMatchObject({
      state: "cross_person_conflict",
      claims: [
        {
          state: "verified_match",
          owner: { userId: mira.userId, displayName: "Mira Reyes" },
        },
        {
          state: "verified_match",
          owner: { userId: jules.userId, displayName: "Jules Chen" },
        },
      ],
    });
  });

  it("does not preselect asserted-only identity ownership", async () => {
    const service = await createService();
    const anchor = await service.createUser({
      displayName: "Anchor",
      role: "admin",
    });
    const mira = await service.createUser({
      displayName: "Mira Reyes",
      role: "trusted",
    });
    await service.attachIdentity({
      userId: mira.userId,
      type: "did",
      subject: "did:example:asserted",
      label: "Asserted DID",
      source: { kind: "agent", id: "agent.example" },
    });
    const session = await service.createAuthSession(anchor.userId);

    const response = await service.handleRequest(
      adminRequest("/auth/admin/reconciliation", session.cookie, {
        claims: [
          {
            type: "did",
            subject: "did:example:asserted",
            label: "Asserted DID",
          },
        ],
      }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      state: "no_verified_match",
      claims: [
        {
          index: 0,
          type: "did",
          label: "Asserted DID",
          state: "asserted_match",
          owner: {
            personId: mira.personId,
            userId: mira.userId,
            displayName: "Mira Reyes",
            status: "active",
          },
        },
      ],
    });
  });

  it("does not treat a standalone setup link as confirmed Matrix delivery", async () => {
    const service = await createService({
      getChannelDescriptor: (type): ChannelDescriptor | undefined =>
        type === "matrix"
          ? { type, displayName: "Matrix", subjectLabel: "Matrix user ID" }
          : undefined,
    });
    const admin = await service.createUser({
      displayName: "Admin",
      role: "admin",
    });
    const reader = await service.createUser({
      displayName: "Reader",
      role: "trusted",
      status: "invited",
    });
    const registration = await service.startPasskeyRegistrationForUser(
      reader.userId,
      { actorUserId: admin.userId },
      { type: "matrix", subject: "@reader:example.com" },
    );
    const token = new URL(registration.setupUrl).searchParams.get("token");
    if (!token) throw new Error("Expected an admin-issued setup link");
    for (const step of ["options", "verify"]) {
      const response = await service.handleRequest(
        new Request(
          `${ISSUER}/webauthn/register/${step}?setup_token=${encodeURIComponent(token)}`,
          { method: "POST", body: "{}" },
        ),
      );
      expect(response.status).toBe(400);
      expect(await response.text()).toContain(
        "not been confirmed as delivered",
      );
    }
    await service.close();
  });

  it("invites a person from an independent external peer", async () => {
    const service = await createService();
    const admin = await service.createUser({
      displayName: "Admin",
      role: "admin",
    });
    const session = await service.createAuthSession(admin.userId);

    const response = await service.handleRequest(
      adminRequest("/auth/admin/mutations", session.cookie, {
        action: "createInvitation",
        confirmation: "createInvitation",
        idempotencyKey: "invite-mira",
        peerId: "did:web:mira.example",
        displayName: "Mira Reyes",
        role: "trusted",
        delivery: {
          type: "discord",
          subject: "1442828818493735015",
          label: "@mira",
          mode: "manual",
        },
      }),
    );

    expect(response.status).toBe(200);
    const invited = invitedPeerSchema.parse(await response.json());
    expect(invited.user).toMatchObject({ status: "invited" });
    expect(invited.peer).toMatchObject({
      peerId: "did:web:mira.example",
      personId: invited.user.personId,
      verificationStatus: "unverified",
    });
    expect(invited.registration.setupUrl).toStartWith(`${ISSUER}/setup?token=`);
    expect(invited.invitation.state).toBe("pending");
    expect(JSON.stringify(invited)).not.toContain("1442828818493735015");
    expect(await service.listUserIdentities(invited.user.userId)).toEqual([
      expect.objectContaining({
        type: "discord",
        label: "@mira",
        evidence: [
          expect.objectContaining({
            sourceKind: "admin",
            assurance: "asserted",
          }),
        ],
      }),
    ]);

    const listResponse = await service.handleRequest(
      adminRequest("/auth/admin/users", session.cookie),
    );
    const roster = rosterSchema.parse(await listResponse.json());
    expect(
      roster.users.find((user) => user.userId === invited.user.userId),
    ).toMatchObject({
      externalPeers: [{ peerId: "did:web:mira.example" }],
    });
    expect(await service.listAuditEvents()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          actorUserId: admin.userId,
          action: "auth.external_peer.invited",
          targetId: "did:web:mira.example",
        }),
      ]),
    );
  });

  it("refuses an external peer whose did:web id cannot be read", async () => {
    const service = await createService();
    const admin = await service.createUser({
      displayName: "Admin",
      role: "admin",
    });
    const session = await service.createAuthSession(admin.userId);
    const mutate = (body: Record<string, unknown>): Promise<Response> =>
      service.handleRequest(
        adminRequest("/auth/admin/mutations", session.cookie, body),
      );
    const peerId = "did:web:100%.example";

    const linked = await mutate({
      action: "linkExternalPeer",
      confirmation: "linkExternalPeer",
      peerId,
      userId: admin.userId,
    });
    const invited = await mutate({
      action: "createInvitation",
      confirmation: "createInvitation",
      idempotencyKey: "invite-100",
      peerId,
      displayName: "Mira Reyes",
      role: "trusted",
      delivery: { type: "discord", subject: "1442828818493735015" },
    });

    expect([linked.status, invited.status]).toEqual([400, 400]);
    expect(await service.listUsers()).toHaveLength(1);
    expect(await service.listPersonExternalPeers(admin.personId)).toEqual([]);
  });

  it("links and unlinks an existing account's independent external peer", async () => {
    const service = await createService();
    const admin = await service.createUser({
      displayName: "Admin",
      role: "admin",
    });
    const collaborator = await service.createUser({
      displayName: "Mira Reyes",
      role: "trusted",
    });
    const session = await service.createAuthSession(admin.userId);

    const response = await service.handleRequest(
      adminRequest("/auth/admin/mutations", session.cookie, {
        action: "linkExternalPeer",
        confirmation: "linkExternalPeer",
        peerId: "did:web:mira.example",
        userId: collaborator.userId,
      }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      peer: {
        peerId: "did:web:mira.example",
        personId: collaborator.personId,
        verificationStatus: "unverified",
        createdByUserId: admin.userId,
        createdAt: expect.any(Number),
        updatedAt: expect.any(Number),
      },
    });
    expect(await service.listUserIdentities(collaborator.userId)).toEqual([]);

    const unlinkResponse = await service.handleRequest(
      adminRequest("/auth/admin/mutations", session.cookie, {
        action: "unlinkExternalPeer",
        confirmation: "unlinkExternalPeer",
        peerId: "did:web:mira.example",
        userId: collaborator.userId,
      }),
    );
    expect(unlinkResponse.status).toBe(200);
    expect(
      await service.listPersonExternalPeers(collaborator.personId),
    ).toEqual([]);
    expect(await service.listAuditEvents()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          actorUserId: admin.userId,
          action: "auth.external_peer.linked",
          targetId: "did:web:mira.example",
          metadata: expect.objectContaining({
            personId: collaborator.personId,
            userId: collaborator.userId,
          }),
        }),
        expect.objectContaining({
          actorUserId: admin.userId,
          action: "auth.external_peer.unlinked",
          targetId: "did:web:mira.example",
        }),
      ]),
    );
  });

  it("lists actor-attributed audit events for Admins only", async () => {
    const service = await createService();
    const admin = await service.createUser({
      displayName: "Admin",
      role: "admin",
    });
    const collaborator = await service.createUser({
      displayName: "Mira",
      role: "trusted",
    });
    const adminSession = await service.createAuthSession(admin.userId);
    const collaboratorSession = await service.createAuthSession(
      collaborator.userId,
    );
    const forbidden = await service.handleRequest(
      adminRequest("/auth/admin/audit", collaboratorSession.cookie),
    );
    await service.updateUserStatus(collaborator.userId, "suspended", {
      actorUserId: admin.userId,
    });
    const response = await service.handleRequest(
      adminRequest("/auth/admin/audit", adminSession.cookie),
    );

    expect(forbidden.status).toBe(403);
    expect(response.status).toBe(200);
    const body = auditEventsSchema.parse(await response.json());
    expect(body.events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          actorUserId: admin.userId,
          action: "auth.user.status_updated",
          targetId: collaborator.userId,
        }),
      ]),
    );
  });

  it("deletes only suspended non-Anchor accounts", async () => {
    const service = await createService();
    const admin = await service.createUser({
      displayName: "Admin",
      role: "admin",
    });
    const member = await service.createUser({
      displayName: "Mira",
      role: "trusted",
    });
    await service.attachIdentity({
      userId: member.userId,
      type: "email",
      subject: "mira@example.com",
      verifiedAt: Date.now(),
    });
    const session = await service.createAuthSession(admin.userId);

    const activeDeletion = await service.handleRequest(
      adminRequest("/auth/admin/mutations", session.cookie, {
        action: "deleteUser",
        confirmation: "deleteUser",
        userId: member.userId,
      }),
    );
    expect(activeDeletion.status).toBe(400);
    expect(await activeDeletion.json()).toEqual({
      error: "Only suspended auth users can be deleted",
    });

    await service.updateUserStatus(member.userId, "suspended", {
      actorUserId: admin.userId,
    });
    const roleChange = await service.handleRequest(
      adminRequest("/auth/admin/mutations", session.cookie, {
        action: "updateUserRole",
        confirmation: "updateUserRole",
        userId: member.userId,
        role: "public",
      }),
    );
    expect(roleChange.status).toBe(400);
    expect(await roleChange.json()).toEqual({
      error: "Suspended auth users cannot change roles",
    });

    const deletion = await service.handleRequest(
      adminRequest("/auth/admin/mutations", session.cookie, {
        action: "deleteUser",
        confirmation: "deleteUser",
        userId: member.userId,
      }),
    );

    expect(deletion.status).toBe(200);
    expect(await deletion.json()).toEqual({
      userId: member.userId,
      deleted: true,
    });
    expect((await service.listUsers()).map((user) => user.userId)).toEqual([
      admin.userId,
    ]);
    await expectRejectsWithMessage(
      service.listUserIdentities(member.userId),
      `Auth user not found: ${member.userId}`,
    );
    expect(await service.listAuditEvents()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          actorUserId: admin.userId,
          action: "auth.user.deleted",
          targetId: member.userId,
          metadata: { role: "trusted", status: "suspended" },
        }),
      ]),
    );
  });

  it("does not let a targeted setup link replace another active account session", async () => {
    const service = await createService({ withPasskey: true });
    const [anchor] = await service.listUsers();
    if (!anchor) throw new Error("Expected migrated anchor");
    const invited = await service.createUser({
      displayName: "Mira",
      role: "trusted",
      status: "invited",
    });
    const registration = await service.startPasskeyRegistrationForUser(
      invited.userId,
      { actorUserId: anchor.userId },
      { type: "email", subject: "mira@example.com" },
    );
    const anchorSession = await service.createAuthSession(anchor.userId);
    const cookie = cookieHeader(anchorSession.cookie);
    const token = new URL(registration.setupUrl).searchParams.get("token");

    const setupPage = await service.handleRequest(
      new Request(registration.setupUrl, { headers: { cookie } }),
    );
    expect(setupPage.status).toBe(409);
    expect(setupPage.headers.get("x-frame-options")).toBe("DENY");
    expect(setupPage.headers.get("content-security-policy")).toContain(
      "frame-ancestors 'none'",
    );
    const setupPageHtml = await setupPage.text();
    expect(setupPageHtml).toContain("Another account is already signed in");
    expect(setupPageHtml).toContain("private window");
    expect(setupPageHtml).toContain(
      `<form method="post" action="/logout?return_to=${encodeURIComponent(`/setup?token=${token}`)}">`,
    );

    for (const path of ["options", "verify"]) {
      const response = await service.handleRequest(
        new Request(
          `${ISSUER}/webauthn/register/${path}?setup_token=${encodeURIComponent(token ?? "")}`,
          {
            method: "POST",
            headers: {
              cookie,
              ...(path === "verify"
                ? { "content-type": "application/json" }
                : {}),
            },
            ...(path === "verify" ? { body: "{}" } : {}),
          },
        ),
      );
      expect(response.status).toBe(400);
      expect(await response.json()).toEqual({
        error: "access_denied",
        error_description:
          "Sign out before using a setup link for another account",
      });
    }

    const anonymousSetupPage = await service.handleRequest(
      new Request(registration.setupUrl),
    );
    expect(anonymousSetupPage.status).toBe(200);
    expect(
      (await service.listUsers()).find(
        (user) => user.userId === invited.userId,
      ),
    ).toMatchObject({
      status: "invited",
    });
  });

  it("creates user-specific passkey registration links after first setup", async () => {
    const service = await createService({ withPasskey: true });
    const [anchor] = await service.listUsers();
    if (!anchor) throw new Error("Expected migrated anchor");
    const collaborator = await service.createUser({
      displayName: "Mira",
      role: "trusted",
    });
    const session = await service.createAuthSession(anchor.userId);

    const response = await service.handleRequest(
      adminRequest("/auth/admin/mutations", session.cookie, {
        action: "startPasskeyRegistration",
        confirmation: "startPasskeyRegistration",
        userId: collaborator.userId,
        delivery: {
          type: "email",
          subject: "mira@example.com",
        },
      }),
    );
    expect(response.status).toBe(200);
    const result = registrationResultSchema.parse(await response.json());
    expect(result.registration.setupUrl).toStartWith(`${ISSUER}/setup?token=`);
    expect(JSON.stringify(result)).not.toContain("mira@example.com");
    expect(await service.listUserIdentities(collaborator.userId)).toEqual([
      expect.objectContaining({
        type: "email",
        label: "mira@example.com",
        evidence: [
          expect.objectContaining({
            sourceKind: "admin",
            assurance: "asserted",
          }),
        ],
      }),
    ]);
    expect(JSON.stringify(await service.listAuditEvents())).not.toContain(
      "mira@example.com",
    );

    const setupPage = await service.handleRequest(
      new Request(result.registration.setupUrl),
    );
    expect(setupPage.status).toBe(200);
    expect(await setupPage.text()).not.toContain("become the anchor");

    const token = new URL(result.registration.setupUrl).searchParams.get(
      "token",
    );
    const optionsResponse = await service.handleRequest(
      new Request(
        `${ISSUER}/webauthn/register/options?setup_token=${encodeURIComponent(token ?? "")}`,
        { method: "POST" },
      ),
    );
    expect(optionsResponse.status).toBe(200);
    const registrationOptions = registrationOptionsSchema.parse(
      await optionsResponse.json(),
    );
    expect(registrationOptions.user).toMatchObject({
      name: "Mira",
      displayName: "Mira",
    });

    await service.updateUserStatus(collaborator.userId, "suspended", {
      actorUserId: anchor.userId,
    });
    const suspendedResponse = await service.handleRequest(
      new Request(
        `${ISSUER}/webauthn/register/options?setup_token=${encodeURIComponent(token ?? "")}`,
        { method: "POST" },
      ),
    );
    expect(suspendedResponse.status).toBe(400);

    const events = await service.listAuditEvents();
    expect(events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          actorUserId: anchor.userId,
          action: "auth.passkey.registration_started",
          targetId: collaborator.userId,
        }),
      ]),
    );
  });

  it("keeps cancelled invitation links invalid after account reactivation", async () => {
    const service = await createService({ withPasskey: true });
    const [anchor] = await service.listUsers();
    if (!anchor) throw new Error("Expected migrated anchor");
    const invited = await service.createUser({
      displayName: "Mira",
      role: "trusted",
      status: "invited",
    });
    const registration = await service.startPasskeyRegistrationForUser(
      invited.userId,
      { actorUserId: anchor.userId },
      { type: "email", subject: "mira@example.com" },
    );

    await service.updateUserStatus(invited.userId, "suspended", {
      actorUserId: anchor.userId,
    });
    await service.updateUserStatus(invited.userId, "active", {
      actorUserId: anchor.userId,
    });

    const oldLink = await service.handleRequest(
      new Request(registration.setupUrl),
    );
    expect(oldLink.status).toBe(404);
  });

  it("uses registered channel metadata for setup delivery labels", async () => {
    const service = await createService({ withPasskey: true });
    const [anchor] = await service.listUsers();
    if (!anchor) throw new Error("Expected migrated anchor");
    const collaborator = await service.createUser({
      displayName: "Mira",
      role: "trusted",
      status: "invited",
    });
    const session = await service.createAuthSession(anchor.userId);

    const response = await service.handleRequest(
      adminRequest("/auth/admin/mutations", session.cookie, {
        action: "startPasskeyRegistration",
        confirmation: "startPasskeyRegistration",
        userId: collaborator.userId,
        delivery: {
          type: "discord",
          subject: "1442828818493735015",
        },
      }),
    );

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      registration: {
        delivery: { type: "discord", label: "Discord user ID" },
      },
    });
    expect(await service.listUserIdentities(collaborator.userId)).toEqual([
      expect.objectContaining({ type: "discord" }),
    ]);
  });

  it("lists and revokes passkeys without exposing credential material", async () => {
    const service = await createService({ withPasskey: true });
    const [anchor] = await service.listUsers();
    if (!anchor) throw new Error("Expected migrated anchor");
    const session = await service.createAuthSession(anchor.userId);

    const listResponse = await service.handleRequest(
      adminRequest("/auth/admin/users", session.cookie),
    );
    const listText = await listResponse.text();
    expect(listText).toContain("anchor-credential");
    expect(listText).not.toContain("public-key");
    expect(listText).not.toContain("publicKey");

    const revokeResponse = await service.handleRequest(
      adminRequest("/auth/admin/mutations", session.cookie, {
        action: "revokePasskey",
        confirmation: "revokePasskey",
        credentialId: "anchor-credential",
      }),
    );
    expect(revokeResponse.status).toBe(200);
    expect(await service.listUserPasskeys(anchor.userId)).toEqual([]);
    expect(await service.listAuditEvents()).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          actorUserId: anchor.userId,
          action: "auth.passkey.revoked",
          targetId: "anchor-credential",
        }),
      ]),
    );
  });

  it("shows verified email labels while redacting machine identity fields", async () => {
    const service = await createService();
    const anchor = await service.createUser({
      displayName: "Anchor",
      role: "admin",
    });
    const session = await service.createAuthSession(anchor.userId);

    const createResponse = await service.handleRequest(
      adminRequest("/auth/admin/mutations", session.cookie, {
        action: "createUser",
        confirmation: "createUser",
        displayName: "Mira",
        role: "trusted",
      }),
    );
    expect(createResponse.status).toBe(200);
    const created = createdUserSchema.parse(await createResponse.json());

    const attachResponse = await service.handleRequest(
      adminRequest("/auth/admin/mutations", session.cookie, {
        action: "attachIdentity",
        confirmation: "attachIdentity",
        userId: created.user.userId,
        type: "email",
        subject: "mira@example.com",
        label: "mira@example.com",
      }),
    );
    expect(attachResponse.status).toBe(200);

    const listResponse = await service.handleRequest(
      adminRequest("/auth/admin/users", session.cookie),
    );
    expect(listResponse.status).toBe(200);
    const responseText = await listResponse.text();
    const response = rosterWithIdentitiesSchema.parse(JSON.parse(responseText));
    const mira = response.users.find(
      (user) => user.userId === created.user.userId,
    );

    expect(mira).toMatchObject({
      identities: [
        expect.objectContaining({
          type: "email",
          label: "mira@example.com",
        }),
      ],
      passkeys: [],
    });
    expect(responseText).not.toContain("identityKeyHash");
    expect(responseText).not.toContain('"subject"');

    const events = await service.listAuditEvents();
    expect(events).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          actorUserId: anchor.userId,
          action: "auth.user.created",
          targetId: created.user.userId,
        }),
        expect.objectContaining({
          actorUserId: anchor.userId,
          action: "auth.identity.attached",
        }),
      ]),
    );
  });
});
