import { afterEach, describe, expect, it } from "bun:test";
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  symlinkSync,
  unlinkSync,
  utimesSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, join } from "node:path";
import { DriveClient, SyncEngine } from "../src";
import { FOLDER_STATE_DIR, FolderVault, folderStateStore } from "../src/folder";
import { openBrain, PASSWORD, USERNAME, type TestBrain } from "../src/test";

let brain: TestBrain | undefined;
let root: string | undefined;
afterEach(async () => {
  await brain?.close();
  if (root) rmSync(root, { recursive: true, force: true });
});

/** The brain, and a folder synced with it the way `brain sync` does. */
async function folderOnBrain(): Promise<{
  brain: TestBrain;
  root: string;
  engine: SyncEngine;
  vault: FolderVault;
}> {
  brain = await openBrain();
  root = mkdtempSync(join(tmpdir(), "folder-sync-"));
  const opened = brain;
  const vault = new FolderVault(root);
  const engine = new SyncEngine({
    vault,
    drive: new DriveClient(
      {
        address: "https://brain.example",
        username: USERNAME,
        password: PASSWORD,
      },
      (request) => opened.fetch(request),
    ),
    store: folderStateStore(root),
  });
  return { brain: opened, root, engine, vault };
}

/** A save the person made a while ago, so it is no longer being typed in. */
function saved(folder: string, path: string, content: string): void {
  writeFileSync(join(folder, path), content);
  const before = new Date(Date.now() - 60_000);
  utimesSync(join(folder, path), before, before);
}

describe("a folder synced with a brain", () => {
  it("takes the brain's notes on the first sync, and keeps its state hidden", async () => {
    const synced = await folderOnBrain();
    await synced.brain.write("note", "tea", "# Tea\n");

    const planned = await synced.engine.sync();
    expect(planned.status).toBe("first-sync");
    expect(planned.firstSync?.download).toEqual(["tea.md"]);

    const report = await synced.engine.applyFirstSync();

    expect(report.status).toBe("synced");
    expect(readFileSync(join(synced.root, "tea.md"), "utf8")).toContain(
      "# Tea",
    );
    expect(existsSync(join(synced.root, FOLDER_STATE_DIR, "state.json"))).toBe(
      true,
    );
    expect(await synced.vault.listFiles()).toEqual(["tea.md"]);
  });

  it("leaves a note whose file became a link alone in the brain, and names the link", async () => {
    const synced = await folderOnBrain();
    await synced.brain.write("note", "tea", "# Tea\n");
    await synced.engine.sync();
    await synced.engine.applyFirstSync();
    const secret = join(synced.root, "../", `${basename(synced.root)}-secret`);
    writeFileSync(secret, "the server's\n");
    unlinkSync(join(synced.root, "tea.md"));
    symlinkSync(secret, join(synced.root, "tea.md"));
    symlinkSync(secret, join(synced.root, "new.md"));
    await synced.brain.write("note", "tea", "# Tea\n\nFrom the brain.\n");

    synced.vault.settled("tea.md");
    const save = await synced.engine.syncFile("tea.md");
    const published = await synced.engine.publish("tea.md");
    const report = await synced.engine.sync();

    expect(save.issues.map(({ path }) => path)).toEqual(["tea.md"]);
    expect(published).toEqual({
      status: "unsent",
      reason: expect.stringContaining("symbolic link"),
    });
    expect(report).toMatchObject({
      status: "synced",
      uploaded: [],
      downloaded: [],
      deletedInBrain: [],
      issues: ["new.md", "tea.md"].map((path) => ({
        path,
        reason: expect.stringContaining("symbolic link"),
      })),
    });
    expect(report.decision).toBeUndefined();
    expect(readFileSync(secret, "utf8")).toBe("the server's\n");
    expect((await synced.brain.get("note", "tea"))?.content).toContain(
      "From the brain.",
    );
    expect(await synced.brain.get("note", "new")).toBeFalsy();
    rmSync(secret);
  });

  it("plans a first sync that fetches nothing into a link", async () => {
    const synced = await folderOnBrain();
    await synced.brain.write("note", "tea", "# Tea\n");
    await synced.brain.write("note", "milk", "# Milk\n");
    symlinkSync(join(synced.root, "nowhere"), join(synced.root, "tea.md"));

    const planned = await synced.engine.sync();
    const report = await synced.engine.applyFirstSync();

    expect(planned.firstSync?.download).toEqual(["milk.md"]);
    expect(report.downloaded).toEqual(["milk.md"]);
    expect(report.issues.map(({ path }) => path)).toEqual(["tea.md"]);
  });

  it("sends up a note saved in the folder", async () => {
    const synced = await folderOnBrain();
    await synced.brain.write("note", "tea", "# Tea\n");
    await synced.engine.sync();
    await synced.engine.applyFirstSync();

    saved(synced.root, "tea.md", "# Tea\n\nThree minutes.\n");
    const report = await synced.engine.sync();

    expect(report.uploaded).toEqual(["tea.md"]);
    expect((await synced.brain.get("note", "tea"))?.content).toContain(
      "Three minutes.",
    );
  });

  it("puts a note the brain deleted into the folder's own trash", async () => {
    const synced = await folderOnBrain();
    await synced.brain.write("note", "tea", "# Tea\n");
    await synced.engine.sync();
    await synced.engine.applyFirstSync();

    await synced.brain.remove("note", "tea");
    const report = await synced.engine.sync();

    expect(report.trashed).toEqual(["tea.md"]);
    expect(existsSync(join(synced.root, "tea.md"))).toBe(false);
    expect(await synced.vault.listFiles()).toEqual([]);
  });
});
