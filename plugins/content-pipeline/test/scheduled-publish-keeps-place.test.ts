import { describe, expect, it } from "bun:test";
import { PublishNotSentError, type PublishResult } from "@brains/contracts";
import { waitUntil } from "@brains/test-utils";
import {
  LEASE_MS,
  POST_TYPE,
  addDraft,
  scheduledPublishPipeline,
  type ScheduledPublishPipeline,
} from "./scheduled-publish-fixture";

const first = { entityType: POST_TYPE, id: "first" };

interface HeldCall {
  answer: (result: PublishResult) => void;
  refuse: (error: Error) => void;
}

/** A provider whose calls each answer when the test says. */
async function pipelineHeld(): Promise<{
  pipeline: ScheduledPublishPipeline;
  calls: HeldCall[];
}> {
  const calls: HeldCall[] = [];
  const pipeline = await scheduledPublishPipeline({
    name: "linkedin",
    publish: () =>
      new Promise((resolve, reject) => {
        calls.push({ answer: resolve, refuse: reject });
      }),
  });
  await addDraft(pipeline, "first");
  return { pipeline, calls };
}

/** Each preparation, its source attachment read, ends when the test says. */
function holdPreparation(pipeline: ScheduledPublishPipeline): {
  prepared: () => number;
  finish: (n: number) => void;
} {
  const gates: Array<() => void> = [];
  pipeline.context.attachments.resolve = (): Promise<undefined> =>
    new Promise<undefined>((resolve) => {
      gates.push(() => resolve(undefined));
    });
  return {
    prepared: () => gates.length,
    finish: (n) => gates[n - 1]?.(),
  };
}

async function addDraftWithSource(
  pipeline: ScheduledPublishPipeline,
  id: string,
): Promise<void> {
  await pipeline.context.entityService.createEntity({
    entity: {
      id,
      entityType: POST_TYPE,
      visibility: "public",
      content: `---\ntitle: ${id}\nstatus: draft\n---\n\nBody of ${id}`,
      metadata: {
        title: id,
        status: "draft",
        sourceEntityType: "deck",
        sourceEntityId: "d1",
      },
    },
  });
}

describe("a queued entry whose turn comes while a person publishes it", () => {
  it("keeps its place, and publishes in turn once the person's publish failed", async () => {
    const { pipeline, calls } = await pipelineHeld();
    await pipeline.queue.enqueue(POST_TYPE, "first");
    await pipeline.boot();
    const direct = pipeline.executor.publish(first);
    await waitUntil(() => calls.length === 1, "the provider is called");

    await pipeline.backend.tickIntervals();
    calls[0]?.refuse(new PublishNotSentError("The provider is down"));
    await expect(direct).rejects.toThrow("The provider is down");

    expect((await pipeline.post("first")).metadata["status"]).toBe("queued");
    expect(await pipeline.waiting()).toEqual(["first"]);
    const turn = pipeline.backend.tickIntervals();
    await waitUntil(() => calls.length === 2, "its turn calls the provider");
    calls[1]?.answer({ id: "remote-2" });
    await turn;
    expect((await pipeline.post("first")).metadata).toMatchObject({
      status: "published",
      platformId: "remote-2",
    });
    expect(await pipeline.waiting()).toEqual([]);
    await pipeline.scheduler.stop();
  });

  it("is not sent a second time when the person's publish succeeds", async () => {
    const { pipeline, calls } = await pipelineHeld();
    await pipeline.queue.enqueue(POST_TYPE, "first");
    await pipeline.boot();
    const direct = pipeline.executor.publish(first);
    await waitUntil(() => calls.length === 1, "the provider is called");

    await pipeline.backend.tickIntervals();
    calls[0]?.answer({ id: "remote-1" });
    await direct;
    await pipeline.backend.tickIntervals();

    expect(calls).toHaveLength(1);
    expect((await pipeline.post("first")).metadata["status"]).toBe("published");
    expect(await pipeline.waiting()).toEqual([]);
    await pipeline.scheduler.stop();
  });

  it("does not hold up the entry behind it", async () => {
    const { pipeline, calls } = await pipelineHeld();
    await addDraft(pipeline, "second");
    await pipeline.queue.enqueue(POST_TYPE, "first");
    await pipeline.queue.enqueue(POST_TYPE, "second");
    await pipeline.boot();
    void pipeline.executor.publish(first);
    await waitUntil(() => calls.length === 1, "the provider is called");

    const turn = pipeline.backend.tickIntervals();
    await waitUntil(() => calls.length === 2, "the second is sent");
    calls[1]?.answer({ id: "remote-2" });
    await turn;

    expect((await pipeline.post("second")).metadata["status"]).toBe(
      "published",
    );
    expect(await pipeline.waiting()).toEqual(["first"]);
    await pipeline.scheduler.stop();
  });
});

describe("an entry edited while its turn is prepared", () => {
  async function turnPreparing(): Promise<{
    pipeline: ScheduledPublishPipeline;
    calls: HeldCall[];
    prepared: () => number;
    finish: (n: number) => void;
    turn: Promise<void>;
  }> {
    const { pipeline, calls } = await pipelineHeld();
    const preparation = holdPreparation(pipeline);
    await addDraftWithSource(pipeline, "sourced");
    await pipeline.queue.enqueue(POST_TYPE, "sourced");
    await pipeline.boot();
    const turn = pipeline.backend.tickIntervals();
    await waitUntil(() => preparation.prepared() === 1, "its turn prepares");
    return { pipeline, calls, ...preparation, turn };
  }

  it("gets a new place when it is set to draft and then queued again", async () => {
    const { pipeline, calls, prepared, finish, turn } = await turnPreparing();

    await pipeline.setStatus("sourced", "draft");
    finish(1);
    await turn;
    expect(calls).toHaveLength(0);
    expect(await pipeline.waiting()).toEqual([]);
    expect(await pipeline.queue.listStored(POST_TYPE)).toEqual([]);

    await pipeline.setStatus("sourced", "queued");
    expect(await pipeline.waiting()).toEqual(["sourced"]);
    const next = pipeline.backend.tickIntervals();
    await waitUntil(() => prepared() === 2, "its next turn prepares");
    finish(2);
    await waitUntil(() => calls.length === 1, "the provider is called");
    calls[0]?.answer({ id: "remote-1" });
    await next;
    expect((await pipeline.post("sourced")).metadata["status"]).toBe(
      "published",
    );
    await pipeline.scheduler.stop();
  });

  it("is sent once when it is queued again before the turn ends", async () => {
    const { pipeline, calls, finish, turn } = await turnPreparing();

    await pipeline.setStatus("sourced", "draft");
    await pipeline.setStatus("sourced", "queued");
    finish(1);
    await waitUntil(() => calls.length === 1, "the provider is called");
    calls[0]?.answer({ id: "remote-1" });
    await turn;
    await pipeline.backend.tickIntervals();

    expect(calls).toHaveLength(1);
    expect((await pipeline.post("sourced")).metadata["status"]).toBe(
      "published",
    );
    expect(await pipeline.waiting()).toEqual([]);
    await pipeline.scheduler.stop();
  });
});

describe("an entry whose record outlived its place in the queue", () => {
  it("joins the queue again, at the time it was scheduled for", async () => {
    const { pipeline } = await pipelineHeld();
    const time = "2999-01-01T09:00:00.000Z";
    await pipeline.queue.schedule(POST_TYPE, "first", time);
    await pipeline.boot();
    await pipeline.unheard(() => pipeline.setStatus("first", "draft"));
    await pipeline.queueManager.remove(POST_TYPE, "first");

    await pipeline.setStatus("first", "queued");

    expect(await pipeline.waiting()).toEqual(["first"]);
    expect(await pipeline.queueManager.list(POST_TYPE)).toMatchObject([
      { entityId: "first", publishAt: time },
    ]);
    await pipeline.scheduler.stop();
  });
});

describe("a queued entry whose publish was interrupted", () => {
  it("is not sent in its turn because a person was told of it first", async () => {
    const { pipeline, calls } = await pipelineHeld();
    await pipeline.queue.enqueue(POST_TYPE, "first");
    void pipeline.executor.publish(first);
    await waitUntil(() => calls.length === 1, "the provider is called");
    // The process dies there, and shows no sign of life for long enough.
    const restarted = pipeline.startProcess();
    pipeline.advance(LEASE_MS + 1);

    expect(await restarted.executor.publish(first)).toMatchObject({
      error: expect.stringContaining("may already have gone out"),
    });
    await restarted.boot();
    await Promise.race([
      restarted.backend.tickIntervals(),
      waitUntil(() => calls.length === 2, "it is sent again"),
    ]);

    expect(calls).toHaveLength(1);
    expect((await pipeline.post("first")).metadata["status"]).toBe(
      "unconfirmed",
    );
    await restarted.scheduler.stop();
  });
});

describe("a refused publish whose failure cannot be written", () => {
  it("is not sent again, and is marked failed once it can be", async () => {
    const { pipeline, calls } = await pipelineHeld();
    await pipeline.queue.enqueue(POST_TYPE, "first");
    await pipeline.boot();
    const storage = { broken: true };
    const service = pipeline.context.entityService;
    const update = service.updateEntity.bind(service);
    service.updateEntity = async (request): ReturnType<typeof update> => {
      if (storage.broken) throw new Error("The database is locked");
      return update(request);
    };

    const turn = pipeline.backend.tickIntervals();
    await waitUntil(() => calls.length === 1, "the provider is called");
    calls[0]?.refuse(new PublishNotSentError("The provider refused it"));
    await turn;
    pipeline.advance(LEASE_MS + 1);
    const later = pipeline.backend.tickIntervals();
    await Promise.race([
      later,
      waitUntil(() => calls.length === 2, "it is sent again"),
    ]);

    expect(calls).toHaveLength(1);
    expect(await pipeline.waiting()).toEqual(["first"]);

    storage.broken = false;
    await pipeline.backend.tickIntervals();
    expect(calls).toHaveLength(1);
    expect((await pipeline.post("first")).metadata).toMatchObject({
      status: "failed",
      error: "It could not be published.",
    });
    expect(await pipeline.waiting()).toEqual([]);
    await pipeline.scheduler.stop();
  });
});

describe("a queue request for an entry that was published meanwhile", () => {
  it("is refused, so the entry is not published again", async () => {
    const { pipeline } = await pipelineHeld();
    await pipeline.setStatus("first", "published");

    await expect(pipeline.queue.enqueue(POST_TYPE, "first")).rejects.toThrow();

    expect((await pipeline.post("first")).metadata["status"]).toBe("published");
    expect(await pipeline.queueManager.list(POST_TYPE)).toEqual([]);
  });
});
