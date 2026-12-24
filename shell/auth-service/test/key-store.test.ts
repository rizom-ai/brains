import { afterEach, beforeEach, expect, test } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { A2AKeyStore, AuthKeyStore } from "../src/key-store";
import { AuthRuntimeDatabase } from "../src/runtime-db";

let dir: string;
let web: AuthRuntimeDatabase;
let worker: AuthRuntimeDatabase;

beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "signing-store-"));
  web = new AuthRuntimeDatabase({ storageDir: dir });
  worker = new AuthRuntimeDatabase({ storageDir: dir });
  await web.start();
  await worker.start();
});

afterEach(async () => {
  await web.stop();
  await worker.stop();
  await rm(dir, { recursive: true, force: true });
});

for (const [purpose, Store] of [
  ["oauth", AuthKeyStore],
  ["a2a", A2AKeyStore],
] as const) {
  test(`${purpose}: simultaneous first boots use the same persisted signing key`, async () => {
    const results = await Promise.allSettled(
      [web, worker].map((db) => new Store(db).getPublicJwk()),
    );
    // Never print database exceptions or private key material on failure.
    expect(results.map((result) => result.status)).toEqual([
      "fulfilled",
      "fulfilled",
    ]);
    const stored = await new Store(web).getPublicJwk();
    for (const result of results) {
      if (result.status === "fulfilled") expect(result.value).toEqual(stored);
    }
  });

  test(`${purpose}: a competing insert between the read and write wins`, async () => {
    const winner = await new Store(web).getPublicJwk();
    // Stage a different, valid row entirely in SQLite. Install it just before
    // the candidate insert so this exercises the conflict on every run.
    await web.client.execute(
      "CREATE TABLE winner AS SELECT * FROM oauth_signing_keys",
    );
    await web.client.execute("DELETE FROM oauth_signing_keys");
    await web.client
      .execute(`CREATE TRIGGER competing_insert BEFORE INSERT ON oauth_signing_keys
      WHEN NEW.kid <> (SELECT kid FROM winner)
      BEGIN INSERT INTO oauth_signing_keys SELECT * FROM winner; END`);
    const store = new Store(worker);
    expect(await store.getPublicJwk()).toEqual(winner);
    expect(await new Store(web).getPublicJwk()).toEqual(winner);
  });

  test(`${purpose}: failed persistence has a stable error and can be retried`, async () => {
    await web.client
      .execute(`CREATE TRIGGER reject_key BEFORE INSERT ON oauth_signing_keys
      BEGIN SELECT RAISE(ABORT, 'write failed'); END`);
    const store = new Store(web);
    const error: unknown = await store
      .getPublicJwk()
      .catch((cause: unknown) => cause);
    expect(
      error instanceof Error &&
        error.message === `Could not persist the ${purpose} signing key.`,
    ).toBe(true);
    expect(error instanceof Error && error.cause === undefined).toBe(true);
    await web.client.execute("DROP TRIGGER reject_key");
    expect(await store.getPublicJwk()).toEqual(
      await new Store(worker).getPublicJwk(),
    );
  });

  test(`${purpose}: malformed stored JSON is rejected without replacement`, async () => {
    await new Store(web).getPublicJwk();
    await web.client.execute(
      "UPDATE oauth_signing_keys SET private_jwk = 'private-fragment'",
    );
    const error: unknown = await new Store(worker)
      .getPublicJwk()
      .catch((cause: unknown) => cause);
    expect(
      error instanceof Error &&
        error.message === "Invalid signing key in auth database.",
    ).toBe(true);
    const { rows } = await web.client.execute(
      "SELECT private_jwk = 'private-fragment' AS unchanged FROM oauth_signing_keys",
    );
    expect(rows.map((row) => row["unchanged"])).toEqual([1]);
  });
}
