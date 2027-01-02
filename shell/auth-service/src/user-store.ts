import {
  and,
  eq,
  exists,
  inArray,
  isNotNull,
  like,
  ne,
  notExists,
  or,
  sql,
} from "drizzle-orm";
import { alias } from "drizzle-orm/sqlite-core";
import { createPrefixedId } from "@brains/utils/id";
import type { AuthRuntimeDB, AuthTransaction } from "./runtime-db";
import {
  stepToStatus,
  userStatusMachine,
  type AuthUserStatus,
} from "./user-status-machine";
import {
  authBrainAnchor,
  authPeople,
  authRetiredUsernames,
  authUsers,
  type AuthBrainAnchor,
  type AuthPerson,
  type AuthUser,
} from "./runtime-schema";

/** The auth user with this id; throws when there is none. */
export async function requireAuthUser(
  db: Pick<AuthRuntimeDB, "select">,
  userId: string,
): Promise<AuthUser> {
  const user = await findAuthUser(db, userId);
  if (!user) throw new Error(`Auth user not found: ${userId}`);
  return user;
}

async function findAuthUser(
  db: Pick<AuthRuntimeDB, "select">,
  userId: string,
): Promise<AuthUser | undefined> {
  const [user] = await db
    .select()
    .from(authUsers)
    .where(eq(authUsers.id, userId))
    .limit(1);
  return user;
}

/** What else a change to a person ends, in the same change. */
export type AlongsideUserChange = (
  tx: AuthTransaction,
  before: AuthUser,
  after: AuthUser,
) => Promise<void>;

export type AuthUserRole = AuthUser["role"];
export type { AuthUserStatus } from "./user-status-machine";

export interface CreateAuthPersonInput {
  displayName: string;
}

export interface ConfigureBrainAnchorInput {
  kind: AuthBrainAnchor["kind"];
  displayName: string;
  profileEntityId: string;
  /**
   * When the display name came from the Studio Anchor profile, the profile is
   * authoritative: sync it onto the personal Anchor's person and user rows.
   */
  subjectDisplayName?: string;
}

export interface CreateAuthUserInput {
  displayName: string;
  personId?: string;
  role?: AuthUserRole;
  status?: AuthUserStatus;
  canonicalId?: string;
}

export class AuthUserStore {
  private readonly db: AuthRuntimeDB;
  private firstAdminInitialization: Promise<AuthUser> | undefined;

  constructor(db: AuthRuntimeDB) {
    this.db = db;
  }

  async ensureFirstAdminUser(
    input: { displayName?: string } = {},
  ): Promise<AuthUser> {
    if (this.firstAdminInitialization) return this.firstAdminInitialization;

    const initialization = this.ensureFirstAdminUserTransaction(input);
    this.firstAdminInitialization = initialization;
    try {
      return await initialization;
    } finally {
      if (this.firstAdminInitialization === initialization) {
        this.firstAdminInitialization = undefined;
      }
    }
  }

  private ensureFirstAdminUserTransaction(input: {
    displayName?: string;
  }): Promise<AuthUser> {
    return this.db.transaction(async (tx) => {
      const [existingAdmin] = await tx
        .select()
        .from(authUsers)
        .where(and(eq(authUsers.role, "admin"), eq(authUsers.status, "active")))
        .orderBy(authUsers.createdAt, sql`rowid`)
        .limit(1);
      if (existingAdmin) {
        const [existingAnchor] = await tx
          .select()
          .from(authBrainAnchor)
          .limit(1);
        if (!existingAnchor) {
          const [person] = await tx
            .select()
            .from(authPeople)
            .where(eq(authPeople.id, existingAdmin.personId))
            .limit(1);
          if (!person) {
            throw new Error(`Auth person not found: ${existingAdmin.personId}`);
          }
          await tx.insert(authBrainAnchor).values({
            id: "brain",
            kind: "person",
            subjectId: person.id,
            displayName: person.displayName,
            profileEntityId: person.profileEntityId,
            createdAt: existingAdmin.createdAt,
            updatedAt: existingAdmin.updatedAt,
          });
        }
        return existingAdmin;
      }

      const [existingUser] = await tx.select().from(authUsers).limit(1);
      if (existingUser) {
        throw new Error(
          "Auth users already exist but no active admin user was found",
        );
      }

      const [configuredAnchor] = await tx
        .select({ id: authBrainAnchor.id })
        .from(authBrainAnchor)
        .where(eq(authBrainAnchor.id, "brain"))
        .limit(1);
      const now = Date.now();
      const id = createPrefixedId("usr");
      const personId = createPrefixedId("prsn");
      const displayName = input.displayName ?? "Admin";
      await tx.insert(authPeople).values({
        id: personId,
        displayName,
        profileEntityId: null,
        createdAt: now,
        updatedAt: now,
      });
      const user = {
        id,
        personId,
        displayName,
        role: "admin",
        status: "active",
        canonicalId: canonicalIdForUserId(id),
        username: null,
        createdAt: now,
        updatedAt: now,
      } satisfies typeof authUsers.$inferInsert;
      await tx.insert(authUsers).values(user);
      if (!configuredAnchor) {
        await tx.insert(authBrainAnchor).values({
          id: "brain",
          kind: "person",
          subjectId: personId,
          displayName,
          profileEntityId: null,
          createdAt: now,
          updatedAt: now,
        });
      }
      return user;
    });
  }

  async getBrainAnchor(): Promise<AuthBrainAnchor | undefined> {
    const [anchor] = await this.db.select().from(authBrainAnchor).limit(1);
    return anchor;
  }

  /** Project the config-declared ownership kind into the runtime singleton. */
  async configureBrainAnchor(
    input: ConfigureBrainAnchorInput,
  ): Promise<AuthBrainAnchor | undefined> {
    const displayName = input.displayName.trim();
    if (!displayName) throw new Error("Brain anchor display name is required");

    return this.db.transaction(async (tx) => {
      const [current] = await tx
        .select()
        .from(authBrainAnchor)
        .where(eq(authBrainAnchor.id, "brain"))
        .limit(1);
      const now = Date.now();
      let subjectId: string;

      // Hosted profiles belong only to the configured personal Anchor. Clear
      // stale member projections before applying the current Anchor config.
      await tx
        .update(authPeople)
        .set({ profileEntityId: null, updatedAt: now })
        .where(isNotNull(authPeople.profileEntityId));

      if (input.kind === "person") {
        const currentPersonId =
          current?.kind === "person" ? current.subjectId : undefined;
        const activeAdmins = await tx
          .select()
          .from(authUsers)
          .where(
            and(eq(authUsers.role, "admin"), eq(authUsers.status, "active")),
          )
          .orderBy(authUsers.createdAt, sql`rowid`);
        const anchorAdmin =
          activeAdmins.find((user) => user.personId === currentPersonId) ??
          activeAdmins[0];
        if (!anchorAdmin) return undefined;
        subjectId = anchorAdmin.personId;
        const subjectDisplayName = input.subjectDisplayName?.trim();
        await tx
          .update(authPeople)
          .set({
            profileEntityId: input.profileEntityId,
            ...(subjectDisplayName ? { displayName: subjectDisplayName } : {}),
            updatedAt: now,
          })
          .where(eq(authPeople.id, subjectId));
        if (subjectDisplayName) {
          await tx
            .update(authUsers)
            .set({ displayName: subjectDisplayName, updatedAt: now })
            .where(eq(authUsers.personId, subjectId));
        }
      } else {
        subjectId =
          current?.kind === "collective"
            ? current.subjectId
            : createPrefixedId("coll");
      }

      const [anchor] = await tx
        .insert(authBrainAnchor)
        .values({
          id: "brain",
          kind: input.kind,
          subjectId,
          displayName,
          profileEntityId: input.profileEntityId,
          createdAt: current?.createdAt ?? now,
          updatedAt: now,
        })
        .onConflictDoUpdate({
          target: authBrainAnchor.id,
          set: {
            kind: input.kind,
            subjectId,
            displayName,
            profileEntityId: input.profileEntityId,
            updatedAt: now,
          },
        })
        .returning();
      return anchor;
    });
  }

  async createPerson(input: CreateAuthPersonInput): Promise<AuthPerson> {
    const now = Date.now();
    const person = {
      id: createPrefixedId("prsn"),
      displayName: input.displayName,
      profileEntityId: null,
      createdAt: now,
      updatedAt: now,
    } satisfies typeof authPeople.$inferInsert;
    await this.db.insert(authPeople).values(person);
    return person;
  }

  async getPerson(personId: string): Promise<AuthPerson | undefined> {
    const [person] = await this.db
      .select()
      .from(authPeople)
      .where(eq(authPeople.id, personId))
      .limit(1);
    return person;
  }

  /** When a part of it fails, nobody is created. */
  async createUser(
    input: CreateAuthUserInput,
    alongside?: (tx: AuthTransaction, created: AuthUser) => Promise<void>,
  ): Promise<AuthUser> {
    return this.db.transaction(async (tx) => {
      const now = Date.now();
      const id = createPrefixedId("usr");
      const personId = input.personId ?? createPrefixedId("prsn");

      if (input.personId) {
        const [person] = await tx
          .select({ id: authPeople.id })
          .from(authPeople)
          .where(eq(authPeople.id, input.personId))
          .limit(1);
        if (!person)
          throw new Error(`Auth person not found: ${input.personId}`);
      } else {
        await tx.insert(authPeople).values({
          id: personId,
          displayName: input.displayName,
          profileEntityId: null,
          createdAt: now,
          updatedAt: now,
        });
      }

      const user = {
        id,
        personId,
        displayName: input.displayName,
        role: input.role ?? "public",
        status: input.status ?? "active",
        canonicalId: input.canonicalId ?? canonicalIdForUserId(id),
        username: null,
        createdAt: now,
        updatedAt: now,
      } satisfies typeof authUsers.$inferInsert;
      await tx.insert(authUsers).values(user);
      await alongside?.(tx, user);
      return user;
    });
  }

  async listUsers(): Promise<AuthUser[]> {
    return this.db
      .select()
      .from(authUsers)
      .orderBy(authUsers.createdAt, sql`rowid`);
  }

  async listPeople(): Promise<AuthPerson[]> {
    return this.db
      .select()
      .from(authPeople)
      .orderBy(authPeople.createdAt, sql`rowid`);
  }

  getUser(userId: string): Promise<AuthUser | undefined> {
    return findAuthUser(this.db, userId);
  }

  /**
   * The user with a username, assigning one on first use. A username is
   * derived from the display name once and never changes afterward, so a
   * homeserver that keys accounts on it keeps the same account through a
   * rename. One that a deleted person had is not given out again: the account
   * it names is still theirs.
   */
  async ensureUsername(userId: string): Promise<AuthUser | undefined> {
    return this.db.transaction(async (tx) => {
      const user = await findAuthUser(tx, userId);
      if (!user || user.username) return user;

      const base = usernameBase(user.displayName);
      const taken = new Set(
        (
          await tx
            .select({ username: authUsers.username })
            .from(authUsers)
            .where(like(authUsers.username, `${base}%`))
            .union(
              tx
                .select({ username: authRetiredUsernames.username })
                .from(authRetiredUsernames)
                .where(like(authRetiredUsernames.username, `${base}%`)),
            )
        ).flatMap((row) => (row.username ? [row.username] : [])),
      );
      // One more candidate than there are taken names, so one is free.
      const username = Array.from({ length: taken.size + 1 }, (_, index) =>
        index === 0 ? base : `${base}-${index + 1}`,
      ).find((candidate) => !taken.has(candidate));
      if (!username) throw new Error("No free username");

      const [updated] = await tx
        .update(authUsers)
        .set({ username, updatedAt: Date.now() })
        .where(
          and(eq(authUsers.id, userId), sql`${authUsers.username} IS NULL`),
        )
        .returning();
      return updated ?? (await findAuthUser(tx, userId));
    });
  }

  /**
   * Go by the name a person's account with a client has, when it is not the
   * one they were given: that one named an account of somebody else's, so
   * nobody gets it. When a part of it fails, they keep the one they had.
   */
  async adoptUsername(
    userId: string,
    username: string,
    alongside: (tx: AuthTransaction) => Promise<void>,
  ): Promise<void> {
    await this.db.transaction(async (tx) => {
      const user = await requireAuthUser(tx, userId);
      const [retired] = await tx
        .select()
        .from(authRetiredUsernames)
        .where(eq(authRetiredUsernames.username, username));
      if (retired) throw new Error("The username was another person's");
      await tx
        .update(authUsers)
        .set({ username, updatedAt: Date.now() })
        .where(eq(authUsers.id, userId));
      await retireUsername(tx, user);
      await alongside(tx);
    });
  }

  async updateDisplayName(
    userId: string,
    displayName: string,
  ): Promise<AuthUser> {
    const normalized = displayName.trim();
    if (!normalized) throw new Error("Display name is required");

    return this.db.transaction(async (tx) => {
      const [updated] = await tx
        .update(authUsers)
        .set({ displayName: normalized, updatedAt: Date.now() })
        .where(and(eq(authUsers.id, userId), eq(authUsers.status, "active")))
        .returning();
      if (!updated) throw new Error("Active auth account not found");

      await tx
        .update(authPeople)
        .set({ displayName: normalized, updatedAt: updated.updatedAt })
        .where(eq(authPeople.id, updated.personId));
      return updated;
    });
  }

  async getUserByPersonId(personId: string): Promise<AuthUser | undefined> {
    const [user] = await this.db
      .select()
      .from(authUsers)
      .where(eq(authUsers.personId, personId))
      .limit(1);
    return user;
  }

  /** When a part of it fails, the person keeps the role they had. */
  updateUserRole(
    userId: string,
    role: AuthUserRole,
    alongside?: AlongsideUserChange,
  ): Promise<AuthUser> {
    return this.applyGuardedUserMutation(
      userId,
      { kind: "role", value: role },
      alongside,
    );
  }

  /** When a part of it fails, the person keeps the status they had. */
  updateUserStatus(
    userId: string,
    status: AuthUserStatus,
    alongside?: AlongsideUserChange,
  ): Promise<AuthUser> {
    return this.applyGuardedUserMutation(
      userId,
      { kind: "status", value: status },
      alongside,
    );
  }

  /** When a part of it fails, nobody is deleted. */
  async deleteSuspendedUser(
    userId: string,
    alongside?: (tx: AuthTransaction, deleted: AuthUser) => Promise<void>,
  ): Promise<AuthUser> {
    return this.db.transaction(async (tx) => {
      const [existing] = await tx
        .select()
        .from(authUsers)
        .where(eq(authUsers.id, userId))
        .limit(1);
      if (!existing) throw new Error(`Auth user not found: ${userId}`);
      if (existing.status !== "suspended") {
        throw new Error("Only suspended auth users can be deleted");
      }

      const [anchor] = await tx
        .select({
          kind: authBrainAnchor.kind,
          subjectId: authBrainAnchor.subjectId,
        })
        .from(authBrainAnchor)
        .where(eq(authBrainAnchor.id, "brain"))
        .limit(1);
      if (anchor?.kind === "person" && anchor.subjectId === existing.personId) {
        throw new Error("The personal brain anchor cannot be deleted");
      }

      const [deleted] = await tx
        .delete(authUsers)
        .where(and(eq(authUsers.id, userId), eq(authUsers.status, "suspended")))
        .returning();
      if (!deleted) {
        throw new Error("Only suspended auth users can be deleted");
      }
      await tx.delete(authPeople).where(eq(authPeople.id, existing.personId));
      await retireUsername(tx, deleted);
      await alongside?.(tx, deleted);
      return deleted;
    });
  }

  private async applyGuardedUserMutation(
    userId: string,
    mutation:
      | { kind: "role"; value: AuthUserRole }
      | { kind: "status"; value: AuthUserStatus },
    alongside: AlongsideUserChange | undefined,
  ): Promise<AuthUser> {
    const existing = await requireAuthUser(this.db, userId);
    const currentValue =
      mutation.kind === "role" ? existing.role : existing.status;
    if (currentValue === mutation.value) return existing;
    if (mutation.kind === "role" && existing.status === "suspended") {
      throw new Error("Suspended auth users cannot change roles");
    }

    const relaxing =
      mutation.kind === "role"
        ? mutation.value === "admin"
        : mutation.value === "active";
    const otherUsers = alias(authUsers, "other_active_admin_users");
    const isPersonalAnchor = this.db
      .select({ subjectId: authBrainAnchor.subjectId })
      .from(authBrainAnchor)
      .where(
        and(
          eq(authBrainAnchor.id, "brain"),
          eq(authBrainAnchor.kind, "person"),
          eq(authBrainAnchor.subjectId, authUsers.personId),
        ),
      );
    const hasOtherActiveAdmin = this.db
      .select({ id: otherUsers.id })
      .from(otherUsers)
      .where(
        and(
          ne(otherUsers.id, userId),
          eq(otherUsers.role, "admin"),
          eq(otherUsers.status, "active"),
        ),
      );
    const step =
      mutation.kind === "status"
        ? userStatusMachine.steps[stepToStatus[mutation.value]]
        : undefined;
    const values =
      mutation.kind === "role"
        ? { role: mutation.value }
        : { status: mutation.value };

    const changed = await this.db.transaction(async (tx) => {
      const before = await requireAuthUser(tx, userId);
      const [after] = await tx
        .update(authUsers)
        .set({ ...values, updatedAt: Date.now() })
        .where(
          and(
            eq(authUsers.id, userId),
            step
              ? inArray(authUsers.status, step.from)
              : ne(authUsers.status, "suspended"),
            relaxing ? undefined : notExists(isPersonalAnchor),
            relaxing
              ? undefined
              : or(
                  ne(authUsers.role, "admin"),
                  ne(authUsers.status, "active"),
                  exists(hasOtherActiveAdmin),
                ),
          ),
        )
        .returning();
      if (after) await alongside?.(tx, before, after);
      return after;
    });
    if (changed) return changed;

    const updated = await requireAuthUser(this.db, userId);
    const updatedValue =
      mutation.kind === "role" ? updated.role : updated.status;
    if (updatedValue !== mutation.value) {
      if (mutation.kind === "role" && updated.status === "suspended") {
        throw new Error("Suspended auth users cannot change roles");
      }
      await this.throwAdminInvariantError(existing);
    }
    return updated;
  }

  private async throwAdminInvariantError(user: AuthUser): Promise<never> {
    const anchor = await this.getBrainAnchor();
    if (anchor?.kind === "person" && anchor.subjectId === user.personId) {
      throw new Error("Cannot remove the personal brain anchor's admin access");
    }
    throw new Error("Cannot remove the last active admin user");
  }
}

async function retireUsername(
  tx: AuthTransaction,
  { username }: AuthUser,
): Promise<void> {
  if (!username) return;
  await tx
    .insert(authRetiredUsernames)
    .values({ username, retiredAt: Date.now() })
    .onConflictDoNothing();
}

const USERNAME_MAX_LENGTH = 32;

/**
 * Lowercase ASCII letters, digits and single hyphens. Leaving out `.`, `_`
 * and the other characters a Matrix localpart allows keeps names such as
 * `_brain` free for service accounts, which no person can then claim.
 */
function usernameBase(displayName: string): string {
  const slug = displayName
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, USERNAME_MAX_LENGTH)
    .replace(/-+$/g, "");
  return slug || "user";
}

function canonicalIdForUserId(userId: string): string {
  return `user:${userId.slice("usr_".length)}`;
}
