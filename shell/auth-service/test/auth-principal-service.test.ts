import { afterEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { RuntimeAppPasswordStore } from "../src/app-password-store";
import { AuthAuditStore } from "../src/audit-store";
import { AuthIdentityStore } from "../src/identity-store";
import { AuthPrincipalService } from "../src/principal-service";
import { RuntimeRefreshTokenStore } from "../src/refresh-token-store";
import { AuthRuntimeDatabase } from "../src/runtime-db";
import type { AuthUser } from "../src/runtime-schema";
import { RuntimeAuthSessionStore } from "../src/session-store";
import { AuthUserStore } from "../src/user-store";

const tempDirs: string[] = [];

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

describe("AuthPrincipalService", () => {
  it("owns active session resolution and Anchor projection", async () => {
    const storageDir = await mkdtemp(join(tmpdir(), "brains-principals-"));
    tempDirs.push(storageDir);
    const database = new AuthRuntimeDatabase({ storageDir });
    await database.start();
    try {
      const users = new AuthUserStore(database.db);
      const sessions = new RuntimeAuthSessionStore(database);
      const user = await users.ensureFirstAdminUser({ displayName: "Admin" });
      const created = await sessions.createSession(user.id, {
        secure: false,
      });
      const service = new AuthPrincipalService({
        appPasswords: new RuntimeAppPasswordStore(database),
        audit: new AuthAuditStore(database.db),
        issuer: "http://localhost:8080",
        trustedIssuers: ["http://localhost:8080"],
        allowLocalhostIssuers: true,
        users,
        identities: new AuthIdentityStore(database.db),
        sessions,
        refreshTokens: new RuntimeRefreshTokenStore(database),
        ensureFirstAdminUser: (): Promise<AuthUser> =>
          users.ensureFirstAdminUser(),
        getJwks: async (): Promise<{ keys: [] }> => ({ keys: [] }),
      });

      expect(
        await service.resolveSession(
          new Request("http://localhost:8080/admin", {
            headers: { cookie: created.cookie.split(";")[0] ?? "" },
          }),
        ),
      ).toMatchObject({
        userId: user.id,
        permissionLevel: "admin",
        isAnchor: true,
      });
    } finally {
      await database.stop();
    }
  });
});
