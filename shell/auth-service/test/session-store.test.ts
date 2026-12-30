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
  it("carries only notification consent across expiry and passkey sign-in, never access", async () => {
    await withStore(async ({ database, sessions, userId }) => {
      const login = await sessions.createSession(userId);
      const request = new Request("https://brain.test", {
        headers: { cookie: login.cookie },
      });
      const binding = await sessions.notificationDevice(
        request,
        userId,
        "enable",
      );
      if (!binding?.deviceId || !binding.cookie)
        throw new Error("Missing device");
      const { deviceId, cookie } = binding;
      expect(cookie).toContain("HttpOnly; Secure; SameSite=Lax");
      await database.db.update(authSessions).set({ expiresAt: 1 });
      expect(await sessions.getSessionFromRequest(request)).toBeUndefined();
      expect(
        await sessions.notificationDevice(request, userId, "enable"),
      ).toBeUndefined();
      expect(await sessions.ownsNotificationDevice(userId, deviceId)).toBe(
        true,
      );
      const browserRequest = new Request("https://brain.test", {
        headers: { cookie },
      });
      expect(
        await sessions.getSessionFromRequest(browserRequest),
      ).toBeUndefined();
      const next = await sessions.createSession(userId, { browserRequest });
      const signedIn = new Request("https://brain.test", {
        headers: { cookie: next.cookie },
      });
      expect(
        await sessions.notificationDevice(signedIn, userId, "status"),
      ).toEqual({ deviceId });
      expect(await sessions.listAccountSessionsForSubject(userId)).toHaveLength(
        1,
      );
      await sessions.revokeSessionFromRequest(signedIn);
      expect(await sessions.ownsNotificationDevice(userId, deviceId)).toBe(
        false,
      );
      await sessions.createSession(userId, { browserRequest });
      expect(await sessions.ownsNotificationDevice(userId, deviceId)).toBe(
        false,
      );
    });
  });

  for (const action of [
    "end",
    "others",
    "all",
    "logout",
    "timeout",
    "suspend",
  ] as const) {
    it(`stops reminders for an expired session on ${action}`, async () => {
      await withStore(async ({ database, sessions, userId }) => {
        const login = await sessions.createSession(userId);
        const request = new Request("https://brain.test", {
          headers: { cookie: login.cookie },
        });
        const binding = await sessions.notificationDevice(
          request,
          userId,
          "enable",
        );
        if (!binding?.deviceId || !binding.cookie)
          throw new Error("Missing device");
        await database.db.update(authSessions).set({ expiresAt: 1 });
        const [device] = await sessions.listAccountSessionsForSubject(userId);
        if (!device) throw new Error("Missing inactive device");
        if (action === "end")
          await sessions.revokeAccountSessionForSubject(userId, device.id);
        if (action === "others")
          await sessions.revokeOtherActiveSessionsForSubject(userId, "current");
        if (action === "all")
          await sessions.revokeActiveSessionsForSubject(userId);
        if (action === "logout")
          await sessions.revokeSessionFromRequest(
            new Request("https://brain.test", {
              headers: { cookie: binding.cookie },
            }),
          );
        if (action === "timeout")
          await database.db.update(authSessions).set({ notificationUntil: 1 });
        if (action === "suspend")
          await sessions.revokeSessionsForSubject(userId);
        expect(
          await sessions.ownsNotificationDevice(userId, binding.deviceId),
        ).toBe(false);
        expect(
          await sessions.listAccountSessionsForSubject(userId),
        ).toHaveLength(0);
      });
    });
  }

  it("turns reminders off whether the device is live, lapsed or not there", async () => {
    await withStore(async ({ database, sessions, userId }) => {
      const login = await sessions.createSession(userId);
      const request = new Request("https://brain.test", {
        headers: { cookie: login.cookie },
      });
      const held = async (): Promise<unknown[]> =>
        database.db
          .select({
            device: authSessions.notificationDevice,
            until: authSessions.notificationUntil,
          })
          .from(authSessions);
      const cleared = expect.stringContaining("Max-Age=0");

      expect(
        await sessions.notificationDevice(request, userId, "disable"),
      ).toEqual({ deviceId: null, cookie: cleared });
      for (const lapsed of [false, true]) {
        const on = await sessions.notificationDevice(request, userId, "enable");
        if (lapsed) {
          await database.db.update(authSessions).set({ notificationUntil: 1 });
        }
        expect(
          await sessions.notificationDevice(request, userId, "disable"),
        ).toEqual({ deviceId: on?.deviceId ?? "none", cookie: cleared });
        expect(await held()).toEqual([{ device: null, until: null }]);
      }
    });
  });

  it("disconnects rather than transferring consent when another person signs in", async () => {
    await withStore(async ({ database, sessions, userId }) => {
      const other = await new AuthUserStore(database.db).createUser({
        displayName: "Other",
      });
      const login = await sessions.createSession(userId);
      const request = new Request("https://brain.test", {
        headers: { cookie: login.cookie },
      });
      expect(
        await sessions.notificationDevice(request, other.id, "enable"),
      ).toBeUndefined();
      const binding = await sessions.notificationDevice(
        request,
        userId,
        "enable",
      );
      if (!binding?.deviceId || !binding.cookie)
        throw new Error("Missing device");
      await sessions.createSession(other.id, {
        browserRequest: new Request("https://brain.test", {
          headers: { cookie: binding.cookie },
        }),
      });
      expect(
        await sessions.ownsNotificationDevice(userId, binding.deviceId),
      ).toBe(false);
      expect(
        await sessions.ownsNotificationDevice(other.id, binding.deviceId),
      ).toBe(false);
    });
  });

  it("names a session by the browser and system it signed in from", async () => {
    await withStore(async ({ sessions, userId }) => {
      await sessions.createSession(userId, { userAgent: FIREFOX_MAC });

      const [session] = await sessions.listAccountSessionsForSubject(userId);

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

      const listed = await sessions.listAccountSessionsForSubject(userId);
      const resolved = await sessions.getSessionFromRequest(
        new Request("https://brain.test/", {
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
