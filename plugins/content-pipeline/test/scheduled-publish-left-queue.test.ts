import { describe, expect, it } from "bun:test";
import {
  POST_TYPE,
  addDraft,
  scheduledPublishPipeline,
  type ScheduledPublishPipeline,
} from "./scheduled-publish-fixture";

const PAST = "2026-01-01T09:00:00.000Z";
const LATER = "2999-01-01T09:00:00.000Z";

async function pipelineCounting(): Promise<{
  pipeline: ScheduledPublishPipeline;
  sent: string[];
}> {
  const sent: string[] = [];
  const pipeline = await scheduledPublishPipeline({
    name: "linkedin",
    publish: async (content) => {
      sent.push(content);
      return { id: "remote-1" };
    },
  });
  await addDraft(pipeline, "first");
  return { pipeline, sent };
}

describe("a scheduled entry that was set back to draft", () => {
  it("leaves the queue when its status leaves queued", async () => {
    const { pipeline } = await pipelineCounting();
    await pipeline.queue.schedule(POST_TYPE, "first", LATER);
    await pipeline.boot();

    await pipeline.setStatus("first", "draft");

    expect(await pipeline.waiting()).toEqual([]);
    expect(await pipeline.queue.listStored(POST_TYPE)).toEqual([]);
    await pipeline.scheduler.stop();
  });

  it("is taken out of the queue by its owner as before", async () => {
    const { pipeline } = await pipelineCounting();
    await pipeline.queue.schedule(POST_TYPE, "first", LATER);

    await pipeline.queue.remove(POST_TYPE, "first");

    expect((await pipeline.post("first")).metadata).toMatchObject({
      status: "draft",
    });
    expect(await pipeline.waiting()).toEqual([]);
  });

  it("stays in the queue while it is still queued", async () => {
    const { pipeline } = await pipelineCounting();
    await pipeline.queue.schedule(POST_TYPE, "first", LATER);
    await pipeline.boot();

    const post = await pipeline.post("first");
    await pipeline.context.entityService.updateEntity({
      entity: { ...post, content: `${post.content}\nAn edit.` },
    });

    expect(await pipeline.waiting()).toEqual(["first"]);
    await pipeline.scheduler.stop();
  });

  it("is not published when its time comes, even from an entry nothing pruned", async () => {
    const { pipeline, sent } = await pipelineCounting();
    await pipeline.queue.schedule(POST_TYPE, "first", LATER);
    await pipeline.boot();
    // The status is written with no event heard, so the entry stays behind.
    await pipeline.unheard(() => pipeline.setStatus("first", "draft"));
    pipeline.queueManager.setPublishAt(POST_TYPE, "first", PAST);

    await pipeline.backend.tickIntervals();

    expect(sent).toEqual([]);
    expect((await pipeline.post("first")).metadata).toMatchObject({
      status: "draft",
    });
    expect((await pipeline.post("first")).metadata).not.toHaveProperty("error");
    expect(await pipeline.queueManager.list(POST_TYPE)).toEqual([]);
    await pipeline.scheduler.stop();
  });

  it("still publishes when a person publishes the draft directly", async () => {
    const { pipeline, sent } = await pipelineCounting();

    const result = await pipeline.executor.publish({
      entityType: POST_TYPE,
      id: "first",
    });

    expect(result).toMatchObject({ result: { id: "remote-1" } });
    expect(sent).toHaveLength(1);
    expect((await pipeline.post("first")).metadata).toMatchObject({
      status: "published",
    });
  });
});
