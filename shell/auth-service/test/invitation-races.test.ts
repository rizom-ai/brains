import { afterEach, beforeEach, describe, expect, it, spyOn } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type {
  ChannelDeliveryProvider,
  ChannelDeliveryResult,
  ChannelDescriptor,
} from "@brains/plugins";
import { AuthAuditStore } from "../src/audit-store";
import { AuthIdentityStore } from "../src/identity-store";
import type { AuthInvitation } from "../src/invitation-schema";
import { AuthInvitationService } from "../src/invitation-service";
import { AuthRuntimeDatabase } from "../src/runtime-db";
import type { AuthUser } from "../src/runtime-schema";
import { RuntimeSetupStateStore, setupTokenId } from "../src/setup-state-store";
import { TargetedSetupService } from "../src/targeted-setup-service";
import { AuthUserStore } from "../src/user-store";
import { registeredTestChannels } from "./fixtures/registered-channels";

const DAY = 86_400;

/** The web and the worker process of one brain, each with its own connection. */
let storageDir: string;
let web: AuthRuntimeDatabase;
let worker: AuthRuntimeDatabase;
let users: AuthUserStore;
let admin: AuthUser;

function invitations(
  database: AuthRuntimeDatabase,
  options: {
    ttlSeconds?: number;
    send?: () => Promise<ChannelDeliveryResult>;
  } = {},
): AuthInvitationService {
  const provider: ChannelDeliveryProvider = {
    channelType: "email",
    isAvailable: async () => true,
    send:
      options.send ??
      (async (): Promise<ChannelDeliveryResult> => ({ status: "sent" })),
  };
  return new AuthInvitationService({
    db: database.db,
    issuer: "https://brain.example.com",
    setupTokenTtlSeconds: options.ttlSeconds ?? DAY,
    audit: new AuthAuditStore(database.db),
    getDeliveryProvider: () => provider,
    getChannelDescriptor: (type): ChannelDescriptor => ({
      type,
      displayName: "Email",
      subjectLabel: "Email address",
      manualDelivery: true,
    }),
  });
}

async function invite(
  service: AuthInvitationService,
  mode: "automatic" | "manual" = "automatic",
): Promise<{ invitation: AuthInvitation; user: AuthUser }> {
  return service.create({
    idempotencyKey: "invite-mira",
    displayName: "Mira Reyes",
    role: "trusted",
    delivery: { type: "email", subject: "mira@example.com", mode },
    actorUserId: admin.id,
  });
}

/** Runs `between` once, after the sweep chose what expired and before it writes. */
function beforeNextTransaction(
  database: AuthRuntimeDatabase,
  between: () => Promise<unknown>,
): void {
  const { db } = database;
  const transaction = db.transaction.bind(db);
  spyOn(db, "transaction").mockImplementationOnce(async (run, config) => {
    await between();
    return transaction(run, config);
  });
}

beforeEach(async () => {
  storageDir = await mkdtemp(join(tmpdir(), "brains-invitation-races-"));
  web = new AuthRuntimeDatabase({ storageDir });
  worker = new AuthRuntimeDatabase({ storageDir });
  await web.start();
  await worker.start();
  users = new AuthUserStore(web.db);
  admin = await users.ensureFirstAdminUser({ displayName: "Admin" });
});

afterEach(async () => {
  await web.stop();
  await worker.stop();
  await rm(storageDir, { recursive: true, force: true });
});

describe("an invitation found expired", () => {
  it("keeps the new link of a resend that came first", async () => {
    const { invitation } = await invite(invitations(web, { ttlSeconds: -1 }));
    beforeNextTransaction(web, () =>
      invitations(worker).resend(invitation.id, admin.id),
    );

    const [listed] = await invitations(web).list();

    expect(listed).toMatchObject({ state: "sent", expiredAt: null });
    expect(listed?.currentSetupTokenHash).not.toBe(
      invitation.currentSetupTokenHash,
    );
    const audited = await new AuthAuditStore(web.db).list();
    expect(audited.map(({ action }) => action)).not.toContain(
      "auth.invitation.expired",
    );
  });

  it("stays cancelled when it was cancelled first", async () => {
    const { invitation } = await invite(invitations(web, { ttlSeconds: -1 }));
    beforeNextTransaction(web, () =>
      invitations(worker).cancel(invitation.id, admin.id),
    );

    const [listed] = await invitations(web).list();

    expect(listed).toMatchObject({ state: "cancelled", expiredAt: null });
  });
});

describe("cancelling an invitation", () => {
  it("suspends the person it was for", async () => {
    const service = invitations(web);
    const { invitation, user } = await invite(service);

    await service.cancel(invitation.id, admin.id);

    expect((await users.getUser(user.id))?.status).toBe("suspended");
  });

  it("leaves a person who came in through another setup link active", async () => {
    const service = invitations(web);
    const { invitation, user } = await invite(service);
    const token = "setup_separate";
    await new RuntimeSetupStateStore(web).saveTargetedSetupToken(
      { token, expiresAt: Math.floor(Date.now() / 1000) + DAY },
      user.id,
    );
    await new TargetedSetupService(
      web.db,
      new AuthIdentityStore(web.db, registeredTestChannels),
    ).complete({ userId: user.id, setupTokenId: setupTokenId(token) });

    const cancelled = await service.cancel(invitation.id, admin.id);

    expect(cancelled.state).toBe("cancelled");
    expect((await users.getUser(user.id))?.status).toBe("active");
  });
});

describe("resending an invitation", () => {
  it("ends a delivery that was waiting for its confirmation", async () => {
    const service = invitations(web);
    const { invitation } = await invite(service, "manual");

    await service.resend(invitation.id, admin.id);

    expect(await service.listDeliveryAttempts(invitation.id)).toEqual([
      expect.objectContaining({
        state: "failed",
        failureCode: "delivery_replaced",
        completedAt: expect.any(Number),
      }),
      expect.objectContaining({ state: "queued" }),
    ]);
  });

  it("ends a delivery whose process stopped while it sent", async () => {
    const stopped = invitations(worker, {
      send: () => new Promise<ChannelDeliveryResult>(() => {}),
    });
    void invite(stopped);
    const service = invitations(web);
    const sending = await sendingInvitation(service);

    await service.resend(sending.id, admin.id);

    expect(
      (await service.listDeliveryAttempts(sending.id)).map(
        ({ state }) => state,
      ),
    ).toEqual(["failed", "sent"]);
  });
});

async function sendingInvitation(
  service: AuthInvitationService,
): Promise<AuthInvitation> {
  const found = (await service.list()).find(({ state }) => state === "sending");
  if (found) return found;
  await new Promise<void>((resolve) => setTimeout(resolve, 5));
  return sendingInvitation(service);
}
