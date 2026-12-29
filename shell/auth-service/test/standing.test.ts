import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { existsSync } from "node:fs";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { AuthRuntimeDatabase } from "../src/runtime-db";
import { readPersonStanding } from "../src/standing";
import { AuthUserStore } from "../src/user-store";

/** What another process of the brain finds in the auth database. */

let dir: string;
let database: AuthRuntimeDatabase;
let users: AuthUserStore;
beforeEach(async () => {
  dir = await mkdtemp(join(tmpdir(), "person-standing-"));
  database = new AuthRuntimeDatabase({ storageDir: dir });
  await database.start();
  users = new AuthUserStore(database.db);
});
afterEach(async () => {
  await database.stop();
  await rm(dir, { recursive: true, force: true });
});

describe("a person's standing", () => {
  it("follows the role, the status and whom the brain belongs to", async () => {
    const owner = await users.ensureFirstAdminUser({ displayName: "Owner" });
    expect(await readPersonStanding(dir, owner.id)).toEqual({
      admin: true,
      owner: true,
      personal: true,
    });

    const other = await users.createUser({
      displayName: "Ada",
      role: "admin",
    });
    const ada = { admin: true, owner: false, personal: true };
    expect(await readPersonStanding(dir, other.id)).toEqual(ada);
    await users.updateUserStatus(other.id, "suspended");
    expect(await readPersonStanding(dir, other.id)).toEqual({
      ...ada,
      admin: false,
    });
    await users.updateUserStatus(other.id, "active");
    await users.updateUserRole(other.id, "trusted");
    expect(await readPersonStanding(dir, other.id)).toEqual({
      ...ada,
      admin: false,
    });

    await users.configureBrainAnchor({
      kind: "collective",
      displayName: "Team",
      profileEntityId: "anchor-profile/anchor-profile",
    });
    expect(await readPersonStanding(dir, owner.id)).toEqual({
      admin: true,
      owner: false,
      personal: false,
    });
  });

  it("is none for somebody who was removed", async () => {
    await users.ensureFirstAdminUser({ displayName: "Owner" });
    expect(await readPersonStanding(dir, "gone")).toEqual({
      admin: false,
      owner: false,
      personal: true,
    });
  });

  it("is an error, never a no, when it can't be read", async () => {
    // Nobody set this brain up yet.
    expect(await readPersonStanding(dir, "owner").catch(() => "error")).toBe(
      "error",
    );
    const missing = join(dir, "missing");
    expect(
      await readPersonStanding(missing, "owner").catch(() => "error"),
    ).toBe("error");
    expect(existsSync(missing)).toBe(false);
  });
});
