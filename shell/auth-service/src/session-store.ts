import { randomUUID } from "node:crypto";
import { hashToken } from "./token-hash";
import { and, eq, gt, isNull, ne, sql, type SQL } from "drizzle-orm";
import { nowSeconds } from "@brains/utils/date";
import type { AuthRuntimeDatabase } from "./runtime-db";
import { authSessions } from "./runtime-schema";
import { describeUserAgent } from "./user-agent";

const SESSION_TTL_SECONDS = 12 * 60 * 60;
export const AUTH_SESSION_COOKIE = "brains_auth_session";
export interface AuthSessionRecord {
  /** The session token hash; doubles as the session id. */
  id: string;
  subject: string;
  createdAt: number;
  expiresAt: number;
  /** The browser and system it signed in from, e.g. "Firefox on macOS". */
  device?: string;
}

export interface CreateAuthSessionOptions {
  secure?: boolean;
  /** The signing-in request's User-Agent; only a short label from it is kept. */
  userAgent?: string | null;
}

export interface CreateAuthSessionResult {
  subject: string;
  cookie: string;
  expiresAt: number;
}

export interface AuthSessionPersistence {
  createSession(
    subject: string,
    options?: CreateAuthSessionOptions,
  ): Promise<CreateAuthSessionResult>;
  getSessionFromRequest(
    request: Request,
  ): Promise<AuthSessionRecord | undefined>;
  revokeSessionFromRequest(request: Request): Promise<boolean>;
  revokeSessionsForSubject(subject: string): Promise<number>;
}

function sessionCookie(
  token: string,
  expiresAt: number,
  secure: boolean,
): string {
  return `${AUTH_SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.max(
    0,
    expiresAt - nowSeconds(),
  )}${secure ? "; Secure" : ""}`;
}

function clearSessionCookie(name: string, secure: boolean): string {
  return `${name}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${
    secure ? "; Secure" : ""
  }`;
}

export function clearAuthSessionCookie(secure = false): string {
  return clearSessionCookie(AUTH_SESSION_COOKIE, secure);
}

export class RuntimeAuthSessionStore implements AuthSessionPersistence {
  private readonly database: AuthRuntimeDatabase;

  constructor(database: AuthRuntimeDatabase) {
    this.database = database;
  }

  async createSession(
    subject: string,
    options: CreateAuthSessionOptions = {},
  ): Promise<CreateAuthSessionResult> {
    const token = `sess_${randomUUID()}`;
    const createdAt = nowSeconds();
    const expiresAt = createdAt + SESSION_TTL_SECONDS;
    await this.database.db.insert(authSessions).values({
      tokenHash: hashToken(token),
      userId: subject,
      expiresAt,
      revokedAt: null,
      createdAt,
      device: describeUserAgent(options.userAgent ?? "") ?? null,
    });
    return {
      subject,
      cookie: sessionCookie(token, expiresAt, options.secure ?? false),
      expiresAt,
    };
  }

  async getSessionFromRequest(
    request: Request,
  ): Promise<AuthSessionRecord | undefined> {
    const token = getSessionTokenFromRequest(request);
    if (!token) return undefined;

    const [row] = await this.database.db
      .select()
      .from(authSessions)
      .where(
        and(
          eq(authSessions.tokenHash, hashToken(token)),
          isNull(authSessions.revokedAt),
          gt(authSessions.expiresAt, nowSeconds()),
        ),
      )
      .limit(1);
    return row ? sessionRecord(row) : undefined;
  }

  async listActiveSessionsForSubject(
    subject: string,
  ): Promise<AuthSessionRecord[]> {
    const rows = await this.database.db
      .select()
      .from(authSessions)
      .where(
        and(
          eq(authSessions.userId, subject),
          isNull(authSessions.revokedAt),
          gt(authSessions.expiresAt, nowSeconds()),
        ),
      )
      .orderBy(authSessions.createdAt, sql`rowid`);
    return rows.map(sessionRecord);
  }

  /**
   * Revoke every unrevoked session matching the given predicates, returning
   * how many were revoked. Each public revoke method is one predicate set —
   * the `gt(expiresAt, …)` predicate distinguishes the "active" variants,
   * which skip already-expired sessions instead of stamping them revoked.
   */
  private async revokeSessions(
    ...predicates: (SQL | undefined)[]
  ): Promise<number> {
    const revoked = await this.database.db
      .update(authSessions)
      .set({ revokedAt: nowSeconds() })
      .where(and(isNull(authSessions.revokedAt), ...predicates))
      .returning({ tokenHash: authSessions.tokenHash });
    return revoked.length;
  }

  async revokeActiveSessionForSubject(
    subject: string,
    sessionId: string,
  ): Promise<boolean> {
    const revoked = await this.revokeSessions(
      eq(authSessions.userId, subject),
      eq(authSessions.tokenHash, sessionId),
      gt(authSessions.expiresAt, nowSeconds()),
    );
    return revoked === 1;
  }

  async revokeOtherActiveSessionsForSubject(
    subject: string,
    currentSessionId: string,
  ): Promise<number> {
    return this.revokeSessions(
      eq(authSessions.userId, subject),
      ne(authSessions.tokenHash, currentSessionId),
      gt(authSessions.expiresAt, nowSeconds()),
    );
  }

  async revokeActiveSessionsForSubject(subject: string): Promise<number> {
    return this.revokeSessions(
      eq(authSessions.userId, subject),
      gt(authSessions.expiresAt, nowSeconds()),
    );
  }

  async revokeSessionFromRequest(request: Request): Promise<boolean> {
    const token = getSessionTokenFromRequest(request);
    if (!token) return false;
    return (
      (await this.revokeSessions(
        eq(authSessions.tokenHash, hashToken(token)),
      )) > 0
    );
  }

  async revokeSessionsForSubject(subject: string): Promise<number> {
    return this.revokeSessions(eq(authSessions.userId, subject));
  }
}

function sessionRecord(
  row: typeof authSessions.$inferSelect,
): AuthSessionRecord {
  return {
    id: row.tokenHash,
    subject: row.userId,
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
    ...(row.device ? { device: row.device } : {}),
  };
}

function getSessionTokenFromRequest(request: Request): string | undefined {
  return getCookie(request.headers.get("cookie"), AUTH_SESSION_COOKIE);
}

function getCookie(
  cookieHeader: string | null,
  name: string,
): string | undefined {
  if (!cookieHeader) return undefined;
  for (const cookie of cookieHeader.split(";")) {
    const [rawKey, ...rawValue] = cookie.trim().split("=");
    if (rawKey === name) {
      return rawValue.join("=");
    }
  }
  return undefined;
}
