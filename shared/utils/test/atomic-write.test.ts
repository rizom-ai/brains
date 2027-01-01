import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdir, mkdtemp, readdir, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { atomicWriteTempPath, writeFileAtomic } from "../src/atomic-write";

describe("writeFileAtomic", () => {
  let dir: string;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "atomic-write-"));
  });

  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it("replaces a file and leaves no temporary file behind", async () => {
    const target = join(dir, "note.md");
    await writeFileAtomic(target, "old");
    await writeFileAtomic(target, new TextEncoder().encode("new"));

    expect(await Bun.file(target).text()).toBe("new");
    expect(await readdir(dir)).toEqual(["note.md"]);
  });

  it("replaces a file with the longest name a disk takes", async () => {
    const name = `${"長".repeat(84)}.md`;
    expect(Buffer.byteLength(name)).toBe(255);

    await writeFileAtomic(join(dir, name), "text");

    expect(await readdir(dir)).toEqual([name]);
  });

  it("removes its temporary file when the replace fails", async () => {
    const target = join(dir, "occupied");
    await mkdir(join(target, "child"), { recursive: true });

    await expect(writeFileAtomic(target, "new")).rejects.toThrow();

    expect(await readdir(dir)).toEqual(["occupied"]);
    expect(await readdir(target)).toEqual(["child"]);
  });

  it("names its temporary file as a dotfile beside the target", () => {
    expect(atomicWriteTempPath("/sync/post/hello.md")).toMatch(
      /^\/sync\/post\/\.[\da-f-]+\.brains-write$/,
    );
  });
});
