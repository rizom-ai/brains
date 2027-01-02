import { describe, expect, test, spyOn } from "bun:test";
import {
  createMockAssetStore,
  createTestEntity,
} from "@brains/entity-service/test";
import type { BaseEntity } from "@brains/plugins";
import {
  createMockServicePluginContext,
  createMockShell,
} from "@brains/plugins/test";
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
import { FileOperations } from "../src/lib/file-operations";
import { DirectorySyncRuntime } from "../src/lib/directory-sync-runtime";
import { DirectorySyncOperationStatusService } from "../src/lib/directory-sync-operation-status";
import { DurableEntityExportDispatcher } from "../src/lib/durable-entity-export-dispatcher";
import type { DurableEntityExportIntent } from "../src/lib/durable-entity-export";

async function fixture(): Promise<{
  dispatcher: DurableEntityExportDispatcher;
  status: DirectorySyncOperationStatusService;
  files: FileOperations;
  dir: string;
  queue: (id: string, operation?: "upsert" | "delete") => void;
  pending: () => DurableEntityExportIntent[];
  close: () => Promise<void>;
}> {
  const dir = await mkdtemp(join(tmpdir(), "durable-placement-"));
  const context = createMockServicePluginContext();
  const status = new DirectorySyncOperationStatusService(
    createMockShell().getRuntimeState(),
    context.jobs,
    context.logger,
    dir,
  );
  const runtime = new DirectorySyncRuntime();
  const files = new FileOperations(dir, {
    serializeEntity: (e): string => e.content,
    hasEntityType: (): boolean => true,
    openAsset: createMockAssetStore().openAsset,
    getEntityTypes: (): string[] => [],
    fileExtension: (): ".md" | ".yaml" => ".md",
    deserializeEntity: (): Record<string, never> => ({}),
    unkeptFrontmatterKeys: (): string[] => [],
    unkeptText: (): string[] => [],
    getEntityTypeConfig: (): { containedIn?: string } => ({}),
  });
  let pending: DurableEntityExportIntent[] = [];
  const dispatcher = new DurableEntityExportDispatcher({
    runtime,
    operationStatus: status,
    logger: context.logger,
    debounceMs: 60_000,
    directorySync: {
      writeEntityFile: (entity): Promise<void> => files.writeEntity(entity),
      removeEntityFiles: (entityType, id): Promise<void> =>
        files.deleteEntityFiles(entityType, id),
      pendingDelete: async (): Promise<undefined> => undefined,
      completePendingDelete: async (): Promise<void> => {},
    },
    entityService: {
      listPendingEntityExports: async (): Promise<
        DurableEntityExportIntent[]
      > => [...pending],
      hasPendingEntityExports: async (): Promise<boolean> => pending.length > 0,
      getEntityRaw: async ({ id }): Promise<BaseEntity> =>
        createTestEntity("note", { id }),
      acknowledgeEntityExports: async ({ intents }): Promise<number> => {
        const revisions = new Set(intents.map((i) => i.revision));
        const before = pending.length;
        pending = pending.filter((i) => !revisions.has(i.revision));
        return before - pending.length;
      },
    },
  });
  return {
    dispatcher,
    status,
    files,
    dir,
    queue: (id, operation = "upsert"): void => {
      pending.push({
        entityType: "note",
        entityId: id,
        operation,
        revision: `${operation}/${id}`,
        markedAt: 1,
      });
    },
    pending: (): DurableEntityExportIntent[] => pending,
    close: async (): Promise<void> => {
      await runtime.close();
      await rm(dir, { recursive: true, force: true });
    },
  };
}

describe("durable placement refusals", () => {
  test("settles a refusal, exports the next valid intent and retains the issue across successful drains", async () => {
    const f = await fixture();
    try {
      f.queue("book:intro");
      f.queue("valid");
      await f.dispatcher.settleBeforeCleanup();
      expect(f.pending()).toEqual([]);
      expect((await f.status.getSnapshot()).issues).toEqual([
        expect.objectContaining({ kind: "placement", path: "note/book:intro" }),
      ]);
      f.queue("unrelated");
      await f.dispatcher.settleBeforeCleanup();
      expect((await f.status.getSnapshot()).issues).toHaveLength(1);
      f.queue("book:intro", "delete");
      await f.dispatcher.settleBeforeCleanup();
      expect(f.pending()).toEqual([]);
      expect((await f.status.getSnapshot()).issues).toEqual([]);
    } finally {
      await f.close();
    }
  });

  test("settles an export a link stands in front of, names the link and exports the next", async () => {
    const f = await fixture();
    const server = await mkdtemp(join(tmpdir(), "durable-placement-server-"));
    try {
      await symlink(join(server, "motd"), join(f.dir, "motd.md"));
      f.queue("motd");
      f.queue("valid");

      await f.dispatcher.settleBeforeCleanup();

      expect(f.pending()).toEqual([]);
      expect(await readdir(server)).toEqual([]);
      expect((await readdir(f.dir)).sort()).toEqual(["motd.md", "valid.md"]);
      expect((await f.status.getSnapshot()).issues).toEqual([
        expect.objectContaining({
          kind: "placement",
          path: "note/motd",
          message: expect.stringContaining("motd.md is a symbolic link"),
        }),
      ]);

      await rm(join(f.dir, "motd.md"));
      f.queue("motd");
      await f.dispatcher.settleBeforeCleanup();
      expect((await f.status.getSnapshot()).issues).toEqual([]);
    } finally {
      await f.close();
      await rm(server, { recursive: true, force: true });
    }
  });

  test("settles an export a file in another encoding stands in the way of, and exports the next", async () => {
    const f = await fixture();
    try {
      const latin = Buffer.from("Café\n", "latin1");
      await writeFile(join(f.dir, "old.md"), latin);
      f.queue("old");
      f.queue("valid");

      await f.dispatcher.settleBeforeCleanup();

      expect(f.pending()).toEqual([]);
      expect(await readFile(join(f.dir, "old.md"))).toEqual(latin);
      expect((await readdir(f.dir)).sort()).toEqual(["old.md", "valid.md"]);
      expect((await f.status.getSnapshot()).issues).toEqual([
        expect.objectContaining({
          kind: "placement",
          path: "note/old",
          message: expect.stringContaining("old.md is not UTF-8 text"),
        }),
      ]);
    } finally {
      await f.close();
    }
  });

  test("clears only the matching placement issue when an entity exports", async () => {
    const f = await fixture();
    try {
      await f.status.recordIssue({
        kind: "placement",
        path: "note/valid",
        message: "Historical refusal",
      });
      await f.status.recordIssue({
        kind: "placement",
        path: "note/other",
        message: "Other refusal",
      });
      f.queue("valid");
      await f.dispatcher.settleBeforeCleanup();
      expect((await f.status.getSnapshot()).issues.map((i) => i.path)).toEqual([
        "note/other",
      ]);
    } finally {
      await f.close();
    }
  });

  test("clears an export problem only once its own file is exported or gone", async () => {
    const f = await fixture();
    try {
      await f.status.addExportResult({
        exported: 0,
        failed: 3,
        errors: ["valid", "gone", "other"].map((entityId) => ({
          entityType: "note",
          entityId,
          error: "disk unavailable",
        })),
      });
      await f.status.recordIssue({
        kind: "export",
        message: "Entity export failed",
      });
      f.queue("valid");
      f.queue("gone", "delete");
      await f.dispatcher.settleBeforeCleanup();
      expect((await f.status.getSnapshot()).issues.map((i) => i.path)).toEqual([
        "note/other.md",
      ]);
    } finally {
      await f.close();
    }
  });

  test("a name no disk takes is reported, and every other entry is written and removed as before", async () => {
    const f = await fixture();
    try {
      // 260 letters, 270 bytes of Chinese, and one the drive once took.
      const tooLong = ["x".repeat(260), "長".repeat(90), "y".repeat(300)];
      // Fits the disk; only a longer temporary name would not.
      const long = "長".repeat(79);
      for (const id of [...tooLong, long, "later"]) f.queue(id);
      await f.dispatcher.settleBeforeCleanup();

      expect(f.pending()).toEqual([]);
      expect((await readdir(f.dir)).sort()).toEqual(["later.md", `${long}.md`]);
      const { issues } = await f.status.getSnapshot();
      expect(issues.map(({ kind, path }) => [kind, path])).toEqual(
        [...tooLong]
          .reverse()
          .map((id) => ["placement", `note/${id}`.slice(0, 300)]),
      );
      expect(issues[1]?.message).toBe(
        "Saved but not exported: its file name would be longer than the 255 bytes a disk takes. Copy the text into a new entry with a shorter name, then delete this one.",
      );

      for (const id of [...tooLong, long]) f.queue(id, "delete");
      await f.dispatcher.settleBeforeCleanup();
      expect(f.pending()).toEqual([]);
      expect(await readdir(f.dir)).toEqual(["later.md"]);
      expect((await f.status.getSnapshot()).issues).toEqual([]);
    } finally {
      await f.close();
    }
  });

  test("an entry whose file cannot be written waits by itself, by name", async () => {
    const f = await fixture();
    try {
      // A folder where the note's file belongs.
      await mkdir(join(f.dir, "blocked.md", "inside"), { recursive: true });
      await f.status.recordIssue({ kind: "export", message: "An old failure" });
      f.queue("blocked");
      f.queue("later");
      await expect(f.dispatcher.settleBeforeCleanup()).rejects.toThrow(
        "note/blocked",
      );

      expect(await Bun.file(join(f.dir, "later.md")).exists()).toBe(true);
      expect(f.pending().map((intent) => intent.entityId)).toEqual(["blocked"]);
      expect((await f.status.getSnapshot()).issues).toEqual([
        expect.objectContaining({
          kind: "export",
          path: "note/blocked.md",
          message: expect.stringContaining("Saved but not exported: "),
        }),
      ]);

      await rm(join(f.dir, "blocked.md"), { recursive: true });
      await f.dispatcher.settleBeforeCleanup();
      expect(f.pending()).toEqual([]);
      expect((await f.status.getSnapshot()).issues).toEqual([]);
    } finally {
      await f.close();
    }
  });

  test("a link, a name too long and a failed write each leave one issue, and none holds up the rest", async () => {
    const f = await fixture();
    const tooLong = "長".repeat(90);
    const issues = async (): Promise<(string | undefined)[][]> =>
      (await f.status.getSnapshot()).issues
        .map(({ kind, path }) => [kind, path])
        .sort();
    try {
      await symlink(join(f.dir, "nowhere"), join(f.dir, "linked.md"));
      await mkdir(join(f.dir, "blocked.md", "inside"), { recursive: true });
      for (const id of ["linked", tooLong, "blocked", "later"]) f.queue(id);
      await expect(f.dispatcher.settleBeforeCleanup()).rejects.toThrow(
        "note/blocked",
      );

      // Refused ones have left the queue; the failed one is tried again.
      expect(f.pending().map((intent) => intent.entityId)).toEqual(["blocked"]);
      expect(await Bun.file(join(f.dir, "later.md")).exists()).toBe(true);
      expect(await issues()).toEqual([
        ["export", "note/blocked.md"],
        ["placement", "note/linked"],
        ["placement", `note/${tooLong}`],
      ]);

      // Each now meets the other's problem: the old issue makes way.
      await rm(join(f.dir, "linked.md"));
      await mkdir(join(f.dir, "linked.md", "inside"), { recursive: true });
      await rm(join(f.dir, "blocked.md"), { recursive: true });
      await symlink(join(f.dir, "nowhere"), join(f.dir, "blocked.md"));
      f.queue("linked");
      await expect(f.dispatcher.settleBeforeCleanup()).rejects.toThrow(
        "note/linked",
      );
      expect(f.pending().map((intent) => intent.entityId)).toEqual(["linked"]);
      expect(await issues()).toEqual([
        ["export", "note/linked.md"],
        ["placement", "note/blocked"],
        ["placement", `note/${tooLong}`],
      ]);

      await rm(join(f.dir, "linked.md"), { recursive: true });
      await rm(join(f.dir, "blocked.md"));
      f.queue("blocked");
      f.queue(tooLong, "delete");
      await f.dispatcher.settleBeforeCleanup();
      expect(f.pending()).toEqual([]);
      expect(await issues()).toEqual([]);
      expect((await readdir(f.dir)).sort()).toEqual([
        "blocked.md",
        "later.md",
        "linked.md",
      ]);
    } finally {
      await f.close();
    }
  });

  test("persists the issue before acknowledging and retries if status persistence fails", async () => {
    const f = await fixture();
    try {
      f.queue("book:intro");
      const error = new Error("status store unavailable");
      spyOn(f.status, "recordIssue").mockRejectedValueOnce(error);
      expect(
        await f.dispatcher.settleBeforeCleanup().catch((e: unknown) => e),
      ).toMatchObject({ cause: error });
      expect(f.pending()).toHaveLength(1);
      await f.dispatcher.settleBeforeCleanup();
      expect(f.pending()).toEqual([]);
      expect((await f.status.getSnapshot()).issues).toEqual([
        expect.objectContaining({ kind: "placement" }),
      ]);
    } finally {
      await f.close();
    }
  });

  test("unrelated filesystem errors still fail the drain and retain the intent", async () => {
    const f = await fixture();
    try {
      const error = new Error("disk unavailable");
      spyOn(f.files, "writeEntity").mockRejectedValue(error);
      f.queue("valid");
      expect(
        await f.dispatcher.settleBeforeCleanup().catch((e: unknown) => e),
      ).toMatchObject({ cause: error });
      expect(f.pending()).toHaveLength(1);
    } finally {
      await f.close();
    }
  });

  test("standing issues retain exact historical identities, not normalized filesystem keys", async () => {
    const f = await fixture();
    try {
      for (const id of [
        "bad/name",
        "bad\\name",
        ...Array.from({ length: 9 }, (_, i) => `book:part-${i}`),
      ])
        f.queue(id);
      await f.dispatcher.settleBeforeCleanup();
      expect((await f.status.getSnapshot()).issues).toHaveLength(11);
      f.queue("bad/name", "delete");
      await f.dispatcher.settleBeforeCleanup();
      const paths = (await f.status.getSnapshot()).issues.map((i) => i.path);
      expect(paths).toHaveLength(10);
      expect(paths).toContain("note/bad\\name");
      expect(paths).not.toContain("note/bad/name");
    } finally {
      await f.close();
    }
  });
});
