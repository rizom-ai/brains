import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ownerGitSetting } from "@brains/directory-sync/owner-git-policy";
import { ownerSettingsFor } from "@brains/plugins/internal/owner-setting";
import { createSealing } from "@brains/plugins/internal/sealing";
import { RuntimeStateService } from "@brains/runtime-state";
import { migrateRuntimeState } from "@brains/runtime-state/migrate";
import { gitOwnerReader } from "../src/lib/git-owner-setting";

/** What the broker process reads of the repository connected in Studio. */

const KEY = "k".repeat(32);
const setting = {
  config: {
    repo: "example/notes",
    branch: "main",
    repositoryId: 42,
    token: "fixture_only",
    interval: 5,
  },
  paused: true,
};
let dir: string;

beforeEach(async () => {
  dir = mkdtempSync(join(tmpdir(), "git-owner-setting-"));
  await migrateRuntimeState({ url: `file:${join(dir, "runtime-state.db")}` });
});
afterEach(() => rmSync(dir, { recursive: true, force: true }));

async function save(): Promise<void> {
  const db = RuntimeStateService.createFresh({
    url: `file:${join(dir, "runtime-state.db")}`,
  });
  try {
    await ownerSettingsFor(db, createSealing(KEY))(
      "connection.git",
      ownerGitSetting,
    )?.replace(0, "owner", setting);
  } finally {
    db.close();
  }
}

const read = (key?: string): ReturnType<ReturnType<typeof gitOwnerReader>> =>
  gitOwnerReader("/nowhere", {
    XDG_DATA_HOME: dir,
    ...(key ? { BRAIN_ENCRYPTION_KEY: key } : {}),
  })();

describe("the connection the broker reads", () => {
  it("is none before anything is connected, with or without a key", async () => {
    expect(await read(KEY)).toBeNull();
    expect(await read()).toBeNull();
  });

  it("is what Studio saved, with whether it is paused", async () => {
    await save();
    expect(await read(KEY)).toEqual(setting);
  });

  it("is an error, never nothing, when what was saved can't be opened", async () => {
    await save();
    for (const key of [undefined, "w".repeat(32)]) {
      const failure = await read(key).then(
        () => "",
        (error: unknown) => String(error),
      );
      expect(failure).toContain("Cannot read the saved Git connection");
      expect(failure).not.toContain("fixture_only");
    }
  });
});
