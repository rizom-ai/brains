import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import {
  appendFile,
  mkdir,
  mkdtemp,
  rm,
  symlink,
  unlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSilentLogger, waitUntil } from "@brains/test-utils";
import { FileWatcher } from "../src/lib/file-watcher";

describe("watching a content folder that holds symbolic links", () => {
  let root: string;
  let content: string;
  let server: string;
  let watcher: FileWatcher;
  let seen: [string, string][];

  const delivered = (path: string, event: string): boolean =>
    seen.some(([at, what]) => at === join(content, path) && what === event);

  beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), "content-links-watcher-"));
    content = join(root, "brain-data");
    server = join(root, "server");
    await mkdir(join(content, "post"), { recursive: true });
    await mkdir(server);
    await writeFile(join(server, "inside.md"), "the server's\n");
    seen = [];
    watcher = new FileWatcher({
      syncPath: content,
      watchInterval: 100,
      logger: createSilentLogger("content-links-watcher"),
      onFileChanges: async (changes): Promise<void> => {
        seen.push(...changes);
      },
    });
    await watcher.start();
  });

  afterEach(async () => {
    await watcher.stop();
    await rm(root, { recursive: true, force: true });
  });

  it(
    "tells of a link itself, never of what it leads to",
    async () => {
      await symlink(server, join(content, "post/linked"));
      await symlink(join(server, "inside.md"), join(content, "leak.md"));
      await waitUntil(
        () => delivered("post/linked", "add") && delivered("leak.md", "add"),
        "both links to arrive",
        { timeoutMs: 15_000 },
      );

      await appendFile(join(server, "inside.md"), "and more\n");
      await writeFile(join(server, "new.md"), "another\n");
      await writeFile(join(content, "post/real.md"), "a post\n");
      await waitUntil(
        () => delivered("post/real.md", "add"),
        "the post to arrive",
        { timeoutMs: 15_000 },
      );

      expect(seen.map(([path]) => path).sort()).toEqual(
        ["leak.md", "post/linked", "post/real.md"].map((path) =>
          join(content, path),
        ),
      );
    },
    { timeout: 40_000 },
  );

  it(
    "takes a link that is gone for no removed file",
    async () => {
      await symlink(join(server, "inside.md"), join(content, "leak.md"));
      await writeFile(join(content, "real.md"), "a note\n");
      await waitUntil(
        () => delivered("leak.md", "add") && delivered("real.md", "add"),
        "the link and the note to arrive",
        { timeoutMs: 15_000 },
      );

      await unlink(join(content, "leak.md"));
      await unlink(join(content, "real.md"));
      await waitUntil(
        () => delivered("real.md", "delete"),
        "the removed note to arrive",
        { timeoutMs: 15_000 },
      );

      expect(delivered("leak.md", "delete")).toBe(false);
    },
    { timeout: 40_000 },
  );
});
