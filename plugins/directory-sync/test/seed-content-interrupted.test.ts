import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSilentLogger } from "@brains/test-utils";
import { getErrorMessage } from "@brains/utils/error";
import { copySeedContentIfNeeded } from "../src/lib/seed-content";
import { createMockGitSync } from "./fixtures";

/** A first start that stops halfway leaves no brain without its seeds. */
describe("seeding that was interrupted", () => {
  let scratch: string;
  let brain: string;
  let seed: string;

  beforeEach(async () => {
    scratch = await mkdtemp(join(tmpdir(), "seed-interrupted-"));
    brain = join(scratch, "brain-data");
    seed = join(scratch, "seed-content");
    await mkdir(join(seed, "note"), { recursive: true });
    await writeFile(join(seed, "a.md"), "first");
    await writeFile(join(seed, "note", "b.md"), "second");
    // Cannot be read, so the copy stops here.
    await symlink(join(scratch, "nowhere"), join(seed, "note", "c.md"));
  });

  afterEach(async () => {
    await rm(scratch, { recursive: true, force: true });
  });

  const start = (
    gitSync?: Parameters<typeof copySeedContentIfNeeded>[3],
  ): Promise<void> =>
    copySeedContentIfNeeded(brain, createSilentLogger(), seed, gitSync);

  const mend = async (): Promise<void> => {
    await rm(join(seed, "note", "c.md"));
    await writeFile(join(seed, "note", "c.md"), "third");
  };

  const stopHalfway = async (): Promise<void> => {
    expect(await start().catch(getErrorMessage)).toContain("ENOENT");
    await mend();
  };

  const files = async (): Promise<string[]> =>
    (await readdir(brain, { recursive: true })).sort();

  it("is finished at the next start, and then over", async () => {
    await stopHalfway();
    await start();
    expect(await files()).toEqual(["a.md", "note", "note/b.md", "note/c.md"]);
    expect(await readFile(join(brain, "note", "c.md"), "utf8")).toBe("third");

    // What someone removes later stays removed.
    await rm(join(brain, "a.md"));
    await start();
    expect(await files()).toEqual(["note", "note/b.md", "note/c.md"]);
  });

  it("keeps what is there already", async () => {
    await stopHalfway();
    await writeFile(join(brain, "a.md"), "mine");
    await writeFile(join(brain, "note", "c.md"), "mine too");
    await writeFile(join(brain, "own.md"), "new");
    await start();
    expect(await readFile(join(brain, "a.md"), "utf8")).toBe("mine");
    expect(await readFile(join(brain, "note", "c.md"), "utf8")).toBe(
      "mine too",
    );
    expect(await files()).toEqual([
      "a.md",
      "note",
      "note/b.md",
      "note/c.md",
      "own.md",
    ]);
  });

  it("is finished in a checkout that was committed to since", async () => {
    await stopHalfway();
    await start(
      createMockGitSync({
        getStatus: async () => ({
          isRepo: true,
          connected: true,
          hasChanges: false,
          ahead: 0,
          behind: 0,
          branch: "main",
          lastCommit: "a".repeat(40),
          files: [],
        }),
      }),
    );
    expect(await files()).toEqual(["a.md", "note", "note/b.md", "note/c.md"]);
  });

  it("does not replace a hidden file of a folder it takes for empty", async () => {
    await mend();
    await writeFile(join(seed, ".gitignore"), "seeded");
    await mkdir(brain);
    await writeFile(join(brain, ".gitignore"), "mine");
    await start();
    expect(await readFile(join(brain, ".gitignore"), "utf8")).toBe("mine");
    expect(await readFile(join(brain, "a.md"), "utf8")).toBe("first");
  });
});
