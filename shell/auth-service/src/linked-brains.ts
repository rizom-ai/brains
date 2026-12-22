import { SdkError } from "@brains/contracts";
import { createPrefixedId } from "@brains/utils/id";
import {
  and,
  eq,
  exists,
  inArray,
  isNull,
  ne,
  or,
  type SQL,
} from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import type { AppPasswordPersistence } from "./app-password-store";
import type { AuthorizationCodePersistence } from "./auth-code-store";
import {
  hashIdentityKey,
  normalizeIdentityKey,
  verifiedEvidence,
} from "./identity-store";
import type { RefreshTokenPersistence } from "./refresh-token-store";
import type { AuthRuntimeDB } from "./runtime-db";
import {
  authIdentities,
  authIdentityEvidence,
  authUsers,
  passkeyCredentials,
  type AuthIdentity,
} from "./runtime-schema";
import type { AuthSessionPersistence } from "./session-store";

type AuthTransaction = Parameters<
  Parameters<AuthRuntimeDB["transaction"]>[0]
>[0];

/** What removing a linked brain ended. */
export interface LinkedBrainRemoval {
  sessions: number;
  refreshTokens: number;
  appPasswords: number;
}

export type LinkedMatrixOutcome =
  | { status: "attached"; identityId: string }
  /** The person has it already, however it came to be theirs. */
  | { status: "held" }
  /** Another person here has it. */
  | { status: "taken" }
  /** The brain was removed while its answer was on its way. */
  | { status: "unlinked" };

/** Refuses to take a person's only way in, in words an admin and they can read. */
export function lastWayInError(): SdkError {
  return new SdkError("conflict", {
    publicMessage:
      "This is the only way to sign in to this account. Add a passkey or link another brain first.",
  });
}

/** A claim row that is a linked brain: verified, and not removed. */
function isLinkedBrain(db: AuthRuntimeDB): SQL | undefined {
  return and(
    eq(authIdentities.type, "oauth"),
    isNull(authIdentities.revokedAt),
    exists(
      db
        .select({ id: authIdentityEvidence.id })
        .from(authIdentityEvidence)
        .where(
          and(
            eq(authIdentityEvidence.claimId, authIdentities.id),
            verifiedEvidence(),
          ),
        ),
    ),
  );
}

/** Whether a user signs in through a brain they linked, as a condition. */
export function hasLinkedBrain(
  db: AuthRuntimeDB,
  userId: string,
): SQL | undefined {
  return exists(
    db
      .select({ id: authIdentities.id })
      .from(authIdentities)
      .innerJoin(authUsers, eq(authUsers.personId, authIdentities.personId))
      .where(and(eq(authUsers.id, userId), isLinkedBrain(db))),
  );
}

/** Whether a person's link to one account on a brain stands, as a condition. */
export function isLinkedThrough(
  db: AuthRuntimeDB,
  link: { userId: string; issuer: string; subject: string },
): SQL {
  return exists(
    db
      .select({ id: authIdentities.id })
      .from(authIdentities)
      .innerJoin(authUsers, eq(authUsers.personId, authIdentities.personId))
      .where(
        and(
          eq(
            authIdentities.identityKeyHash,
            hashIdentityKey(normalizeIdentityKey({ ...link, type: "oauth" })),
          ),
          eq(authUsers.id, link.userId),
          isLinkedBrain(db),
        ),
      ),
  );
}

/**
 * Takes away what came with these linked brains: a Matrix account no other
 * evidence names goes with the brain; one the person also linked by hand
 * stays theirs and only loses this source.
 */
export async function detachIdentitiesFromLinks(
  tx: AuthTransaction,
  linkIds: readonly string[],
): Promise<void> {
  if (linkIds.length === 0) return;
  const fromLinks = and(
    eq(authIdentityEvidence.sourceKind, "provider"),
    inArray(authIdentityEvidence.sourceId, [...linkIds]),
  );
  const sourced = await tx
    .select({ claimId: authIdentityEvidence.claimId })
    .from(authIdentityEvidence)
    .where(fromLinks);
  for (const { claimId } of sourced) {
    const evidence = await tx
      .select()
      .from(authIdentityEvidence)
      .where(eq(authIdentityEvidence.claimId, claimId));
    const others = evidence.some(
      (item) =>
        item.sourceKind !== "provider" ||
        item.sourceId === null ||
        !linkIds.includes(item.sourceId),
    );
    if (others) {
      await tx
        .delete(authIdentityEvidence)
        .where(and(eq(authIdentityEvidence.claimId, claimId), fromLinks));
    } else {
      await tx
        .update(authIdentities)
        .set({ revokedAt: Date.now() })
        .where(
          and(eq(authIdentities.id, claimId), isNull(authIdentities.revokedAt)),
        );
    }
  }
}

export interface LinkedBrainsOptions {
  db: AuthRuntimeDB;
  sessions: Pick<AuthSessionPersistence, "revokeSessionsForSubject">;
  refreshTokens: Pick<RefreshTokenPersistence, "revokeTokensForSubject">;
  appPasswords: Pick<AppPasswordPersistence, "revokeAll">;
  authCodes: Pick<AuthorizationCodePersistence, "revokeCodesForSubject">;
}

/**
 * The brains people sign in to this one through: what comes with a link,
 * and everything that ends when it is removed.
 */
export class LinkedBrains {
  private readonly db: AuthRuntimeDB;
  private readonly sessions: LinkedBrainsOptions["sessions"];
  private readonly refreshTokens: LinkedBrainsOptions["refreshTokens"];
  private readonly appPasswords: LinkedBrainsOptions["appPasswords"];
  private readonly authCodes: LinkedBrainsOptions["authCodes"];

  constructor(options: LinkedBrainsOptions) {
    this.db = options.db;
    this.sessions = options.sessions;
    this.refreshTokens = options.refreshTokens;
    this.appPasswords = options.appPasswords;
    this.authCodes = options.authCodes;
  }

  /** Whether anyone here signs in through another brain. */
  async exist(): Promise<boolean> {
    const [row] = await this.db
      .select({ id: authIdentities.id })
      .from(authIdentities)
      .where(isLinkedBrain(this.db))
      .limit(1);
    return Boolean(row);
  }

  /**
   * Removes a person's linked brain with the Matrix account that came with
   * it, and ends their sessions, Claude connections and app passwords, so
   * nothing started through that brain outlives the link. All of it happens in
   * one transaction: when any part fails the link stands, and removing it
   * again ends everything. The one statement that removes the link also
   * checks another way in remains, so two removals at once cannot take both. Answers undefined when the person has
   * no such linked brain.
   */
  async remove(input: {
    userId: string;
    linkId: string;
  }): Promise<LinkedBrainRemoval | undefined> {
    const { userId, linkId } = input;
    const other = alias(authIdentities, "other_linked_brain");
    return this.db.transaction(async (tx) => {
      const [link] = await tx
        .select({ personId: authIdentities.personId })
        .from(authIdentities)
        .innerJoin(authUsers, eq(authUsers.personId, authIdentities.personId))
        .where(
          and(
            eq(authIdentities.id, linkId),
            eq(authUsers.id, userId),
            isLinkedBrain(this.db),
          ),
        )
        .limit(1);
      if (!link) return undefined;
      const revoked = await tx
        .update(authIdentities)
        .set({ revokedAt: Date.now() })
        .where(
          and(
            eq(authIdentities.id, linkId),
            isNull(authIdentities.revokedAt),
            or(
              exists(
                tx
                  .select({ id: passkeyCredentials.id })
                  .from(passkeyCredentials)
                  .where(
                    and(
                      eq(passkeyCredentials.userId, userId),
                      isNull(passkeyCredentials.revokedAt),
                    ),
                  ),
              ),
              exists(
                tx
                  .select({ id: other.id })
                  .from(other)
                  .innerJoin(
                    authIdentityEvidence,
                    eq(authIdentityEvidence.claimId, other.id),
                  )
                  .where(
                    and(
                      eq(other.type, "oauth"),
                      eq(other.personId, link.personId),
                      ne(other.id, linkId),
                      isNull(other.revokedAt),
                      verifiedEvidence(),
                    ),
                  ),
              ),
            ),
          ),
        )
        .returning({ id: authIdentities.id });
      if (revoked.length === 0) throw lastWayInError();
      await detachIdentitiesFromLinks(tx, [linkId]);
      await this.authCodes.revokeCodesForSubject(userId, tx);
      return {
        sessions: await this.sessions.revokeSessionsForSubject(userId, tx),
        refreshTokens: await this.refreshTokens.revokeTokensForSubject(
          userId,
          tx,
        ),
        appPasswords: await this.appPasswords.revokeAll(userId, tx),
      };
    });
  }

  /**
   * Records the Matrix account the linked brain says is the person's, with
   * the link as its source. One they already have keeps the source it has.
   */
  async attachMatrixAccount(input: {
    userId: string;
    issuer: string;
    subject: string;
    matrixUserId: string;
  }): Promise<LinkedMatrixOutcome> {
    const { matrixUserId } = input;
    return this.db.transaction(async (tx) => {
      const [link] = await tx
        .select({ id: authIdentities.id, personId: authIdentities.personId })
        .from(authIdentities)
        .innerJoin(authUsers, eq(authUsers.personId, authIdentities.personId))
        .where(
          and(
            eq(
              authIdentities.identityKeyHash,
              hashIdentityKey(
                normalizeIdentityKey({ ...input, type: "oauth" }),
              ),
            ),
            eq(authUsers.id, input.userId),
            isLinkedBrain(this.db),
          ),
        )
        .limit(1);
      if (!link) return { status: "unlinked" };

      const identityKeyHash = hashIdentityKey(
        normalizeIdentityKey({ type: "matrix", subject: matrixUserId }),
      );
      const [existing] = await tx
        .select()
        .from(authIdentities)
        .where(
          and(
            eq(authIdentities.identityKeyHash, identityKeyHash),
            isNull(authIdentities.revokedAt),
          ),
        )
        .limit(1);
      if (existing && existing.personId !== link.personId) {
        return { status: "taken" };
      }
      if (existing) {
        const [proof] = await tx
          .select({ id: authIdentityEvidence.id })
          .from(authIdentityEvidence)
          .where(
            and(
              eq(authIdentityEvidence.claimId, existing.id),
              verifiedEvidence(),
            ),
          )
          .limit(1);
        if (proof) return { status: "held" };
      }

      const now = Date.now();
      const claim: AuthIdentity = existing ?? {
        id: createPrefixedId("aid"),
        personId: link.personId,
        type: "matrix",
        issuer: null,
        identityKeyHash,
        deliverySubject: matrixUserId,
        label: matrixUserId,
        visibility: "private",
        revokedAt: null,
        createdAt: now,
      };
      if (!existing) await tx.insert(authIdentities).values(claim);
      await tx.insert(authIdentityEvidence).values({
        id: createPrefixedId("aev"),
        claimId: claim.id,
        sourceKind: "provider",
        sourceId: link.id,
        assurance: "verified",
        verifiedAt: now,
        createdAt: now,
      });
      return { status: "attached", identityId: claim.id };
    });
  }
}
