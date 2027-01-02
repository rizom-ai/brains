import { randomUUID } from "node:crypto";
import { hashToken } from "./token-hash";
import { nowSeconds } from "@brains/utils/date";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import { and, eq, exists, isNull, or, type SQL } from "drizzle-orm";
import { redirectUriMatches } from "./redirect-uri";
import type {
  AuthRuntimeDatabase,
  AuthRuntimeDB,
  AuthRuntimeWriter,
} from "./runtime-db";
import { authUsers, oauthAuthCodes } from "./runtime-schema";
import { isLiveSession, isUnrevokedSession } from "./session-store";
import { isWithinReuseGrace } from "./reuse-grace";
import { inStates, timedStates, type StoredStates } from "./stored-state";

const AUTH_CODE_TTL_SECONDS = 10 * 60;

export type AuthorizationCodeState = "active" | "expired" | "consumed";

/**
 * A code is redeemed once, for one connection. Ending someone's access deletes
 * their codes.
 */
export const authorizationCodeMachine: StateMachine<
  AuthorizationCodeState,
  "expire" | "consume"
> = defineStateMachine({
  name: "authorization code",
  initial: ["active"],
  states: ["active", "expired", "consumed"],
  steps: {
    expire: { from: ["active"], to: "expired" },
    consume: { from: ["active"], to: "consumed" },
  },
});

const { ended: consumed, ...openCodes } = timedStates({
  endedAt: oauthAuthCodes.consumedAt,
  expiresAt: oauthAuthCodes.expiresAt,
});
const storedCodes: StoredStates<AuthorizationCodeState> = {
  ...openCodes,
  consumed,
};

/**
 * Whether a code's approval still holds, as a condition on its row: the person
 * is active, and the session they approved it from was not revoked.
 */
export function isApprovalStanding(db: AuthRuntimeDB): SQL | undefined {
  return and(
    exists(
      db
        .select({ id: authUsers.id })
        .from(authUsers)
        .where(
          and(
            eq(authUsers.id, oauthAuthCodes.userId),
            eq(authUsers.status, "active"),
          ),
        ),
    ),
    or(
      isNull(oauthAuthCodes.sessionId),
      isUnrevokedSession(db, oauthAuthCodes.sessionId),
    ),
  );
}

export interface AuthorizationCodeRecord {
  code: string;
  client_id: string;
  redirect_uri: string;
  code_challenge: string;
  code_challenge_method: "S256";
  scope?: string;
  /** The OpenID Connect nonce from the authorization request. */
  nonce?: string;
  subject: string;
  created_at: number;
  expires_at: number;
  consumed_at?: number;
}

export interface CreateAuthorizationCodeInput {
  clientId: string;
  redirectUri: string;
  codeChallenge: string;
  scope?: string;
  nonce?: string;
  subject: string;
  /**
   * The session that approves: once it has ended, no code is made, and once it
   * is revoked the code is refused.
   */
  sessionId?: string;
}

export interface ConsumeAuthorizationCodeInput {
  code: string;
  clientId: string;
  redirectUri: string;
  codeVerifier: string;
}

export interface AuthorizationCodePersistence {
  createCode(
    input: CreateAuthorizationCodeInput,
  ): Promise<AuthorizationCodeRecord>;
  /**
   * The same record again for a client that comes back with the code shortly
   * after. Any later it is refused as reused, and its connection has to end.
   */
  consumeCode(
    input: ConsumeAuthorizationCodeInput,
  ): Promise<AuthorizationCodeRecord>;
  /**
   * Ends the codes a person approved, by deleting them: one already redeemed
   * goes too, so its exchange cannot finish after this.
   */
  revokeCodesForSubject(
    subject: string,
    writer?: AuthRuntimeWriter,
  ): Promise<number>;
}

async function pkceS256(verifier: string): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(verifier),
  );
  return Buffer.from(digest).toString("base64url");
}

export class RuntimeAuthorizationCodeStore implements AuthorizationCodePersistence {
  private readonly database: AuthRuntimeDatabase;

  constructor(database: AuthRuntimeDatabase) {
    this.database = database;
  }

  async createCode(
    input: CreateAuthorizationCodeInput,
  ): Promise<AuthorizationCodeRecord> {
    const issuedAt = nowSeconds();
    const record: AuthorizationCodeRecord = {
      code: `ocd_${randomUUID()}`,
      client_id: input.clientId,
      redirect_uri: input.redirectUri,
      code_challenge: input.codeChallenge,
      code_challenge_method: "S256",
      ...(input.scope ? { scope: input.scope } : {}),
      ...(input.nonce ? { nonce: input.nonce } : {}),
      subject: input.subject,
      created_at: issuedAt,
      expires_at: issuedAt + AUTH_CODE_TTL_SECONDS,
    };
    const { sessionId } = input;
    await this.database.db.transaction(async (tx) => {
      if (sessionId !== undefined) {
        const [live] = await tx
          .select({ id: authUsers.id })
          .from(authUsers)
          .where(
            and(
              eq(authUsers.id, input.subject),
              isLiveSession(this.database.db, sessionId),
            ),
          );
        if (!live) throw new SessionEndedError();
      }
      await tx.insert(oauthAuthCodes).values(codeToRow(record, input));
    });
    return record;
  }

  async consumeCode(
    input: ConsumeAuthorizationCodeInput,
  ): Promise<AuthorizationCodeRecord> {
    const codeHash = hashToken(input.code);
    const [row] = await this.database.db
      .select()
      .from(oauthAuthCodes)
      .where(eq(oauthAuthCodes.codeHash, codeHash))
      .limit(1);
    if (!row) {
      throw new InvalidGrantError("Authorization code not found");
    }
    if (row.clientId !== input.clientId) {
      throw new InvalidGrantError("Authorization code client mismatch");
    }
    if (!redirectUriMatches(row.redirectUri, input.redirectUri)) {
      throw new InvalidGrantError("Authorization code redirect URI mismatch");
    }
    if (row.pkceChallenge !== (await pkceS256(input.codeVerifier))) {
      throw new InvalidGrantError("PKCE verification failed");
    }
    // Only after the checks above: a code that somebody read in an address bar
    // says nothing about who holds the connection, and must not end it.
    const now = nowSeconds();
    if (row.consumedAt !== null) {
      if (!isWithinReuseGrace(row.consumedAt, now)) throw new ReusedCodeError();
      return consumedCode(input.code, row, row.consumedAt);
    }
    if (row.expiresAt <= now) {
      throw new InvalidGrantError("Authorization code expired");
    }

    const consumed = await this.database.db
      .update(oauthAuthCodes)
      .set({ consumedAt: now })
      .where(
        and(
          eq(oauthAuthCodes.codeHash, codeHash),
          inStates(
            storedCodes,
            authorizationCodeMachine.steps.consume.from,
            now,
          ),
          isApprovalStanding(this.database.db),
        ),
      )
      .returning({ codeHash: oauthAuthCodes.codeHash });
    if (consumed.length === 0) {
      throw new InvalidGrantError("Authorization code no longer valid");
    }
    return consumedCode(input.code, row, now);
  }

  async revokeCodesForSubject(
    subject: string,
    writer: AuthRuntimeWriter = this.database.db,
  ): Promise<number> {
    const revoked = await writer
      .delete(oauthAuthCodes)
      .where(eq(oauthAuthCodes.userId, subject))
      .returning({ codeHash: oauthAuthCodes.codeHash });
    return revoked.length;
  }
}

function consumedCode(
  code: string,
  row: typeof oauthAuthCodes.$inferSelect,
  consumedAt: number,
): AuthorizationCodeRecord {
  return {
    code,
    client_id: row.clientId,
    redirect_uri: row.redirectUri,
    code_challenge: row.pkceChallenge,
    code_challenge_method: "S256",
    ...(row.scope ? { scope: row.scope } : {}),
    ...(row.nonce ? { nonce: row.nonce } : {}),
    subject: row.userId,
    created_at: row.createdAt,
    expires_at: row.expiresAt,
    consumed_at: consumedAt,
  };
}

function codeToRow(
  record: AuthorizationCodeRecord,
  { subject, sessionId }: CreateAuthorizationCodeInput,
): typeof oauthAuthCodes.$inferInsert {
  return {
    codeHash: hashToken(record.code),
    clientId: record.client_id,
    userId: subject,
    redirectUri: record.redirect_uri,
    pkceChallenge: record.code_challenge,
    scope: record.scope ?? "",
    nonce: record.nonce ?? null,
    sessionId: sessionId ?? null,
    expiresAt: record.expires_at,
    consumedAt: record.consumed_at ?? null,
    createdAt: record.created_at,
  };
}

/** The session that asked for a code ended before the code was made. */
export class SessionEndedError extends Error {
  constructor() {
    super("The session that approved this has ended");
    this.name = "SessionEndedError";
  }
}

export class InvalidGrantError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidGrantError";
  }
}

/** The client's own code came again, and not because its answer was lost. */
export class ReusedCodeError extends InvalidGrantError {
  constructor() {
    super("Authorization code already consumed; the connection has ended");
    this.name = "ReusedCodeError";
  }
}
