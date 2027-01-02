import { randomUUID } from "node:crypto";
import type {
  ChannelDeliveryInput,
  ChannelDeliveryProvider,
  ChannelDeliveryResult,
  ChannelDescriptor,
} from "@brains/plugins";
import { createPrefixedId } from "@brains/utils/id";
import { KeyedSingleFlight, SingleFlight } from "@brains/utils/serial-queue";
import { and, eq, inArray, isNull, lte } from "drizzle-orm";
import type { AuthAuditStore } from "./audit-store";
import {
  authInvitationDeliveryAttempts,
  authInvitations,
  type AuthInvitation,
  type AuthInvitationDeliveryAttempt,
} from "./invitation-schema";
import {
  deliveryAttemptMachine,
  invitationMachine,
} from "./invitation-machine";
import { absoluteUrl } from "./issuer";
import { InvitationChannels } from "./invitation-channels";
import { invitationIdempotencyKeyHash } from "./invitation-keys";
import {
  listDeliveryAttempts,
  listInvitations,
  listInvitationsWithSetupExpirations,
  listUnconfirmedManualDeliveries,
} from "./invitation-queries";
import {
  createDurableInvitation,
  findByIdempotencyKey,
  MANUAL_DELIVERY_PROVIDER_ID,
  type CreatedInvitation,
  type CreateInvitationInput,
  type CreateInvitationResult,
} from "./invitation-store";

export type {
  CreateInvitationInput,
  CreateInvitationResult,
} from "./invitation-store";
import {
  selectInterruptedDeliveries,
  staleDeliveryCutoff,
} from "./invitation-recovery";
import type { AuthRuntimeDB } from "./runtime-db";
import {
  authIdentities,
  authUsers,
  personExternalPeers,
  setupTokenDeliveries,
  setupTokens,
} from "./runtime-schema";
import { setupDeliveryRecipientHash, setupTokenId } from "./setup-state-store";
import {
  consumeSetupTokens,
  isActiveSetupToken,
  issueUserSetupToken,
} from "./setup-token";
import { userStatusMachine } from "./user-status-machine";
import {
  InvitationDelivery,
  type OnboardingContext,
} from "./invitation-delivery";

export type InvitationDeliveryInput = ChannelDeliveryInput;
export type InvitationDeliveryResult = ChannelDeliveryResult;

export const DEFAULT_INVITATION_DELIVERY_RECOVERY_STALE_MS: number =
  5 * 60 * 1000;

export interface AuthInvitationServiceOptions {
  db: AuthRuntimeDB;
  issuer: string;
  setupTokenTtlSeconds: number;
  audit: AuthAuditStore;
  deliveryRecoveryStaleMs?: number;
  getDeliveryProvider?: (
    channelType: string,
  ) => ChannelDeliveryProvider | undefined;
  getChannelDescriptor?: (channelType: string) => ChannelDescriptor | undefined;
  /** What invitations say about the brain; the issuer host stands in for a missing name. */
  getOnboardingContext?: () => Promise<OnboardingContext>;
}

export class AuthInvitationService {
  private readonly db: AuthRuntimeDB;
  private readonly issuer: string;
  private readonly setupTokenTtlSeconds: number;
  private readonly audit: AuthAuditStore;
  private readonly deliveryRecoveryStaleMs: number;
  private readonly channels: InvitationChannels;
  private readonly delivery: InvitationDelivery;
  private readonly creations = new KeyedSingleFlight<CreateInvitationResult>();
  private readonly manualConfirmations =
    new KeyedSingleFlight<AuthInvitation>();
  private readonly recovery = new SingleFlight<number>();

  constructor(options: AuthInvitationServiceOptions) {
    this.db = options.db;
    this.issuer = options.issuer;
    this.setupTokenTtlSeconds = options.setupTokenTtlSeconds;
    this.audit = options.audit;
    this.deliveryRecoveryStaleMs = Math.max(
      1,
      options.deliveryRecoveryStaleMs ??
        DEFAULT_INVITATION_DELIVERY_RECOVERY_STALE_MS,
    );
    this.channels = new InvitationChannels({
      issuer: options.issuer,
      ...(options.getDeliveryProvider
        ? { getDeliveryProvider: options.getDeliveryProvider }
        : {}),
      ...(options.getChannelDescriptor
        ? { getChannelDescriptor: options.getChannelDescriptor }
        : {}),
    });
    this.delivery = new InvitationDelivery({
      db: this.db,
      issuer: this.issuer,
      setupTokenTtlSeconds: this.setupTokenTtlSeconds,
      audit: this.audit,
      channels: this.channels,
      getOnboardingContext: options.getOnboardingContext,
    });
  }

  create(input: CreateInvitationInput): Promise<CreateInvitationResult> {
    if (input.role === "public" && input.peerId !== undefined) {
      return Promise.reject(
        new Error("A peer invitation requires Trusted or Admin"),
      );
    }
    const keyHash = invitationIdempotencyKeyHash(input.idempotencyKey);
    return this.creations.run(keyHash, () =>
      this.createOrReplay(input, keyHash),
    );
  }

  async resend(
    invitationId: string,
    actorUserId: string,
  ): Promise<CreateInvitationResult> {
    const delivery = await this.getInvitationDelivery(invitationId);
    await this.channels.ensureModeAvailable(
      delivery.channelType,
      delivery.deliveryMode,
    );
    const now = Date.now();
    const nowSeconds = Math.floor(now / 1000);
    const setupToken = `setup_${randomUUID()}`;
    const tokenHash = setupTokenId(setupToken);
    const expiresAt = nowSeconds + this.setupTokenTtlSeconds;
    const created = await this.db.transaction(async (tx) => {
      const [admin] = await tx
        .select()
        .from(authUsers)
        .where(eq(authUsers.id, actorUserId))
        .limit(1);
      if (admin?.role !== "admin" || admin.status !== "active") {
        throw new Error("An active Admin is required to resend invitations");
      }
      const [current] = await tx
        .select()
        .from(authInvitations)
        .where(eq(authInvitations.id, invitationId))
        .limit(1);
      if (!current) throw new Error("Invitation not found");
      if (!invitationMachine.can(current.state, "resend")) {
        throw new Error("Terminal invitations cannot be resent");
      }
      const [user] = await tx
        .select()
        .from(authUsers)
        .where(eq(authUsers.id, current.userId))
        .limit(1);
      if (user?.status !== "invited") {
        throw new Error("Invitation user is unavailable");
      }
      const [claim] = await tx
        .select()
        .from(authIdentities)
        .where(
          and(
            eq(authIdentities.id, current.deliveryClaimId),
            isNull(authIdentities.revokedAt),
          ),
        )
        .limit(1);
      if (!claim?.deliverySubject) {
        throw new Error("Invitation delivery identity is unavailable");
      }

      await issueUserSetupToken(
        tx,
        {
          tokenHash,
          targetUserId: user.id,
          deliveryClaimId: claim.id,
          expiresAt,
        },
        nowSeconds,
      );
      const { resend } = invitationMachine.steps;
      const [invitation] = await tx
        .update(authInvitations)
        .set({
          currentSetupTokenHash: tokenHash,
          state: resend.to,
          failureCode: null,
          sentAt: null,
          expiredAt: null,
          updatedAt: now,
        })
        .where(
          and(
            eq(authInvitations.id, invitationId),
            inArray(authInvitations.state, resend.from),
          ),
        )
        .returning();
      if (!invitation) throw new Error("Invitation not found");
      // An open attempt was for the link this one replaces.
      const { end } = deliveryAttemptMachine.steps;
      await tx
        .update(authInvitationDeliveryAttempts)
        .set({
          state: end.to,
          completedAt: now,
          failureCode: "delivery_replaced",
        })
        .where(
          and(
            eq(authInvitationDeliveryAttempts.invitationId, invitationId),
            inArray(authInvitationDeliveryAttempts.state, end.from),
          ),
        );
      const attempt = {
        id: createPrefixedId("ida"),
        invitationId,
        setupTokenHash: tokenHash,
        providerId:
          delivery.deliveryMode === "manual"
            ? MANUAL_DELIVERY_PROVIDER_ID
            : claim.type,
        providerDeliveryId: null,
        state: "queued" as const,
        failureCode: null,
        queuedAt: now,
        startedAt: null,
        completedAt: null,
      } satisfies typeof authInvitationDeliveryAttempts.$inferInsert;
      await tx.insert(authInvitationDeliveryAttempts).values(attempt);
      const [peer] = await tx
        .select()
        .from(personExternalPeers)
        .where(eq(personExternalPeers.personId, user.personId))
        .limit(1);
      return {
        invitation,
        user,
        ...(peer ? { peer } : {}),
        attempt,
        recipient: claim.deliverySubject,
        setupToken,
        expiresAt,
        deliveryMode: delivery.deliveryMode,
      } satisfies CreatedInvitation;
    });

    await this.audit.append({
      actorUserId,
      action: "auth.invitation.resent",
      targetType: "invitation",
      targetId: invitationId,
    });
    const invitation =
      created.deliveryMode === "manual"
        ? created.invitation
        : await this.delivery.deliver(created);
    return {
      invitation,
      user: created.user,
      ...(created.peer ? { peer: created.peer } : {}),
      registration: {
        setupUrl: invitationSetupUrl(this.issuer, setupToken),
        expiresAt,
        deliveryAttemptId: created.attempt.id,
      },
    };
  }

  confirmManualDelivery(
    invitationId: string,
    deliveryAttemptId: string,
    actorUserId: string,
  ): Promise<AuthInvitation> {
    const key = `${invitationId}:${deliveryAttemptId}:${actorUserId}`;
    return this.manualConfirmations.run(key, () =>
      this.confirmManualDeliveryInternal(
        invitationId,
        deliveryAttemptId,
        actorUserId,
      ),
    );
  }

  private async confirmManualDeliveryInternal(
    invitationId: string,
    deliveryAttemptId: string,
    actorUserId: string,
  ): Promise<AuthInvitation> {
    const now = Date.now();
    const nowSeconds = Math.floor(now / 1000);
    const confirmation = await this.db.transaction(async (tx) => {
      const [admin] = await tx
        .select()
        .from(authUsers)
        .where(eq(authUsers.id, actorUserId))
        .limit(1);
      if (admin?.role !== "admin" || admin.status !== "active") {
        throw new Error(
          "An active Admin is required to confirm invitation delivery",
        );
      }
      const [invitation] = await tx
        .select()
        .from(authInvitations)
        .where(eq(authInvitations.id, invitationId))
        .limit(1);
      if (!invitation) throw new Error("Invitation not found");
      const [attempt] = await tx
        .select()
        .from(authInvitationDeliveryAttempts)
        .where(eq(authInvitationDeliveryAttempts.id, deliveryAttemptId))
        .limit(1);
      if (!attempt) {
        throw new Error("Manual delivery attempt is unavailable");
      }
      if (
        attempt.invitationId !== invitation.id ||
        attempt.providerId !== MANUAL_DELIVERY_PROVIDER_ID
      ) {
        throw new Error("Manual delivery attempt is unavailable");
      }
      if (attempt.setupTokenHash !== invitation.currentSetupTokenHash) {
        throw new Error("Manual delivery attempt is no longer current");
      }
      if (attempt.state === "sent" && invitation.state === "sent") {
        return { invitation, confirmedNow: false };
      }
      const confirmAttempt = deliveryAttemptMachine.steps.confirm;
      const confirmInvitation = invitationMachine.steps.confirm;
      if (
        !deliveryAttemptMachine.can(attempt.state, "confirm") ||
        !invitationMachine.can(invitation.state, "confirm")
      ) {
        throw new Error("Manual delivery attempt cannot be confirmed");
      }
      const [token] = await tx
        .select({ tokenHash: setupTokens.tokenHash })
        .from(setupTokens)
        .where(
          and(
            eq(setupTokens.tokenHash, attempt.setupTokenHash),
            isActiveSetupToken(nowSeconds),
          ),
        )
        .limit(1);
      if (!token) {
        throw new Error("Invitation setup link is unavailable");
      }
      const [claim] = await tx
        .select()
        .from(authIdentities)
        .where(
          and(
            eq(authIdentities.id, invitation.deliveryClaimId),
            isNull(authIdentities.revokedAt),
          ),
        )
        .limit(1);
      if (!claim?.deliverySubject) {
        throw new Error("Invitation delivery identity is unavailable");
      }
      const [completedAttempt] = await tx
        .update(authInvitationDeliveryAttempts)
        .set({
          state: confirmAttempt.to,
          completedAt: now,
          failureCode: null,
          providerDeliveryId: null,
        })
        .where(
          and(
            eq(authInvitationDeliveryAttempts.id, attempt.id),
            inArray(authInvitationDeliveryAttempts.state, confirmAttempt.from),
          ),
        )
        .returning();
      if (!completedAttempt) {
        throw new Error("Manual delivery attempt cannot be confirmed");
      }
      const [sentInvitation] = await tx
        .update(authInvitations)
        .set({
          state: confirmInvitation.to,
          sentAt: now,
          updatedAt: now,
          failureCode: null,
        })
        .where(
          and(
            eq(authInvitations.id, invitation.id),
            inArray(authInvitations.state, confirmInvitation.from),
            eq(authInvitations.currentSetupTokenHash, attempt.setupTokenHash),
          ),
        )
        .returning();
      if (!sentInvitation) {
        throw new Error("Manual delivery attempt cannot be confirmed");
      }
      await tx.insert(setupTokenDeliveries).values({
        tokenHash: attempt.setupTokenHash,
        recipientHash: setupDeliveryRecipientHash(
          claim.deliverySubject,
          claim.type,
        ),
        deliveredAt: nowSeconds,
        deliveryId: null,
      });
      return { invitation: sentInvitation, confirmedNow: true };
    });

    if (confirmation.confirmedNow) {
      await this.audit.append({
        actorUserId,
        action: "auth.invitation.manual_delivery_confirmed",
        targetType: "invitation",
        targetId: invitationId,
        metadata: { deliveryAttemptId },
      });
    }
    return confirmation.invitation;
  }

  recoverInterruptedDeliveries(now: number = Date.now()): Promise<number> {
    return this.recovery.run(() =>
      this.recoverInterruptedDeliveriesInternal(now),
    );
  }

  private async recoverInterruptedDeliveriesInternal(
    now: number,
  ): Promise<number> {
    const staleBefore = staleDeliveryCutoff(now, this.deliveryRecoveryStaleMs);
    const candidates = await selectInterruptedDeliveries(this.db, staleBefore);

    let recoveredCount = 0;
    for (const candidate of candidates) {
      if (!(await this.channels.available(candidate.providerId))) continue;
      const recovered = await this.delivery.recoverInterruptedDelivery(
        candidate,
        staleBefore,
        now,
      );
      if (!recovered) continue;
      recoveredCount += 1;
      await this.audit.append({
        action: "auth.invitation.delivery_recovered",
        targetType: "invitation",
        targetId: recovered.invitation.id,
        metadata: { deliveryType: recovered.attempt.providerId },
      });
      await this.delivery.deliver(recovered);
    }
    return recoveredCount;
  }

  async cancel(
    invitationId: string,
    actorUserId: string,
  ): Promise<AuthInvitation> {
    const now = Date.now();
    const nowSeconds = Math.floor(now / 1000);
    const cancelled = await this.db.transaction(async (tx) => {
      const [admin] = await tx
        .select()
        .from(authUsers)
        .where(eq(authUsers.id, actorUserId))
        .limit(1);
      if (admin?.role !== "admin" || admin.status !== "active") {
        throw new Error("An active Admin is required to cancel invitations");
      }
      const [invitation] = await tx
        .select()
        .from(authInvitations)
        .where(eq(authInvitations.id, invitationId))
        .limit(1);
      if (!invitation) throw new Error("Invitation not found");
      if (invitation.state === "cancelled") return invitation;
      if (!invitationMachine.can(invitation.state, "cancel")) {
        throw new Error("Claimed invitations cannot be cancelled");
      }

      await consumeSetupTokens(
        tx,
        eq(setupTokens.targetUserId, invitation.userId),
        nowSeconds,
      );
      // Someone who came in through another setup link stays in.
      const { withdraw } = userStatusMachine.steps;
      await tx
        .update(authUsers)
        .set({ status: withdraw.to, updatedAt: now })
        .where(
          and(
            eq(authUsers.id, invitation.userId),
            inArray(authUsers.status, withdraw.from),
          ),
        );
      const { cancel } = invitationMachine.steps;
      const [updated] = await tx
        .update(authInvitations)
        .set({
          state: cancel.to,
          cancelledAt: now,
          updatedAt: now,
          failureCode: null,
        })
        .where(
          and(
            eq(authInvitations.id, invitationId),
            inArray(authInvitations.state, cancel.from),
          ),
        )
        .returning();
      if (!updated) throw new Error("Invitation not found");
      return updated;
    });
    await this.audit.append({
      actorUserId,
      action: "auth.invitation.cancelled",
      targetType: "invitation",
      targetId: invitationId,
    });
    return cancelled;
  }

  /** Reconciles expired invitations first, so the list never shows a dead link as pending. */
  async list(): Promise<AuthInvitation[]> {
    await this.reconcileExpired();
    return listInvitations(this.db);
  }

  /**
   * As {@link list}, with the expiry of each invitation's current setup link
   * and the delivery by hand it still waits to have confirmed.
   */
  async listWithSetupLinks(): Promise<{
    invitations: AuthInvitation[];
    expirations: Map<string, number>;
    manualDeliveries: Map<string, string>;
  }> {
    await this.reconcileExpired();
    const [listed, manualDeliveries] = await Promise.all([
      listInvitationsWithSetupExpirations(this.db),
      listUnconfirmedManualDeliveries(this.db),
    ]);
    return { ...listed, manualDeliveries };
  }

  listDeliveryAttempts(
    invitationId: string,
  ): Promise<AuthInvitationDeliveryAttempt[]> {
    return listDeliveryAttempts(this.db, invitationId);
  }

  private async reconcileExpired(): Promise<void> {
    const now = Date.now();
    const nowSeconds = Math.floor(now / 1000);
    const { expire } = invitationMachine.steps;
    const candidates = await this.db
      .select({
        invitationId: authInvitations.id,
        tokenHash: setupTokens.tokenHash,
      })
      .from(authInvitations)
      .innerJoin(
        setupTokens,
        eq(setupTokens.tokenHash, authInvitations.currentSetupTokenHash),
      )
      .where(
        and(
          inArray(authInvitations.state, expire.from),
          lte(setupTokens.expiresAt, nowSeconds),
        ),
      );
    for (const item of candidates) {
      const expired = await this.db.transaction(async (tx) => {
        // Still the link that ran out: a resend since then gave it another,
        // and a cancel ended it.
        const [updated] = await tx
          .update(authInvitations)
          .set({
            state: expire.to,
            expiredAt: now,
            updatedAt: now,
            failureCode: null,
          })
          .where(
            and(
              eq(authInvitations.id, item.invitationId),
              eq(authInvitations.currentSetupTokenHash, item.tokenHash),
              inArray(authInvitations.state, expire.from),
            ),
          )
          .returning({ id: authInvitations.id });
        if (!updated) return false;
        await consumeSetupTokens(
          tx,
          eq(setupTokens.tokenHash, item.tokenHash),
          nowSeconds,
        );
        return true;
      });
      if (!expired) continue;
      await this.audit.append({
        action: "auth.invitation.expired",
        targetType: "invitation",
        targetId: item.invitationId,
      });
    }
  }

  private async createOrReplay(
    input: CreateInvitationInput,
    keyHash: string,
  ): Promise<CreateInvitationResult> {
    const existing = await findByIdempotencyKey(this.db, keyHash);
    if (existing) return existing;
    const deliveryMode = input.delivery.mode ?? "automatic";
    await this.channels.ensureModeAvailable(input.delivery.type, deliveryMode);
    this.channels.validateSubject(input.delivery.type, input.delivery.subject);

    let created: CreatedInvitation;
    try {
      created = await createDurableInvitation(
        this.db,
        this.setupTokenTtlSeconds,
        input,
        keyHash,
      );
    } catch (error) {
      const replay = await findByIdempotencyKey(this.db, keyHash);
      if (replay) return replay;
      throw error;
    }

    await this.audit.append({
      actorUserId: input.actorUserId,
      action: "auth.invitation.created",
      targetType: "invitation",
      targetId: created.invitation.id,
      metadata: {
        userId: created.user.id,
        role: created.user.role,
        deliveryType: input.delivery.type,
      },
    });
    if (created.peer) {
      await this.audit.append({
        actorUserId: input.actorUserId,
        action: "auth.external_peer.invited",
        targetType: "external_peer",
        targetId: created.peer.peerId,
        metadata: {
          personId: created.user.personId,
          userId: created.user.id,
          role: created.user.role,
        },
      });
    }
    const invitation =
      created.deliveryMode === "manual"
        ? created.invitation
        : await this.delivery.deliver(created);
    return {
      invitation,
      user: created.user,
      ...(created.peer ? { peer: created.peer } : {}),
      registration: {
        setupUrl: invitationSetupUrl(this.issuer, created.setupToken),
        expiresAt: created.expiresAt,
        deliveryAttemptId: created.attempt.id,
      },
    };
  }

  private async getInvitationDelivery(invitationId: string): Promise<{
    channelType: string;
    deliveryMode: "automatic" | "manual";
  }> {
    const [delivery] = await this.db
      .select({
        type: authIdentities.type,
        providerId: authInvitationDeliveryAttempts.providerId,
      })
      .from(authInvitations)
      .innerJoin(
        authIdentities,
        eq(authIdentities.id, authInvitations.deliveryClaimId),
      )
      .innerJoin(
        authInvitationDeliveryAttempts,
        and(
          eq(authInvitationDeliveryAttempts.invitationId, authInvitations.id),
          eq(
            authInvitationDeliveryAttempts.setupTokenHash,
            authInvitations.currentSetupTokenHash,
          ),
        ),
      )
      .where(eq(authInvitations.id, invitationId))
      .limit(1);
    if (!delivery) throw new Error("Invitation not found");
    return {
      channelType: delivery.type,
      deliveryMode:
        delivery.providerId === MANUAL_DELIVERY_PROVIDER_ID
          ? "manual"
          : "automatic",
    };
  }
}

function invitationSetupUrl(issuer: string, setupToken: string): string {
  return absoluteUrl(issuer, `/setup?token=${encodeURIComponent(setupToken)}`);
}
