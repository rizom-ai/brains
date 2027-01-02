import { createHmac, hkdfSync, randomUUID } from "node:crypto";
import { hashToken } from "./token-hash";
import { nowSeconds } from "@brains/utils/date";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import { and, eq, isNotNull, isNull, sql, type SQL } from "drizzle-orm";
import {
  InvalidGrantError,
  isApprovalStanding,
  ReusedCodeError,
} from "./auth-code-store";
import { AuthKeyStore } from "./key-store";
import type {
  AuthRuntimeDatabase,
  AuthRuntimeDB,
  AuthRuntimeWriter,
} from "./runtime-db";
import { oauthAuthCodes, oauthRefreshTokens } from "./runtime-schema";
import { isWithinReuseGrace } from "./reuse-grace";
import {
  allOf,
  inStates,
  timedStates,
  type StoredStates,
} from "./stored-state";

const REFRESH_TOKEN_TTL_SECONDS = 30 * 24 * 60 * 60;

export type RefreshTokenState = "active" | "rotated" | "expired" | "revoked";

/**
 * A refresh token. Each use rotates it into a new one, which carries the
 * connection on, so a connection ends by revoking the last one of its line.
 * One that was rotated and comes again is held by two parties, so that ends
 * the connection too. Only a client that lost the answer may ask for it again:
 * shortly after, and while the new token was not used.
 */
export const refreshTokenMachine: StateMachine<
  RefreshTokenState,
  "rotate" | "expire" | "revoke"
> = defineStateMachine({
  name: "refresh token",
  initial: ["active"],
  states: ["active", "rotated", "expired", "revoked"],
  steps: {
    rotate: { from: ["active"], to: "rotated" },
    expire: { from: ["active"], to: "expired" },
    revoke: { from: ["active", "expired"], to: "revoked" },
  },
});

const timedTokens = timedStates({
  endedAt: oauthRefreshTokens.revokedAt,
  expiresAt: oauthRefreshTokens.expiresAt,
});
const storedRefreshTokens: StoredStates<RefreshTokenState> = {
  active: timedTokens.active,
  expired: timedTokens.expired,
  rotated: () => isNotNull(oauthRefreshTokens.replacedByHash),
  revoked: () =>
    allOf(
      isNotNull(oauthRefreshTokens.revokedAt),
      isNull(oauthRefreshTokens.replacedByHash),
    ),
};

/** Revokes the refresh tokens that match, and counts those it revoked. */
export async function revokeRefreshTokens(
  writer: AuthRuntimeWriter,
  which: SQL,
  now: number,
): Promise<number> {
  const revoked = await writer
    .update(oauthRefreshTokens)
    .set({ revokedAt: now })
    .where(
      and(
        which,
        inStates(
          storedRefreshTokens,
          refreshTokenMachine.steps.revoke.from,
          now,
        ),
      ),
    )
    .returning({ tokenHash: oauthRefreshTokens.tokenHash });
  return revoked.length;
}

/**
 * The refresh token with this hash and all it was rotated into, as a query of
 * their hashes. Each step is a primary-key lookup.
 */
function rotationsOf(tokenHash: string): SQL {
  return sql`
    WITH RECURSIVE rotation(token_hash, replaced_by_hash) AS (
      SELECT token_hash, replaced_by_hash
      FROM oauth_refresh_tokens
      WHERE token_hash = ${tokenHash}
      UNION
      SELECT next.token_hash, next.replaced_by_hash
      FROM oauth_refresh_tokens AS next
      JOIN rotation ON next.token_hash = rotation.replaced_by_hash
    )
    SELECT token_hash FROM rotation`;
}

/** Whether a refresh token is this one or one it was rotated into. */
function isOfConnection(tokenHash: string): SQL {
  return sql`${oauthRefreshTokens.tokenHash} in (${rotationsOf(tokenHash)})`;
}

export interface RefreshTokenRecord {
  id: string;
  token_hash: string;
  client_id: string;
  subject: string;
  scope?: string;
  created_at: number;
  expires_at: number;
  revoked_at?: number;
  replaced_by?: string;
}

export interface IssueRefreshTokenInput {
  clientId: string;
  subject: string;
  scope?: string;
  /**
   * The code the client redeemed for it. Its approval is read again as the
   * token is written, so one redeemed just before a revocation gives no token
   * after.
   */
  redeemedCode?: string;
}

export interface IssuedRefreshToken {
  token: string;
  record: RefreshTokenRecord;
}

export interface ConsumedRefreshToken {
  consumed: RefreshTokenRecord;
  replacement: IssuedRefreshToken;
}

export interface RefreshTokenPersistence {
  issueToken(input: IssueRefreshTokenInput): Promise<IssuedRefreshToken>;
  /**
   * The same replacement again for a client that lost the answer; any other
   * second use ends the connection.
   */
  rotateToken(token: string, clientId: string): Promise<ConsumedRefreshToken>;
  /** Ends the connection a code was redeemed for. */
  revokeRedeemedCode(code: string, clientId: string): Promise<boolean>;
  /**
   * Ends the connection a refresh token belongs to, also when it was rotated
   * since: whoever hands in an older one means the connection. False when
   * there was nothing left to end.
   */
  revokeToken(token: string, clientId?: string): Promise<boolean>;
  /**
   * Whether the connection a refresh token belongs to still stands, by the
   * token's hash: the token itself, or the last one it was rotated into, is
   * not revoked, and its client and person are still here.
   */
  isConnectionLive(tokenHash: string): Promise<boolean>;
  /** Pass a transaction to end them with the change they depend on. */
  revokeTokensForSubject(
    subject: string,
    writer?: AuthRuntimeWriter,
  ): Promise<number>;
}

function createRefreshToken(): string {
  return `ort_${randomUUID()}`;
}

export class RuntimeRefreshTokenStore implements RefreshTokenPersistence {
  private readonly database: AuthRuntimeDatabase;
  private readonly keys: Pick<AuthKeyStore, "getPrivateJwk">;

  constructor(
    database: AuthRuntimeDatabase,
    keys: Pick<AuthKeyStore, "getPrivateJwk"> = new AuthKeyStore(database),
  ) {
    this.database = database;
    this.keys = keys;
  }

  /**
   * The refresh token that a code or an earlier refresh token is exchanged
   * for. It is always the same one, so it can be given again to a client that
   * lost the answer although only its hash is stored. Working it out takes
   * the brain's own key.
   */
  private async successorOf(credential: string): Promise<string> {
    const { d } = await this.keys.getPrivateJwk();
    const key = hkdfSync("sha256", d, "", "rizom refresh token successor", 32);
    return `ort_${createHmac("sha256", Buffer.from(key)).update(credential).digest("base64url")}`;
  }

  async issueToken(input: IssueRefreshTokenInput): Promise<IssuedRefreshToken> {
    const { redeemedCode } = input;
    const issued = createIssuedRefreshToken(
      input,
      redeemedCode === undefined
        ? createRefreshToken()
        : await this.successorOf(redeemedCode),
    );
    await this.database.db.transaction(async (tx) => {
      if (redeemedCode !== undefined) {
        const [code] = await tx
          .select({ codeHash: oauthAuthCodes.codeHash })
          .from(oauthAuthCodes)
          .where(
            and(
              eq(oauthAuthCodes.codeHash, hashToken(redeemedCode)),
              isApprovalStanding(this.database.db),
            ),
          );
        if (!code) {
          throw new InvalidGrantError("Authorization code no longer valid");
        }
      }
      await tx
        .insert(oauthRefreshTokens)
        .values(refreshTokenToRow(issued.record))
        .onConflictDoNothing();
      // Already there when the client redeems the code again. Once it was used,
      // the first answer was not lost.
      if (!(await findActive(tx, issued.record.token_hash))) {
        throw new ReusedCodeError();
      }
    });
    return issued;
  }

  async rotateToken(
    token: string,
    clientId: string,
  ): Promise<ConsumedRefreshToken> {
    const tokenHash = hashToken(token);
    const successor = await this.successorOf(token);
    const rotated = await this.database.db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(oauthRefreshTokens)
        .where(eq(oauthRefreshTokens.tokenHash, tokenHash))
        .limit(1);
      if (!existing) {
        throw new InvalidRefreshTokenError("Refresh token not found");
      }
      if (existing.clientId !== clientId) {
        throw new InvalidRefreshTokenError("Refresh token client mismatch");
      }
      const now = nowSeconds();
      if (existing.revokedAt !== null) {
        if (existing.replacedByHash === null) {
          throw new InvalidRefreshTokenError("Refresh token revoked");
        }
        const unused = isWithinReuseGrace(existing.revokedAt, now)
          ? await findActive(tx, hashToken(successor))
          : undefined;
        if (!unused) {
          await revokeRefreshTokens(tx, isOfConnection(tokenHash), now);
          return undefined;
        }
        return {
          consumed: refreshTokenFromRow(existing),
          replacement: {
            token: successor,
            record: refreshTokenFromRow(unused),
          },
        };
      }
      if (existing.expiresAt <= now) {
        throw new InvalidRefreshTokenError("Refresh token expired");
      }

      const replacement = createIssuedRefreshToken(
        {
          clientId: existing.clientId,
          subject: existing.userId,
          ...(existing.scope ? { scope: existing.scope } : {}),
        },
        successor,
      );
      const updated = await tx
        .update(oauthRefreshTokens)
        .set({
          revokedAt: now,
          replacedByHash: replacement.record.token_hash,
        })
        .where(
          and(
            eq(oauthRefreshTokens.tokenHash, tokenHash),
            inStates(
              storedRefreshTokens,
              refreshTokenMachine.steps.rotate.from,
              now,
            ),
          ),
        )
        .returning({ tokenHash: oauthRefreshTokens.tokenHash });
      if (updated.length === 0) {
        throw new InvalidRefreshTokenError("Refresh token revoked");
      }
      await tx
        .insert(oauthRefreshTokens)
        .values(refreshTokenToRow(replacement.record));

      return {
        consumed: {
          ...refreshTokenFromRow(existing),
          revoked_at: now,
          replaced_by: replacement.record.token_hash,
        },
        replacement,
      };
    });
    // Thrown out here, so that what ended the connection is not rolled back.
    if (!rotated) {
      throw new InvalidRefreshTokenError(
        "Refresh token already used; the connection has ended",
      );
    }
    return rotated;
  }

  async revokeRedeemedCode(code: string, clientId: string): Promise<boolean> {
    return this.revokeToken(await this.successorOf(code), clientId);
  }

  async revokeToken(token: string, clientId?: string): Promise<boolean> {
    const ofConnection = isOfConnection(hashToken(token));
    const revoked = await revokeRefreshTokens(
      this.database.db,
      clientId
        ? allOf(ofConnection, eq(oauthRefreshTokens.clientId, clientId))
        : ofConnection,
      nowSeconds(),
    );
    return revoked > 0;
  }

  async isConnectionLive(tokenHash: string): Promise<boolean> {
    // An access token lives too short a time to be many rotations behind.
    const live = await this.database.db
      .select({ tokenHash: oauthRefreshTokens.tokenHash })
      .from(oauthRefreshTokens)
      .where(
        and(isOfConnection(tokenHash), isNull(oauthRefreshTokens.revokedAt)),
      )
      .limit(1);
    return live.length > 0;
  }

  async revokeTokensForSubject(
    subject: string,
    writer: AuthRuntimeWriter = this.database.db,
  ): Promise<number> {
    const now = nowSeconds();
    return revokeRefreshTokens(
      writer,
      allOf(
        eq(oauthRefreshTokens.userId, subject),
        inStates(storedRefreshTokens, ["active"], now),
      ),
      now,
    );
  }
}

async function findActive(
  reader: Pick<AuthRuntimeDB, "select">,
  tokenHash: string,
): Promise<typeof oauthRefreshTokens.$inferSelect | undefined> {
  const [row] = await reader
    .select()
    .from(oauthRefreshTokens)
    .where(
      allOf(
        eq(oauthRefreshTokens.tokenHash, tokenHash),
        inStates(storedRefreshTokens, ["active"], nowSeconds()),
      ),
    )
    .limit(1);
  return row;
}

function createIssuedRefreshToken(
  input: IssueRefreshTokenInput,
  token: string,
): IssuedRefreshToken {
  const issuedAt = nowSeconds();
  const record: RefreshTokenRecord = {
    id: randomUUID(),
    token_hash: hashToken(token),
    client_id: input.clientId,
    subject: input.subject,
    ...(input.scope ? { scope: input.scope } : {}),
    created_at: issuedAt,
    expires_at: issuedAt + REFRESH_TOKEN_TTL_SECONDS,
  };
  return { token, record };
}

function refreshTokenToRow(
  record: RefreshTokenRecord,
): typeof oauthRefreshTokens.$inferInsert {
  return {
    tokenHash: record.token_hash,
    clientId: record.client_id,
    userId: record.subject,
    scope: record.scope ?? "",
    expiresAt: record.expires_at,
    revokedAt: record.revoked_at ?? null,
    replacedByHash: record.replaced_by ?? null,
    createdAt: record.created_at,
  };
}

function refreshTokenFromRow(
  row: typeof oauthRefreshTokens.$inferSelect,
): RefreshTokenRecord {
  return {
    id: row.tokenHash,
    token_hash: row.tokenHash,
    client_id: row.clientId,
    subject: row.userId,
    ...(row.scope ? { scope: row.scope } : {}),
    created_at: row.createdAt,
    expires_at: row.expiresAt,
    ...(row.revokedAt !== null ? { revoked_at: row.revokedAt } : {}),
    ...(row.replacedByHash ? { replaced_by: row.replacedByHash } : {}),
  };
}

export class InvalidRefreshTokenError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "InvalidRefreshTokenError";
  }
}
