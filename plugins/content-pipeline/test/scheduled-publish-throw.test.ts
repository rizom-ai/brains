import { describe, expect, it } from "bun:test";
import {
  beforePublishing,
  PUBLISH_CHANNELS,
  PublishNotSentError,
  publishRefusal,
} from "@brains/contracts";
import {
  POST_TYPE,
  addDraft,
  scheduledPublishPipeline,
} from "./scheduled-publish-fixture";

describe("a scheduled publish whose provider refuses it", () => {
  it("is announced as failed and leaves the entry failed", async () => {
    const pipeline = await scheduledPublishPipeline({
      name: "linkedin",
      publish: async () => {
        throw new PublishNotSentError(
          "ECONNREFUSED 10.0.0.7:5432 with token abc123",
        );
      },
    });
    const announced: unknown[] = [];
    pipeline.shell
      .getMessageBus()
      .subscribe(PUBLISH_CHANNELS.failed, async (message) => {
        announced.push(message.payload);
        return { success: true };
      });
    await addDraft(pipeline, "first");
    await pipeline.queue.enqueue(POST_TYPE, "first");
    await pipeline.boot();

    await pipeline.backend.tickIntervals();

    expect(announced).toEqual([
      expect.objectContaining({
        entityType: POST_TYPE,
        entityId: "first",
        error: "It could not be published.",
        willRetry: false,
      }),
    ]);
    // What a provider threw can name hosts and credentials: it is for the
    // log, and the Failed column says no more than a direct publish would.
    expect((await pipeline.post("first")).metadata).toMatchObject({
      status: "failed",
      error: "It could not be published.",
    });
    expect(pipeline.logger.error).toHaveBeenCalledWith(
      "A scheduled publish failed",
      expect.objectContaining({
        error: "ECONNREFUSED 10.0.0.7:5432 with token abc123",
      }),
    );
    await pipeline.scheduler.stop();
  });

  it("says why in the Failed column when the brain itself refused it", async () => {
    const pipeline = await scheduledPublishPipeline({
      name: "bluesky",
      publish: async () =>
        beforePublishing(() => {
          throw publishRefusal(
            "Bluesky posts are at most 300 characters; this one has 420",
          );
        }),
    });
    await addDraft(pipeline, "first");
    await pipeline.queue.enqueue(POST_TYPE, "first");
    await pipeline.boot();

    await pipeline.backend.tickIntervals();

    expect((await pipeline.post("first")).metadata).toMatchObject({
      status: "failed",
      error: "Bluesky posts are at most 300 characters; this one has 420",
    });
    await pipeline.scheduler.stop();
  });

  it("says which video is missing", async () => {
    const pipeline = await scheduledPublishPipeline({
      name: "bluesky",
      publish: async () => ({ id: "sent" }),
    });
    await pipeline.context.entityService.createEntity({
      entity: {
        id: "first",
        entityType: POST_TYPE,
        visibility: "public",
        content:
          "---\ntitle: first\nstatus: draft\nvideoId: launch\n---\n\nWatch this",
        metadata: { title: "first", status: "draft", videoId: "launch" },
      },
    });
    await pipeline.queue.enqueue(POST_TYPE, "first");
    await pipeline.boot();

    await pipeline.backend.tickIntervals();

    expect((await pipeline.post("first")).metadata).toMatchObject({
      status: "failed",
      error: "Cannot publish: the post's video launch is not available",
    });
    await pipeline.scheduler.stop();
  });

  it("is not queued again when the brain next starts", async () => {
    const sent: string[] = [];
    const pipeline = await scheduledPublishPipeline({
      name: "linkedin",
      publish: async (content) => {
        sent.push(content);
        throw new PublishNotSentError("The provider is down");
      },
    });
    await addDraft(pipeline, "first");
    await pipeline.queue.enqueue(POST_TYPE, "first");
    await pipeline.boot();
    await pipeline.backend.tickIntervals();

    await pipeline.queue.reconcile([POST_TYPE]);
    await pipeline.backend.tickIntervals();

    expect(await pipeline.queueManager.list(POST_TYPE)).toEqual([]);
    expect(sent).toHaveLength(1);
    await pipeline.scheduler.stop();
  });
});
