import { afterEach, beforeEach, describe, expect, spyOn, test } from "bun:test";
import { randomUUID } from "node:crypto";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AuthAuditStore } from "../src/audit-store";
import { EntityReadGrantStore } from "../src/entity-read-grant-store";
import { AuthRuntimeDatabase } from "../src/runtime-db";
import type { AuthUser } from "../src/runtime-schema";
import { AuthUserStore } from "../src/user-store";

const target = {
  entityType: "note",
  entityId: "budget",
  sharingKey: randomUUID(),
};

describe("individual read grant storage", () => {
  let dir: string;
  let database: AuthRuntimeDatabase;
  let store: EntityReadGrantStore;
  let users: AuthUserStore;
  let admin: AuthUser;
  let reader: AuthUser;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "read-grants-"));
    database = new AuthRuntimeDatabase({ storageDir: dir });
    await database.start();
    users = new AuthUserStore(database.db);
    admin = await users.ensureFirstAdminUser({ displayName: "Admin" });
    reader = await users.createUser({ displayName: "Reader", role: "public" });
    store = new EntityReadGrantStore(database.db);
  });
  afterEach(async () => {
    await database.stop();
    await rm(dir, { recursive: true, force: true });
  });
  const grant = (
    operationId: string,
  ): Parameters<EntityReadGrantStore["apply"]>[1] & { action: "grant" } => ({
    ...target,
    operationId,
    action: "grant" as const,
    personId: reader.personId,
  });

  test("only an active Admin grants and lists readers, only active recipients can read", async () => {
    const invited = await users.createUser({
      displayName: "Waiting",
      status: "invited",
    });
    await expect(store.apply(reader.id, grant("no"))).rejects.toThrow(
      "active Admin",
    );
    await expect(store.readers(reader.id, target)).rejects.toThrow(
      "active Admin",
    );
    await expect(
      store.apply(admin.id, {
        ...grant("waiting"),
        personId: invited.personId,
      }),
    ).rejects.toThrow("active recipient");
    const result = await store.apply(admin.id, grant("ok"));
    expect(await store.forPerson(reader.personId)).toEqual([
      { ...target, grantId: result.grantId },
    ]);
    expect(await store.forPerson(invited.personId)).toEqual([]);
    expect(
      await store.readers(admin.id, { ...target, sharingKey: randomUUID() }),
    ).toEqual([]);
    await users.updateUserStatus(reader.id, "suspended");
    expect(await store.forPerson(reader.personId)).toEqual([]);
    expect(await store.readers(admin.id, target)).toHaveLength(1);
    const revoked = await store.apply(admin.id, {
      ...target,
      action: "revoke",
      grantId: result.grantId,
      operationId: "remove",
    });
    expect(revoked.changed).toBe(true);
  });

  test("concurrent grants converge and late retries cannot undo a later action", async () => {
    const grants = await Promise.all([
      store.apply(admin.id, grant("a")),
      store.apply(admin.id, grant("b")),
    ]);
    const [first, second] = grants;
    expect(first.grantId).toBe(second.grantId);
    expect(grants.filter((result) => result.changed)).toHaveLength(1);
    const revoke = {
      ...target,
      action: "revoke" as const,
      grantId: first.grantId,
      operationId: "revoke",
    };
    await store.apply(admin.id, revoke);
    await database.stop();
    await database.start();
    store = new EntityReadGrantStore(database.db);
    expect(await store.apply(admin.id, grant("a"))).toEqual({
      ...first,
      replayed: true,
    });
    expect(await store.forPerson(reader.personId)).toEqual([]);
    await expect(
      store.apply(admin.id, { ...grant("a"), entityId: "other" }),
    ).rejects.toThrow("another request");
    const otherAdmin = await new AuthUserStore(database.db).createUser({
      displayName: "Other",
      role: "admin",
    });
    await expect(store.apply(otherAdmin.id, grant("a"))).rejects.toThrow(
      "another request",
    );
    const fresh = await store.apply(admin.id, grant("fresh"));
    expect(fresh.grantId).not.toBe(first.grantId);
    expect((await store.apply(admin.id, revoke)).replayed).toBe(true);
    expect(
      (await store.apply(admin.id, { ...revoke, operationId: "old-view" }))
        .changed,
    ).toBe(false);
    expect(await store.forPerson(reader.personId)).toEqual([
      { ...target, grantId: fresh.grantId },
    ]);
    const audit = await new AuthAuditStore(database.db).list();
    expect(audit.map((event) => event.action)).toEqual([
      "auth.entity_read.granted",
      "auth.entity_read.revoked",
      "auth.entity_read.granted",
    ]);
    expect(JSON.stringify(audit)).not.toContain(target.sharingKey);
  });

  test("binds even a no-op revoke to its confirmed record and grant", async () => {
    const { grantId } = await store.apply(admin.id, grant("grant"));
    const wrong = {
      ...target,
      action: "revoke" as const,
      operationId: "stale",
      sharingKey: randomUUID(),
      grantId,
    };
    expect(await store.apply(admin.id, wrong)).toMatchObject({
      changed: false,
      replayed: false,
    });
    expect((await store.apply(admin.id, wrong)).replayed).toBe(true);
    await expect(
      store.apply(admin.id, { ...wrong, ...target }),
    ).rejects.toThrow("another request");
    expect(await store.forPerson(reader.personId)).toEqual([
      { ...target, grantId },
    ]);
  });

  test("an audit failure rolls back the grant and its retry receipt", async () => {
    const append = spyOn(AuthAuditStore.prototype, "append").mockRejectedValue(
      new Error("audit unavailable"),
    );
    try {
      await expect(store.apply(admin.id, grant("retry"))).rejects.toThrow(
        "audit unavailable",
      );
    } finally {
      append.mockRestore();
    }
    expect(await store.forPerson(reader.personId)).toEqual([]);
    expect(await store.apply(admin.id, grant("retry"))).toMatchObject({
      changed: true,
      replayed: false,
    });
  });

  test("deleting the recipient cascades grants but preserves retry receipts", async () => {
    const first = await store.apply(admin.id, grant("grant"));
    await users.updateUserStatus(reader.id, "suspended");
    await users.deleteSuspendedUser(reader.id);
    expect(await store.readers(admin.id, target)).toEqual([]);
    expect(await store.apply(admin.id, grant("grant"))).toEqual({
      ...first,
      replayed: true,
    });
  });
});
