import { afterEach, describe, expect, it } from "bun:test";
import { runPackageMigrations } from "@brains/db";
import { sha256Hex } from "@brains/utils/hash";
import { z } from "@brains/utils/zod";
import { createClient } from "@libsql/client";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { IdentityReconciliationService } from "../src/identity-reconciliation-service";
import { AuthIdentityStore } from "../src/identity-store";
import { isLinkedThrough } from "../src/linked-brains";
import { AuthRuntimeDatabase } from "../src/runtime-db";
import { authUsers } from "../src/runtime-schema";
import { AuthUserStore } from "../src/user-store";
import {
  A,
  account,
  B,
  Browser,
  claimOnA,
  closeBrains,
  roundTrip,
  twoBrains,
} from "./fixtures/two-brains";

/** Another brain on A's hostname, and the A subject that spells its port. */
const ON_ANOTHER_PORT = {
  type: "oauth",
  issuer: "https://a.example:8443",
  subject: "usr_victim",
};
const SPELLS_THE_PORT = {
  type: "oauth",
  issuer: A,
  subject: "8443:usr_victim",
};

const tempDirs: string[] = [];

async function tempStorageDir(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "brains-auth-linked-key-"));
  tempDirs.push(dir);
  return dir;
}

afterEach(async () => {
  await closeBrains();
  await Promise.all(
    tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })),
  );
});

describe("a brain whose subject spells another brain's port", () => {
  it("does not sign in as the person linked to the brain on that port", async () => {
    const brains = await twoBrains();
    const { network, a, b } = brains;
    await b.attachIdentity({
      ...ON_ANOTHER_PORT,
      userId: brains.personOnB,
      label: "victim@a.example:8443",
      verifiedAt: Date.now(),
      source: { kind: "provider", id: ON_ANOTHER_PORT.issuer },
    });
    // Whoever runs A has an account on B of their own, and links A to it.
    const mallory = await b.createUser({ displayName: "Mallory" });
    const linking = new Browser(network);
    linking.setCookie(A, (await a.createAuthSession()).cookie);
    linking.setCookie(B, (await b.createAuthSession(mallory.userId)).cookie);
    const linked = await roundTrip(linking, {
      mode: "link",
      domain: "a.example",
      returnTo: "/",
    });
    expect(linked.callback?.status).toBe(302);

    await claimOnA(network, { sub: SPELLS_THE_PORT.subject });
    const signedOut = new Browser(network);
    signedOut.setCookie(A, (await a.createAuthSession()).cookie);
    const { callback } = await roundTrip(signedOut, {
      mode: "sign-in",
      domain: "a.example",
    });

    expect(callback?.status).toBe(400);
    expect((await signedOut.request(`${B}/auth/account`)).status).toBe(401);
    // The person's own link is untouched.
    const own = await account(brains.browser, B);
    expect(own.linkedBrains.map(({ issuer }) => issuer)).toEqual([
      ON_ANOTHER_PORT.issuer,
    ]);
  });

  it("is an identity of its own everywhere identities are matched", async () => {
    const database = new AuthRuntimeDatabase({
      storageDir: await tempStorageDir(),
    });
    await database.start();
    try {
      const users = new AuthUserStore(database.db);
      const identities = new AuthIdentityStore(database.db);
      const victim = await users.createUser({ displayName: "Victim" });
      const other = await users.createUser({ displayName: "Other" });
      const verified = { verifiedAt: 100 };
      await identities.attachIdentity({
        ...ON_ANOTHER_PORT,
        ...verified,
        userId: victim.id,
      });

      expect(await identities.resolveIdentityAccess(SPELLS_THE_PORT)).toEqual({
        state: "unbound",
      });
      expect(
        await identities.detachIdentityBySubject({
          ...SPELLS_THE_PORT,
          userId: victim.id,
        }),
      ).toBeUndefined();
      expect(
        await database.db
          .select({ id: authUsers.id })
          .from(authUsers)
          .where(
            isLinkedThrough(database.db, {
              ...SPELLS_THE_PORT,
              userId: victim.id,
            }),
          ),
      ).toEqual([]);

      const { created } = await identities.ensureIdentity({
        ...SPELLS_THE_PORT,
        ...verified,
        userId: other.id,
      });
      expect(created).toBe(true);
      expect(
        await identities.resolveIdentityAccess(ON_ANOTHER_PORT),
      ).toMatchObject({ state: "resolved", user: { id: victim.id } });
      expect(
        await identities.resolveIdentityAccess(SPELLS_THE_PORT),
      ).toMatchObject({ state: "resolved", user: { id: other.id } });

      const reconciliation = await new IdentityReconciliationService({
        users,
        identities,
      }).reconcile([ON_ANOTHER_PORT, SPELLS_THE_PORT]);
      expect(reconciliation.claims.map((claim) => claim.owner?.userId)).toEqual(
        [victim.id, other.id],
      );
    } finally {
      await database.stop();
    }
  });

  it("still allows one active claim for each account on a brain", async () => {
    const database = new AuthRuntimeDatabase({
      storageDir: await tempStorageDir(),
    });
    await database.start();
    try {
      const users = new AuthUserStore(database.db);
      const user = await users.createUser({ displayName: "Person" });
      const insert = async (
        id: string,
        type: string,
        issuer: string | null,
      ): Promise<void> => {
        await database.client.execute({
          sql: `INSERT INTO person_identity_claims
            (id, person_id, type, issuer, identity_key_hash, visibility, created_at)
            VALUES (?, ?, ?, ?, 'same-key', 'private', 1)`,
          args: [id, user.personId, type, issuer],
        });
      };
      await insert("aid_1", "oauth", A);
      await insert("aid_2", "oauth", ON_ANOTHER_PORT.issuer);
      await expect(insert("aid_3", "oauth", A)).rejects.toThrow("UNIQUE");
      await insert("aid_4", "email", null);
      await expect(insert("aid_5", "email", null)).rejects.toThrow("UNIQUE");
    } finally {
      await database.stop();
    }
  });
});

/** Drizzle's migration journal, as far as this test rewrites it. */
const journalSchema = z.looseObject({
  entries: z.array(z.looseObject({ tag: z.string() })),
});

/** An auth database as it was before linked brains were matched by issuer. */
async function databaseBeforeIssuerMatching(
  storageDir: string,
): Promise<string> {
  const migrationsFolder = join(storageDir, "earlier-migrations");
  await cp(new URL("../drizzle", import.meta.url).pathname, migrationsFolder, {
    recursive: true,
  });
  const journalPath = join(migrationsFolder, "meta", "_journal.json");
  const journal = journalSchema.parse(
    JSON.parse(await readFile(journalPath, "utf8")),
  );
  const last = journal.entries.findIndex(
    ({ tag }) => tag === "0020_group_rooms",
  );
  await writeFile(
    journalPath,
    JSON.stringify({ ...journal, entries: journal.entries.slice(0, last + 1) }),
  );
  const url = `file:${join(storageDir, "auth.db")}`;
  await runPackageMigrations({
    label: "earlier-auth-test",
    config: { url },
    schema: {},
    migrationsFolder,
  });
  return url;
}

describe("links recorded before the upgrade", () => {
  it("keep signing in the same person, and only through their own issuer", async () => {
    const storageDir = await tempStorageDir();
    const url = await databaseBeforeIssuerMatching(storageDir);
    const earlier = createClient({ url });
    const link = async (
      name: string,
      issuer: string,
      subject: string,
      revokedAt: number | null = null,
    ): Promise<void> => {
      await earlier.batch([
        {
          sql: `INSERT INTO auth_people (id, display_name, created_at, updated_at)
            VALUES (?, ?, 1, 1)`,
          args: [`prsn_${name}`, name],
        },
        {
          sql: `INSERT INTO auth_users
            (id, person_id, display_name, role, status, created_at, updated_at)
            VALUES (?, ?, ?, 'trusted', 'active', 1, 1)`,
          args: [`usr_${name}`, `prsn_${name}`, name],
        },
        {
          sql: `INSERT INTO person_identity_claims
            (id, person_id, type, issuer, identity_key_hash, visibility, revoked_at, created_at)
            VALUES (?, ?, 'oauth', ?, ?, 'private', ?, 1)`,
          args: [
            `aid_${name}`,
            `prsn_${name}`,
            issuer,
            sha256Hex(`oauth:${issuer}:${subject}`),
            revokedAt,
          ],
        },
        {
          sql: `INSERT INTO auth_identity_evidence
            (id, claim_id, source_kind, source_id, assurance, verified_at, created_at)
            VALUES (?, ?, 'provider', ?, 'verified', 1, 1)`,
          args: [`aev_${name}`, `aid_${name}`, issuer],
        },
      ]);
    };
    await link("plain", A, "usr_plain");
    await link("port", ON_ANOTHER_PORT.issuer, ON_ANOTHER_PORT.subject);
    // The one ambiguity the earlier index let two rows share: one is removed.
    await link("removed", SPELLS_THE_PORT.issuer, SPELLS_THE_PORT.subject, 5);
    earlier.close();

    const database = new AuthRuntimeDatabase({ storageDir });
    await database.start();
    try {
      const identities = new AuthIdentityStore(database.db);
      expect(
        await identities.resolveIdentityAccess({
          type: "oauth",
          issuer: A,
          subject: "usr_plain",
        }),
      ).toMatchObject({ state: "resolved", user: { id: "usr_plain" } });
      expect(
        await identities.resolveIdentityAccess(ON_ANOTHER_PORT),
      ).toMatchObject({ state: "resolved", user: { id: "usr_port" } });
      expect(await identities.resolveIdentityAccess(SPELLS_THE_PORT)).toEqual({
        state: "denied",
      });
      const linkedAgain = await identities.ensureIdentity({
        type: "oauth",
        issuer: A,
        subject: "usr_plain",
        userId: "usr_plain",
      });
      expect(linkedAgain).toMatchObject({
        created: false,
        identity: { id: "aid_plain", personId: "prsn_plain" },
      });
      const claims = await identities.listAllIdentities();
      expect(
        claims.map(({ id, personId, revokedAt }) => [id, personId, revokedAt]),
      ).toEqual([
        ["aid_plain", "prsn_plain", null],
        ["aid_port", "prsn_port", null],
        ["aid_removed", "prsn_removed", 5],
      ]);
    } finally {
      await database.stop();
    }
  });
});
