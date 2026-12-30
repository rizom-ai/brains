import type {
  AttachAuthIdentityInput,
  ResolveAuthIdentityInput,
} from "@brains/contracts";
import { sha256Hex } from "@brains/utils/hash";
import { createPrefixedId } from "@brains/utils/id";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import { and, eq, isNotNull, isNull, ne, sql, type SQL } from "drizzle-orm";
import type {
  AuthRuntimeDB,
  AuthRuntimeWriter,
  AuthTransaction,
} from "./runtime-db";
import { allOf, inStates, type StoredStates } from "./stored-state";
import { requireAuthUser } from "./user-store";
import {
  authIdentities,
  authIdentityEvidence,
  authUsers,
  type AuthIdentity,
  type AuthIdentityEvidence,
  type AuthUser,
} from "./runtime-schema";

export type AuthIdentityType = AuthIdentity["type"];
export type AuthIdentitySourceKind = AuthIdentityEvidence["sourceKind"];
export type AuthIdentityVisibility = AuthIdentity["visibility"];

export type IdentityClaimState = "asserted" | "verified" | "revoked";

/**
 * Whether an address or account counts as a person's. Its evidence says
 * whether it is verified; revoking it is for good, and linking the same
 * account again makes another claim.
 */
export const identityClaimMachine: StateMachine<
  IdentityClaimState,
  "verify" | "unlinkSource" | "revoke"
> = defineStateMachine({
  name: "identity claim",
  initial: ["asserted", "verified"],
  states: ["asserted", "verified", "revoked"],
  steps: {
    verify: { from: ["asserted"], to: "verified" },
    /** What verified it is gone, and something else still names it. */
    unlinkSource: { from: ["verified"], to: "asserted" },
    revoke: { from: ["asserted", "verified"], to: "revoked" },
  },
});

export function identityClaimState(claim: {
  revokedAt: number | null;
  verifiedAt: number | null;
}): IdentityClaimState {
  if (claim.revokedAt !== null) return "revoked";
  return claim.verifiedAt === null ? "asserted" : "verified";
}

/** Evidence that verified an identity claim, not one that only asserted it. */
export function verifiedEvidence(): SQL | undefined {
  return and(
    eq(authIdentityEvidence.assurance, "verified"),
    isNotNull(authIdentityEvidence.verifiedAt),
  );
}

/** Whether any evidence verified the claim of the row, as a condition. */
const isVerified = (): SQL =>
  sql`exists (select 1 from ${authIdentityEvidence} where ${and(
    eq(authIdentityEvidence.claimId, authIdentities.id),
    verifiedEvidence(),
  )})`;

const storedClaims: StoredStates<IdentityClaimState> = {
  asserted: () =>
    allOf(isNull(authIdentities.revokedAt), sql`not ${isVerified()}`),
  verified: () => allOf(isNull(authIdentities.revokedAt), isVerified()),
  revoked: () => isNotNull(authIdentities.revokedAt),
};

/** Revokes the claims that match, and names those it revoked. */
export function revokeIdentityClaims(
  writer: AuthRuntimeWriter,
  which: SQL,
): Promise<{ id: string }[]> {
  const now = Date.now();
  return writer
    .update(authIdentities)
    .set({ revokedAt: now })
    .where(
      and(
        which,
        inStates(storedClaims, identityClaimMachine.steps.revoke.from, now),
      ),
    )
    .returning({ id: authIdentities.id });
}

/**
 * The claims of one identity, as a condition. An account on another brain is
 * matched by its issuer as well as its key: the key joins the two with a
 * colon, which an issuer's port and a subject can both hold.
 */
export function matchesIdentity(input: ResolveAuthIdentityInput): SQL {
  const key = eq(
    authIdentities.identityKeyHash,
    hashIdentityKey(normalizeIdentityKey(input)),
  );
  return input.type === "oauth"
    ? allOf(
        key,
        eq(authIdentities.type, "oauth"),
        eq(authIdentities.issuer, input.issuer?.trim() ?? ""),
      )
    : allOf(key, ne(authIdentities.type, "oauth"));
}

/** Whether a claim’s delivery address is the one its identity key was made from. */
export function ownsDeliveryAddress(claim: {
  type: string;
  deliverySubject: string;
  identityKeyHash: string;
}): boolean {
  return (
    claim.identityKeyHash ===
    hashIdentityKey(
      normalizeIdentityKey({
        type: claim.type,
        subject: claim.deliverySubject,
      }),
    )
  );
}

export const AUTH_RESERVED_IDENTITY_TYPES = [
  "passkey",
  "oauth",
  "did",
  "a2a",
  "mcp",
] as const;

export interface AuthIdentityStoreOptions {
  isChannelTypeRegistered?: (type: string) => boolean;
  /** Embedded invitation senders can register a provider without a descriptor. */
  hasDeliveryProvider?: (type: string) => boolean;
}

export interface AuthIdentityRecord extends AuthIdentity {
  evidence: AuthIdentityEvidence[];
  verifiedAt: number | null;
}

export type AuthIdentityLookupResult =
  | { state: "resolved"; user: AuthUser }
  | { state: "denied" }
  | { state: "unbound" };

export class AuthIdentityStore {
  private readonly db: AuthRuntimeDB;
  private readonly isChannelTypeRegistered:
    ((type: string) => boolean) | undefined;

  private readonly isDeliveryChannel: ((type: string) => boolean) | undefined;

  constructor(db: AuthRuntimeDB, options: AuthIdentityStoreOptions = {}) {
    this.db = db;
    this.isChannelTypeRegistered = options.isChannelTypeRegistered;
    // A provider alone is evidence for delivery, never general identity writes.
    this.isDeliveryChannel =
      options.isChannelTypeRegistered ?? options.hasDeliveryProvider;
  }

  /** Only an installed channel can prove its own delivery address. */
  isDeliveryClaim(
    claim: AuthIdentity,
  ): claim is AuthIdentity & { deliverySubject: string } {
    const { type, deliverySubject } = claim;
    if (
      !deliverySubject?.trim() ||
      AUTH_RESERVED_IDENTITY_TYPES.some((reserved) => reserved === type) ||
      !this.isDeliveryChannel?.(type)
    ) {
      return false;
    }
    return ownsDeliveryAddress({ ...claim, deliverySubject });
  }

  async ensureIdentity(
    input: AttachAuthIdentityInput,
  ): Promise<{ identity: AuthIdentityRecord; created: boolean }> {
    const [existing] = await this.db
      .select({ id: authIdentities.id })
      .from(authIdentities)
      .where(and(matchesIdentity(input), isNull(authIdentities.revokedAt)))
      .limit(1);
    return {
      identity: await this.attachIdentity(input),
      created: !existing,
    };
  }

  async attachIdentity(
    input: AttachAuthIdentityInput,
  ): Promise<AuthIdentityRecord> {
    const claimId = await this.db.transaction((tx) =>
      this.attachIdentityIn(tx, input),
    );
    return this.getIdentity(claimId);
  }

  /** As part of a larger change, which it stands or falls with. */
  async attachIdentityIn(
    tx: AuthTransaction,
    input: AttachAuthIdentityInput,
  ): Promise<string> {
    assertValidIdentityType(input.type, this.isChannelTypeRegistered);
    const user = await requireAuthUser(tx, input.userId);
    const sourceKind = input.source?.kind ?? "admin";
    const sourceId = input.source?.id ?? null;
    const verifiedAt =
      sourceKind === "agent" ? null : (input.verifiedAt ?? null);
    const assurance = verifiedAt === null ? "asserted" : "verified";

    const [existing] = await tx
      .select()
      .from(authIdentities)
      .where(and(matchesIdentity(input), isNull(authIdentities.revokedAt)))
      .limit(1);

    if (existing && existing.personId !== user.personId) {
      throw new Error(
        "Canonical identity claim belongs to another person; reconciliation required",
      );
    }

    let currentClaimId: string;
    if (existing) {
      if (
        input.deliverySubject &&
        existing.deliverySubject &&
        input.deliverySubject.trim().toLowerCase() !==
          existing.deliverySubject.trim().toLowerCase()
      ) {
        throw new Error("Identity delivery subject does not match the claim");
      }
      if (
        (!existing.deliverySubject && input.deliverySubject) ||
        (!existing.label && input.label)
      ) {
        await tx
          .update(authIdentities)
          .set({
            ...(!existing.deliverySubject && input.deliverySubject
              ? { deliverySubject: input.deliverySubject }
              : {}),
            ...(!existing.label && input.label ? { label: input.label } : {}),
          })
          .where(eq(authIdentities.id, existing.id));
      }
      currentClaimId = existing.id;
    } else {
      const claim = {
        id: createPrefixedId("aid"),
        personId: user.personId,
        type: input.type,
        issuer: input.issuer?.trim() ?? null,
        identityKeyHash: hashIdentityKey(normalizeIdentityKey(input)),
        deliverySubject: input.deliverySubject ?? null,
        label: input.label ?? null,
        visibility: input.visibility ?? "private",
        revokedAt: null,
        createdAt: Date.now(),
      } satisfies typeof authIdentities.$inferInsert;
      await tx.insert(authIdentities).values(claim);
      currentClaimId = claim.id;
    }

    const evidence = await tx
      .select()
      .from(authIdentityEvidence)
      .where(eq(authIdentityEvidence.claimId, currentClaimId));
    const duplicate = evidence.some(
      (item) =>
        item.sourceKind === sourceKind &&
        item.sourceId === sourceId &&
        item.assurance === assurance,
    );
    if (!duplicate) {
      await tx.insert(authIdentityEvidence).values({
        id: createPrefixedId("aev"),
        claimId: currentClaimId,
        sourceKind,
        sourceId,
        assurance,
        verifiedAt,
        createdAt: Date.now(),
      });
    }
    return currentClaimId;
  }

  async listIdentities(userId: string): Promise<AuthIdentityRecord[]> {
    const user = await requireAuthUser(this.db, userId);
    const claims = await this.db
      .select()
      .from(authIdentities)
      .where(eq(authIdentities.personId, user.personId))
      .orderBy(authIdentities.createdAt, sql`rowid`);
    return Promise.all(claims.map((claim) => this.identityRecord(claim)));
  }

  async listAllIdentities(): Promise<AuthIdentityRecord[]> {
    const [claims, evidence] = await Promise.all([
      this.db
        .select()
        .from(authIdentities)
        .orderBy(authIdentities.createdAt, sql`rowid`),
      this.db
        .select()
        .from(authIdentityEvidence)
        .orderBy(authIdentityEvidence.createdAt, sql`rowid`),
    ]);
    const evidenceByClaimId = new Map<string, AuthIdentityEvidence[]>();
    for (const item of evidence) {
      const claimEvidence = evidenceByClaimId.get(item.claimId) ?? [];
      claimEvidence.push(item);
      evidenceByClaimId.set(item.claimId, claimEvidence);
    }
    return claims.map((claim) =>
      identityRecordFromEvidence(claim, evidenceByClaimId.get(claim.id) ?? []),
    );
  }

  /** Pass a transaction to detach it with the change it depends on. */
  async detachIdentityBySubject(
    input: ResolveAuthIdentityInput & { userId: string },
    db: AuthRuntimeWriter & Pick<AuthRuntimeDB, "select"> = this.db,
  ): Promise<{ id: string } | undefined> {
    const user = await requireAuthUser(db, input.userId);
    const [detached] = await revokeIdentityClaims(
      db,
      allOf(matchesIdentity(input), eq(authIdentities.personId, user.personId)),
    );
    return detached;
  }

  async detachIdentity(identityId: string): Promise<AuthIdentityRecord> {
    await revokeIdentityClaims(this.db, eq(authIdentities.id, identityId));
    return this.getIdentity(identityId);
  }

  /** Whether some person linked a brain at this issuer and it was verified. */
  async hasLinkedIssuer(issuer: string): Promise<boolean> {
    const [row] = await this.db
      .select({ id: authIdentities.id })
      .from(authIdentities)
      .innerJoin(
        authIdentityEvidence,
        eq(authIdentityEvidence.claimId, authIdentities.id),
      )
      .where(
        and(
          eq(authIdentities.type, "oauth"),
          eq(authIdentities.issuer, issuer),
          isNull(authIdentities.revokedAt),
          verifiedEvidence(),
        ),
      )
      .limit(1);
    return Boolean(row);
  }

  async resolveIdentityAccess(
    input: ResolveAuthIdentityInput,
  ): Promise<AuthIdentityLookupResult> {
    return this.resolveAccess(matchesIdentity(input));
  }

  /**
   * The person behind a channel account, by its key alone. An account on
   * another brain is never found this way: its key does not say which brain.
   */
  async resolveIdentityHashAccess(
    identityKeyHash: string,
  ): Promise<AuthIdentityLookupResult> {
    return this.resolveAccess(
      and(
        eq(authIdentities.identityKeyHash, identityKeyHash),
        ne(authIdentities.type, "oauth"),
      ),
    );
  }

  private async resolveAccess(
    identity: SQL | undefined,
  ): Promise<AuthIdentityLookupResult> {
    const [row] = await this.db
      .select({ user: authUsers })
      .from(authIdentities)
      .innerJoin(authUsers, eq(authIdentities.personId, authUsers.personId))
      .innerJoin(
        authIdentityEvidence,
        eq(authIdentityEvidence.claimId, authIdentities.id),
      )
      .where(
        and(
          identity,
          isNull(authIdentities.revokedAt),
          verifiedEvidence(),
          eq(authUsers.status, "active"),
        ),
      )
      .limit(1);
    if (row) return { state: "resolved", user: row.user };

    const [knownBinding] = await this.db
      .select({ id: authIdentities.id })
      .from(authIdentities)
      .where(identity)
      .limit(1);
    return knownBinding ? { state: "denied" } : { state: "unbound" };
  }

  async getIdentity(identityId: string): Promise<AuthIdentityRecord> {
    const [identity] = await this.db
      .select()
      .from(authIdentities)
      .where(eq(authIdentities.id, identityId))
      .limit(1);
    if (!identity) throw new Error(`Auth identity not found: ${identityId}`);
    return this.identityRecord(identity);
  }

  private async identityRecord(
    claim: AuthIdentity,
  ): Promise<AuthIdentityRecord> {
    const evidence = await this.db
      .select()
      .from(authIdentityEvidence)
      .where(eq(authIdentityEvidence.claimId, claim.id))
      .orderBy(authIdentityEvidence.createdAt, sql`rowid`);
    return identityRecordFromEvidence(claim, evidence);
  }
}

function identityRecordFromEvidence(
  claim: AuthIdentity,
  evidence: AuthIdentityEvidence[],
): AuthIdentityRecord {
  const verifiedAt = evidence.reduce<number | null>((latest, item) => {
    if (item.assurance !== "verified" || item.verifiedAt === null) {
      return latest;
    }
    return latest === null
      ? item.verifiedAt
      : Math.max(latest, item.verifiedAt);
  }, null);
  return { ...claim, evidence, verifiedAt };
}

export function assertValidIdentityType(
  type: string,
  isChannelTypeRegistered?: (type: string) => boolean,
): void {
  if (
    AUTH_RESERVED_IDENTITY_TYPES.some((reserved) => reserved === type) ||
    (isChannelTypeRegistered?.(type) ?? false)
  ) {
    return;
  }
  throw new Error(`Unsupported auth identity type: "${type}"`);
}

export function normalizeIdentityKey(input: ResolveAuthIdentityInput): string {
  const subject = input.subject.trim();
  if (!subject) throw new Error("Identity subject is required");

  switch (input.type) {
    case "email":
      return `email:${subject.toLowerCase()}`;
    case "oauth": {
      const issuer = input.issuer?.trim();
      if (!issuer) throw new Error("OAuth identity issuer is required");
      return `oauth:${issuer}:${subject}`;
    }
    default:
      return `${input.type}:${subject}`;
  }
}

export function hashIdentityKey(identityKey: string): string {
  return sha256Hex(identityKey);
}
