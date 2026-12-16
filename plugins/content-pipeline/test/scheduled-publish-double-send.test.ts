import { describe, expect, it } from "bun:test";
import { waitUntil } from "@brains/test-utils";
import { PublicationQueueService } from "../src/publication-queue-service";
import { PublishExecutor } from "../src/publish-executor";
import { QueueManager } from "../src/queue-manager";
import {
  POST_TYPE,
  addDraft,
  scheduledPublishPipeline,
  type ScheduledPublishPipeline,
} from "./scheduled-publish-fixture";

async function pipelineCounting(): Promise<{
  pipeline: ScheduledPublishPipeline;
  sent: string[];
}> {
  const sent: string[] = [];
  const pipeline = await scheduledPublishPipeline({
    name: "linkedin",
    publish: async (content) => {
      sent.push(content);
      return { id: `remote-${sent.length}`, url: "https://example.com/1" };
    },
  });
  await addDraft(pipeline, "first");
  return { pipeline, sent };
}

/** Writes of the entry are refused while `broken()` says so. */
function breakWrites(
  pipeline: ScheduledPublishPipeline,
  broken: (status: unknown) => boolean,
): void {
  const service = pipeline.context.entityService;
  const update = service.updateEntity.bind(service);
  service.updateEntity = async (request): ReturnType<typeof update> => {
    if (broken(request.entity.metadata["status"])) {
      throw new Error("The database is locked");
    }
    return update(request);
  };
}

describe("a publish the provider sent but the brain could not record", () => {
  it("is not sent again when the owner retries it, and is recorded then", async () => {
    const { pipeline, sent } = await pipelineCounting();
    const refused = { published: true };
    breakWrites(
      pipeline,
      (status) => refused.published && status === "published",
    );
    await pipeline.queue.enqueue(POST_TYPE, "first");
    await pipeline.boot();

    await pipeline.backend.tickIntervals();

    expect(sent).toHaveLength(1);
    const failed = await pipeline.post("first");
    expect(failed.metadata).toMatchObject({ status: "failed" });
    expect(failed.metadata["error"]).toContain("will not be sent again");

    refused.published = false;
    await pipeline.queue.enqueue(POST_TYPE, "first");
    await pipeline.backend.tickIntervals();

    expect(sent).toHaveLength(1);
    expect((await pipeline.post("first")).metadata).toMatchObject({
      status: "published",
      platformId: "remote-1",
    });
    await pipeline.scheduler.stop();
  });

  it("is not sent again by a later tick or a restart while it is still queued", async () => {
    const { pipeline, sent } = await pipelineCounting();
    const storage = { broken: true };
    await pipeline.queue.enqueue(POST_TYPE, "first");
    await pipeline.boot();
    // Neither the publish nor the failure can be written.
    breakWrites(pipeline, () => storage.broken);

    await pipeline.backend.tickIntervals();
    await pipeline.backend.tickIntervals();

    expect(sent).toHaveLength(1);
    expect((await pipeline.post("first")).metadata).toMatchObject({
      status: "queued",
    });

    // The brain restarts over working storage.
    storage.broken = false;
    await pipeline.queue.reconcile([POST_TYPE]);
    await pipeline.backend.tickIntervals();

    expect(sent).toHaveLength(1);
    expect((await pipeline.post("first")).metadata).toMatchObject({
      status: "published",
      platformId: "remote-1",
    });
    expect(await pipeline.queueManager.list(POST_TYPE)).toEqual([]);
    await pipeline.scheduler.stop();
  });
});

describe("a publish the brain stopped in the middle of", () => {
  it("is not sent again when the brain starts, and waits for its owner as failed", async () => {
    const sent: string[] = [];
    const pipeline = await scheduledPublishPipeline({
      name: "linkedin",
      publish: (content) => {
        sent.push(content);
        // The process dies before the provider answers the first time.
        return sent.length === 1
          ? new Promise(() => {})
          : Promise.resolve({ id: "remote-2" });
      },
    });
    await addDraft(pipeline, "first");
    await pipeline.queue.enqueue(POST_TYPE, "first");
    void pipeline.executor.publish({ entityType: POST_TYPE, id: "first" });
    await waitUntil(() => sent.length === 1, "the provider is called");
    expect(sent).toHaveLength(1);

    // The same brain, started again: its records and runtime state remain.
    const queueManager = QueueManager.createFresh();
    const queue = new PublicationQueueService(pipeline.context, queueManager);
    const executor = new PublishExecutor({
      context: pipeline.context,
      providerRegistry: pipeline.providerRegistry,
    });
    await queue.reconcile([POST_TYPE]);

    expect(await queueManager.list(POST_TYPE)).toEqual([]);
    const post = await pipeline.post("first");
    expect(post.metadata).toMatchObject({ status: "failed" });
    expect(post.metadata["error"]).toContain("may already have gone out");

    // Its owner decides to send it after all.
    await queue.enqueue(POST_TYPE, "first");
    await executor.publish({ entityType: POST_TYPE, id: "first" });
    expect(sent).toHaveLength(2);
  });

  it("refuses a second publish of an entry while the first is under way", async () => {
    const sent: string[] = [];
    const pipeline = await scheduledPublishPipeline({
      name: "linkedin",
      publish: (content) => {
        sent.push(content);
        return new Promise(() => {});
      },
    });
    await addDraft(pipeline, "first");
    void pipeline.executor.publish({ entityType: POST_TYPE, id: "first" });
    await waitUntil(() => sent.length === 1, "the provider is called");

    const second = await pipeline.executor.publish({
      entityType: POST_TYPE,
      id: "first",
    });

    expect(second).toEqual({
      error: "A publish of this entry is already under way.",
    });
    expect(sent).toHaveLength(1);
  });
});
