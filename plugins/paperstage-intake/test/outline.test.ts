import { describe, expect, it } from "bun:test";
import { createMemoryRuntimeStateNamespace } from "@brains/plugins/test";
import type { WriteOutlineInput } from "@brains/paperstage-format";
import { z } from "@brains/utils/zod";
import { PAID_CALL_COST_MICRO_USD } from "../src/paid-calls";
import { fakeBudget, type FakeBudget } from "./paid";
import { untilStopped } from "./wrapped-state";
import {
  OutlineWriting,
  WRITE_LIMITS,
  type OutlineRuntime,
  type OutlineJob,
} from "../src/outline";

const ORIGIN = "https://paperstage.test";

interface Setup {
  writing: OutlineWriting;
  paid: FakeBudget;
  queued: WriteOutlineInput[];
  jobs: Map<string, OutlineJob>;
  clock: { now: number };
  failEnqueue: () => void;
  /** The brain started again, over the state and the queue it left. */
  restarted: () => OutlineWriting;
}

/** Where a brain stops for good: as it queues the job, or once it is queued. */
type StopsAt = "queue" | "queued";

function setup(budgetUsd: number | null = 5, stopsAt?: StopsAt): Setup {
  let broken = false;
  const kept = createMemoryRuntimeStateNamespace();
  const { state, stop } = untilStopped(kept);
  const keys = new Map<string, string>();
  const queued: WriteOutlineInput[] = [];
  const jobs = new Map<string, OutlineJob>();
  const paid = fakeBudget(budgetUsd ?? undefined);
  const clock = { now: 1_000_000 };
  const runtime: OutlineRuntime = {
    queue: async (input, key): Promise<string> => {
      if (stopsAt === "queue") stop();
      if (broken || stopsAt === "queue") throw new Error("No handler");
      queued.push(input);
      const id = `job-${queued.length}`;
      jobs.set(id, { status: "pending", result: null, ahead: 0 });
      keys.set(key, id);
      if (stopsAt === "queued") stop();
      return id;
    },
    job: async (id): Promise<OutlineJob | null> => jobs.get(id) ?? null,
    keyed: async (key): Promise<string | undefined> => keys.get(key),
    state,
    paid,
  };
  return {
    writing: new OutlineWriting(runtime, () => clock.now),
    restarted: () =>
      new OutlineWriting({ ...runtime, state: kept }, () => clock.now),
    paid,
    queued,
    jobs,
    clock,
    failEnqueue: (): void => {
      broken = true;
    },
  };
}

const progressSchema = z.object({
  id: z.string().optional(),
  status: z.string().optional(),
  ahead: z.number().optional(),
  outline: z.string().optional(),
  error: z.string().optional(),
});
const read = async (
  response: Response,
): Promise<z.output<typeof progressSchema>> =>
  progressSchema.parse(await response.json());

const ask = (body: unknown, origin = ORIGIN): Request =>
  new Request(`${ORIGIN}/paperstage/write`, {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify(body),
  });

const ASK = {
  prompt: "A talk on why cities should plant more trees",
  stage: "theatre",
};

const poll = (
  writing: OutlineWriting,
  id: string | undefined,
): Promise<Response> =>
  writing.progress(new Request(`${ORIGIN}/paperstage/write/${id ?? ""}`));

describe("writing an outline on request", () => {
  it("queues a talk's outline and hands it back as a file for its stage", async () => {
    const { writing, queued, jobs } = setup();
    const started = await writing.start(ask(ASK), {
      remoteAddress: "203.0.113.9",
    });
    expect(started.status).toBe(202);
    const { id } = await read(started);
    expect(id).toMatch(/^outline-[a-f0-9]{20}$/);
    expect(queued).toEqual([ASK]);

    expect(await read(await poll(writing, id))).toEqual({
      id,
      status: "waiting",
      ahead: 0,
    });

    jobs.set("job-1", { status: "pending", result: null, ahead: 3 });
    expect(await read(await poll(writing, id))).toEqual({
      id,
      status: "waiting",
      ahead: 3,
    });

    jobs.set("job-1", { status: "processing", result: null, ahead: 0 });
    expect(await read(await poll(writing, id))).toEqual({
      id,
      status: "writing",
    });

    jobs.set("job-1", {
      ahead: 0,
      status: "completed",
      result: {
        title: "Plant the city",
        description: "Trees cool streets.",
        outline: "# Plant the city\n\n## Shade\n\nTrees cool streets.\n",
      },
    });
    const done = await read(await poll(writing, id));
    expect(done.status).toBe("written");
    expect(done.outline).toBe(
      '---\ntitle: "Plant the city"\ndescription: "Trees cool streets."\nstage: theatre\n---\n\n# Plant the city\n\n## Shade\n\nTrees cool streets.\n',
    );
  });

  it("says it failed when the job did, or left no outline", async () => {
    const { writing, jobs } = setup();
    const { id } = await read(
      await writing.start(ask(ASK), { remoteAddress: "203.0.113.9" }),
    );
    jobs.set("job-1", { status: "failed", result: null, ahead: 0 });
    expect((await read(await poll(writing, id))).status).toBe("failed");
    jobs.set("job-1", { status: "completed", result: { title: 3 }, ahead: 0 });
    expect((await read(await poll(writing, id))).status).toBe("failed");
    jobs.delete("job-1");
    expect((await read(await poll(writing, id))).status).toBe("failed");
  });

  it("knows no outline it did not start", async () => {
    const { writing } = setup();
    for (const id of [
      "outline-a1b2c3d4e5f6a1b2c3d4",
      "drawn-a1b2c3d4e5f6",
      "x",
    ])
      expect((await poll(writing, id)).status).toBe(404);
  });

  it("refuses another site's page, an unknown peer, and a too-short description", async () => {
    const { writing, queued } = setup();
    expect(
      (
        await writing.start(ask(ASK, "https://evil.test"), {
          remoteAddress: "203.0.113.9",
        })
      ).status,
    ).toBe(403);
    expect((await writing.start(ask(ASK), {})).status).toBe(403);
    const short = await writing.start(
      ask({ prompt: "trees", stage: "theatre" }),
      { remoteAddress: "203.0.113.9" },
    );
    expect(short.status).toBe(400);
    expect((await read(short)).error).toBe("invalid");
    expect(queued).toHaveLength(0);
  });

  it("holds each network to its hour", async () => {
    const { writing, queued, clock } = setup();
    const statuses = await Array.from(
      { length: WRITE_LIMITS.perAskerPerHour + 1 },
      () => (): Promise<Response> =>
        writing.start(ask(ASK), { remoteAddress: "203.0.113.9" }),
    ).reduce<Promise<number[]>>(
      async (done, next) => [...(await done), (await next()).status],
      Promise.resolve([]),
    );
    expect(statuses.at(-1)).toBe(429);
    expect(queued).toHaveLength(WRITE_LIMITS.perAskerPerHour);
    expect(
      (await writing.start(ask(ASK), { remoteAddress: "198.51.100.4" })).status,
    ).toBe(202);
    clock.now += 3_600_000;
    expect(
      (await writing.start(ask(ASK), { remoteAddress: "203.0.113.9" })).status,
    ).toBe(202);
  });

  it("knows the visitor behind the brain's own proxy, and trusts no public peer's headers", async () => {
    const { writing } = setup();
    const proxied = (): Request =>
      new Request("http://paperstage.test/paperstage/write", {
        method: "POST",
        headers: {
          origin: ORIGIN,
          "content-type": "application/json",
          "x-forwarded-proto": "https",
        },
        body: JSON.stringify(ASK),
      });
    expect(
      (
        await writing.start(proxied(), {
          remoteAddress: "10.0.1.5",
          visitorAddress: "203.0.113.9",
        })
      ).status,
    ).toBe(202);
    expect(
      (await writing.start(proxied(), { remoteAddress: "203.0.113.7" })).status,
    ).toBe(403);
  });

  it("says writing is unavailable on a brain that cannot queue it, and charges nothing", async () => {
    const { writing, failEnqueue, paid } = setup();
    failEnqueue();
    const answer = await writing.start(ask(ASK), {
      remoteAddress: "203.0.113.9",
    });
    expect(answer.status).toBe(503);
    expect((await read(answer)).error).toBe("unavailable");
    expect(paid.charged()).toBe(0);
    expect(paid.open()).toBe(0);
  });

  it("queues an ask sent again once: the second gets the first's outline", async () => {
    const { writing, queued, paid } = setup();
    const named = { ...ASK, ask: "a1".repeat(16) };
    const peer = { remoteAddress: "203.0.113.9" };
    const answers = await Promise.all(
      [1, 2].map(async () => read(await writing.start(ask(named), peer))),
    );
    expect(answers[0]?.id).toMatch(/^outline-[a-f0-9]{20}$/);
    expect(answers[1]?.id).toBe(answers[0]?.id ?? "");
    expect(queued).toEqual([ASK]);
    expect(paid.charged()).toBe(PAID_CALL_COST_MICRO_USD.outline);
    // The id says nothing of the name the browser gave it.
    expect(answers[0]?.id).not.toContain("a1a1");
    // Another ask for the same words is another outline.
    const other = { ...named, ask: "b2".repeat(16) };
    expect((await read(await writing.start(ask(other), peer))).id).not.toBe(
      answers[0]?.id,
    );
    expect(queued).toHaveLength(2);
  });

  it("finds the outline again after the brain stopped right after queueing it, and pays for it once", async () => {
    const s = setup(5, "queued");
    const named = { ...ASK, ask: "a1".repeat(16) };
    const peer = { remoteAddress: "203.0.113.9" };
    await expect(s.writing.start(ask(named), peer)).rejects.toThrow(
      "The brain stopped",
    );
    expect(s.queued).toHaveLength(1);

    const writing = s.restarted();
    const { id } = await read(await writing.start(ask(named), peer));
    expect(s.queued).toHaveLength(1);
    expect(s.paid.charged()).toBe(PAID_CALL_COST_MICRO_USD.outline);
    s.jobs.set("job-1", {
      ahead: 0,
      status: "completed",
      result: { title: "Trees", description: "Shade.", outline: "# Trees\n" },
    });
    const done = await read(await poll(writing, id));
    expect(done.status).toBe("written");
    expect(done.outline).toContain("stage: theatre");
  });

  it("asks again where the brain stopped before there was a job, once that is certain", async () => {
    const s = setup(5, "queue");
    const named = { ...ASK, ask: "a1".repeat(16) };
    const peer = { remoteAddress: "203.0.113.9" };
    await expect(s.writing.start(ask(named), peer)).rejects.toThrow(
      "The brain stopped",
    );
    const writing = s.restarted();
    // Its job may still be on its way into the queue.
    const { id } = await read(await writing.start(ask(named), peer));
    expect((await read(await poll(writing, id))).status).toBe("writing");
    s.clock.now += 60_000;
    expect((await poll(writing, id)).status).toBe(404);
    expect(s.queued).toHaveLength(0);
  });

  it("takes an ask that was refused again", async () => {
    const { writing, clock } = setup();
    const peer = { remoteAddress: "203.0.113.9" };
    const each = Array.from(
      { length: WRITE_LIMITS.perAskerPerHour + 1 },
      (_, n) => ({ ...ASK, ask: String(n).repeat(32) }),
    );
    const last = each.at(-1);
    const statuses = await each.reduce<Promise<number[]>>(
      async (done, one) => [
        ...(await done),
        (await writing.start(ask(one), peer)).status,
      ],
      Promise.resolve([]),
    );
    expect(statuses.at(-1)).toBe(429);
    clock.now += 3_600_000;
    expect((await writing.start(ask(last), peer)).status).toBe(202);
  });

  it("charges a queued outline its quote, and writes nothing without a budget", async () => {
    const written = setup();
    expect(
      (await written.writing.start(ask(ASK), { remoteAddress: "203.0.113.9" }))
        .status,
    ).toBe(202);
    expect(written.paid.charged()).toBe(PAID_CALL_COST_MICRO_USD.outline);
    const none = setup(null);
    const refused = await none.writing.start(ask(ASK), {
      remoteAddress: "203.0.113.9",
    });
    expect(refused.status).toBe(429);
    expect((await read(refused)).error).toBe("spent");
    expect(none.queued).toHaveLength(0);
  });
});
