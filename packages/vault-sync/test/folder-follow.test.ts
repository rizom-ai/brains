import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { link as linkFs } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  FOLDER_STATE_DIR,
  FolderVault,
  lockFolder,
  watchFolder,
} from "../src/folder";

let root: string;
beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), "folder-follow-"));
});
afterEach(() => rmSync(root, { recursive: true, force: true }));

const bytes = (text: string): Uint8Array => new TextEncoder().encode(text);

/** Wait until a condition holds, or give up after a while. */
async function until(holds: () => boolean, ms = 2_000): Promise<void> {
  const deadline = Date.now() + ms;
  const tick = async (): Promise<void> => {
    if (holds() || Date.now() > deadline) return;
    await Bun.sleep(20);
    return tick();
  };
  await tick();
}

describe("watching a folder", () => {
  it("hears saves, new folders and deletions, by vault path", async () => {
    const heard = new Set<string>();
    const watching = watchFolder(root, {
      onPath: (path) => heard.add(path),
      onRoot: () => undefined,
    });
    await Bun.sleep(50);

    writeFileSync(join(root, "tea.md"), "# Tea\n");
    mkdirSync(join(root, "post", "deep"), { recursive: true });
    await Bun.sleep(50);
    writeFileSync(join(root, "post", "deep", "first.md"), "# First\n");
    rmSync(join(root, "tea.md"));
    await until(() => heard.has("post/deep/first.md") && heard.has("tea.md"));
    watching.close();

    expect(heard.has("tea.md")).toBe(true);
    expect(heard.has("post/deep/first.md")).toBe(true);
  });

  it("does not hear hidden files and folders", async () => {
    const heard = new Set<string>();
    const watching = watchFolder(root, {
      onPath: (path) => heard.add(path),
      onRoot: () => undefined,
    });
    await Bun.sleep(50);

    mkdirSync(join(root, FOLDER_STATE_DIR));
    writeFileSync(join(root, FOLDER_STATE_DIR, "state.json"), "{}");
    writeFileSync(join(root, ".DS_Store"), "x");
    writeFileSync(join(root, "seen.md"), "x");
    await until(() => heard.has("seen.md"));
    watching.close();

    expect([...heard]).toEqual(["seen.md"]);
  });
});

describe("the folder vault's own removals", () => {
  it("are told apart from the person's for a moment; its writes are not removals", async () => {
    const vault = new FolderVault(root);
    writeFileSync(join(root, "old.md"), "# Old\n");

    await vault.write("tea.md", bytes("# Tea\n"));
    await vault.rename("old.md", "post/old.md");
    await vault.trash("post/old.md");

    expect(vault.isOwnRemoval("old.md")).toBe(true);
    expect(vault.isOwnRemoval("post/old.md")).toBe(true);
    expect(vault.isOwnRemoval("tea.md")).toBe(false);
    expect(vault.isOwnRemoval("other.md")).toBe(false);
  });

  it("are the person's again once the moment has passed", async () => {
    let now = Date.now();
    const vault = new FolderVault(root, { now: (): number => now });

    writeFileSync(join(root, "tea.md"), "# Tea\n");
    await vault.trash("tea.md");
    now += 10_000;

    expect(vault.isOwnRemoval("tea.md")).toBe(false);
  });
});

describe("one sync of a folder at a time", () => {
  it("is held until released, and then free again", async () => {
    const held = await lockFolder(root);
    expect("release" in held).toBe(true);

    const second = await lockFolder(root);
    expect(second).toEqual({ heldBy: process.pid });

    if ("release" in held) await held.release();
    expect(existsSync(join(root, FOLDER_STATE_DIR, "lock"))).toBe(false);
    const third = await lockFolder(root);
    expect("release" in third).toBe(true);
    if ("release" in third) await third.release();
  });

  it("is taken over from a process that is gone", async () => {
    mkdirSync(join(root, FOLDER_STATE_DIR));
    // No process has this id: the highest a Linux pid can be, plus one.
    writeFileSync(join(root, FOLDER_STATE_DIR, "lock"), "4194305\n");

    const held = await lockFolder(root);

    expect("release" in held).toBe(true);
    expect(readFileSync(join(root, FOLDER_STATE_DIR, "lock"), "utf8")).toBe(
      `${process.pid}\n`,
    );
    if ("release" in held) await held.release();
  });

  it("is taken over from this process id when this process does not hold it, as after a restart in a container", async () => {
    mkdirSync(join(root, FOLDER_STATE_DIR));
    writeFileSync(join(root, FOLDER_STATE_DIR, "lock"), `${process.pid}\n`);

    const held = await lockFolder(root);

    expect("release" in held).toBe(true);
    if ("release" in held) await held.release();
  });

  it("is won by only one of two takers at once", async () => {
    mkdirSync(join(root, FOLDER_STATE_DIR));
    writeFileSync(join(root, FOLDER_STATE_DIR, "lock"), "4194305\n");

    const [first, second] = await Promise.all([
      lockFolder(root),
      lockFolder(root),
    ]);

    const won = [first, second].filter((one) => "release" in one);
    expect(won).toHaveLength(1);
    for (const one of won) if ("release" in one) await one.release();
  });

  it("is won by only one of two takers in one process, however slow the first", async () => {
    // The first taker has made the lock but not yet heard so: the second,
    // reading this process's id in it, must not take it for one left behind.
    const slowFirst = { calls: 0 };
    const link = async (existing: string, made: string): Promise<void> => {
      slowFirst.calls += 1;
      const first = slowFirst.calls === 1;
      await linkFs(existing, made);
      if (first) await new Promise((done) => setTimeout(done, 50));
    };

    const [first, second] = await Promise.all([
      lockFolder(root, { link }),
      lockFolder(root, { link }),
    ]);

    const won = [first, second].filter((one) => "release" in one);
    expect(won).toHaveLength(1);
    for (const one of won) if ("release" in one) await one.release();
  });
});

describe("watching a folder that goes away", () => {
  it("tells that the folder itself changed, and keeps running", async () => {
    let gone = false;
    const watching = watchFolder(root, {
      onPath: () => undefined,
      onRoot: () => {
        gone = true;
      },
    });
    await Bun.sleep(50);

    rmSync(root, { recursive: true, force: true });
    await until(() => gone);
    watching.close();

    expect(gone).toBe(true);
  });
});

describe("telling a folder from a file", () => {
  it("is a folder only when one is there", async () => {
    mkdirSync(join(root, "post"));
    writeFileSync(join(root, "tea.md"), "# Tea\n");
    const vault = new FolderVault(root);

    expect(await vault.isFolder("post")).toBe(true);
    expect(await vault.isFolder("tea.md")).toBe(false);
    expect(await vault.isFolder("gone")).toBe(false);
  });

  it("is held on a drive that makes no hard links, as a USB stick or a network share", async () => {
    const noLinks = async (): Promise<void> => {
      throw Object.assign(new Error("operation not permitted"), {
        code: "EPERM",
      });
    };

    const held = await lockFolder(root, { link: noLinks });
    const second = await lockFolder(root, { link: noLinks });

    expect("release" in held).toBe(true);
    expect(second).toEqual({ heldBy: process.pid });
    if ("release" in held) await held.release();
  });
});
