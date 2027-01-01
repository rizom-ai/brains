import { describe, expect, it, spyOn } from "bun:test";
import {
  internalPublishProvider,
  PublishNotSentError,
  type PublishAttemptInfo,
  type PublishLookup,
  type PublishResult,
} from "@brains/contracts";
import { waitUntil } from "@brains/test-utils";
import { PublishAttempts } from "../src/publish-attempts";
import {
  LEASE_MS,
  POST_TYPE,
  addDraft,
  scheduledPublishPipeline,
  type PublishProcess,
  type ScheduledPublishPipeline,
} from "./scheduled-publish-fixture";

const first = { entityType: POST_TYPE, id: "first" };
const again = { ...first, sendAgain: true };
const MAY_HAVE_GONE_OUT: unknown = expect.stringContaining(
  "may already have gone out",
);
const DOUBTED = { status: "unconfirmed", error: MAY_HAVE_GONE_OUT };

type Answer = () => Promise<PublishResult>;

interface Answering {
  pipeline: ScheduledPublishPipeline;
  /** The attempt each call of the provider was told of. */
  sent: PublishAttemptInfo[];
  asked: PublishAttemptInfo[];
}

/** A provider that answers each call as the next of `answers` does. */
async function pipelineAnswering(
  answers: Answer[],
  find?: () => Promise<PublishLookup>,
): Promise<Answering> {
  const sent: Answering["sent"] = [];
  const asked: PublishAttemptInfo[] = [];
  const pipeline = await scheduledPublishPipeline({
    name: "buttondown",
    publish: (_content, _metadata, _image, _document, _video, attempt) => {
      if (!attempt) throw new Error("The provider was told of no attempt");
      sent.push(attempt);
      const answer = answers[sent.length - 1];
      return answer
        ? answer()
        : Promise.resolve({ id: `remote-${sent.length}` });
    },
    ...(find && {
      findPublished: (attempt: PublishAttemptInfo): Promise<PublishLookup> => {
        asked.push(attempt);
        return find();
      },
    }),
  });
  await addDraft(pipeline, "first");
  return { pipeline, sent, asked };
}

const dropped: Answer = () =>
  Promise.reject(new Error("The socket connection was closed unexpectedly"));
const timedOut: Answer = () =>
  Promise.reject(new DOMException("The operation timed out.", "TimeoutError"));
const refused: Answer = () =>
  Promise.reject(new PublishNotSentError("The body is empty"));
const never: Answer = () => new Promise(() => undefined);

async function metadata(
  pipeline: ScheduledPublishPipeline,
): Promise<Record<string, unknown>> {
  return (await pipeline.post("first")).metadata;
}

/** A process that starts once the one before shows no more sign of life. */
async function restart(
  pipeline: ScheduledPublishPipeline,
): Promise<PublishProcess> {
  pipeline.advance(LEASE_MS + 1);
  const restarted = pipeline.startProcess();
  await restarted.boot();
  await restarted.backend.tickIntervals();
  return restarted;
}

describe("a publish whose answer never came", () => {
  it.each([
    ["the connection dropped", dropped],
    ["the call timed out", timedOut],
  ])(
    "is not a failure, and no retry sends it again: %s",
    async (_what, lost) => {
      const { pipeline, sent } = await pipelineAnswering([lost]);
      await pipeline.queue.enqueue(POST_TYPE, "first");
      await pipeline.boot();
      await pipeline.backend.tickIntervals();

      expect(await metadata(pipeline)).toMatchObject(DOUBTED);
      expect(await pipeline.waiting()).toEqual([]);
      expect(await pipeline.executor.publish(first)).toMatchObject({
        error: MAY_HAVE_GONE_OUT,
        unconfirmed: true,
      });
      await expect(pipeline.queue.enqueue(POST_TYPE, "first")).rejects.toThrow(
        "may already have gone out",
      );
      await expect(
        pipeline.queue.schedule(POST_TYPE, "first", "2999-01-01T09:00:00.000Z"),
      ).rejects.toThrow("may already have gone out");
      await pipeline.backend.tickIntervals();
      expect(sent).toHaveLength(1);
      await pipeline.scheduler.stop();
    },
  );

  it("keeps its warning when a failed entry was published again and the brain stopped midway", async () => {
    const { pipeline, sent } = await pipelineAnswering([never]);
    await pipeline.setStatus("first", "failed");
    void pipeline.executor.publish(first);
    await waitUntil(() => sent.length === 1, "the provider is called");

    const restarted = await restart(pipeline);

    expect(await metadata(pipeline)).toMatchObject(DOUBTED);
    await restarted.executor.publish(first);
    expect(sent).toHaveLength(1);
    await restarted.scheduler.stop();
  });

  it("stays in doubt when its status is changed by an edit", async () => {
    const { pipeline, sent } = await pipelineAnswering([dropped]);
    await pipeline.executor.publish(first);
    await pipeline.boot();

    for (const status of ["draft", "queued", "failed"]) {
      await pipeline.setStatus("first", status);
      await pipeline.backend.tickIntervals();
      expect(await metadata(pipeline)).toMatchObject(DOUBTED);
    }
    expect(sent).toHaveLength(1);
    await pipeline.scheduler.stop();
  });

  it("says so once it can, when the entry could not be written at first", async () => {
    const { pipeline, sent } = await pipelineAnswering([dropped]);
    const service = pipeline.context.entityService;
    const update = spyOn(service, "updateEntity").mockRejectedValue(
      new Error("The database is locked"),
    );
    await pipeline.queue.deleteStored(POST_TYPE, "first");
    expect(await pipeline.executor.publish(first)).toMatchObject({
      unconfirmed: true,
    });
    expect(await metadata(pipeline)).toMatchObject({ status: "draft" });
    update.mockRestore();

    const restarted = pipeline.startProcess();
    expect(await restarted.executor.publish(first)).toMatchObject({
      unconfirmed: true,
    });
    expect(await metadata(pipeline)).toMatchObject(DOUBTED);
    expect(sent).toHaveLength(1);
  });

  it("warns all the same on a type that has no status for it", async () => {
    const { pipeline, sent } = await pipelineAnswering([dropped]);
    const service = pipeline.context.entityService;
    const update = service.updateEntity.bind(service);
    service.updateEntity = async (request): ReturnType<typeof update> => {
      if (request.entity.metadata["status"] === "unconfirmed")
        throw new Error('Invalid option: expected one of "draft"|"failed"');
      return update(request);
    };
    await pipeline.boot();

    await pipeline.executor.publish(first);
    await pipeline.backend.tickIntervals();

    expect(await metadata(pipeline)).toMatchObject({
      status: "failed",
      error: MAY_HAVE_GONE_OUT,
    });
    await expect(pipeline.queue.enqueue(POST_TYPE, "first")).rejects.toThrow(
      "may already have gone out",
    );
    expect(sent).toHaveLength(1);
    expect(await pipeline.executor.publish(again)).toMatchObject({
      result: { id: "remote-2" },
    });
    await pipeline.scheduler.stop();
  });
});

describe("a publish the provider refused", () => {
  it("failed, and a retry sends it", async () => {
    const { pipeline, sent } = await pipelineAnswering([refused]);
    await pipeline.queue.enqueue(POST_TYPE, "first");
    await pipeline.boot();
    await pipeline.backend.tickIntervals();
    expect(await metadata(pipeline)).toMatchObject({
      status: "failed",
      error: "It could not be published.",
    });

    await pipeline.queue.enqueue(POST_TYPE, "first");
    await pipeline.backend.tickIntervals();

    expect(await metadata(pipeline)).toMatchObject({ status: "published" });
    expect(sent).toHaveLength(2);
    await pipeline.scheduler.stop();
  });

  it("is not in doubt, so it is not sent again as if it were", async () => {
    const { pipeline, sent } = await pipelineAnswering([]);
    expect(await pipeline.executor.publish(again)).toMatchObject({
      error: expect.stringContaining("Nothing of this entry is in doubt"),
    });
    expect(sent).toEqual([]);
  });
});

it("sends an entry that publishes inside the brain again after a stop midway: nothing left it", async () => {
  const { pipeline, sent } = await pipelineAnswering([never]);
  void pipeline.executor.publish(first);
  await waitUntil(() => sent.length === 1, "the provider is called");
  pipeline.providerRegistry.unregister(POST_TYPE);
  pipeline.providerRegistry.register(POST_TYPE, internalPublishProvider);

  const restarted = await restart(pipeline);

  expect(await metadata(pipeline)).toMatchObject({ status: "draft" });
  expect(await restarted.executor.publish(first)).toMatchObject({
    result: { id: expect.any(String) },
  });
  await restarted.scheduler.stop();
});

describe("sending again what may already have gone out", () => {
  it("sends it once more under the same name, and ends the doubt when answered", async () => {
    const { pipeline, sent } = await pipelineAnswering([dropped]);
    await pipeline.executor.publish(first);

    expect(await pipeline.executor.publish(again)).toMatchObject({
      result: { id: "remote-2" },
    });

    expect(sent).toHaveLength(2);
    expect(new Set(sent.map(({ key }) => key)).size).toBe(1);
    const published = await metadata(pipeline);
    expect(published).toMatchObject({
      status: "published",
      platformId: "remote-2",
    });
    expect(published).not.toHaveProperty("error");
    expect(await new PublishAttempts(pipeline.context).list()).toEqual([]);
  });

  it.each([
    ["refused", refused, "the first time may still have gone out"],
    ["lost too", dropped, "may already have gone out"],
  ])(
    "leaves the first time in doubt when it is %s",
    async (_what, answer, said) => {
      const { pipeline, sent } = await pipelineAnswering([dropped, answer]);
      await pipeline.executor.publish(first);

      expect(await pipeline.executor.publish(again)).toEqual({
        error: expect.stringContaining(said),
        unconfirmed: true,
      });

      expect(await metadata(pipeline)).toMatchObject(DOUBTED);
      await pipeline.executor.publish(first);
      expect(sent).toHaveLength(2);
    },
  );

  it("leaves it in doubt when the brain stops midway once more", async () => {
    const { pipeline, sent } = await pipelineAnswering([dropped, never]);
    await pipeline.executor.publish(first);
    void pipeline.executor.publish(again);
    await waitUntil(() => sent.length === 2, "it is sent again");

    const restarted = await restart(pipeline);

    expect(await metadata(pipeline)).toMatchObject(DOUBTED);
    await restarted.executor.publish(first);
    expect(sent).toHaveLength(2);
    await restarted.scheduler.stop();
  });

  it("is refused while another is under way", async () => {
    const { pipeline, sent } = await pipelineAnswering([dropped, never]);
    await pipeline.executor.publish(first);
    void pipeline.executor.publish(again);
    await waitUntil(() => sent.length === 2, "it is sent again");

    expect(await pipeline.startProcess().executor.publish(again)).toEqual({
      error: "A publish of this entry is already under way.",
    });
    expect(sent).toHaveLength(2);
  });
});

describe("a provider that can tell what it sent", () => {
  it("is asked first, and nothing is sent when it went out", async () => {
    const { pipeline, sent, asked } = await pipelineAnswering(
      [dropped],
      async () => ({ outcome: "sent", result: { id: "remote-1" } }),
    );
    await pipeline.executor.publish(first);

    expect(await pipeline.executor.publish(again)).toMatchObject({
      result: { id: "remote-1" },
      alreadySent: true,
    });

    expect(sent).toHaveLength(1);
    expect(asked).toEqual(sent);
    expect(await metadata(pipeline)).toMatchObject({
      status: "published",
      platformId: "remote-1",
    });
  });

  it("is sent it as a new one when it never had it", async () => {
    const { pipeline, sent } = await pipelineAnswering([dropped], async () => ({
      outcome: "not-sent",
    }));
    await pipeline.executor.publish(first);

    expect(await pipeline.executor.publish(again)).toMatchObject({
      result: { id: "remote-2" },
    });

    expect(new Set(sent.map(({ key }) => key)).size).toBe(2);
    expect(await metadata(pipeline)).toMatchObject({ status: "published" });
  });

  it("leaves a plain failure when it never had it and refuses it now", async () => {
    const { pipeline } = await pipelineAnswering(
      [dropped, refused],
      async () => ({ outcome: "not-sent" }),
    );
    await pipeline.executor.publish(first);

    await expect(pipeline.executor.publish(again)).rejects.toThrow(
      "The body is empty",
    );

    expect(await metadata(pipeline)).toMatchObject({
      status: "failed",
      error: "It could not be published.",
    });
    expect(await pipeline.executor.publish(first)).toMatchObject({
      result: { id: "remote-3" },
    });
  });

  it("is not sent anything while it cannot be asked", async () => {
    const { pipeline, sent } = await pipelineAnswering([dropped], async () => {
      throw new Error("The socket connection was closed unexpectedly");
    });
    await pipeline.executor.publish(first);

    expect(await pipeline.executor.publish(again)).toEqual({
      error: expect.stringContaining("could not be asked"),
      unconfirmed: true,
    });

    expect(sent).toHaveLength(1);
    expect(await metadata(pipeline)).toMatchObject(DOUBTED);
  });

  it("is not asked about one from before attempts had a name", async () => {
    const { pipeline, sent, asked } = await pipelineAnswering([], async () => ({
      outcome: "not-sent",
    }));
    await pipeline.setStatus("first", "unconfirmed");

    expect(await pipeline.executor.publish(again)).toMatchObject({
      result: { id: "remote-1" },
    });
    expect(asked).toEqual([]);
    expect(sent).toHaveLength(1);
  });
});
