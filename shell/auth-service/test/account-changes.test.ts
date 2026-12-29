import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AuthService } from "../src";
import { AuthRuntimeDatabase } from "../src/runtime-db";
import { AuthUserStore } from "../src/user-store";

let storageDir: string;
let service: AuthService;
let userId: string;

beforeEach(async () => {
  storageDir = await mkdtemp(join(tmpdir(), "brains-account-changes-"));
  service = new AuthService({
    storageDir,
    issuer: "https://brain.example.com",
  });
  await service.initialize();
  await service.createUser({ displayName: "Admin", role: "admin" });
  const person = await service.createUser({
    displayName: "Mira",
    role: "trusted",
  });
  userId = person.userId;
  await service.createAuthSession(userId);
});

afterEach(async () => {
  await service.close();
  await rm(storageDir, { recursive: true, force: true });
});

async function inDatabase<T>(
  run: (database: AuthRuntimeDatabase) => Promise<T>,
): Promise<T> {
  const database = new AuthRuntimeDatabase({ storageDir });
  await database.start();
  try {
    return await run(database);
  } finally {
    await database.stop();
  }
}

const execute = (statement: string): Promise<unknown> =>
  inDatabase((database) => database.client.execute(statement));

const person = (): Promise<{ role: string; status: string } | undefined> =>
  inDatabase((database) => new AuthUserStore(database.db).getUser(userId));

async function openSessions(): Promise<number> {
  return inDatabase(async (database) => {
    const { rows } = await database.client.execute({
      sql: "SELECT 1 FROM auth_sessions WHERE user_id = ? AND revoked_at IS NULL",
      args: [userId],
    });
    return rows.length;
  });
}

describe("changing what a person may do", () => {
  const changes = [
    {
      name: "suspending them",
      change: (): Promise<unknown> =>
        service.updateUserStatus(userId, "suspended"),
      after: { role: "trusted", status: "suspended" },
    },
    {
      name: "giving them another role",
      change: (): Promise<unknown> => service.updateUserRole(userId, "public"),
      after: { role: "public", status: "active" },
    },
  ];

  it.each(changes)(
    "$name changes nothing when their sessions cannot be ended, and all of it when tried again",
    async ({ change, after }) => {
      const before = await person();
      expect(await openSessions()).toBe(1);
      await execute(
        `CREATE TRIGGER refuse_write BEFORE UPDATE OF revoked_at ON auth_sessions
         BEGIN SELECT RAISE(ABORT, 'write refused'); END`,
      );

      expect(await change().catch(() => "failed")).toBe("failed");
      expect(await person()).toEqual(before);
      expect(await openSessions()).toBe(1);

      await execute("DROP TRIGGER refuse_write");
      await change();
      expect(await person()).toMatchObject(after);
      expect(await openSessions()).toBe(0);
    },
  );
});
