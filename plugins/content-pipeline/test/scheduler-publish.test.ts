import { describe, expect, it, mock } from "bun:test";
import { executeWithProvider } from "../src/scheduler-publish";
import { RetryTracker } from "../src/retry-tracker";
import type { QueueEntry } from "../src/queue-manager";
import { SYSTEM_PUBLISH_AUTH_CONTEXT } from "../src/types/messages";
import { PUBLISH_CHANNELS } from "@brains/contracts";
import {
  createMockLogger,
  createMockMessagePublisher,
} from "@brains/test-utils";

function createEntry(): QueueEntry {
  return {
    entityType: "post",
    entityId: "post-1",
    position: 1,
    queuedAt: "2026-06-04T12:00:00.000Z",
    authContext: SYSTEM_PUBLISH_AUTH_CONTEXT,
  };
}

describe("scheduler publish execution", () => {
  it("uses the shared publish executor when provided", async () => {
    const retryTracker = RetryTracker.createFresh();
    const onPublish = mock(() => {});
    const publish = mock(async () => ({
      entity: {
        id: "post-1",
        entityType: "post",
        content: "Body",
        visibility: "public" as const,
        metadata: { status: "published" as const },
        created: "2026-06-04T12:00:00.000Z",
        updated: "2026-06-04T12:00:00.000Z",
        contentHash: "hash",
      },
      result: { id: "executor-result" },
    }));

    await executeWithProvider(createEntry(), {
      retryTracker,
      publishExecutor: { publishQueued: publish },
      onPublish,
    });

    expect(publish).toHaveBeenCalledWith({ entityType: "post", id: "post-1" });
    expect(onPublish).toHaveBeenCalledWith({
      entityType: "post",
      entityId: "post-1",
      result: { id: "executor-result" },
    });
  });

  it("reports publish executor validation errors without retrying", async () => {
    const retryTracker = RetryTracker.createFresh();
    const onFailed = mock(() => {});

    await executeWithProvider(createEntry(), {
      retryTracker,
      publishExecutor: {
        publishQueued: mock(async () => ({
          error: "Entity is already published",
        })),
      },
      onFailed,
    });

    expect(onFailed).toHaveBeenCalledWith({
      entityType: "post",
      entityId: "post-1",
      error: "Entity is already published",
      retryCount: 0,
      willRetry: false,
    });
    expect(retryTracker.getRetryInfo("post-1")).toBeNull();
  });

  it("announces a publish that throws as failed, keeping what it threw for the log", async () => {
    const retryTracker = RetryTracker.createFresh();
    const messageBus = createMockMessagePublisher();
    const logger = createMockLogger();

    await executeWithProvider(createEntry(), {
      retryTracker,
      messageBus,
      publishExecutor: {
        publishQueued: mock(async () => {
          throw new Error("The provider is down");
        }),
      },
      logger,
    });

    expect(messageBus.sentMessages).toEqual([
      {
        type: PUBLISH_CHANNELS.failed,
        payload: {
          entityType: "post",
          entityId: "post-1",
          error: "It could not be published.",
          retryCount: 1,
          willRetry: false,
        },
      },
    ]);
    expect(logger.error).toHaveBeenCalledWith("A scheduled publish failed", {
      entityType: "post",
      entityId: "post-1",
      error: "The provider is down",
    });
  });

  it("announces nothing for an entry that is no longer queued", async () => {
    const messageBus = createMockMessagePublisher();
    const onFailed = mock(() => {});
    const onPublish = mock(() => {});

    await executeWithProvider(createEntry(), {
      retryTracker: RetryTracker.createFresh(),
      messageBus,
      publishExecutor: {
        publishQueued: mock(async () => ({
          skipped: "post:post-1 is draft, not queued",
          because: "not-queued" as const,
        })),
      },
      onFailed,
      onPublish,
    });

    expect(messageBus.sentMessages).toEqual([]);
    expect(onFailed).not.toHaveBeenCalled();
    expect(onPublish).not.toHaveBeenCalled();
  });
});
