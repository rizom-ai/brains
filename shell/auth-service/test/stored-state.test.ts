import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AuthRuntimeDatabase } from "../src/runtime-db";
import { setupTokens } from "../src/runtime-schema";
import { inStates, timedStates } from "../src/stored-state";

const NOW = 1_000;
const stored = timedStates({
  endedAt: setupTokens.consumedAt,
  expiresAt: setupTokens.expiresAt,
});

let storageDir: string;
let database: AuthRuntimeDatabase;

beforeEach(async () => {
  storageDir = await mkdtemp(join(tmpdir(), "brains-stored-state-"));
  database = new AuthRuntimeDatabase({ storageDir });
  await database.start();
  await database.db.insert(setupTokens).values(
    [
      { tokenHash: "active", expiresAt: NOW + 1, consumedAt: null },
      { tokenHash: "expired", expiresAt: NOW, consumedAt: null },
      { tokenHash: "ended", expiresAt: NOW + 1, consumedAt: NOW },
      { tokenHash: "ended-late", expiresAt: NOW - 1, consumedAt: NOW },
    ].map((token) => ({ ...token, purpose: "passkey_setup", createdAt: 1 })),
  );
});

afterEach(async () => {
  await database.stop();
  await rm(storageDir, { recursive: true, force: true });
});

async function matching(
  states: readonly (keyof typeof stored)[],
): Promise<string[]> {
  const rows = await database.db
    .select({ tokenHash: setupTokens.tokenHash })
    .from(setupTokens)
    .where(inStates(stored, states, NOW))
    .orderBy(setupTokens.tokenHash);
  return rows.map(({ tokenHash }) => tokenHash);
}

describe("the states of a stored row", () => {
  it("puts every row in exactly one", async () => {
    expect(await matching(["active"])).toEqual(["active"]);
    expect(await matching(["expired"])).toEqual(["expired"]);
    expect(await matching(["ended"])).toEqual(["ended", "ended-late"]);
  });

  it("matches any of several, and nothing when there are none", async () => {
    expect(await matching(["active", "expired"])).toEqual([
      "active",
      "expired",
    ]);
    expect(await matching([])).toEqual([]);
  });
});
