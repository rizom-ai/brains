import { describe, it, expect } from "bun:test";
import {
  directorySyncPathContract,
  directorySyncPathResponseSchema,
  directorySyncStatusContract,
} from "@brains/contracts";
import { registerMessageHandlers } from "../src/lib/message-handlers";
import type {
  GitStatusSource,
  SyncHandlerSource,
} from "../src/lib/message-handlers";
import { createPluginHarness } from "@brains/plugins/test";
import { syncContextOn } from "./sync-runtime";
import type { DirectorySyncStatus, GitSyncStatus } from "../src/types";

/**
 * sync:status:request is the cross-plugin status surface consumed by the
 * Studio editor's save-pipeline strip. It must report when the directory last
 * synced and, when git is enabled, whether the working tree has pending
 * changes and what the latest commit is — degrading to git: null when git
 * is unavailable rather than failing the whole status.
 */

function fakeDirectorySync(
  overrides: Partial<DirectorySyncStatus> = {},
): SyncHandlerSource {
  const status: DirectorySyncStatus = {
    syncPath: "/tmp/sync",
    exists: true,
    watching: false,
    files: [],
    stats: { totalFiles: 0, byEntityType: {} },
    ...overrides,
  };
  return { getStatus: async () => status };
}

async function setup(options: {
  directorySync: SyncHandlerSource;
  gitSync?: GitStatusSource;
}): Promise<ReturnType<typeof createPluginHarness>> {
  const harness = createPluginHarness({ dataDir: "/tmp/test-sync-status" });
  const context = await syncContextOn(
    harness.getMockShell(),
    harness.getServiceContext("directory-sync"),
  );

  registerMessageHandlers(
    context,
    () => options.directorySync,
    context.logger,
    () => options.gitSync,
  );

  return harness;
}

describe("sync:path:request placement preview", () => {
  it("accepts an older placement response without an admission verdict", () => {
    expect(
      directorySyncPathResponseSchema.parse({
        relativePath: "intro.md",
        leaf: null,
      }),
    ).toEqual({ relativePath: "intro.md", leaf: null });
  });
  it.each([
    ["note", "book:intro", { entityType: "book", id: "intro" }, false],
    ["note", "intro", { entityType: "note", id: "intro" }, true],
    [
      "site-content",
      "site-content:home:hero",
      { entityType: "site-content", id: "site-content:home:hero" },
      true,
    ],
    [
      "section",
      "home::hero",
      { entityType: "section", id: "home:hero" },
      false,
    ],
  ])(
    "returns a pure verdict for %s/%s without registered types",
    async (entityType, entityId, owner, writable) => {
      const harness = await setup({ directorySync: fakeDirectorySync() });
      try {
        expect(
          directorySyncPathContract.response.parse(
            await harness.sendMessage(directorySyncPathContract.name, {
              entityType,
              entityId,
              metadata: {},
              content: "",
            }),
          ),
        ).toMatchObject({ owner, writable });
      } finally {
        await harness.reset();
      }
    },
  );
  it("identifies the new filename segment without confusing it with the extension", async () => {
    const harness = await setup({ directorySync: fakeDirectorySync() });
    try {
      const result = directorySyncPathContract.response.parse(
        await harness.sendMessage(directorySyncPathContract.name, {
          entityType: "note",
          entityId: "book:.md",
          metadata: {},
          content: "",
        }),
      );
      expect(result).toEqual({
        relativePath: "book/.md.md",
        leaf: { start: 5, end: 8 },
        owner: { entityType: "book", id: ".md" },
        writable: false,
        nameTooLong: false,
      });
    } finally {
      await harness.reset();
    }
  });
  it.each([
    ["note", "intro", {}, "intro.md"],
    ["note", "book:intro", {}, "book/intro.md"],
    [
      "book-section",
      "book-1:part-1:chapter-2",
      {},
      "book-section/book-1/part-1/chapter-2.md",
    ],
    [
      "book-section",
      "book-section:intro",
      {},
      "book-section/book-section/intro.md",
    ],
    ["document", "book:chapter", {}, "document/book/chapter.pdf"],
    ["image", "book:cover", { format: "png" }, "image/book/cover.png"],
  ])(
    "previews %s/%s through directory-sync's existing placement rules",
    async (entityType, entityId, metadata, relativePath) => {
      const harness = await setup({ directorySync: fakeDirectorySync() });
      try {
        const result = directorySyncPathContract.response.parse(
          await harness.sendMessage(directorySyncPathContract.name, {
            entityType,
            entityId,
            metadata,
            content: "",
          }),
        );
        expect(result).toMatchObject({ relativePath });
      } finally {
        await harness.reset();
      }
    },
  );
});

describe("sync:path:request for a name no disk takes", () => {
  it("says the name is what stands in the way", async () => {
    const harness = await setup({ directorySync: fakeDirectorySync() });
    try {
      const ask = async (entityId: string): Promise<unknown> =>
        directorySyncPathContract.response.parse(
          await harness.sendMessage(directorySyncPathContract.name, {
            entityType: "note",
            entityId,
          }),
        );
      expect(await ask("x".repeat(253))).toMatchObject({
        writable: false,
        nameTooLong: true,
      });
      expect(await ask("x".repeat(252))).toMatchObject({
        writable: true,
        nameTooLong: false,
      });
    } finally {
      await harness.reset();
    }
  });
});

describe("sync:status:request message handler", () => {
  it("reports lastSync and the git state when git sync is enabled", async () => {
    const gitStatus: GitSyncStatus = {
      isRepo: true,
      connected: true,
      hasChanges: true,
      ahead: 1,
      behind: 0,
      branch: "main",
      lastCommit: "abc1234def5678",
      remote: "origin/main",
      files: [{ path: "post/hello.md", status: "M" }],
    };
    const harness = await setup({
      directorySync: fakeDirectorySync({
        lastSync: new Date("2026-07-09T10:00:00.000Z"),
        watching: true,
      }),
      gitSync: { getStatus: async () => gitStatus },
    });

    const result = directorySyncStatusContract.response.parse(
      await harness.sendMessage(directorySyncStatusContract.name, {}),
    );

    expect(result).toBeDefined();
    expect(result.syncPath).toBe("/tmp/sync");
    expect(result.isInitialized).toBe(true);
    expect(result.watchEnabled).toBe(true);
    expect(result.lastSync).toBe("2026-07-09T10:00:00.000Z");
    expect(result.git).toEqual({
      branch: "main",
      hasChanges: true,
      ahead: 1,
      behind: 0,
      lastCommit: "abc1234def5678",
      remote: "origin/main",
    });

    await harness.reset();
  });

  it("reports git: null when git sync is not enabled", async () => {
    const harness = await setup({ directorySync: fakeDirectorySync() });

    const result = directorySyncStatusContract.response.parse(
      await harness.sendMessage(directorySyncStatusContract.name, {}),
    );

    expect(result).toBeDefined();
    expect(result.git).toBeNull();
    expect(result.lastSync).toBeNull();

    await harness.reset();
  });

  it("degrades git to null when the git status query fails", async () => {
    const harness = await setup({
      directorySync: fakeDirectorySync(),
      gitSync: {
        getStatus: async () => {
          throw new Error("git unavailable");
        },
      },
    });

    const result = directorySyncStatusContract.response.parse(
      await harness.sendMessage(directorySyncStatusContract.name, {}),
    );

    expect(result).toBeDefined();
    expect(result.git).toBeNull();

    await harness.reset();
  });

  it("normalises absent commit and remote to null", async () => {
    const gitStatus: GitSyncStatus = {
      isRepo: true,
      connected: true,
      hasChanges: false,
      ahead: 0,
      behind: 0,
      branch: "main",
      files: [],
    };
    const harness = await setup({
      directorySync: fakeDirectorySync(),
      gitSync: { getStatus: async () => gitStatus },
    });

    const result = directorySyncStatusContract.response.parse(
      await harness.sendMessage(directorySyncStatusContract.name, {}),
    );

    expect(result.git).toEqual({
      branch: "main",
      hasChanges: false,
      ahead: 0,
      behind: 0,
      lastCommit: null,
      remote: null,
    });

    await harness.reset();
  });
});
