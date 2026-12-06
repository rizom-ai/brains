import { afterEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AuthRuntimeDatabase } from "../src/runtime-db";
import { authSessions } from "../src/runtime-schema";
import { RuntimeAuthSessionStore } from "../src/session-store";
import { AuthUserStore } from "../src/user-store";

const FIREFOX_MAC =
  "Mozilla/5.0 (Macintosh; Intel Mac OS X 10.15; rv:133.0) Gecko/20100101 Firefox/133.0";

const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

async function withStore(
  run: (input: {
    database: AuthRuntimeDatabase;
    sessions: RuntimeAuthSessionStore;
    userId: string;
  }) => Promise<void>,
): Promise<void> {
  const storageDir = await mkdtemp(join(tmpdir(), "brains-sessions-"));
  tempDirs.push(storageDir);
  const database = new AuthRuntimeDatabase({ storageDir });
  await database.start();
  try {
    const user = await new AuthUserStore(database.db).ensureFirstAdminUser({
      displayName: "Admin",
    });
    await run({
      database,
      sessions: new RuntimeAuthSessionStore(database),
      userId: user.id,
    });
  } finally {
    await database.stop();
  }
}

describe("RuntimeAuthSessionStore", () => {
  it("names a session by the browser and system it signed in from", async () => {
    await withStore(async ({ sessions, userId }) => {
      await sessions.createSession(userId, { userAgent: FIREFOX_MAC });

      const [session] = await sessions.listActiveSessionsForSubject(userId);

      expect(session?.device).toBe("Firefox on macOS");
    });
  });

  it("keeps only the label, never the raw User-Agent", async () => {
    await withStore(async ({ database, sessions, userId }) => {
      await sessions.createSession(userId, { userAgent: FIREFOX_MAC });

      const rows = await database.db.select().from(authSessions);

      expect(JSON.stringify(rows)).not.toContain("Gecko");
      expect(rows.map((row) => row.device)).toEqual(["Firefox on macOS"]);
    });
  });

  it("leaves a session unnamed without a recognizable User-Agent", async () => {
    await withStore(async ({ sessions, userId }) => {
      const created = await sessions.createSession(userId, {
        userAgent: "curl/8.5.0",
      });
      await sessions.createSession(userId);

      const listed = await sessions.listActiveSessionsForSubject(userId);
      const resolved = await sessions.getSessionFromRequest(
        new Request("http://localhost/", {
          headers: { cookie: created.cookie.split(";")[0] ?? "" },
        }),
      );

      expect(listed.map((session) => session.device)).toEqual([
        undefined,
        undefined,
      ]);
      expect(resolved).toMatchObject({ subject: userId });
      expect(resolved).not.toHaveProperty("device");
    });
  });
});
