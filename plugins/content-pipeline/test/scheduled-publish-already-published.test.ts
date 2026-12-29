import { describe, expect, it } from "bun:test";
import { publishRequestContract } from "@brains/contracts";
import {
  POST_TYPE,
  addDraft,
  scheduledPublishPipeline,
  type ScheduledPublishPipeline,
} from "./scheduled-publish-fixture";

/** A person publishes it now, from somewhere that asked them itself. */
const publishNow = async (
  pipeline: ScheduledPublishPipeline,
): Promise<void> => {
  await pipeline.shell.getMessageBus().send({
    type: publishRequestContract.name,
    payload: {
      entityType: POST_TYPE,
      id: "first",
      userId: "usr_ada",
      permissionLevel: "admin",
    },
    sender: "test",
  });
};

describe("a queue entry for an entry that is already published", () => {
  it("leaves the queue when the entry is published another way", async () => {
    const pipeline = await scheduledPublishPipeline({
      name: "linkedin",
      publish: async () => ({ id: "remote-1" }),
    });
    await addDraft(pipeline, "first");
    await pipeline.queue.enqueue(POST_TYPE, "first");

    await publishNow(pipeline);

    expect((await pipeline.post("first")).metadata).toMatchObject({
      status: "published",
    });
    expect(await pipeline.waiting()).toEqual([]);
    expect(await pipeline.queue.listStored(POST_TYPE)).toEqual([]);
  });

  it("is dropped when it comes due, and the entry stays published", async () => {
    const sent: string[] = [];
    const pipeline = await scheduledPublishPipeline({
      name: "linkedin",
      publish: async (content) => {
        sent.push(content);
        return { id: "remote-1" };
      },
    });
    await addDraft(pipeline, "first");
    await pipeline.queue.enqueue(POST_TYPE, "first");
    // Its entry stays behind: nothing heard that it was published.
    await pipeline.unheard(() => publishNow(pipeline));
    expect(await pipeline.queueManager.list(POST_TYPE)).toHaveLength(1);
    expect((await pipeline.post("first")).metadata).toMatchObject({
      status: "published",
    });
    await pipeline.scheduler.start();

    await pipeline.backend.tickIntervals();

    expect(sent).toHaveLength(1);
    expect((await pipeline.post("first")).metadata).toMatchObject({
      status: "published",
    });
    expect((await pipeline.post("first")).metadata).not.toHaveProperty("error");
    expect(await pipeline.queueManager.list(POST_TYPE)).toEqual([]);
    await pipeline.scheduler.stop();
  });

  it("is never marked failed by a failure reported for it", async () => {
    const pipeline = await scheduledPublishPipeline({
      name: "linkedin",
      publish: async () => ({ id: "remote-1" }),
    });
    await addDraft(pipeline, "first");
    await pipeline.queue.enqueue(POST_TYPE, "first");
    await pipeline.unheard(async () => {
      await pipeline.executor.publish({ entityType: POST_TYPE, id: "first" });
    });

    await pipeline.queue.fail(
      POST_TYPE,
      "first",
      "Entity is already published",
    );

    const post = await pipeline.post("first");
    expect(post.metadata).toMatchObject({ status: "published" });
    expect(post.metadata).not.toHaveProperty("error");
    expect(post.content).toContain("status: published");
    expect(await pipeline.queueManager.list(POST_TYPE)).toEqual([]);
    expect(await pipeline.queue.listStored(POST_TYPE)).toEqual([]);
  });
});
