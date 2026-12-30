import { randomUUID } from "node:crypto";
import { getCookie, hostCookieName } from "./host-cookies";
import { isSecureRequest } from "./secure-request";
import { hashToken } from "./token-hash";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import {
  and,
  eq,
  exists,
  gt,
  isNotNull,
  isNull,
  lte,
  ne,
  sql,
  type SQL,
} from "drizzle-orm";
import type { AnySQLiteColumn } from "drizzle-orm/sqlite-core";
import { nowSeconds } from "@brains/utils/date";
import type {
  AuthRuntimeDatabase,
  AuthRuntimeDB,
  AuthRuntimeWriter,
} from "./runtime-db";
import { authSessions, authUsers } from "./runtime-schema";
import {
  allOf,
  inStates,
  timedStates,
  type StoredStates,
} from "./stored-state";
import { describeUserAgent } from "./user-agent";

const SESSION_TTL_SECONDS = 12 * 60 * 60;
// This cookie cannot sign in. It lets a successful passkey login carry a
// device's notification preference across ordinary session expiry.
const NOTIFICATION_COOKIE = "__Host-brains_notifications";
const NOTIFICATION_TTL_SECONDS = 365 * 24 * 60 * 60;

export type AuthSessionState = "active" | "expired" | "revoked";

/** One browser's sign-in. Revoking it, unlike its expiry, ends reminders too. */
export const sessionMachine: StateMachine<
  AuthSessionState,
  "expire" | "revoke"
> = defineStateMachine({
  name: "session",
  initial: ["active"],
  states: ["active", "expired", "revoked"],
  steps: {
    expire: { from: ["active"], to: "expired" },
    revoke: { from: ["active", "expired"], to: "revoked" },
  },
});

const { ended: revoked, ...openSessions } = timedStates({
  endedAt: authSessions.revokedAt,
  expiresAt: authSessions.expiresAt,
});
const storedSessions: StoredStates<AuthSessionState> = {
  ...openSessions,
  revoked,
};

export type NotificationDeviceState = "none" | "live" | "lapsed";

/** Whether the browser of a session gets reminders. */
export const notificationDeviceMachine: StateMachine<
  NotificationDeviceState,
  "enable" | "lapse" | "disconnect"
> = defineStateMachine({
  name: "notification device",
  initial: ["none", "live"],
  states: ["none", "live", "lapsed"],
  steps: {
    enable: { from: ["none", "live", "lapsed"], to: "live" },
    lapse: { from: ["live"], to: "lapsed" },
    /** Turned off, signed out, or moved to this browser's next session. */
    disconnect: { from: ["live", "lapsed"], to: "none" },
  },
});

const storedDevices: StoredStates<NotificationDeviceState> = {
  none: () => isNull(authSessions.notificationDevice),
  live: (now) =>
    allOf(
      isNotNull(authSessions.notificationDevice),
      gt(authSessions.notificationUntil, now),
    ),
  lapsed: (now) =>
    allOf(
      isNotNull(authSessions.notificationDevice),
      sql`(${isNull(authSessions.notificationUntil)} or ${lte(authSessions.notificationUntil, now)})`,
    ),
};

/** Where the notification device of a session's row stands. */
function notificationDeviceState(
  row: { deviceId: string | null; until: number | null },
  now: number,
): NotificationDeviceState {
  if (row.deviceId === null) return "none";
  return row.until !== null && row.until > now ? "live" : "lapsed";
}

/** What the columns hold for a session without a notification device. */
const NO_DEVICE = { notificationDevice: null, notificationUntil: null };

function isActive(): SQL {
  return inStates(storedSessions, ["active"], nowSeconds());
}

/** Signed in, or past that and still getting reminders. */
function hasBrowserAccess(): SQL {
  const now = nowSeconds();
  return sql`(${gt(authSessions.expiresAt, now)} or ${inStates(storedDevices, ["live"], now)})`;
}

/** Revokes the sessions that match, with their devices, and lists them. */
export function revokeSessions(
  writer: AuthRuntimeWriter,
  which: SQL,
  now: number,
): Promise<{ expiresAt: number }[]> {
  return writer
    .update(authSessions)
    .set({ revokedAt: now, ...NO_DEVICE })
    .where(
      and(
        which,
        inStates(storedSessions, sessionMachine.steps.revoke.from, now),
      ),
    )
    .returning({ expiresAt: authSessions.expiresAt });
}

/** Whether a session was not revoked, expired or not, as a condition. */
export function isUnrevokedSession(
  db: AuthRuntimeDB,
  sessionId: AnySQLiteColumn,
): SQL {
  return exists(
    db
      .select({ id: authSessions.tokenHash })
      .from(authSessions)
      .where(
        and(
          eq(authSessions.tokenHash, sessionId),
          isNull(authSessions.revokedAt),
        ),
      ),
  );
}

/** Whether a session has neither ended nor expired, as a condition. */
export function isLiveSession(db: AuthRuntimeDB, sessionId: string): SQL {
  return exists(
    db
      .select({ id: authSessions.tokenHash })
      .from(authSessions)
      .where(and(eq(authSessions.tokenHash, sessionId), isActive())),
  );
}

export interface NotificationDevice {
  deviceId: string | null;
  cookie?: string;
}
const AUTH_SESSION_COOKIE = "brains_auth_session";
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
  /** False only for a sign-in on plain http://localhost. */
  secure?: boolean;
  /** The signing-in request's User-Agent; only a short label from it is kept. */
  userAgent?: string | null;
  /** Only after successful browser authentication, never to authenticate. */
  browserRequest?: Request;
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
  /** Pass a transaction to end them with the change they depend on. */
  revokeSessionsForSubject(
    subject: string,
    writer?: AuthRuntimeWriter,
  ): Promise<number>;
}

function sessionCookie(
  token: string,
  expiresAt: number,
  secure: boolean,
): string {
  return `${hostCookieName(AUTH_SESSION_COOKIE, secure)}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${Math.max(
    0,
    expiresAt - nowSeconds(),
  )}${secure ? "; Secure" : ""}`;
}

function clearSessionCookie(name: string, secure: boolean): string {
  return `${name}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${
    secure ? "; Secure" : ""
  }`;
}

export function clearAuthSessionCookie(secure: boolean): string {
  return clearSessionCookie(
    hostCookieName(AUTH_SESSION_COOKIE, secure),
    secure,
  );
}

export function clearNotificationCookie(
  request: Request,
  headers: Headers,
): void {
  if (notificationHash(request))
    headers.append("Set-Cookie", clearSessionCookie(NOTIFICATION_COOKIE, true));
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
    const session = await this.insertSession(subject, options);
    if (!session) throw new Error("The session could not be created");
    return session;
  }

  /**
   * Creates a session only while the condition holds, checked in the same
   * write transaction: what ends the condition also ends this session, or
   * comes first and there is none.
   */
  createSessionWhile(
    subject: string,
    condition: SQL,
    options: CreateAuthSessionOptions = {},
  ): Promise<CreateAuthSessionResult | undefined> {
    return this.insertSession(subject, options, condition);
  }

  private async insertSession(
    subject: string,
    options: CreateAuthSessionOptions,
    condition?: SQL,
  ): Promise<CreateAuthSessionResult | undefined> {
    const token = `sess_${randomUUID()}`;
    const createdAt = nowSeconds();
    const expiresAt = createdAt + SESSION_TTL_SECONDS;
    const row = {
      tokenHash: hashToken(token),
      userId: subject,
      expiresAt,
      revokedAt: null,
      createdAt,
      device: describeUserAgent(options.userAgent ?? "") ?? null,
    };
    const device =
      options.browserRequest && notificationHash(options.browserRequest);
    if (!device && !condition)
      await this.database.db.insert(authSessions).values(row);
    else {
      const created = await this.database.db.transaction(async (tx) => {
        if (condition) {
          const [holds] = await tx
            .select({ id: authUsers.id })
            .from(authUsers)
            .where(and(eq(authUsers.id, subject), condition));
          if (!holds) return false;
        }
        if (!device) {
          await tx.insert(authSessions).values(row);
          return true;
        }
        // Move, never copy. Signing into another account disconnects the old
        // recipient instead of transferring consent to the new account.
        const [previous] = await tx
          .update(authSessions)
          .set({ notificationDevice: null })
          .where(
            and(
              eq(authSessions.notificationDevice, device),
              isNull(authSessions.revokedAt),
              inStates(storedDevices, ["live"], createdAt),
            ),
          )
          .returning({
            userId: authSessions.userId,
            until: authSessions.notificationUntil,
          });
        await tx.insert(authSessions).values(
          previous?.userId === subject
            ? {
                ...row,
                notificationDevice: device,
                notificationUntil: previous.until,
              }
            : row,
        );
        return true;
      });
      if (!created) return undefined;
    }
    return {
      subject,
      cookie: sessionCookie(token, expiresAt, options.secure ?? true),
      expiresAt,
    };
  }

  async getSessionFromRequest(
    request: Request,
  ): Promise<AuthSessionRecord | undefined> {
    const token = getSessionTokenFromRequest(request);
    return token ? this.getSessionById(hashToken(token)) : undefined;
  }

  async getSessionById(id: string): Promise<AuthSessionRecord | undefined> {
    const [row] = await this.database.db
      .select()
      .from(authSessions)
      .where(and(eq(authSessions.tokenHash, id), isActive()))
      .limit(1);
    return row ? sessionRecord(row) : undefined;
  }

  async notificationDevice(
    request: Request,
    userId: string,
    action: "status" | "enable" | "disable",
  ): Promise<NotificationDevice | undefined> {
    const session = getSessionTokenFromRequest(request);
    if (!session) return undefined;
    const current = and(
      eq(authSessions.tokenHash, hashToken(session)),
      eq(authSessions.userId, userId),
      isActive(),
    );
    const [row] = await this.database.db
      .select({
        deviceId: authSessions.notificationDevice,
        until: authSessions.notificationUntil,
      })
      .from(authSessions)
      .where(current);
    if (!row) return undefined;
    const state = notificationDeviceState(row, nowSeconds());
    if (action === "status")
      return { deviceId: state === "live" ? row.deviceId : null };
    const step = action === "enable" ? "enable" : "disconnect";
    const token = step === "enable" ? `notify_${randomUUID()}` : null;
    const deviceId = token ? hashToken(token) : null;
    if (notificationDeviceMachine.can(state, step)) {
      const updated = await this.database.db
        .update(authSessions)
        .set(
          deviceId
            ? {
                notificationDevice: deviceId,
                notificationUntil: nowSeconds() + NOTIFICATION_TTL_SECONDS,
              }
            : NO_DEVICE,
        )
        .where(current)
        .returning({ id: authSessions.tokenHash });
      if (!updated.length) return undefined;
    }
    return {
      deviceId: deviceId ?? row.deviceId,
      cookie: token
        ? `${NOTIFICATION_COOKIE}=${token}; Path=/; HttpOnly; Secure; SameSite=Lax; Max-Age=${NOTIFICATION_TTL_SECONDS}`
        : clearSessionCookie(NOTIFICATION_COOKIE, true),
    };
  }

  /** Session expiration blocks every authenticated read, not delivery of a
   * generic reminder. Revocation, unlike expiry, ends both. */
  async ownsNotificationDevice(
    userId: string,
    deviceId: string,
  ): Promise<boolean> {
    const rows = await this.database.db
      .select({ userId: authSessions.userId })
      .from(authSessions)
      .where(
        and(
          eq(authSessions.notificationDevice, deviceId),
          eq(authSessions.userId, userId),
          isNull(authSessions.revokedAt),
          inStates(storedDevices, ["live"], nowSeconds()),
        ),
      );
    return rows.length === 1;
  }

  async listAccountSessionsForSubject(
    subject: string,
  ): Promise<AuthSessionRecord[]> {
    const rows = await this.database.db
      .select()
      .from(authSessions)
      .where(
        and(
          eq(authSessions.userId, subject),
          isNull(authSessions.revokedAt),
          hasBrowserAccess(),
        ),
      )
      .orderBy(authSessions.createdAt, sql`rowid`);
    return rows.map(sessionRecord);
  }

  async revokeAccountSessionForSubject(
    subject: string,
    sessionId: string,
  ): Promise<boolean> {
    const revoked = await revokeSessions(
      this.database.db,
      allOf(
        eq(authSessions.userId, subject),
        eq(authSessions.tokenHash, sessionId),
        hasBrowserAccess(),
      ),
      nowSeconds(),
    );
    return revoked.length === 1;
  }

  async revokeOtherActiveSessionsForSubject(
    subject: string,
    currentSessionId: string,
  ): Promise<number> {
    return this.endBrowserAccess(subject, currentSessionId);
  }

  async revokeActiveSessionsForSubject(subject: string): Promise<number> {
    return this.endBrowserAccess(subject);
  }

  private async endBrowserAccess(
    subject: string,
    except?: string,
  ): Promise<number> {
    const now = nowSeconds();
    const theirs = allOf(eq(authSessions.userId, subject), hasBrowserAccess());
    const rows = await revokeSessions(
      this.database.db,
      except ? allOf(theirs, ne(authSessions.tokenHash, except)) : theirs,
      now,
    );
    // The account UI counts active sessions only, not expired device grants.
    return rows.filter((row) => row.expiresAt > now).length;
  }

  async revokeSessionFromRequest(request: Request): Promise<boolean> {
    // An explicit logout still disconnects this browser after its login expired.
    const device = notificationHash(request);
    if (device)
      await this.database.db
        .update(authSessions)
        .set(NO_DEVICE)
        .where(
          allOf(
            eq(authSessions.notificationDevice, device),
            inStates(
              storedDevices,
              notificationDeviceMachine.steps.disconnect.from,
              nowSeconds(),
            ),
          ),
        );
    const token = getSessionTokenFromRequest(request);
    if (!token) return false;
    const revoked = await revokeSessions(
      this.database.db,
      eq(authSessions.tokenHash, hashToken(token)),
      nowSeconds(),
    );
    return revoked.length > 0;
  }

  async revokeSessionsForSubject(
    subject: string,
    writer: AuthRuntimeWriter = this.database.db,
  ): Promise<number> {
    const revoked = await revokeSessions(
      writer,
      eq(authSessions.userId, subject),
      nowSeconds(),
    );
    return revoked.length;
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

function notificationHash(request: Request): string | undefined {
  const token = getCookie(request.headers.get("cookie"), NOTIFICATION_COOKIE);
  return token ? hashToken(token) : undefined;
}

function getSessionTokenFromRequest(request: Request): string | undefined {
  const cookies = request.headers.get("cookie");
  if (!cookies) return undefined;
  return getCookie(
    cookies,
    hostCookieName(AUTH_SESSION_COOKIE, isSecureRequest(request)),
  );
}
