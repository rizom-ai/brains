import { describe, expect, it } from "bun:test";
import { PUBLISH_CHANNELS } from "@brains/contracts";
import {
  POST_TYPE,
  addDraft,
  scheduledPublishPipeline,
} from "./scheduled-publish-fixture";

describe("a scheduled publish whose provider throws", () => {
  it("is announced as failed and leaves the entry failed, with the reason", async () => {
    const pipeline = await scheduledPublishPipeline({
      name: "linkedin",
      publish: async () => {
        throw new Error("The provider is down");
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
        error: "The provider is down",
        willRetry: false,
      }),
    ]);
    expect((await pipeline.post("first")).metadata).toMatchObject({
      status: "failed",
      error: "The provider is down",
    });
    await pipeline.scheduler.stop();
  });

  it("is not queued again when the brain next starts", async () => {
    const sent: string[] = [];
    const pipeline = await scheduledPublishPipeline({
      name: "linkedin",
      publish: async (content) => {
        sent.push(content);
        throw new Error("The provider is down");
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
