import { describe, expect, it } from "bun:test";
import {
  POST_TYPE,
  addDraft,
  scheduledPublishPipeline,
  type PublishProcess,
  type ScheduledPublishPipeline,
} from "./scheduled-publish-fixture";

const MONDAY = "2999-01-07T09:00:00.000Z";
const FRIDAY = "2999-01-11T09:00:00.000Z";

interface Scheduled {
  pipeline: ScheduledPublishPipeline;
  sent: string[];
  /** The next start of the brain, with its provider's key or without. */
  start(provider: "with its key" | "without its key"): Promise<PublishProcess>;
}

async function scheduled(): Promise<Scheduled> {
  const sent: string[] = [];
  const pipeline = await scheduledPublishPipeline({
    name: "linkedin",
    publish: async (content) => {
      sent.push(content);
      return { id: "remote-1" };
    },
  });
  for (const [id, time] of [
    ["monday", MONDAY],
    ["friday", FRIDAY],
  ] as const) {
    await addDraft(pipeline, id);
    await pipeline.queue.schedule(POST_TYPE, id, time);
  }
  return {
    pipeline,
    sent,
    start: async (provider): Promise<PublishProcess> => {
      const started = pipeline.startProcess();
      // A package without its key registers no provider for the type.
      await started.queue.reconcile(
        provider === "with its key" ? [POST_TYPE] : [],
      );
      return started;
    },
  };
}

describe("scheduled posts, after a start without their provider's key", () => {
  it("keep their times for the next start that has it", async () => {
    const { pipeline, sent, start } = await scheduled();

    const without = await start("without its key");
    expect(await without.queueManager.list(POST_TYPE)).toEqual([]);

    const back = await start("with its key");
    expect(await back.queueManager.list(POST_TYPE)).toMatchObject([
      { entityId: "monday", publishAt: MONDAY },
      { entityId: "friday", publishAt: FRIDAY },
    ]);
    expect((await pipeline.post("monday")).metadata).toEqual({
      title: "monday",
      status: "queued",
    });
    expect(sent).toEqual([]);
  });

  it("go out at the next start that has it when their time passed", async () => {
    const { pipeline, sent, start } = await scheduled();
    await pipeline.queue.schedule(
      POST_TYPE,
      "monday",
      "2026-01-01T09:00:00.000Z",
    );

    const without = await start("without its key");
    await without.scheduler.start();
    await without.backend.tickIntervals();
    await without.scheduler.stop();
    expect(sent).toEqual([]);

    const back = await start("with its key");
    await back.scheduler.start();
    await back.backend.tickIntervals();
    await back.scheduler.stop();
    expect(sent).toHaveLength(1);
    expect((await pipeline.post("monday")).metadata["status"]).toBe(
      "published",
    );
  });

  it("lose their time when they are set back to draft meanwhile", async () => {
    const { pipeline, start } = await scheduled();

    const without = await start("without its key");
    await pipeline.unheard(() => pipeline.setStatus("monday", "draft"));
    await without.queue.releaseIfNotQueued(POST_TYPE, "monday");
    await pipeline.unheard(() => pipeline.setStatus("monday", "queued"));
    await without.queue.releaseIfNotQueued(POST_TYPE, "monday");

    expect(
      (await without.queue.listStored()).map(({ entityId }) => entityId),
    ).toEqual(["friday"]);
  });
});
