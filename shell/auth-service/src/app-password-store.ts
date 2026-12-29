import { randomBytes, timingSafeEqual } from "node:crypto";
import type { AuthAppPasswordAccess } from "@brains/contracts";
import { nowSeconds } from "@brains/utils/date";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import { and, desc, eq, isNotNull, isNull, type SQL } from "drizzle-orm";
import type { AuthRuntimeDatabase, AuthRuntimeWriter } from "./runtime-db";
import { authAppPasswords, authUsers } from "./runtime-schema";
import { isLiveSession } from "./session-store";
import {
  allOf,
  inStates,
  timedStates,
  type StoredStates,
} from "./stored-state";
import { hashToken } from "./token-hash";

export const APP_PASSWORD_TTL_SECONDS: number = 365 * 24 * 60 * 60;
const APP_PASSWORD_USERNAME_PREFIX = "dav-";

export type AppPasswordState = "unused" | "used" | "expired" | "revoked";

/**
 * A password one client signs in with. Its owner's standing is not part of
 * it: while they are suspended the principal service refuses every one.
 */
export const appPasswordMachine: StateMachine<
  AppPasswordState,
  "use" | "expire" | "revoke"
> = defineStateMachine({
  name: "app password",
  initial: ["unused"],
  states: ["unused", "used", "expired", "revoked"],
  steps: {
    use: { from: ["unused", "used"], to: "used" },
    expire: { from: ["unused", "used"], to: "expired" },
    revoke: { from: ["unused", "used", "expired"], to: "revoked" },
  },
});

const timedPasswords = timedStates({
  endedAt: authAppPasswords.revokedAt,
  expiresAt: authAppPasswords.expiresAt,
});
const storedAppPasswords: StoredStates<AppPasswordState> = {
  unused: (now) =>
    allOf(timedPasswords.active(now), isNull(authAppPasswords.lastUsedAt)),
  used: (now) =>
    allOf(timedPasswords.active(now), isNotNull(authAppPasswords.lastUsedAt)),
  expired: timedPasswords.expired,
  revoked: timedPasswords.ended,
};

/** Revokes the app passwords that match, and counts those it revoked. */
export async function revokeAppPasswords(
  writer: AuthRuntimeWriter,
  which: SQL,
  now: number,
): Promise<number> {
  const revoked = await writer
    .update(authAppPasswords)
    .set({ revokedAt: now })
    .where(
      and(
        which,
        inStates(storedAppPasswords, appPasswordMachine.steps.revoke.from, now),
      ),
    )
    .returning({ id: authAppPasswords.id });
  return revoked.length;
}

/** The username a client sends with an app password. */
export function appPasswordUsername(id: string): string {
  return `${APP_PASSWORD_USERNAME_PREFIX}${id}`;
}

export interface AppPasswordRecord {
  id: string;
  userId: string;
  label: string;
  access: AuthAppPasswordAccess;
  createdAt: number;
  expiresAt: number;
  lastUsedAt?: number;
}

export interface CreateAppPasswordInput {
  userId: string;
  label: string;
  access: AuthAppPasswordAccess;
  /** The session that asks: once it has ended, no password is made. */
  sessionId?: string;
}

/** The only moment the password exists in the clear. */
export interface IssuedAppPassword {
  username: string;
  password: string;
  record: AppPasswordRecord;
}

export interface ResolvedAppPassword {
  record: AppPasswordRecord;
  /** True the first time this password authenticates a request. */
  firstUse: boolean;
}

export interface AppPasswordPersistence {
  create(input: CreateAppPasswordInput): Promise<IssuedAppPassword>;
  /** A person's passwords that are not revoked, newest first; expired ones included. */
  list(userId: string): Promise<AppPasswordRecord[]>;
  revoke(userId: string, id: string): Promise<boolean>;
  /** Ends every app password the person has. */
  revokeAll(userId: string, writer?: AuthRuntimeWriter): Promise<number>;
  resolve(
    username: string,
    password: string,
  ): Promise<ResolvedAppPassword | undefined>;
}

/**
 * Usernames and passwords for clients that can only send HTTP Basic
 * credentials. Both halves are generated, so the password is never one a
 * person chose and only its hash is stored.
 */
export class RuntimeAppPasswordStore implements AppPasswordPersistence {
  private readonly database: AuthRuntimeDatabase;
  private readonly now: () => number;

  constructor(database: AuthRuntimeDatabase, now: () => number = nowSeconds) {
    this.database = database;
    this.now = now;
  }

  async create(input: CreateAppPasswordInput): Promise<IssuedAppPassword> {
    const password = randomBytes(32).toString("base64url");
    const createdAt = this.now();
    const record: AppPasswordRecord = {
      id: randomBytes(9).toString("base64url"),
      userId: input.userId,
      label: input.label,
      access: input.access,
      createdAt,
      expiresAt: createdAt + APP_PASSWORD_TTL_SECONDS,
    };
    const { sessionId } = input;
    await this.database.db.transaction(async (tx) => {
      if (sessionId !== undefined) {
        const [live] = await tx
          .select({ id: authUsers.id })
          .from(authUsers)
          .where(
            and(
              eq(authUsers.id, input.userId),
              isLiveSession(this.database.db, sessionId),
            ),
          );
        if (!live) throw new Error("You are no longer signed in");
      }
      await tx
        .insert(authAppPasswords)
        .values({ ...record, secretHash: hashToken(password) });
    });
    return {
      username: appPasswordUsername(record.id),
      password,
      record,
    };
  }

  async list(userId: string): Promise<AppPasswordRecord[]> {
    const rows = await this.database.db
      .select()
      .from(authAppPasswords)
      .where(
        and(
          eq(authAppPasswords.userId, userId),
          isNull(authAppPasswords.revokedAt),
        ),
      )
      .orderBy(desc(authAppPasswords.createdAt), desc(authAppPasswords.id));
    return rows.map(recordFromRow);
  }

  async revoke(userId: string, id: string): Promise<boolean> {
    const revoked = await revokeAppPasswords(
      this.database.db,
      allOf(eq(authAppPasswords.id, id), eq(authAppPasswords.userId, userId)),
      this.now(),
    );
    return revoked > 0;
  }

  async revokeAll(
    userId: string,
    writer: AuthRuntimeWriter = this.database.db,
  ): Promise<number> {
    return revokeAppPasswords(
      writer,
      eq(authAppPasswords.userId, userId),
      this.now(),
    );
  }

  async resolve(
    username: string,
    password: string,
  ): Promise<ResolvedAppPassword | undefined> {
    if (!username.startsWith(APP_PASSWORD_USERNAME_PREFIX)) return undefined;
    const id = username.slice(APP_PASSWORD_USERNAME_PREFIX.length);

    const now = this.now();
    const usable = and(
      eq(authAppPasswords.id, id),
      inStates(storedAppPasswords, appPasswordMachine.steps.use.from, now),
    );
    const [row] = await this.database.db
      .select()
      .from(authAppPasswords)
      .where(usable)
      .limit(1);
    if (!row || !sameHash(row.secretHash, hashToken(password))) {
      return undefined;
    }

    const [used] = await this.database.db
      .update(authAppPasswords)
      .set({ lastUsedAt: now })
      .where(usable)
      .returning({ id: authAppPasswords.id });
    // Revoked since it was read.
    if (!used) return undefined;
    return {
      record: { ...recordFromRow(row), lastUsedAt: now },
      firstUse: row.lastUsedAt === null,
    };
  }
}

function sameHash(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}

function recordFromRow(
  row: typeof authAppPasswords.$inferSelect,
): AppPasswordRecord {
  return {
    id: row.id,
    userId: row.userId,
    label: row.label,
    access: row.access,
    createdAt: row.createdAt,
    expiresAt: row.expiresAt,
    ...(row.lastUsedAt !== null ? { lastUsedAt: row.lastUsedAt } : {}),
  };
}
