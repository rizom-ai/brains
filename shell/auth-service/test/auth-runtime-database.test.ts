import { afterEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClient } from "@libsql/client";
import { sql } from "drizzle-orm";
import { setTimeout as sleep } from "node:timers/promises";
import {
  AuthRuntimeDatabase,
  authRuntimeConnectionPragmas,
  buildAuthRuntimeClientConfig,
} from "../src/runtime-db";
import journal from "../drizzle/meta/_journal.json";

const tempDirs: string[] = [];
const legacyAuthV4Fixture = await Bun.file(
  new URL("./fixtures/legacy-auth-v4.sql", import.meta.url),
).text();
const currentAuthTableNames = [
  "__drizzle_migrations",
  "a2a_peer_trust",
  "auth_access_seed_state",
  "auth_account_plugin_settings",
  "auth_app_passwords",
  "auth_audit_events",
  "auth_brain_anchor",
  "auth_identity_evidence",
  "auth_invitation_delivery_attempts",
  "auth_invitations",
  "auth_people",
  "auth_people_group_members",
  "auth_people_groups",
  "auth_retired_usernames",
  "auth_sessions",
  "auth_users",
  "entity_grant_receipts",
  "entity_group_read_grants",
  "entity_read_grants",
  "interface_anchor_bindings",
  "interface_principal_grants",
  "oauth_auth_codes",
  "oauth_clients",
  "oauth_refresh_tokens",
  "oauth_sign_in_approvals",
  "oauth_signing_keys",
  "passkey_credentials",
  "person_external_peers",
  "person_identity_claims",
  "setup_token_deliveries",
  "setup_tokens",
  "webauthn_challenges",
];

async function tempStorageDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "brains-auth-runtime-db-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  await Promise.all(
    tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

async function tableNames(database: AuthRuntimeDatabase): Promise<string[]> {
  const result = await database.client.execute({
    sql: "SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name",
    args: [],
  });
  return result.rows.map((row) => String(row["name"]));
}

describe("AuthRuntimeDatabase", () => {
  it("configures a private embedded replica for remote backup and PITR", () => {
    expect(
      buildAuthRuntimeClientConfig({
        url: "file:/srv/auth/auth.db",
        replica: {
          syncUrl: "libsql://private-auth.example.turso.io",
          authToken: "secret-token",
        },
      }),
    ).toEqual({
      url: "file:/srv/auth/auth.db",
      syncUrl: "libsql://private-auth.example.turso.io",
      authToken: "secret-token",
      syncInterval: 60_000,
    });

    expect(() =>
      buildAuthRuntimeClientConfig({
        url: "libsql://primary.example.turso.io",
        replica: {
          syncUrl: "libsql://backup.example.turso.io",
          authToken: "secret-token",
        },
      }),
    ).toThrow("Auth embedded replicas require a local file database");
    expect(() =>
      buildAuthRuntimeClientConfig({
        url: "file:/srv/auth/auth.db",
        replica: {
          syncUrl: "file:/srv/auth/not-a-remote.db",
          authToken: "secret-token",
        },
      }),
    ).toThrow("Auth embedded replicas require a remote libSQL URL");

    expect(
      authRuntimeConnectionPragmas("file:/srv/auth/auth.db", true),
    ).toEqual(["PRAGMA foreign_keys = ON", "PRAGMA busy_timeout = 0"]);
  });

  it("fails fast on local contention before WAL setup without changing remote or replica journaling", () => {
    expect(
      authRuntimeConnectionPragmas("file:/srv/auth/auth.db", false),
    ).toEqual([
      "PRAGMA foreign_keys = ON",
      "PRAGMA busy_timeout = 0",
      "PRAGMA journal_mode = WAL",
    ]);
    expect(
      authRuntimeConnectionPragmas(
        "libsql://private-auth.example.turso.io",
        false,
      ),
    ).toEqual(["PRAGMA foreign_keys = ON"]);
  });

  it("creates a private local auth database with the initial schema", async () => {
    const storageDir = await tempStorageDir();
    const database = new AuthRuntimeDatabase({ storageDir });

    await database.start();
    try {
      expect(database.url).toBe(`file:${join(storageDir, "auth.db")}`);
      expect(await tableNames(database)).toEqual(currentAuthTableNames);

      if (process.platform !== "win32") {
        const dirStats = await stat(storageDir);
        const dbStats = await stat(join(storageDir, "auth.db"));
        expect(dirStats.mode & 0o777).toBe(0o700);
        expect(dbStats.mode & 0o777).toBe(0o600);
      }
    } finally {
      await database.stop();
    }
  });

  it("retries local transaction acquisition before entering auth callbacks", async () => {
    const storageDir = await tempStorageDir();
    const database = new AuthRuntimeDatabase({ storageDir });
    await database.start();
    const holder = createClient({ url: database.url, timeout: 0 });
    const held = await holder.transaction("write");
    let callbacks = 0;
    try {
      const pending = database.db
        .transaction(async () => {
          callbacks++;
          return "admitted";
        })
        .then(
          (value) => ({ value }),
          (error: unknown) => ({ error }),
        );
      await sleep(25);
      expect(callbacks).toBe(0);
      await held.commit();
      const outcome = await pending;
      if ("error" in outcome) throw outcome.error;
      expect(outcome.value).toBe("admitted");
      expect(callbacks).toBe(1);
      await database.db.transaction(async (tx) => {
        await tx.run(sql`SELECT 1`);
      });
    } finally {
      held.close();
      holder.close();
      await database.stop();
    }
  });

  it("deduplicates concurrent first-start migrations", async () => {
    const storageDir = await tempStorageDir();
    const database = new AuthRuntimeDatabase({ storageDir });
    // Element access rather than an assertion: it reaches the private member
    // while keeping its real signature, so a change to it fails here.
    const prepare = database["prepareLocalDatabasePath"].bind(database);
    let prepareCalls = 0;
    database["prepareLocalDatabasePath"] = async (): Promise<void> => {
      prepareCalls += 1;
      await prepare();
    };

    await Promise.all(
      Array.from({ length: 8 }, (): Promise<void> => database.start()),
    );
    try {
      expect(prepareCalls).toBe(1);
      expect(await tableNames(database)).toEqual(currentAuthTableNames);
    } finally {
      await database.stop();
    }
  });

  // The web and worker processes each open the same auth database, and
  // either may be first on a fresh one or after an upgrade.
  it("starts when another process migrates the same database at the same time", async () => {
    const storageDir = await tempStorageDir();
    const processes = Array.from(
      { length: 4 },
      () => new AuthRuntimeDatabase({ storageDir }),
    );
    // All of them connected before any migrates, as two processes can be.
    const { promise: allConnected, resolve: connected } =
      Promise.withResolvers<void>();
    let waiting = processes.length;
    for (const database of processes) {
      const configure = database["configureConnection"].bind(database);
      database["configureConnection"] = async (client): Promise<void> => {
        await configure(client);
        waiting -= 1;
        if (waiting === 0) connected();
        await allConnected;
      };
    }

    const started = await Promise.allSettled(
      processes.map((database) => database.start()),
    );
    try {
      expect(started.map(({ status }) => status)).toEqual(
        processes.map(() => "fulfilled"),
      );
      for (const database of processes) {
        expect(await tableNames(database)).toEqual(currentAuthTableNames);
      }
    } finally {
      await Promise.all(processes.map((database) => database.stop()));
    }
  });

  it("indexes active and historical identity claim lookups", async () => {
    const storageDir = await tempStorageDir();
    const database = new AuthRuntimeDatabase({ storageDir });
    await database.start();

    try {
      const indexes = await database.client.execute(
        "PRAGMA index_list('person_identity_claims')",
      );
      expect(indexes.rows.map((row) => row["name"])).toEqual(
        expect.arrayContaining([
          "idx_person_identity_claims_active_key",
          "idx_person_identity_claims_key",
        ]),
      );
    } finally {
      await database.stop();
    }
  });

  it("preserves authorization constraints while channel identity types remain extensible", async () => {
    const storageDir = await tempStorageDir();
    const database = new AuthRuntimeDatabase({ storageDir });
    await database.start();

    try {
      const expectedValues = new Map<string, string[]>([
        [
          "auth_users",
          ["admin", "trusted", "public", "active", "invited", "suspended"],
        ],
        ["person_identity_claims", ["private", "trusted", "public"]],
        [
          "auth_identity_evidence",
          ["admin", "agent", "migration", "provider", "asserted", "verified"],
        ],
        ["person_external_peers", ["unverified", "verified"]],
        ["webauthn_challenges", ["registration", "authentication"]],
        ["oauth_signing_keys", ["oauth", "a2a", "active", "retired"]],
        ["a2a_peer_trust", ["public", "trusted"]],
      ]);

      for (const [table, values] of expectedValues) {
        const result = await database.client.execute({
          sql: "SELECT sql FROM sqlite_master WHERE type = 'table' AND name = ?",
          args: [table],
        });
        const definition = String(result.rows[0]?.["sql"]);
        expect(definition).toContain("CHECK");
        for (const value of values) expect(definition).toContain(`'${value}'`);
        if (table === "person_identity_claims") {
          expect(definition).not.toContain("person_identity_claims_type_check");
        }
      }
    } finally {
      await database.stop();
    }
  });

  it("rejects unsupported pre-Drizzle auth databases", async () => {
    const storageDir = await tempStorageDir();
    const legacy = createClient({ url: `file:${join(storageDir, "auth.db")}` });
    await legacy.executeMultiple(legacyAuthV4Fixture);
    legacy.close();

    const database = new AuthRuntimeDatabase({ storageDir });
    await expect(database.start()).rejects.toThrow();
  });

  it("runs migrations idempotently", async () => {
    const storageDir = await tempStorageDir();
    const first = new AuthRuntimeDatabase({ storageDir });

    await first.start();
    await first.stop();

    const second = new AuthRuntimeDatabase({ storageDir });
    await second.start();
    try {
      const migrations = await second.client.execute(
        "SELECT hash, created_at FROM __drizzle_migrations",
      );
      expect(migrations.rows).toHaveLength(journal.entries.length);
      expect(
        migrations.rows.every(
          (migration) => Number(migration["created_at"]) > 0,
        ),
      ).toBe(true);
      expect(await tableNames(second)).toContain("auth_users");
      expect(await tableNames(second)).not.toContain("auth_schema_migrations");
      expect(await tableNames(second)).not.toContain("operator_sessions");
    } finally {
      await second.stop();
    }
  });
});
