import { createMockServicePluginContext } from "@brains/plugins/test";
import { describe, it, expect, mock } from "bun:test";
import { DirectoryDeleteJobHandler } from "../../src/handlers/directoryDeleteJobHandler";
import {
  createMockLogger,
  createSilentLogger,
  createMockProgressReporter,
} from "@brains/test-utils";
import { createMockDirectorySync } from "../fixtures";
import { queuedJob } from "../queued-job";

describe("DirectoryDeleteJobHandler", () => {
  const logger = createSilentLogger();
  const mockDirectorySync = createMockDirectorySync();

  const validData = {
    entityId: "technology:ai",
    entityType: "topic",
    filePath: "/path/to/topic/technology/ai.md",
  };
  const jobId = "test-job-123";

  describe("process", () => {
    it("should successfully delete an existing entity", async () => {
      const mockContext = createMockServicePluginContext({
        returns: { entityService: { deleteEntity: true } },
      });
      const mockProgressReporter = createMockProgressReporter();
      const completePendingDelete = mock(async () => {});
      const deleteForRemovedFile = mock(async () => "deleted" as const);
      const directorySync = createMockDirectorySync({
        completePendingDelete,
        deleteForRemovedFile,
      });
      const handler = new DirectoryDeleteJobHandler(
        logger,
        mockContext,
        directorySync,
      );

      const result = await handler.process(
        validData,
        jobId,
        mockProgressReporter,
      );

      expect(deleteForRemovedFile).toHaveBeenCalledWith(
        "topic",
        "technology:ai",
      );
      expect(result).toEqual({
        deleted: true,
        entityId: "technology:ai",
        entityType: "topic",
        filePath: "/path/to/topic/technology/ai.md",
      });
      expect(mockProgressReporter.report).toHaveBeenCalledTimes(2);
      expect(completePendingDelete).toHaveBeenCalledWith(
        "topic",
        "technology:ai",
        "/path/to/topic/technology/ai.md",
      );
    });

    it("keeps an entity another of its files still holds, importing that file", async () => {
      const mockContext = createMockServicePluginContext({
        returns: { entityService: { deleteEntity: true } },
      });
      const importEntities = mock(async () => ({
        imported: 1,
        skipped: 0,
        failed: 0,
        quarantined: 0,
        quarantinedFiles: [],
        errors: [],
        jobIds: [],
      }));
      const completePendingDelete = mock(async () => {});
      const base = createMockDirectorySync();
      const deleteForRemovedFile = mock(async () => "deleted" as const);
      const directorySync = createMockDirectorySync({
        importEntities,
        completePendingDelete,
        deleteForRemovedFile,
        fileOps: {
          ...base.fileOps,
          getEntityDeletePaths: (): string[] => [
            "/sync/image/cover.png",
            "/sync/image/cover.jpg",
            "/sync/image/cover.md",
          ],
          fileExists: mock(
            async (path: string) => path === "/sync/image/cover.png",
          ),
        },
      });
      const handler = new DirectoryDeleteJobHandler(
        logger,
        mockContext,
        directorySync,
      );

      const result = await handler.process(
        {
          entityId: "cover",
          entityType: "image",
          filePath: "/sync/image/cover.jpg",
        },
        jobId,
        createMockProgressReporter(),
      );

      expect(deleteForRemovedFile).not.toHaveBeenCalled();
      expect(importEntities).toHaveBeenCalledWith(
        ["/sync/image/cover.png"],
        undefined,
      );
      expect(completePendingDelete).toHaveBeenCalledWith(
        "image",
        "cover",
        "/sync/image/cover.jpg",
      );
      expect(result).toEqual({
        deleted: false,
        entityId: "cover",
        entityType: "image",
        filePath: "/sync/image/cover.jpg",
      });
    });

    it("keeps an entity whose removed file is back, importing that file", async () => {
      // Git rewrites a pulled file by removing and recreating it; a watcher
      // that saw the removal must not delete what is on disk again.
      const mockContext = createMockServicePluginContext({
        returns: { entityService: { deleteEntity: true } },
      });
      const importEntities = mock(async () => ({
        imported: 1,
        skipped: 0,
        failed: 0,
        quarantined: 0,
        quarantinedFiles: [],
        errors: [],
        jobIds: [],
      }));
      const completePendingDelete = mock(async () => {});
      const base = createMockDirectorySync();
      const deleteForRemovedFile = mock(async () => "deleted" as const);
      const directorySync = createMockDirectorySync({
        importEntities,
        completePendingDelete,
        deleteForRemovedFile,
        fileOps: {
          ...base.fileOps,
          getEntityDeletePaths: (): string[] => [validData.filePath],
          fileExists: mock(async (path: string) => path === validData.filePath),
        },
      });
      const handler = new DirectoryDeleteJobHandler(
        logger,
        mockContext,
        directorySync,
      );

      const result = await handler.process(
        validData,
        jobId,
        createMockProgressReporter(),
      );

      expect(deleteForRemovedFile).not.toHaveBeenCalled();
      expect(importEntities).toHaveBeenCalledWith(
        [validData.filePath],
        undefined,
      );
      expect(completePendingDelete).toHaveBeenCalledWith(
        validData.entityType,
        validData.entityId,
        validData.filePath,
      );
      expect(result).toEqual({ deleted: false, ...validData });
    });

    it("deletes a targeted batch in one job", async () => {
      const mockContext = createMockServicePluginContext({
        returns: { entityService: { deleteEntity: true } },
      });
      const mockProgressReporter = createMockProgressReporter();
      const completePendingDelete = mock(async () => {});
      const deleteForRemovedFile = mock(async () => "deleted" as const);
      const handler = new DirectoryDeleteJobHandler(
        logger,
        mockContext,
        createMockDirectorySync({
          completePendingDelete,
          deleteForRemovedFile,
        }),
      );
      const deletions = [
        validData,
        {
          entityId: "second",
          entityType: "note",
          filePath: "/path/to/second.md",
        },
      ];

      const result = await handler.process(
        { deletions },
        jobId,
        mockProgressReporter,
      );

      expect(result).toEqual([
        {
          deleted: true,
          entityId: validData.entityId,
          entityType: validData.entityType,
          filePath: validData.filePath,
        },
        {
          deleted: true,
          entityId: "second",
          entityType: "note",
          filePath: "/path/to/second.md",
        },
      ]);
      expect(deleteForRemovedFile).toHaveBeenCalledTimes(2);
      expect(completePendingDelete).toHaveBeenCalledTimes(2);
      expect(mockProgressReporter.report).toHaveBeenLastCalledWith({
        progress: 2,
        total: 2,
        message: "Deleted note:second",
      });
    });

    it("should handle case when entity doesn't exist", async () => {
      const mockContext = createMockServicePluginContext({
        returns: { entityService: { deleteEntity: false } },
      });
      const mockProgressReporter = createMockProgressReporter();
      const deleteForRemovedFile = mock(async () => "missing" as const);
      const handler = new DirectoryDeleteJobHandler(
        logger,
        mockContext,
        createMockDirectorySync({ deleteForRemovedFile }),
      );

      const result = await handler.process(
        validData,
        jobId,
        mockProgressReporter,
      );

      expect(deleteForRemovedFile).toHaveBeenCalledWith(
        "topic",
        "technology:ai",
      );
      expect(result).toEqual({
        deleted: false,
        entityId: "technology:ai",
        entityType: "topic",
        filePath: "/path/to/topic/technology/ai.md",
      });
    });

    it("reports an entity that changed since its file was written as kept", async () => {
      const completePendingDelete = mock(async () => {});
      const handler = new DirectoryDeleteJobHandler(
        logger,
        createMockServicePluginContext(),
        createMockDirectorySync({
          completePendingDelete,
          deleteForRemovedFile: mock(async () => "kept" as const),
        }),
      );

      const result = await handler.process(
        validData,
        jobId,
        createMockProgressReporter(),
      );

      expect(result).toEqual({ deleted: false, ...validData });
      expect(completePendingDelete).toHaveBeenCalledWith(
        validData.entityType,
        validData.entityId,
        validData.filePath,
      );
    });

    it("should handle deletion errors gracefully", async () => {
      const mockContext = createMockServicePluginContext();
      const mockProgressReporter = createMockProgressReporter();
      const completePendingDelete = mock(async () => {});
      const handler = new DirectoryDeleteJobHandler(
        logger,
        mockContext,
        createMockDirectorySync({
          completePendingDelete,
          deleteForRemovedFile: mock(async () => {
            throw new Error("Database connection failed");
          }),
        }),
      );

      const error = await handler
        .process(validData, jobId, mockProgressReporter)
        .catch((reason: unknown) => reason);
      expect(error).toBeInstanceOf(Error);
      expect(error).toMatchObject({ message: "Database connection failed" });
      expect(completePendingDelete).not.toHaveBeenCalled();
    });

    it("should reject invalid data", async () => {
      const mockContext = createMockServicePluginContext();
      const handler = new DirectoryDeleteJobHandler(
        logger,
        mockContext,
        mockDirectorySync,
      );

      const invalidData = {
        entityType: "topic",
        filePath: "/path/to/file.md",
        // missing entityId
      };

      // validateAndParse is the member built to take untrusted payloads —
      // BaseJobHandler runs it before a job is durably enqueued, so this is the
      // guard that actually keeps malformed data out of the queue. It accepts
      // unknown, so the invalid object goes in as it is, with no cast.
      expect(
        queuedJob("directory-delete", handler).validateAndParse(invalidData),
      ).toBeNull();
    });

    it("should report progress correctly", async () => {
      const mockContext = createMockServicePluginContext({
        returns: { entityService: { deleteEntity: true } },
      });
      const mockProgressReporter = createMockProgressReporter();
      const handler = new DirectoryDeleteJobHandler(
        logger,
        mockContext,
        mockDirectorySync,
      );

      await handler.process(validData, jobId, mockProgressReporter);

      expect(mockProgressReporter.report).toHaveBeenCalledWith({
        progress: 0,
        total: 1,
        message: "Deleting topic:technology:ai",
      });
      expect(mockProgressReporter.report).toHaveBeenCalledWith({
        progress: 1,
        total: 1,
        message: "Deleted topic:technology:ai",
      });
    });
  });

  describe("onError", () => {
    it("should log error details", async () => {
      // A silent logger cannot show that anything was logged; the whole claim
      // needs a spyable one.
      const spyLogger = createMockLogger();
      const mockContext = createMockServicePluginContext();
      const mockProgressReporter = createMockProgressReporter();
      const handler = new DirectoryDeleteJobHandler(
        spyLogger,
        mockContext,
        mockDirectorySync,
      );

      const error = new Error("Test error");
      const data = {
        entityId: "test-id",
        entityType: "test-type",
        filePath: "/test/path.md",
      };
      const jobId = "job-456";

      await queuedJob("directory-delete", handler, spyLogger).onError(
        error,
        data,
        jobId,
        mockProgressReporter,
        new AbortController().signal,
      );

      expect(spyLogger.error).toHaveBeenCalledWith(
        expect.stringContaining("error handler triggered"),
        expect.objectContaining({
          jobId: "job-456",
          errorMessage: "Test error",
        }),
      );

      // Logger is silent, no need to test its calls
    });
  });
});
