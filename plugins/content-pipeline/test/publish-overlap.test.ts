import { describe, expect, it } from "bun:test";
import {
  baseEntitySchema,
  createMockShell,
  createServicePluginContext,
  createTestEntityAdapter,
} from "@brains/plugins/test";
import { waitUntil } from "@brains/test-utils";
import { ProviderRegistry } from "../src/provider-registry";
import { PublishExecutor } from "../src/publish-executor";

const POST = "social-post";
const LEASE_MS = 30_000;
const UNDER_WAY = { error: "A publish of this entry is already under way." };

/**
 * One entry, a provider that counts its calls, and a preparation (its
 * source attachment read) each call of which waits until the test lets it
 * go or fails when the test says so.
 */
async function overlap(): Promise<{
  sent: string[];
  prepared: () => number;
  /** Let the `n`th preparation (from 1) finish. */
  finish: (n: number) => void;
  /** Make the `n`th preparation (from 1) fail. */
  fail: (n: number) => void;
  /** An executor as one process of the brain has it. */
  process: () => PublishExecutor;
  advance: (ms: number) => void;
  setStatus: (status: string) => Promise<void>;
  status: () => Promise<unknown>;
}> {
  const shell = createMockShell();
  const base = createServicePluginContext(shell, "content-pipeline");
  base.entities.register(POST, baseEntitySchema, createTestEntityAdapter(POST));
  const sent: string[] = [];
  const providerRegistry = ProviderRegistry.createFresh();
  providerRegistry.register(POST, {
    name: "linkedin",
    publish: async (content) => {
      sent.push(content);
      return { id: `remote-${sent.length}` };
    },
  });
  await base.entityService.createEntity({
    entity: {
      id: "post-1",
      entityType: POST,
      visibility: "public",
      content: "---\ntitle: T\nstatus: queued\n---\nBody",
      metadata: {
        status: "queued",
        title: "T",
        sourceEntityType: "deck",
        sourceEntityId: "d1",
      },
    },
  });
  const gates: Array<{ finish: () => void; fail: () => void }> = [];
  const context = {
    ...base,
    attachments: {
      ...base.attachments,
      resolve: (): Promise<undefined> =>
        new Promise<undefined>((resolve, reject) => {
          gates.push({
            finish: (): void => resolve(undefined),
            fail: (): void => reject(new Error("media host 10.0.0.9 down")),
          });
        }),
    },
  };
  const clock = { now: Date.parse("2026-06-04T12:00:00.000Z") };
  const gate = (n: number): { finish: () => void; fail: () => void } => {
    const found = gates[n - 1];
    if (!found) throw new Error(`No preparation ${n}`);
    return found;
  };
  const read = async (): Promise<Record<string, unknown>> => {
    const entity = await base.entityService.getEntity({
      entityType: POST,
      id: "post-1",
    });
    if (!entity) throw new Error("No post");
    return entity.metadata;
  };
  return {
    sent,
    prepared: () => gates.length,
    finish: (n) => gate(n).finish(),
    fail: (n) => gate(n).fail(),
    process: () =>
      new PublishExecutor({
        context,
        providerRegistry,
        lease: {
          durationMs: LEASE_MS,
          now: (): number => clock.now,
          every: (): (() => void) => () => undefined,
        },
      }),
    advance: (ms): void => {
      clock.now += ms;
    },
    status: async () => (await read())["status"],
    setStatus: async (status): Promise<void> => {
      const entity = await base.entityService.getEntity({
        entityType: POST,
        id: "post-1",
      });
      if (!entity) throw new Error("No post");
      await base.entityService.updateEntity({
        entity: {
          ...entity,
          content: entity.content.replace(/status: \w+/, `status: ${status}`),
          metadata: { ...entity.metadata, status },
        },
      });
    },
  };
}

const target = { entityType: POST, id: "post-1" };

describe("two publishes of one entry that overlap", () => {
  it("reach the provider once when the later one prepares faster", async () => {
    const pipeline = await overlap();
    const executor = pipeline.process();
    const first = executor.publish(target);
    await waitUntil(() => pipeline.prepared() === 1, "the first prepares");

    const second = executor.publish(target);
    const answered = { second: false };
    void second.finally(() => {
      answered.second = true;
    });
    await waitUntil(
      () => answered.second || pipeline.prepared() === 2,
      "the second answers or prepares",
    );
    // Should the second prepare too, its media is ready at once.
    if (pipeline.prepared() === 2) pipeline.finish(2);
    const secondResult = await second;
    pipeline.finish(1);

    expect(await first).toMatchObject({ result: { id: "remote-1" } });
    expect(secondResult).toEqual(UNDER_WAY);
    expect(pipeline.sent).toHaveLength(1);
    expect(pipeline.prepared()).toBe(1);
  });

  it("let a queued turn skip a direct publish under way, not fail it", async () => {
    const pipeline = await overlap();
    const executor = pipeline.process();
    const direct = executor.publish(target);
    await waitUntil(() => pipeline.prepared() === 1, "the direct publish");

    const queued = await executor.publishQueued(target);
    pipeline.finish(1);

    expect(queued).toEqual({
      skipped: `${POST}:post-1 is being published`,
      because: "under-way",
    });
    expect(await direct).toMatchObject({ result: { id: "remote-1" } });
    expect(pipeline.sent).toHaveLength(1);
  });

  it("do not send when the entry was published another way while it prepared", async () => {
    const pipeline = await overlap();
    const executor = pipeline.process();
    const publishing = executor.publish(target);
    await waitUntil(() => pipeline.prepared() === 1, "it prepares");

    await pipeline.setStatus("published");
    pipeline.finish(1);

    expect(await publishing).toEqual({ error: "Entity is already published" });
    expect(pipeline.sent).toHaveLength(0);
    // Nothing is left held: a publish after a draft goes through.
    await pipeline.setStatus("draft");
    const again = executor.publish(target);
    await waitUntil(() => pipeline.prepared() === 2, "it prepares again");
    pipeline.finish(2);
    expect(await again).toMatchObject({ result: { id: "remote-1" } });
  });

  it("skip a queued turn whose entry left the queue while it prepared", async () => {
    const pipeline = await overlap();
    const executor = pipeline.process();
    const turn = executor.publishQueued(target);
    await waitUntil(() => pipeline.prepared() === 1, "it prepares");

    await pipeline.setStatus("draft");
    pipeline.finish(1);

    expect(await turn).toEqual({
      skipped: `${POST}:post-1 is draft, not queued`,
      because: "not-queued",
    });
    expect(pipeline.sent).toHaveLength(0);
  });
});

describe("a publish whose preparation fails", () => {
  it("lets go of the entry, so a retry publishes it", async () => {
    const pipeline = await overlap();
    const executor = pipeline.process();
    const failing = executor.publish(target);
    await waitUntil(() => pipeline.prepared() === 1, "it prepares");
    pipeline.fail(1);
    await expect(failing).rejects.toThrow("media host 10.0.0.9 down");

    const retry = executor.publish(target);
    await waitUntil(() => pipeline.prepared() === 2, "the retry prepares");
    pipeline.finish(2);

    expect(await retry).toMatchObject({ result: { id: "remote-1" } });
    expect(pipeline.sent).toHaveLength(1);
  });
});

describe("a process that stopped while it prepared a publish", () => {
  it("is known not to have sent it: another process publishes, and it never sends", async () => {
    const pipeline = await overlap();
    const stopped = pipeline.process();
    const stalled = stopped.publish(target);
    await waitUntil(() => pipeline.prepared() === 1, "it prepares");

    // No sign of life for longer than a publish under way is held for.
    pipeline.advance(LEASE_MS + 1);
    const other = pipeline.process();
    const failed: unknown[] = [];
    await other.settleInterrupted(async (entry) => {
      failed.push(entry);
    });
    expect(failed).toEqual([]);
    const taking = other.publish(target);
    await waitUntil(() => pipeline.prepared() === 2, "the other prepares");
    pipeline.finish(2);
    expect(await taking).toMatchObject({ result: { id: "remote-1" } });

    // The stalled process wakes after all.
    pipeline.finish(1);
    expect(await stalled).toEqual({ error: "Entity is already published" });
    expect(pipeline.sent).toHaveLength(1);
    expect(await pipeline.status()).toBe("published");
  });

  it("whose lease another took over while it is still preparing does not send", async () => {
    const pipeline = await overlap();
    const stopped = pipeline.process();
    const stalled = stopped.publish(target);
    await waitUntil(() => pipeline.prepared() === 1, "it prepares");

    pipeline.advance(LEASE_MS + 1);
    const other = pipeline.process();
    const taking = other.publish(target);
    await waitUntil(() => pipeline.prepared() === 2, "the other prepares");
    // The stalled one finishes first, while the other still holds it.
    pipeline.finish(1);
    expect(await stalled).toEqual(UNDER_WAY);
    pipeline.finish(2);

    expect(await taking).toMatchObject({ result: { id: "remote-1" } });
    expect(pipeline.sent).toHaveLength(1);
  });
});
