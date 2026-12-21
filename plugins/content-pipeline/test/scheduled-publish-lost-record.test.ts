import { describe, expect, it } from "bun:test";
import { holdRestoredPublications } from "../src/restore";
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

// Every way an entry becomes queued while the brain runs writes its record
// then, so only a record that was lost is held at the next start.
describe("an entry set to queued outside the queue's own requests", () => {
  it("joins the queue in turn when an edit moves a draft to queued", async () => {
    const { pipeline, sent } = await pipelineCounting();
    await pipeline.boot();

    await pipeline.setStatus("first", "queued");

    expect(await pipeline.waiting()).toEqual(["first"]);
    const [record] = await pipeline.queue.listStored(POST_TYPE);
    expect(record).toMatchObject({ entityId: "first" });
    expect(record).not.toHaveProperty("publishAt");
    await pipeline.backend.tickIntervals();
    expect(sent).toHaveLength(1);
    expect((await pipeline.post("first")).metadata["status"]).toBe("published");
    await pipeline.scheduler.stop();
  });

  it("joins in turn when a generation fills its stub as queued", async () => {
    const { pipeline } = await pipelineCounting();
    await pipeline.boot();
    await pipeline.arrive("generated", "generating");
    expect(await pipeline.waiting()).toEqual([]);

    await pipeline.setStatus("generated", "queued");

    expect(await pipeline.waiting()).toEqual(["generated"]);
    await pipeline.scheduler.stop();
  });

  it("keeps an entry admitted while running across a restart", async () => {
    const { pipeline, sent } = await pipelineCounting();
    await pipeline.boot();
    await pipeline.setStatus("first", "queued");
    expect(await pipeline.waiting()).toEqual(["first"]);
    await pipeline.scheduler.stop();

    const restarted = pipeline.startProcess();
    await restarted.boot();

    expect((await pipeline.post("first")).metadata["status"]).toBe("queued");
    expect(
      (await restarted.queueManager.list(POST_TYPE)).map((e) => e.entityId),
    ).toEqual(["first"]);
    await restarted.backend.tickIntervals();
    expect(sent).toHaveLength(1);
    await restarted.scheduler.stop();
  });

  it("holds a post that arrives already queued, as a rebuilt brain's import does", async () => {
    const { pipeline, sent } = await pipelineCounting();
    await pipeline.boot();

    await pipeline.arrive("imported", "queued");

    expect(await pipeline.waiting()).toEqual([]);
    expect((await pipeline.post("imported")).metadata).toMatchObject({
      status: "failed",
      error: expect.stringContaining("scheduled for"),
    });
    await pipeline.backend.tickIntervals();
    expect(sent).toEqual([]);
    await pipeline.scheduler.stop();
  });

  it("does not admit a restore-held entry an edit sets to queued", async () => {
    const { pipeline, sent } = await pipelineCounting();
    await holdRestoredPublications(pipeline.context.runtimeState, [
      { entityType: POST_TYPE, entityId: "first" },
    ]);
    await pipeline.boot();

    await pipeline.setStatus("first", "queued");

    expect(await pipeline.waiting()).toEqual([]);
    await pipeline.backend.tickIntervals();
    expect(sent).toEqual([]);
    await pipeline.scheduler.stop();
  });

  it("does not add an entry again that is under way or already waiting", async () => {
    const { pipeline } = await pipelineCounting();
    await addDraft(pipeline, "second");
    await pipeline.queue.enqueue(POST_TYPE, "first");
    await pipeline.queue.schedule(POST_TYPE, "second", LATER);
    await pipeline.boot();
    // As the scheduler takes an entry out of the queue to publish it.
    await pipeline.queueManager.remove(POST_TYPE, "first");

    for (const id of ["first", "second"]) {
      const post = await pipeline.post(id);
      await pipeline.context.entityService.updateEntity({
        entity: { ...post, content: `${post.content}\nAn edit.` },
      });
    }

    expect(await pipeline.waiting()).toEqual(["second"]);
    expect(
      (await pipeline.queue.listStored(POST_TYPE)).map((r) => r.publishAt),
    ).toEqual([undefined, LATER]);
    await pipeline.scheduler.stop();
  });
});
