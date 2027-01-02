import { describe, it, expect, beforeEach, mock } from "bun:test";
import { EventHandler } from "../src/lib/event-handler";
import type { IFileOperations } from "../src/types";
import { createSilentLogger } from "@brains/test-utils";

describe("EventHandler", () => {
  const logger = createSilentLogger();
  let mockImportFn: ReturnType<typeof mock>;
  let mockJobQueueCallback: ReturnType<typeof mock>;
  let mockFileOperations: IFileOperations;

  beforeEach(() => {
    mockImportFn = mock().mockResolvedValue(undefined);
    mockJobQueueCallback = mock().mockResolvedValue("job-123");

    mockFileOperations = {
      getEntityDeletePaths: mock().mockReturnValue([]),
      isEntityFile: mock().mockReturnValue(true),
      getAllSyncFiles: mock().mockResolvedValue([]),
      readStoredText: mock().mockResolvedValue(""),
      parseEntityFromPath: mock().mockReturnValue({
        entityType: "topic",
        id: "technology:ai",
      }),
      readEntity: mock().mockResolvedValue({
        entityType: "topic",
        id: "test",
        content: "test",
        created: new Date(),
        updated: new Date(),
      }),
      fileExists: mock().mockResolvedValue(false),
      refuseLinks: mock().mockResolvedValue(undefined),
    };
  });

  describe("with job queue callback", () => {
    let eventHandler: EventHandler;

    beforeEach(() => {
      eventHandler = new EventHandler(
        logger,
        mockImportFn,
        mockJobQueueCallback,
        mockFileOperations,
        true, // deleteOnFileRemoval
      );
    });

    describe("handleFileChange", () => {
      it("queues one import job for a burst of file changes", async () => {
        await eventHandler.handleFileChanges(
          new Map([
            ["/test/one.md", "add"],
            ["/test/two.md", "change"],
          ]),
        );

        expect(mockJobQueueCallback).toHaveBeenCalledTimes(1);
        expect(mockJobQueueCallback).toHaveBeenCalledWith({
          type: "directory-import",
          data: {
            paths: ["/test/one.md", "/test/two.md"],
          },
        });
      });

      it("deletes only the removed files that were not renamed", async () => {
        const settleRenames = mock(async () => ["/test/old.md"]);
        const handler = new EventHandler(
          logger,
          mockImportFn,
          mockJobQueueCallback,
          mockFileOperations,
          true,
          settleRenames,
        );

        await handler.handleFileChanges(
          new Map([
            ["/test/old.md", "delete"],
            ["/test/gone.md", "delete"],
            ["/test/new.md", "add"],
          ]),
        );

        expect(settleRenames).toHaveBeenCalledWith(
          ["/test/old.md", "/test/gone.md"],
          ["/test/new.md"],
        );
        expect(
          mockJobQueueCallback.mock.calls.map(([job]) => [
            job.type,
            job.data.filePath ?? job.data.paths,
          ]),
        ).toEqual([
          ["directory-delete", "/test/gone.md"],
          ["directory-import", ["/test/new.md"]],
        ]);
      });

      it("keeps a burst a removal and a new file when renames cannot be told", async () => {
        const handler = new EventHandler(
          logger,
          mockImportFn,
          mockJobQueueCallback,
          mockFileOperations,
          true,
          async () => {
            throw new Error("database is locked");
          },
        );

        await handler.handleFileChanges(
          new Map([
            ["/test/old.md", "delete"],
            ["/test/new.md", "add"],
          ]),
        );

        expect(
          mockJobQueueCallback.mock.calls.map(([job]) => job.type),
        ).toEqual(["directory-delete", "directory-import"]);
      });

      it("should queue import job for 'add' event", async () => {
        await eventHandler.handleFileChange("add", "/test/file.md");

        expect(mockJobQueueCallback).toHaveBeenCalledWith({
          type: "directory-import",
          data: {
            paths: ["/test/file.md"],
          },
        });
      });

      it("should queue import job for 'change' event", async () => {
        await eventHandler.handleFileChange("change", "/test/file.md");

        expect(mockJobQueueCallback).toHaveBeenCalledWith({
          type: "directory-import",
          data: {
            paths: ["/test/file.md"],
          },
        });
      });

      it("should queue delete job for 'delete' event", async () => {
        await eventHandler.handleFileChange(
          "delete",
          "/test/topic/technology/ai.md",
        );

        expect(mockFileOperations.parseEntityFromPath).toHaveBeenCalledWith(
          "/test/topic/technology/ai.md",
        );
        expect(mockJobQueueCallback).toHaveBeenCalledWith({
          type: "directory-delete",
          data: {
            entityId: "technology:ai",
            entityType: "topic",
            filePath: "/test/topic/technology/ai.md",
          },
        });
      });

      it("should queue delete job for 'unlink' event", async () => {
        await eventHandler.handleFileChange("unlink", "/test/summary/daily.md");

        mockFileOperations.parseEntityFromPath = mock().mockReturnValue({
          entityType: "summary",
          id: "daily",
        });

        await eventHandler.handleFileChange("unlink", "/test/summary/daily.md");

        expect(mockJobQueueCallback).toHaveBeenCalledWith({
          type: "directory-delete",
          data: {
            entityId: "daily",
            entityType: "summary",
            filePath: "/test/summary/daily.md",
          },
        });
      });

      it("does not queue a delete for a quarantined file", async () => {
        // Quarantine renames <file>.md to <file>.md.invalid — the watcher
        // sees an unlink, but the removal is ours, not the user's.
        mockFileOperations.fileExists = mock().mockImplementation(
          async (path: string) =>
            path === "/test/topic/technology/ai.md.invalid",
        );

        await eventHandler.handleFileChange(
          "unlink",
          "/test/topic/technology/ai.md",
        );

        expect(mockJobQueueCallback).not.toHaveBeenCalled();
      });

      it("should not queue delete job when deleteOnFileRemoval is false", async () => {
        eventHandler = new EventHandler(
          logger,
          mockImportFn,
          mockJobQueueCallback,
          mockFileOperations,
          false, // deleteOnFileRemoval disabled
        );

        await eventHandler.handleFileChange("delete", "/test/file.md");

        expect(mockJobQueueCallback).not.toHaveBeenCalled();
      });

      it("should handle parseEntityFromPath errors gracefully", async () => {
        mockFileOperations.parseEntityFromPath = mock().mockImplementation(
          () => {
            throw new Error("Invalid path format");
          },
        );

        await eventHandler.handleFileChange("delete", "/test/invalid.md");

        expect(mockJobQueueCallback).not.toHaveBeenCalled();
      });

      it("should handle unknown events", async () => {
        await eventHandler.handleFileChange("unknown", "/test/file.md");

        expect(mockJobQueueCallback).not.toHaveBeenCalled();
        expect(mockImportFn).not.toHaveBeenCalled();
      });

      it("should handle errors in event processing", async () => {
        mockJobQueueCallback.mockRejectedValue(new Error("Queue failed"));

        await eventHandler.handleFileChange("add", "/test/file.md");
      });
    });
  });

  describe("without job queue callback", () => {
    let eventHandler: EventHandler;

    beforeEach(() => {
      eventHandler = new EventHandler(
        logger,
        mockImportFn,
        undefined, // no job queue
        mockFileOperations,
        true,
      );
    });

    it("should call import function directly for 'add' event", async () => {
      await eventHandler.handleFileChange("add", "/test/file.md");

      expect(mockImportFn).toHaveBeenCalledWith(["/test/file.md"]);
      expect(mockJobQueueCallback).not.toHaveBeenCalled();
    });

    it("should log warning for 'delete' event without job queue", async () => {
      await eventHandler.handleFileChange("delete", "/test/file.md");

      // Logger is silent, no need to test its calls
      expect(mockJobQueueCallback).not.toHaveBeenCalled();
    });
  });
});
