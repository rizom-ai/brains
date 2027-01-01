import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdir, mkdtemp, rm, symlink, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { linkOnPath } from "../src/linked-path";

describe("linkOnPath", () => {
  let root: string;
  let folder: string;

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "linked-path-"));
    folder = join(root, "folder");
    await mkdir(join(folder, "a/b"), { recursive: true });
    await writeFile(join(folder, "a/b/file.md"), "");
  });

  afterEach(() => rm(root, { recursive: true, force: true }));

  it("finds none on the way to a file, to nothing, or to the folder itself", async () => {
    expect(await linkOnPath(folder, "a/b/file.md")).toBeUndefined();
    expect(await linkOnPath(folder, join(folder, "a/b"))).toBeUndefined();
    expect(await linkOnPath(folder, "a/none/file.md")).toBeUndefined();
    expect(await linkOnPath(folder, folder)).toBeUndefined();
  });

  it("names the first link, whether it leads somewhere or not", async () => {
    await symlink(join(folder, "a"), join(folder, "a/b/again"));
    await symlink(join(root, "nowhere"), join(folder, "gone.md"));

    expect(await linkOnPath(folder, "a/b/again/b/again/b/file.md")).toBe(
      "a/b/again",
    );
    expect(await linkOnPath(folder, "a/b/again")).toBe("a/b/again");
    expect(await linkOnPath(folder, join(folder, "gone.md"))).toBe("gone.md");
  });

  it("lets the folder itself be a link", async () => {
    await symlink(folder, join(root, "linked"));

    expect(
      await linkOnPath(join(root, "linked"), "a/b/file.md"),
    ).toBeUndefined();
  });
});
