import { afterEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { sql } from "drizzle-orm";
import { RuntimeAppPasswordStore } from "../src/app-password-store";
import { AuthAuditStore } from "../src/audit-store";
import { AuthRuntimeDatabase } from "../src/runtime-db";
import { AuthUserManagementService } from "../src/user-management-service";
import { AuthUserStore } from "../src/user-store";

const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

async function withService(
  run: (harness: {
    service: AuthUserManagementService;
    users: AuthUserStore;
    audit: AuthAuditStore;
    appPasswords: RuntimeAppPasswordStore;
    database: AuthRuntimeDatabase;
  }) => Promise<void>,
): Promise<void> {
  const storageDir = await mkdtemp(join(tmpdir(), "brains-user-management-"));
  tempDirs.push(storageDir);
  const database = new AuthRuntimeDatabase({ storageDir });
  await database.start();
  try {
    const users = new AuthUserStore(database.db);
    const audit = new AuthAuditStore(database.db);
    const appPasswords = new RuntimeAppPasswordStore(database);
    await users.ensureFirstAdminUser();
    const service = new AuthUserManagementService({
      users,
      audit,
      sessions: { revokeSessionsForSubject: async (): Promise<number> => 0 },
      refreshTokens: { revokeTokensForSubject: async (): Promise<number> => 0 },
      authCodes: { revokeCodesForSubject: async (): Promise<number> => 0 },
      appPasswords,
      endPendingBrainSignIns: (): void => {},
    });
    await run({ service, users, audit, appPasswords, database });
  } finally {
    await database.stop();
  }
}

/** The access log takes no entries, as when the disk is full. */
async function refuseAuditEvents(database: AuthRuntimeDatabase): Promise<void> {
  await database.db.run(
    sql`CREATE TRIGGER refuse_audit BEFORE INSERT ON auth_audit_events
        BEGIN SELECT RAISE(ABORT, 'no room for the entry'); END`,
  );
}

describe("AuthUserManagementService", () => {
  it("ends a person's app passwords with their suspension, for good", async () => {
    await withService(async ({ service, appPasswords, audit }) => {
      const member = await service.createUser({
        displayName: "Member",
        role: "trusted",
      });
      const issued = await appPasswords.create({
        userId: member.id,
        label: "Laptop",
        access: "read",
      });

      await service.updateStatus(member.id, "suspended");
      expect(await appPasswords.list(member.id)).toEqual([]);

      await service.updateStatus(member.id, "active");
      expect(
        await appPasswords.resolve(issued.username, issued.password),
      ).toBeUndefined();
      expect(await audit.list()).toContainEqual(
        expect.objectContaining({
          action: "auth.user.status_updated",
          metadata: {
            from: "active",
            to: "suspended",
            revokedAppPasswords: 1,
          },
        }),
      );
    });
  });

  it("ends the app passwords of someone suspended before they were ended with it", async () => {
    await withService(async ({ service, users, appPasswords }) => {
      const member = await service.createUser({ displayName: "Member" });
      const issued = await appPasswords.create({
        userId: member.id,
        label: "Laptop",
        access: "read",
      });
      await users.updateUserStatus(member.id, "suspended");

      await service.updateStatus(member.id, "active");

      expect(
        await appPasswords.resolve(issued.username, issued.password),
      ).toBeUndefined();
    });
  });

  it("creates nobody the access log has no entry for", async () => {
    await withService(async ({ service, users, database }) => {
      const before = await users.listUsers();
      await refuseAuditEvents(database);

      const failure = await service
        .createUser({ displayName: "Member" })
        .catch((error: unknown) => error);

      expect(failure).toBeInstanceOf(Error);
      expect(await users.listUsers()).toEqual(before);
    });
  });

  it("deletes nobody the access log has no entry for", async () => {
    await withService(async ({ service, users, database }) => {
      const member = await service.createUser({ displayName: "Member" });
      await service.updateStatus(member.id, "suspended");
      const before = await users.listUsers();
      await refuseAuditEvents(database);

      const failure = await service
        .deleteSuspendedUser(member.id)
        .catch((error: unknown) => error);

      expect(failure).toBeInstanceOf(Error);
      expect(await users.listUsers()).toEqual(before);
    });
  });

  it("owns role changes, grant revocation, and actor-attributed auditing", async () => {
    const storageDir = await mkdtemp(join(tmpdir(), "brains-user-management-"));
    tempDirs.push(storageDir);
    const database = new AuthRuntimeDatabase({ storageDir });
    await database.start();
    try {
      const users = new AuthUserStore(database.db);
      const audit = new AuthAuditStore(database.db);
      const revokedSessions: string[] = [];
      const revokedRefreshTokens: string[] = [];
      const service = new AuthUserManagementService({
        users,
        audit,
        sessions: {
          revokeSessionsForSubject: async (subject): Promise<number> => {
            revokedSessions.push(subject);
            return 1;
          },
        },
        refreshTokens: {
          revokeTokensForSubject: async (subject): Promise<number> => {
            revokedRefreshTokens.push(subject);
            return 2;
          },
        },
        authCodes: { revokeCodesForSubject: async (): Promise<number> => 0 },
        appPasswords: { revokeAll: async (): Promise<number> => 0 },
        endPendingBrainSignIns: (): void => {},
      });
      const admin = await users.ensureFirstAdminUser();
      const managed = await users.createUser({
        displayName: "Managed User",
        role: "public",
      });

      const updated = await service.updateRole(managed.id, "trusted", {
        actorUserId: admin.id,
      });

      expect(updated).toMatchObject({ id: managed.id, role: "trusted" });
      expect(revokedSessions).toEqual([managed.id]);
      expect(revokedRefreshTokens).toEqual([managed.id]);
      expect(await audit.list()).toEqual(
        expect.arrayContaining([
          expect.objectContaining({
            actorUserId: admin.id,
            action: "auth.user.role_updated",
            targetId: managed.id,
            metadata: { from: "public", to: "trusted" },
          }),
        ]),
      );
    } finally {
      await database.stop();
    }
  });
});
