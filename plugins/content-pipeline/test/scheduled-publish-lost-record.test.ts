import { describe, expect, it } from "bun:test";
import {
  POST_TYPE,
  addDraft,
  scheduledPublishPipeline,
  type ScheduledPublishPipeline,
} from "./scheduled-publish-fixture";

const LATER = "2999-01-01T09:00:00.000Z";
const PAST = "2026-01-01T09:00:00.000Z";

async function pipelineCounting(): Promise<{
  pipeline: ScheduledPublishPipeline;
  sent: string[];
}> {
  const sent: string[] = [];
  const pipeline = await scheduledPublishPipeline({
    name: "linkedin",
    publish: async (content) => {
      sent.push(content);
      return { id: `remote-${sent.length}` };
    },
  });
  await addDraft(pipeline, "first");
  return { pipeline, sent };
}

// The time an entry was scheduled for lives only in runtime state. A brain
// rebuilt from its content repo, or one that lost runtime-state.db, finds the
// entry queued with no record of when it was meant to go out.
describe("a queued entry whose queue record is gone", () => {
  it("is held for its owner instead of publishing at once", async () => {
    const { pipeline, sent } = await pipelineCounting();
    await pipeline.queue.schedule(POST_TYPE, "first", LATER);
    await pipeline.queue.deleteStored(POST_TYPE, "first");

    const rebuilt = pipeline.startProcess();
    await rebuilt.boot();
    await rebuilt.backend.tickIntervals();

    expect(sent).toEqual([]);
    expect(await rebuilt.queueManager.list(POST_TYPE)).toEqual([]);
    expect(await rebuilt.queue.listStored(POST_TYPE)).toEqual([]);
    expect((await pipeline.post("first")).metadata).toMatchObject({
      status: "failed",
      error: expect.stringContaining("scheduled for"),
    });

    // Its owner can queue it again, and then it publishes in turn.
    await rebuilt.queue.enqueue(POST_TYPE, "first");
    await rebuilt.backend.tickIntervals();
    expect(sent).toHaveLength(1);
    await rebuilt.scheduler.stop();
  });

  it("still publishes an entry in turn whose record survived a restart", async () => {
    const { pipeline, sent } = await pipelineCounting();
    await pipeline.queue.enqueue(POST_TYPE, "first");

    const restarted = pipeline.startProcess();
    await restarted.boot();
    await restarted.backend.tickIntervals();

    expect(sent).toHaveLength(1);
    expect((await pipeline.post("first")).metadata["status"]).toBe("published");
    await restarted.scheduler.stop();
  });

  it("still publishes a scheduled entry whose time has come after a restart", async () => {
    const { pipeline, sent } = await pipelineCounting();
    await addDraft(pipeline, "later");
    await pipeline.queue.schedule(POST_TYPE, "first", PAST);
    await pipeline.queue.schedule(POST_TYPE, "later", LATER);

    const restarted = pipeline.startProcess();
    await restarted.boot();
    await restarted.backend.tickIntervals();
    await restarted.backend.tickIntervals();

    expect(sent).toHaveLength(1);
    expect((await pipeline.post("first")).metadata["status"]).toBe("published");
    expect(
      (await restarted.queueManager.list(POST_TYPE)).map((e) => e.entityId),
    ).toEqual(["later"]);
    await restarted.scheduler.stop();
  });
});
