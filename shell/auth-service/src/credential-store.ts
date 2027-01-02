import { hashToken } from "./token-hash";
import type { AuthenticatorTransportFuture } from "@simplewebauthn/server";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import {
  and,
  eq,
  exists,
  isNotNull,
  isNull,
  lte,
  ne,
  sql,
  type SQL,
} from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import type { AuthRuntimeDB, AuthTransaction } from "./runtime-db";
import { passkeyCredentials, webauthnChallenges } from "./runtime-schema";
import { AuthIdentityStore } from "./identity-store";
import { AuthAuditStore } from "./audit-store";
import { hasLinkedBrain, lastWayInError } from "./linked-brains";
import type { AuthRuntimeDatabase } from "./runtime-db";
import {
  allOf,
  inStates,
  timedStates,
  type StoredStates,
} from "./stored-state";

export type WebAuthnChallengeKind = "registration" | "authentication";

export interface SaveWebAuthnChallengeInput {
  challenge: string;
  kind: WebAuthnChallengeKind;
  userId?: string;
  expiresAt: number;
}

export interface StoredAuthChallenge {
  challengeHash: string;
  userId: string | undefined;
  kind: WebAuthnChallengeKind;
  expiresAt: number;
  consumedAt: number | undefined;
  createdAt: number;
}

export interface AddPasskeyInput {
  id: string;
  userId: string;
  publicKey: string;
  counter: number;
  transports?: AuthenticatorTransportFuture[];
  credentialDeviceType?: string;
  credentialBackedUp: boolean;
  createdAt?: number;
  updatedAt?: number;
}

export interface StoredPasskey {
  id: string;
  userId: string;
  publicKey: string;
  counter: number;
  name?: string;
  transports?: AuthenticatorTransportFuture[];
  credentialDeviceType?: string;
  credentialBackedUp: boolean;
  createdAt: number;
  updatedAt: number;
  revokedAt?: number;
}

export type PasskeyState = "active" | "revoked";

/** A stored passkey. It is stored only with the setup or account it is for. */
export const passkeyMachine: StateMachine<PasskeyState, "revoke"> =
  defineStateMachine({
    name: "passkey",
    initial: ["active"],
    states: ["active", "revoked"],
    steps: { revoke: { from: ["active"], to: "revoked" } },
  });

const storedPasskeys: StoredStates<PasskeyState> = {
  active: () => isNull(passkeyCredentials.revokedAt),
  revoked: () => isNotNull(passkeyCredentials.revokedAt),
};

export type WebAuthnChallengeState = "open" | "expired" | "consumed";

/** A challenge answers one registration or sign-in, for a short time. */
export const webAuthnChallengeMachine: StateMachine<
  WebAuthnChallengeState,
  "expire" | "consume"
> = defineStateMachine({
  name: "passkey challenge",
  initial: ["open"],
  states: ["open", "expired", "consumed"],
  steps: {
    expire: { from: ["open"], to: "expired" },
    consume: { from: ["open"], to: "consumed" },
  },
});

const timedChallenges = timedStates({
  endedAt: webauthnChallenges.consumedAt,
  expiresAt: webauthnChallenges.expiresAt,
});
const storedChallenges: StoredStates<WebAuthnChallengeState> = {
  open: timedChallenges.active,
  expired: timedChallenges.expired,
  consumed: timedChallenges.ended,
};

const CHALLENGE_TTL_MS = 10 * 60 * 1000;

/** What else a passkey's revocation ends, in the same change. */
export type AlongsideRevocation = (
  tx: AuthTransaction,
  revoked: StoredPasskey,
) => Promise<void>;

/**
 * Stores a new passkey with the identity it signs in as and its audit entry,
 * as part of the change that lets its person register it.
 */
export async function registerPasskeyIn(
  tx: AuthTransaction,
  identities: AuthIdentityStore,
  input: AddPasskeyInput,
): Promise<void> {
  const credential = await insertPasskey(tx, input);
  await identities.attachIdentityIn(tx, {
    userId: credential.userId,
    type: "passkey",
    subject: credential.id,
    label: "Passkey credential",
    verifiedAt: credential.createdAt,
    source: { kind: "provider", id: "webauthn" },
  });
  await new AuthAuditStore(tx).append({
    action: "auth.passkey.registered",
    targetType: "passkey",
    targetId: credential.id,
    metadata: { userId: credential.userId },
  });
}

async function insertPasskey(
  writer: Pick<AuthRuntimeDB, "insert">,
  input: AddPasskeyInput,
): Promise<StoredPasskey> {
  const now = Date.now();
  const [row] = await writer
    .insert(passkeyCredentials)
    .values({
      id: input.id,
      userId: input.userId,
      publicKey: input.publicKey,
      counter: input.counter,
      transportsJson: input.transports
        ? JSON.stringify(input.transports)
        : null,
      credentialDeviceType: input.credentialDeviceType ?? null,
      credentialBackedUp: input.credentialBackedUp,
      createdAt: input.createdAt ?? now,
      updatedAt: input.updatedAt ?? input.createdAt ?? now,
      revokedAt: null,
    })
    .returning();
  if (!row) throw new Error("Passkey credential was not stored");
  return passkeyFromRow(row);
}

export class RuntimePasskeyStore {
  private readonly database: AuthRuntimeDatabase;

  constructor(database: AuthRuntimeDatabase) {
    this.database = database;
  }

  async hasCredentials(): Promise<boolean> {
    return (await this.store().listPasskeys()).length > 0;
  }

  listCredentials(userId?: string): Promise<StoredPasskey[]> {
    return this.store().listPasskeys(userId);
  }

  getCredential(id: string): Promise<StoredPasskey | undefined> {
    return this.store().getPasskey(id);
  }

  async addCredential(input: AddPasskeyInput): Promise<void> {
    const { db } = this.database;
    await db.transaction((tx) =>
      registerPasskeyIn(tx, new AuthIdentityStore(db), input),
    );
  }

  updateCredentialCounter(id: string, counter: number): Promise<void> {
    return this.store().updatePasskeyCounter(id, counter);
  }

  async saveRegistrationChallenge(
    challenge: string,
    subject: string,
  ): Promise<void> {
    await this.store().saveChallenge({
      challenge,
      kind: "registration",
      userId: subject,
      expiresAt: Date.now() + CHALLENGE_TTL_MS,
    });
  }

  consumeRegistrationChallenge(
    challenge: string,
  ): Promise<StoredAuthChallenge | undefined> {
    return this.store().consumeChallenge(challenge, "registration");
  }

  useSignInChallenge(challenge: string, expiresAt: number): Promise<boolean> {
    return this.store().useSignInChallenge(challenge, expiresAt);
  }

  private store(): AuthCredentialStore {
    return new AuthCredentialStore(this.database.db);
  }
}

export class AuthCredentialStore {
  private readonly db: AuthRuntimeDB;

  constructor(db: AuthRuntimeDB) {
    this.db = db;
  }

  addPasskey(input: AddPasskeyInput): Promise<StoredPasskey> {
    return insertPasskey(this.db, input);
  }

  async getPasskey(id: string): Promise<StoredPasskey | undefined> {
    const credential = await this.getPasskeyRecord(id);
    return credential?.revokedAt === undefined ? credential : undefined;
  }

  async getPasskeyRecord(id: string): Promise<StoredPasskey | undefined> {
    const [row] = await this.db
      .select()
      .from(passkeyCredentials)
      .where(eq(passkeyCredentials.id, id))
      .limit(1);
    return row ? passkeyFromRow(row) : undefined;
  }

  async listPasskeys(userId?: string): Promise<StoredPasskey[]> {
    const rows = userId
      ? await this.db
          .select()
          .from(passkeyCredentials)
          .where(
            and(
              eq(passkeyCredentials.userId, userId),
              isNull(passkeyCredentials.revokedAt),
            ),
          )
          .orderBy(passkeyCredentials.createdAt, sql`rowid`)
      : await this.db
          .select()
          .from(passkeyCredentials)
          .where(isNull(passkeyCredentials.revokedAt))
          .orderBy(passkeyCredentials.createdAt, sql`rowid`);
    return rows.map(passkeyFromRow);
  }

  async updatePasskeyCounter(id: string, counter: number): Promise<void> {
    const rows = await this.db
      .update(passkeyCredentials)
      .set({ counter, updatedAt: Date.now() })
      .where(
        and(
          eq(passkeyCredentials.id, id),
          isNull(passkeyCredentials.revokedAt),
        ),
      )
      .returning({ id: passkeyCredentials.id });
    if (rows.length === 0) {
      throw new Error("Passkey credential not found");
    }
  }

  /** Names a person's own active passkey; another's reads as not found. */
  async renameOwnedPasskey(
    id: string,
    userId: string,
    name: string,
  ): Promise<StoredPasskey> {
    const [renamed] = await this.db
      .update(passkeyCredentials)
      .set({ name, updatedAt: Date.now() })
      .where(
        and(
          eq(passkeyCredentials.id, id),
          eq(passkeyCredentials.userId, userId),
          isNull(passkeyCredentials.revokedAt),
        ),
      )
      .returning();
    if (!renamed) throw new Error("Passkey not found");
    return passkeyFromRow(renamed);
  }

  /**
   * Revokes a passkey and whatever ends alongside it, as one change: when a
   * part fails the passkey stands, and revoking it again ends everything.
   * Answers undefined when there is no such passkey to revoke.
   */
  async revokePasskey(
    id: string,
    alongside?: AlongsideRevocation,
  ): Promise<StoredPasskey | undefined> {
    return this.revokeWhere(eq(passkeyCredentials.id, id), alongside);
  }

  private revokeWhere(
    which: SQL,
    alongside: AlongsideRevocation | undefined,
  ): Promise<StoredPasskey | undefined> {
    const revokedAt = Date.now();
    return this.db.transaction(async (tx) => {
      const [row] = await tx
        .update(passkeyCredentials)
        .set({ revokedAt, updatedAt: revokedAt })
        .where(
          and(
            which,
            inStates(
              storedPasskeys,
              passkeyMachine.steps.revoke.from,
              revokedAt,
            ),
          ),
        )
        .returning();
      if (!row) return undefined;
      const revoked = passkeyFromRow(row);
      await alongside?.(tx, revoked);
      return revoked;
    });
  }

  /**
   * Revokes a person's own passkey while another passkey or a linked brain
   * still lets them in; the one statement checks and revokes.
   */
  async revokeOwnedPasskeyIfWayInRemains(
    id: string,
    userId: string,
    alongside?: AlongsideRevocation,
  ): Promise<StoredPasskey> {
    const otherPasskey = alias(passkeyCredentials, "other_active_passkey");
    const hasOtherPasskey = exists(
      this.db
        .select({ id: otherPasskey.id })
        .from(otherPasskey)
        .where(
          and(
            eq(otherPasskey.userId, userId),
            ne(otherPasskey.id, id),
            isNull(otherPasskey.revokedAt),
          ),
        ),
    );
    const revoked = await this.revokeWhere(
      allOf(
        eq(passkeyCredentials.id, id),
        eq(passkeyCredentials.userId, userId),
        sql`(${hasOtherPasskey} or ${hasLinkedBrain(this.db, userId)})`,
      ),
      alongside,
    );
    if (revoked) return revoked;

    const owned = await this.getPasskey(id);
    if (owned?.userId !== userId) {
      throw new Error("Passkey not found");
    }
    throw lastWayInError();
  }

  async saveChallenge(input: SaveWebAuthnChallengeInput): Promise<void> {
    const now = Date.now();
    await this.forgetExpiredChallenges(now);
    await this.db.insert(webauthnChallenges).values({
      challengeHash: hashToken(input.challenge),
      userId: input.userId ?? null,
      kind: input.kind,
      expiresAt: input.expiresAt,
      consumedAt: null,
      createdAt: now,
    });
  }

  /**
   * Writes down that somebody signed in on a challenge; false when somebody
   * had already. It was stored nowhere while it was open (see
   * sign-in-challenge.ts), so its one row is written consumed, and the row
   * that is there first stands.
   */
  async useSignInChallenge(
    challenge: string,
    expiresAt: number,
  ): Promise<boolean> {
    const now = Date.now();
    await this.forgetExpiredChallenges(now);
    const written = await this.db
      .insert(webauthnChallenges)
      .values({
        challengeHash: hashToken(challenge),
        userId: null,
        kind: "authentication",
        expiresAt,
        consumedAt: now,
        createdAt: now,
      })
      .onConflictDoNothing()
      .returning({ challengeHash: webauthnChallenges.challengeHash });
    return written.length > 0;
  }

  private async forgetExpiredChallenges(now: number): Promise<void> {
    await this.db
      .delete(webauthnChallenges)
      .where(lte(webauthnChallenges.expiresAt, now));
  }

  async consumeChallenge(
    challenge: string,
    kind: WebAuthnChallengeKind,
    now: number = Date.now(),
  ): Promise<StoredAuthChallenge | undefined> {
    const [row] = await this.db
      .update(webauthnChallenges)
      .set({ consumedAt: now })
      .where(
        and(
          eq(webauthnChallenges.challengeHash, hashToken(challenge)),
          eq(webauthnChallenges.kind, kind),
          inStates(
            storedChallenges,
            webAuthnChallengeMachine.steps.consume.from,
            now,
          ),
        ),
      )
      .returning();
    return row
      ? {
          challengeHash: row.challengeHash,
          userId: row.userId ?? undefined,
          kind: row.kind,
          expiresAt: row.expiresAt,
          consumedAt: row.consumedAt ?? undefined,
          createdAt: row.createdAt,
        }
      : undefined;
  }
}

function passkeyFromRow(
  row: typeof passkeyCredentials.$inferSelect,
): StoredPasskey {
  return {
    id: row.id,
    userId: row.userId,
    publicKey: row.publicKey,
    counter: row.counter,
    ...(row.name ? { name: row.name } : {}),
    ...(row.transportsJson
      ? { transports: parseTransports(row.transportsJson) }
      : {}),
    ...(row.credentialDeviceType
      ? { credentialDeviceType: row.credentialDeviceType }
      : {}),
    credentialBackedUp: row.credentialBackedUp,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    ...(row.revokedAt ? { revokedAt: row.revokedAt } : {}),
  };
}

function parseTransports(value: string): AuthenticatorTransportFuture[] {
  const parsed: unknown = JSON.parse(value);
  return Array.isArray(parsed)
    ? parsed.filter(
        (transport): transport is AuthenticatorTransportFuture =>
          typeof transport === "string",
      )
    : [];
}
