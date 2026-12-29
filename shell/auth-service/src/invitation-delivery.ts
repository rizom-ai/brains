import { randomUUID } from "node:crypto";
import { createPrefixedId } from "@brains/utils/id";
import { and, eq, inArray, isNull } from "drizzle-orm";
import type { AuthAuditStore } from "./audit-store";
import {
  authInvitationDeliveryAttempts,
  authInvitations,
  type AuthInvitation,
} from "./invitation-schema";
import type { InvitationChannels } from "./invitation-channels";
import type { OnboardingDetails } from "./onboarding-emails";
import type {
  CreatedInvitation,
  CreateInvitationInput,
} from "./invitation-store";
import {
  isInterruptedDelivery,
  type InterruptedDeliveryCandidate,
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

/** The brain's name plus its onboarding details, read when an invitation is sent. */
export type OnboardingContext = OnboardingDetails & {
  brainName?: string | undefined;
};

export interface InvitationDeliveryOptions {
  db: AuthRuntimeDB;
  issuer: string;
  setupTokenTtlSeconds: number;
  audit: AuthAuditStore;
  channels: InvitationChannels;
  getOnboardingContext: (() => Promise<OnboardingContext>) | undefined;
}

/**
 * Sends an invitation's current attempt through its channel and records the
 * outcome, and claims an interrupted attempt for a fresh one.
 */
export class InvitationDelivery {
  private readonly db: AuthRuntimeDB;
  private readonly issuer: string;
  private readonly setupTokenTtlSeconds: number;
  private readonly audit: AuthAuditStore;
  private readonly channels: InvitationChannels;
  private readonly getOnboardingContext:
    (() => Promise<OnboardingContext>) | undefined;

  constructor(options: InvitationDeliveryOptions) {
    this.db = options.db;
    this.issuer = options.issuer;
    this.setupTokenTtlSeconds = options.setupTokenTtlSeconds;
    this.audit = options.audit;
    this.channels = options.channels;
    this.getOnboardingContext = options.getOnboardingContext;
  }

  async recoverInterruptedDelivery(
    candidate: InterruptedDeliveryCandidate,
    staleBefore: number,
    now: number,
  ): Promise<CreatedInvitation | undefined> {
    const setupToken = `setup_${randomUUID()}`;
    const tokenHash = setupTokenId(setupToken);
    const nowSeconds = Math.floor(now / 1000);
    const expiresAt = nowSeconds + this.setupTokenTtlSeconds;

    return this.db.transaction(async (tx) => {
      const [attempt] = await tx
        .select()
        .from(authInvitationDeliveryAttempts)
        .where(eq(authInvitationDeliveryAttempts.id, candidate.attemptId))
        .limit(1);
      // Re-asked inside the transaction: a candidate can progress between
      // being selected and being claimed here.
      if (!attempt || !isInterruptedDelivery(attempt, staleBefore)) {
        return undefined;
      }
      const [invitation] = await tx
        .select()
        .from(authInvitations)
        .where(eq(authInvitations.id, candidate.invitationId))
        .limit(1);
      if (
        !invitation ||
        (invitation.state !== "pending" && invitation.state !== "sending") ||
        invitation.currentSetupTokenHash !== attempt.setupTokenHash
      ) {
        return undefined;
      }
      const [user] = await tx
        .select()
        .from(authUsers)
        .where(eq(authUsers.id, invitation.userId))
        .limit(1);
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
      if (
        user?.status !== "invited" ||
        !claim?.deliverySubject ||
        claim.type !== attempt.providerId
      ) {
        return undefined;
      }

      const [interruptedAttempt] = await tx
        .update(authInvitationDeliveryAttempts)
        .set({
          state: "failed",
          completedAt: now,
          failureCode: "delivery_interrupted",
        })
        .where(
          and(
            eq(authInvitationDeliveryAttempts.id, attempt.id),
            inArray(authInvitationDeliveryAttempts.state, [
              "queued",
              "sending",
            ]),
          ),
        )
        .returning();
      if (!interruptedAttempt) return undefined;

      await tx
        .update(setupTokens)
        .set({ consumedAt: nowSeconds })
        .where(
          and(
            eq(setupTokens.targetUserId, user.id),
            isNull(setupTokens.consumedAt),
          ),
        );
      await tx.insert(setupTokens).values({
        tokenHash,
        purpose: "passkey_setup",
        targetUserId: user.id,
        deliveryClaimId: claim.id,
        expiresAt,
        consumedAt: null,
        deliveryKeyHash: null,
        createdAt: nowSeconds,
      });
      const [recoveredInvitation] = await tx
        .update(authInvitations)
        .set({
          currentSetupTokenHash: tokenHash,
          state: "pending",
          failureCode: null,
          sentAt: null,
          expiredAt: null,
          updatedAt: now,
        })
        .where(eq(authInvitations.id, invitation.id))
        .returning();
      if (!recoveredInvitation) return undefined;
      const recoveryAttempt = {
        id: createPrefixedId("ida"),
        invitationId: invitation.id,
        setupTokenHash: tokenHash,
        providerId: attempt.providerId,
        providerDeliveryId: null,
        state: "queued" as const,
        failureCode: null,
        queuedAt: now,
        startedAt: null,
        completedAt: null,
      } satisfies typeof authInvitationDeliveryAttempts.$inferInsert;
      await tx.insert(authInvitationDeliveryAttempts).values(recoveryAttempt);
      const [peer] = await tx
        .select()
        .from(personExternalPeers)
        .where(eq(personExternalPeers.personId, user.personId))
        .limit(1);

      return {
        invitation: recoveredInvitation,
        user,
        ...(peer ? { peer } : {}),
        attempt: recoveryAttempt,
        recipient: claim.deliverySubject,
        setupToken,
        expiresAt,
        deliveryMode: "automatic",
      };
    });
  }

  /**
   * Who and what the invitation names, read at send time so a resend or a
   * recovered delivery says the same as the first one.
   */
  private async invitationNames(created: CreatedInvitation): Promise<{
    brainName: string;
    role: CreateInvitationInput["role"];
    inviterName?: string;
    purpose?: OnboardingDetails["purpose"];
    links?: OnboardingDetails["links"];
  }> {
    const role = created.user.role;
    const onboarding = await this.getOnboardingContext?.();
    const brainName = onboarding?.brainName ?? new URL(this.issuer).hostname;
    const inviterId = created.invitation.createdByUserId;
    const [inviter] = inviterId
      ? await this.db
          .select({ displayName: authUsers.displayName })
          .from(authUsers)
          .where(eq(authUsers.id, inviterId))
          .limit(1)
      : [];
    return {
      brainName,
      role,
      ...(inviter ? { inviterName: inviter.displayName } : {}),
      ...(onboarding?.purpose ? { purpose: onboarding.purpose } : {}),
      ...(onboarding?.links ? { links: onboarding.links } : {}),
    };
  }

  async deliver(created: CreatedInvitation): Promise<AuthInvitation> {
    const startedAt = Date.now();
    const started = await this.db.transaction(async (tx) => {
      const [startedAttempt] = await tx
        .update(authInvitationDeliveryAttempts)
        .set({ state: "sending", startedAt, failureCode: null })
        .where(
          and(
            eq(authInvitationDeliveryAttempts.id, created.attempt.id),
            eq(authInvitationDeliveryAttempts.state, "queued"),
          ),
        )
        .returning();
      if (!startedAttempt) return false;

      const [sendingInvitation] = await tx
        .update(authInvitations)
        .set({ state: "sending", updatedAt: startedAt, failureCode: null })
        .where(
          and(
            eq(authInvitations.id, created.invitation.id),
            eq(
              authInvitations.currentSetupTokenHash,
              created.attempt.setupTokenHash,
            ),
            eq(authInvitations.state, "pending"),
          ),
        )
        .returning();
      if (sendingInvitation) return true;

      await tx
        .update(authInvitationDeliveryAttempts)
        .set({
          state: "failed",
          completedAt: startedAt,
          failureCode: "invitation_unavailable",
        })
        .where(eq(authInvitationDeliveryAttempts.id, created.attempt.id));
      return false;
    });
    if (!started) return this.requireInvitation(created.invitation.id);

    const result = await this.channels.send({
      providerId: created.attempt.providerId,
      recipient: created.recipient,
      setupToken: created.setupToken,
      expiresAtSeconds: created.expiresAt,
      idempotencyKey: created.attempt.id,
      ...(await this.invitationNames(created)),
    });
    const completedAt = Date.now();

    if (result.status === "sent") {
      const completion = await this.db.transaction(async (tx) => {
        const [completedAttempt] = await tx
          .update(authInvitationDeliveryAttempts)
          .set({
            state: "sent",
            completedAt,
            providerDeliveryId: result.providerDeliveryId ?? null,
            failureCode: null,
          })
          .where(
            and(
              eq(authInvitationDeliveryAttempts.id, created.attempt.id),
              eq(authInvitationDeliveryAttempts.state, "sending"),
            ),
          )
          .returning();
        if (!completedAttempt) {
          return { attemptCompleted: false, invitationUpdated: false };
        }

        const [sentInvitation] = await tx
          .update(authInvitations)
          .set({
            state: "sent",
            sentAt: completedAt,
            updatedAt: completedAt,
            failureCode: null,
          })
          .where(
            and(
              eq(authInvitations.id, created.invitation.id),
              eq(
                authInvitations.currentSetupTokenHash,
                created.attempt.setupTokenHash,
              ),
              eq(authInvitations.state, "sending"),
            ),
          )
          .returning();
        if (sentInvitation) {
          await tx.insert(setupTokenDeliveries).values({
            tokenHash: created.attempt.setupTokenHash,
            recipientHash: setupDeliveryRecipientHash(
              created.recipient,
              created.attempt.providerId,
            ),
            deliveredAt: Math.floor(completedAt / 1000),
            deliveryId: result.providerDeliveryId ?? null,
          });
        }
        return {
          attemptCompleted: true,
          invitationUpdated: Boolean(sentInvitation),
        };
      });
      await this.audit.append({
        action: completion.invitationUpdated
          ? "auth.invitation.sent"
          : completion.attemptCompleted
            ? "auth.invitation.delivery_completed_after_terminal"
            : "auth.invitation.delivery_result_ignored",
        targetType: "invitation",
        targetId: created.invitation.id,
        metadata: { deliveryType: created.attempt.providerId },
      });
    } else {
      const failureCode = result.failureCode;
      const completion = await this.db.transaction(async (tx) => {
        const [failedAttempt] = await tx
          .update(authInvitationDeliveryAttempts)
          .set({ state: "failed", completedAt, failureCode })
          .where(
            and(
              eq(authInvitationDeliveryAttempts.id, created.attempt.id),
              eq(authInvitationDeliveryAttempts.state, "sending"),
            ),
          )
          .returning();
        if (!failedAttempt) return false;

        await tx
          .update(authInvitations)
          .set({ state: "failed", updatedAt: completedAt, failureCode })
          .where(
            and(
              eq(authInvitations.id, created.invitation.id),
              eq(
                authInvitations.currentSetupTokenHash,
                created.attempt.setupTokenHash,
              ),
              eq(authInvitations.state, "sending"),
            ),
          );
        return true;
      });
      await this.audit.append({
        action: completion
          ? "auth.invitation.delivery_failed"
          : "auth.invitation.delivery_result_ignored",
        targetType: "invitation",
        targetId: created.invitation.id,
        metadata: { deliveryType: created.attempt.providerId, failureCode },
      });
    }

    return this.requireInvitation(created.invitation.id);
  }

  private async requireInvitation(
    invitationId: string,
  ): Promise<AuthInvitation> {
    const [invitation] = await this.db
      .select()
      .from(authInvitations)
      .where(eq(authInvitations.id, invitationId))
      .limit(1);
    if (!invitation) throw new Error("Invitation is unavailable");
    return invitation;
  }
}
