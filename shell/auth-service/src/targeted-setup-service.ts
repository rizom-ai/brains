import type { AttachAuthIdentityInput } from "@brains/contracts";
import { createPrefixedId } from "@brains/utils/id";
import { and, eq, inArray, isNull } from "drizzle-orm";
import {
  verifiedEvidence,
  type AuthIdentityRecord,
  type AuthIdentityStore,
} from "./identity-store";
import { registerPasskeyIn, type AddPasskeyInput } from "./credential-store";
import { invitationMachine } from "./invitation-machine";
import { authInvitations } from "./invitation-schema";
import type { AuthRuntimeDB } from "./runtime-db";
import { requireAuthUser } from "./user-store";
import { userStatusMachine } from "./user-status-machine";
import {
  authIdentities,
  authIdentityEvidence,
  authUsers,
  setupTokenDeliveries,
  setupTokens,
  type AuthIdentity,
  type AuthUser,
} from "./runtime-schema";
import { setupDeliveryRecipientHash } from "./setup-state-store";
import {
  consumeSetupTokens,
  isActiveSetupToken,
  PASSKEY_SETUP_PURPOSE,
} from "./setup-token";

export interface CompleteTargetedSetupInput {
  userId: string;
  setupTokenId: string;
}

export type SetupIdentity = Omit<AttachAuthIdentityInput, "userId">;

/**
 * The way to sign in that comes with the setup, and only with it: when the
 * setup cannot be completed, none of it is stored.
 */
export type SetupSignIn =
  { identity: SetupIdentity } | { passkey: AddPasskeyInput };

export interface CompletedTargetedSetup {
  user: AuthUser;
  boundIdentity?: AuthIdentityRecord;
}

export class TargetedSetupService {
  private readonly db: AuthRuntimeDB;
  private readonly identityStore: AuthIdentityStore;

  constructor(db: AuthRuntimeDB, identityStore: AuthIdentityStore) {
    this.db = db;
    this.identityStore = identityStore;
  }

  async validate(input: CompleteTargetedSetupInput): Promise<void> {
    await requireTargetedSetupContext(this.db, this.identityStore, input);
  }

  async complete(
    input: CompleteTargetedSetupInput,
    signsInWith?: SetupSignIn,
  ): Promise<CompletedTargetedSetup> {
    const nowSeconds = Math.floor(Date.now() / 1000);
    const now = Date.now();
    const boundIdentityId = await this.db.transaction(async (tx) => {
      const context = await requireTargetedSetupContext(
        tx,
        this.identityStore,
        input,
      );
      const claim = context.deliveryClaim;

      if (claim) {
        const [existingEvidence] = await tx
          .select({ id: authIdentityEvidence.id })
          .from(authIdentityEvidence)
          .where(
            and(eq(authIdentityEvidence.claimId, claim.id), verifiedEvidence()),
          )
          .limit(1);
        if (!existingEvidence) {
          await tx.insert(authIdentityEvidence).values({
            id: createPrefixedId("aev"),
            claimId: claim.id,
            sourceKind: "provider",
            sourceId: null,
            assurance: "verified",
            verifiedAt: now,
            createdAt: now,
          });
        }
      }

      if (signsInWith && "identity" in signsInWith) {
        await this.identityStore.attachIdentityIn(tx, {
          ...signsInWith.identity,
          userId: context.user.id,
        });
      } else if (signsInWith) {
        if (signsInWith.passkey.userId !== context.user.id) {
          throw new Error("The passkey belongs to another person");
        }
        await registerPasskeyIn(tx, this.identityStore, signsInWith.passkey);
      }

      const { accept } = userStatusMachine.steps;
      await tx
        .update(authUsers)
        .set({ status: accept.to, updatedAt: now })
        .where(
          and(
            eq(authUsers.id, context.user.id),
            inArray(authUsers.status, accept.from),
          ),
        );
      const consumed = await consumeSetupTokens(
        tx,
        eq(setupTokens.tokenHash, input.setupTokenId),
        nowSeconds,
      );
      if (consumed.length !== 1) {
        throw new Error("Invalid or consumed setup token");
      }
      const { claim: claimStep } = invitationMachine.steps;
      await tx
        .update(authInvitations)
        .set({ state: claimStep.to, claimedAt: now, updatedAt: now })
        .where(
          and(
            eq(authInvitations.currentSetupTokenHash, input.setupTokenId),
            inArray(authInvitations.state, claimStep.from),
          ),
        );
      return claim?.id;
    });

    return {
      user: await requireAuthUser(this.db, input.userId),
      ...(boundIdentityId
        ? {
            boundIdentity:
              await this.identityStore.getIdentity(boundIdentityId),
          }
        : {}),
    };
  }
}

/** Why a targeted setup link cannot register a passkey. */
export type TargetedSetupFailure =
  | "token-invalid"
  | "user-unavailable"
  | "delivery-identity-unavailable"
  | "delivery-unconfirmed";

/** A targeted setup link that cannot register a passkey, and why. */
export class TargetedSetupError extends Error {
  readonly reason: TargetedSetupFailure;

  constructor(reason: TargetedSetupFailure, message: string) {
    super(message);
    this.name = "TargetedSetupError";
    this.reason = reason;
  }
}

async function requireTargetedSetupContext(
  db: Pick<AuthRuntimeDB, "select">,
  identities: AuthIdentityStore,
  input: CompleteTargetedSetupInput,
): Promise<{ user: AuthUser; deliveryClaim?: AuthIdentity }> {
  const nowSeconds = Math.floor(Date.now() / 1000);
  const [setup] = await db
    .select()
    .from(setupTokens)
    .where(
      and(
        eq(setupTokens.tokenHash, input.setupTokenId),
        eq(setupTokens.purpose, PASSKEY_SETUP_PURPOSE),
        eq(setupTokens.targetUserId, input.userId),
        isActiveSetupToken(nowSeconds),
      ),
    )
    .limit(1);
  if (!setup) {
    throw new TargetedSetupError(
      "token-invalid",
      "Invalid or consumed setup token",
    );
  }

  const [user] = await db
    .select()
    .from(authUsers)
    .where(eq(authUsers.id, input.userId))
    .limit(1);
  if (!user || user.status === "suspended") {
    throw new TargetedSetupError(
      "user-unavailable",
      "Passkey registration user is unavailable",
    );
  }
  if (!setup.deliveryClaimId) return { user };

  const [claim] = await db
    .select()
    .from(authIdentities)
    .where(
      and(
        eq(authIdentities.id, setup.deliveryClaimId),
        isNull(authIdentities.revokedAt),
      ),
    )
    .limit(1);
  if (!claim)
    throw new TargetedSetupError(
      "delivery-identity-unavailable",
      "Setup delivery identity is unavailable",
    );
  if (claim.personId !== user.personId) {
    throw new TargetedSetupError(
      "delivery-identity-unavailable",
      "Setup delivery identity does not belong to target user",
    );
  }
  if (!identities.isDeliveryClaim(claim)) {
    throw new TargetedSetupError(
      "delivery-identity-unavailable",
      "Setup delivery identity is unavailable",
    );
  }

  // Standalone Admin setup links record a handoff, not a delivery attempt.
  // Do not extend that authority beyond email and Discord: other channels
  // require the exact invitation accepted by a provider or confirmed by hand.
  const [delivery] = await db
    .select({ invitationId: authInvitations.id })
    .from(setupTokenDeliveries)
    .leftJoin(
      authInvitations,
      and(
        eq(
          authInvitations.currentSetupTokenHash,
          setupTokenDeliveries.tokenHash,
        ),
        eq(authInvitations.userId, user.id),
        eq(authInvitations.deliveryClaimId, claim.id),
        eq(authInvitations.state, "sent"),
      ),
    )
    .where(
      and(
        eq(setupTokenDeliveries.tokenHash, input.setupTokenId),
        eq(
          setupTokenDeliveries.recipientHash,
          setupDeliveryRecipientHash(claim.deliverySubject, claim.type),
        ),
      ),
    )
    .limit(1);
  if (
    !delivery ||
    (!delivery.invitationId &&
      claim.type !== "email" &&
      claim.type !== "discord")
  ) {
    throw new TargetedSetupError(
      "delivery-unconfirmed",
      "Setup delivery was not confirmed",
    );
  }
  return { user, deliveryClaim: claim };
}

const TARGETED_SETUP_FAILURE_DESCRIPTIONS = {
  "token-invalid": "Invalid setup token",
  "user-unavailable": "Passkey registration user is unavailable",
  "delivery-identity-unavailable":
    "This setup link's delivery address is no longer valid; ask an admin for a new link",
  "delivery-unconfirmed":
    "This setup link has not been confirmed as delivered; ask an admin to confirm it",
} as const;

/** What a person holding a targeted setup link is told when it is refused. */
export function targetedSetupFailureDescription(error: unknown): string {
  return error instanceof TargetedSetupError
    ? TARGETED_SETUP_FAILURE_DESCRIPTIONS[error.reason]
    : TARGETED_SETUP_FAILURE_DESCRIPTIONS["user-unavailable"];
}
