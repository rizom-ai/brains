import { describe, expect, it, spyOn } from "bun:test";
import { PublishAttempts } from "../src/publish-attempts";
import { waitUntil } from "@brains/test-utils";
import { holdRestoredPublications } from "../src/restore";
import type { PublishResult } from "@brains/contracts";
import {
  LEASE_MS,
  POST_TYPE,
  addDraft,
  scheduledPublishPipeline,
  type ScheduledPublishPipeline,
} from "./scheduled-publish-fixture";

const UNCONFIRMED =
  "It may already have gone out: nothing confirmed it. Check where it publishes before you send it again.";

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

/** A provider whose first call answers only when the test says, if ever. */
async function pipelineHeldMidSend(): Promise<{
  pipeline: ScheduledPublishPipeline;
  sent: string[];
  answer: (result: PublishResult) => void;
}> {
  const sent: string[] = [];
  const held: { answer: (result: PublishResult) => void } = {
    answer: () => undefined,
  };
  const pipeline = await scheduledPublishPipeline({
    name: "linkedin",
    publish: (content) => {
      sent.push(content);
      return sent.length === 1
        ? new Promise((resolve) => {
            held.answer = resolve;
          })
        : Promise.resolve({ id: `remote-${sent.length}` });
    },
  });
  await addDraft(pipeline, "first");
  return { pipeline, sent, answer: (result) => held.answer(result) };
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
      throw new Error("The database at 10.0.0.7 is locked");
    }
    return update(request);
  };
}

describe("a restored publishing queue", () => {
  it("holds even a queue entry with no attempt, without blocking new work or a person who sends it again", async () => {
    const { pipeline, sent } = await pipelineCounting();
    await addDraft(pipeline, "later");
    await pipeline.queue.enqueue(POST_TYPE, "first");
    await pipeline.queue.schedule(
      POST_TYPE,
      "later",
      "2026-01-01T00:00:00.000Z",
    );
    // First has only its entity; later has a due runtime-state schedule.
    await pipeline.queue.deleteStored(POST_TYPE, "first");
    await holdRestoredPublications(pipeline.context.runtimeState, [
      { entityType: POST_TYPE, entityId: "first" },
    ]);
    await addDraft(pipeline, "new");
    await pipeline.queue.enqueue(POST_TYPE, "new");
    await pipeline.boot();
    await pipeline.backend.tickIntervals();
    expect(sent).toHaveLength(1);
    expect((await pipeline.post("new")).metadata["status"]).toBe("published");
    for (const id of ["first", "later"])
      expect((await pipeline.post(id)).metadata).toMatchObject({
        status: "unconfirmed",
        error: expect.stringContaining("before this Brain was restored"),
      });
    await pipeline.scheduler.stop();
    // A stale file import must not resurrect the held schedule.
    await pipeline.setStatus("later", "queued");
    const restarted = pipeline.startProcess();
    await restarted.boot();
    await restarted.backend.tickIntervals();
    expect(sent).toHaveLength(1);
    await expect(restarted.queue.enqueue(POST_TYPE, "first")).rejects.toThrow(
      "may already have gone out",
    );
    await restarted.backend.tickIntervals();
    expect(sent).toHaveLength(1);
    await restarted.executor.publish({
      entityType: POST_TYPE,
      id: "first",
      sendAgain: true,
    });
    expect(sent).toHaveLength(2);
    expect((await pipeline.post("first")).metadata["status"]).toBe("published");
    expect((await pipeline.post("later")).metadata["status"]).toBe(
      "unconfirmed",
    );
    await restarted.scheduler.stop();
  });
});

it("settles a restored provider receipt without a second call or an unconfirmed failure", async () => {
  const { pipeline, sent } = await pipelineCounting();
  await pipeline.queue.enqueue(POST_TYPE, "first");
  const blocked = { value: true };
  breakWrites(pipeline, () => blocked.value);
  await pipeline.executor.publish({ entityType: POST_TYPE, id: "first" });
  expect(sent).toHaveLength(1);
  blocked.value = false;
  await holdRestoredPublications(pipeline.context.runtimeState, [
    { entityType: POST_TYPE, entityId: "first" },
  ]);
  const restored = pipeline.startProcess();
  await restored.boot();
  expect(await restored.queueManager.list(POST_TYPE)).toEqual([]);
  expect((await pipeline.post("first")).metadata["status"]).toBe("queued");
  pipeline.advance(LEASE_MS + 1);
  await restored.backend.tickIntervals();
  expect((await pipeline.post("first")).metadata).toMatchObject({
    status: "published",
    platformId: "remote-1",
  });
  expect(sent).toHaveLength(1);
  await restored.scheduler.stop();
});

it("keeps an unacknowledged provider call suspended after the copied lease expires", async () => {
  const { pipeline, sent } = await pipelineHeldMidSend();
  await pipeline.queue.enqueue(POST_TYPE, "first");
  void pipeline.executor.publish({ entityType: POST_TYPE, id: "first" });
  await waitUntil(() => sent.length === 1, "provider received the publication");
  await pipeline.queue.deleteStored(POST_TYPE, "first");
  await holdRestoredPublications(pipeline.context.runtimeState, []);
  const restored = pipeline.startProcess();
  await restored.boot();
  expect((await pipeline.post("first")).metadata["status"]).toBe("unconfirmed");
  pipeline.advance(LEASE_MS + 1);
  await restored.backend.tickIntervals();
  await restored.backend.tickIntervals();
  expect(sent).toHaveLength(1);
  expect((await pipeline.post("first")).metadata["status"]).toBe("unconfirmed");
  await restored.scheduler.stop();
});

describe("a publish the provider sent but the brain could not record", () => {
  it("still marks the entry published when the attempt store cannot save the receipt", async () => {
    const { pipeline, sent } = await pipelineCounting();
    const receipt = spyOn(
      PublishAttempts.prototype,
      "sent",
    ).mockRejectedValueOnce(new Error("Attempt store locked"));
    try {
      const result = await pipeline.executor.publish({
        entityType: POST_TYPE,
        id: "first",
      });
      expect(result).toMatchObject({ result: { id: "remote-1" } });
      expect((await pipeline.post("first")).metadata).toMatchObject({
        status: "published",
        platformId: "remote-1",
      });
      await pipeline
        .startProcess()
        .executor.publish({ entityType: POST_TYPE, id: "first" });
      expect(sent).toHaveLength(1);
    } finally {
      receipt.mockRestore();
    }
  });

  it("does not promise a safe retry when neither store could record the send", async () => {
    const { pipeline, sent } = await pipelineCounting();
    breakWrites(pipeline, () => true);
    const receipt = spyOn(
      PublishAttempts.prototype,
      "sent",
    ).mockRejectedValueOnce(new Error("Attempt store locked"));
    try {
      const result = await pipeline.executor.publish({
        entityType: POST_TYPE,
        id: "first",
      });
      expect(result).toEqual({
        error:
          "It was sent, but the delivery could not be recorded. Check the provider and do not send it again.",
        unconfirmed: true,
      });
      expect(sent).toHaveLength(1);
    } finally {
      receipt.mockRestore();
    }
  });

  it("keeps a queued send blocked across restarts when both stores refuse the outcome", async () => {
    const { pipeline, sent } = await pipelineCounting();
    await pipeline.queue.enqueue(POST_TYPE, "first");
    const storage = { broken: true };
    breakWrites(pipeline, () => storage.broken);
    const receipt = spyOn(
      PublishAttempts.prototype,
      "sent",
    ).mockRejectedValueOnce(new Error("Attempt store locked"));
    try {
      await pipeline.boot();
      await pipeline.backend.tickIntervals();
      await pipeline.backend.tickIntervals();
      expect((await pipeline.post("first")).metadata["status"]).toBe("queued");
      expect(sent).toHaveLength(1);
    } finally {
      receipt.mockRestore();
      await pipeline.scheduler.stop();
    }
    // The queue record is still due, but a send was already attempted.
    storage.broken = false;
    pipeline.advance(LEASE_MS + 1);
    const restarted = pipeline.startProcess();
    try {
      await restarted.boot();
      await restarted.backend.tickIntervals();
      expect(sent).toHaveLength(1);
      expect((await pipeline.post("first")).metadata["status"]).toBe(
        "unconfirmed",
      );
    } finally {
      await restarted.scheduler.stop();
    }
  });

  it("reports success when only cleanup of the recorded attempt fails", async () => {
    const { pipeline, sent } = await pipelineCounting();
    const clear = spyOn(
      PublishAttempts.prototype,
      "clear",
    ).mockRejectedValueOnce(new Error("Attempt store locked"));
    try {
      const result = await pipeline.executor.publish({
        entityType: POST_TYPE,
        id: "first",
      });
      expect(result).toMatchObject({ result: { id: "remote-1" } });
      await pipeline.executor.settleInterrupted();
      expect(await new PublishAttempts(pipeline.context).list()).toEqual([]);
      expect(sent).toHaveLength(1);
    } finally {
      clear.mockRestore();
    }
  });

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
    // The owner reads that it went out; why it could not be recorded is
    // for the log.
    expect(failed.metadata).toMatchObject({
      status: "failed",
      error:
        "It was sent, but could not be marked published. Retry it to mark it published; it will not be sent again.",
    });
    expect(pipeline.logger.error).toHaveBeenCalledWith(
      "A sent publish could not be recorded",
      expect.objectContaining({ error: "The database at 10.0.0.7 is locked" }),
    );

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

    // The brain restarts over working storage, at once.
    storage.broken = false;
    await pipeline.scheduler.stop();
    const restarted = pipeline.startProcess();
    await restarted.boot();
    await restarted.backend.tickIntervals();
    // Its old process is known gone once it shows no sign of life.
    pipeline.advance(LEASE_MS + 1);
    await restarted.backend.tickIntervals();

    expect(sent).toHaveLength(1);
    expect((await pipeline.post("first")).metadata).toMatchObject({
      status: "published",
      platformId: "remote-1",
    });
    expect(await restarted.queueManager.list(POST_TYPE)).toEqual([]);
    await restarted.scheduler.stop();
  });
});

describe("a publish the brain stopped in the middle of", () => {
  it("is not sent again after a restart, and waits for its owner as unconfirmed", async () => {
    const { pipeline, sent } = await pipelineHeldMidSend();
    await pipeline.queue.enqueue(POST_TYPE, "first");
    void pipeline.executor.publish({ entityType: POST_TYPE, id: "first" });
    await waitUntil(() => sent.length === 1, "the provider is called");

    // The process dies there. The brain starts again at once: the publish
    // may still be alive for all it can tell, so it is left alone.
    const restarted = pipeline.startProcess();
    await restarted.boot();
    await restarted.backend.tickIntervals();
    expect(sent).toHaveLength(1);
    expect((await pipeline.post("first")).metadata).toMatchObject({
      status: "queued",
    });

    // No sign of life for longer than a publish under way is held for.
    pipeline.advance(LEASE_MS + 1);
    await restarted.backend.tickIntervals();

    expect(sent).toHaveLength(1);
    expect((await pipeline.post("first")).metadata).toMatchObject({
      status: "unconfirmed",
      error: UNCONFIRMED,
    });
    expect(await restarted.queueManager.list(POST_TYPE)).toEqual([]);

    // Its owner decides to send it after all, without another restart.
    await restarted.executor.publish({
      entityType: POST_TYPE,
      id: "first",
      sendAgain: true,
    });
    expect(sent).toHaveLength(2);
    expect((await pipeline.post("first")).metadata).toMatchObject({
      status: "published",
    });
    await restarted.scheduler.stop();
  });

  it("tells its owner on each next publish when nothing settled it first", async () => {
    const { pipeline, sent } = await pipelineHeldMidSend();
    void pipeline.executor.publish({ entityType: POST_TYPE, id: "first" });
    await waitUntil(() => sent.length === 1, "the provider is called");
    const restarted = pipeline.startProcess();
    pipeline.advance(LEASE_MS + 1);

    const first = { entityType: POST_TYPE, id: "first" };

    const refused = { error: UNCONFIRMED, unconfirmed: true as const };
    expect(await restarted.executor.publish(first)).toEqual(refused);
    expect(await restarted.executor.publish(first)).toEqual(refused);
    expect(sent).toHaveLength(1);
    expect(
      await restarted.executor.publish({ ...first, sendAgain: true }),
    ).toMatchObject({ result: { id: "remote-2" } });
  });
});

describe("a publish under way in another process of the brain", () => {
  it("is left alone by a process that starts beside it, and completes", async () => {
    const { pipeline, sent, answer } = await pipelineHeldMidSend();
    await pipeline.queue.enqueue(POST_TYPE, "first");
    const publishing = pipeline.executor.publish({
      entityType: POST_TYPE,
      id: "first",
    });
    await waitUntil(() => sent.length === 1, "the provider is called");

    // A redeploy starts the new process while the old one still publishes.
    const beside = pipeline.startProcess();
    await beside.boot();
    await beside.backend.tickIntervals();
    // The provider is slow, and the old process keeps showing it is alive.
    pipeline.advance(LEASE_MS - 1);
    await pipeline.beat();
    pipeline.advance(LEASE_MS - 1);
    await beside.backend.tickIntervals();

    expect(sent).toHaveLength(1);
    expect((await pipeline.post("first")).metadata).toMatchObject({
      status: "queued",
    });
    expect((await pipeline.post("first")).metadata).not.toHaveProperty("error");

    answer({ id: "remote-1" });
    expect(await publishing).toMatchObject({ result: { id: "remote-1" } });
    await beside.backend.tickIntervals();

    expect(sent).toHaveLength(1);
    expect((await pipeline.post("first")).metadata).toMatchObject({
      status: "published",
      platformId: "remote-1",
    });
    await beside.scheduler.stop();
  });

  it("is refused a second publish, in its own process and in another", async () => {
    const { pipeline, sent } = await pipelineHeldMidSend();
    void pipeline.executor.publish({ entityType: POST_TYPE, id: "first" });
    await waitUntil(() => sent.length === 1, "the provider is called");
    const beside = pipeline.startProcess();

    const underWay = { error: "A publish of this entry is already under way." };
    expect(
      await pipeline.executor.publish({ entityType: POST_TYPE, id: "first" }),
    ).toEqual(underWay);
    expect(
      await beside.executor.publish({ entityType: POST_TYPE, id: "first" }),
    ).toEqual(underWay);
    expect(sent).toHaveLength(1);
  });
});
