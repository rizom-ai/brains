import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { ownerGitSetting } from "@brains/directory-sync/owner-git-policy";
import { ownerSettingsFor } from "@brains/plugins/internal/owner-setting";
import { createSealing } from "@brains/plugins/internal/sealing";
import { RuntimeStateService } from "@brains/runtime-state";
import { migrateRuntimeState } from "@brains/runtime-state/migrate";
import type {
  OwnerGitState,
  SavedOwnerGit,
} from "@brains/directory-sync/owner-git-policy";
import { gitOwnerState } from "../src/lib/git-owner-setting";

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

const state = (key?: string): OwnerGitState =>
  gitOwnerState("/nowhere", {
    XDG_DATA_HOME: dir,
    ...(key ? { BRAIN_ENCRYPTION_KEY: key } : {}),
  });
const read = (key?: string): ReturnType<OwnerGitState["read"]> =>
  state(key).read();

describe("the connection the broker reads", () => {
  it("is none before anything is connected, with or without a key", async () => {
    expect(await read(KEY)).toBeNull();
    expect(await read()).toBeNull();
  });

  it("is what Studio saved, with whether it is paused", async () => {
    await save();
    expect(await read(KEY)).toEqual({ ...setting, revision: 1 });
  });

  it("is paused until it is approved again, unless it changed meanwhile", async () => {
    await save();
    const saved = await read(KEY);
    if (!saved) throw new Error("Nothing was saved");
    await state(KEY).lapse(saved, "admin");
    const lapsed: SavedOwnerGit = {
      config: { ...setting.config, approval: { lapsed: "admin" } },
      paused: true,
      revision: 2,
    };
    expect(await read(KEY)).toEqual(lapsed);
    await state(KEY).lapse(saved, "repository");
    expect(await read(KEY)).toEqual(lapsed);
  });

  it("answers no question about people without the auth database", async () => {
    expect(
      await state(KEY)
        .person("owner")
        .catch(() => "error"),
    ).toBe("error");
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
