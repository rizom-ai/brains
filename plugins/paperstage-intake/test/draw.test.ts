import { describe, expect, it } from "bun:test";
import { createMemoryRuntimeStateNamespace } from "@brains/plugins/test";
import type { DrawPieceInput } from "@brains/paperstage-format";
import { z } from "@brains/utils/zod";
import { DRAW_LIMITS, PieceDrawing, type DrawRuntime } from "../src/draw";
import { PAID_CALL_COST_MICRO_USD } from "../src/paid-calls";
import type { JobPlace } from "../src/job-place";
import { fakeBudget, type FakeBudget } from "./paid";
import { untilStopped } from "./wrapped-state";

const ORIGIN = "https://paperstage.test";
const REF = `asset://sha256/${"a".repeat(64)}`;

interface Setup {
  drawing: PieceDrawing;
  queued: DrawPieceInput[];
  pieces: Map<string, string>;
  jobs: Map<string, string>;
  clock: { now: number };
  failEnqueue: () => void;
  /** The brain started again, over the state and the queue it left. */
  restarted: () => PieceDrawing;
}

/** Where a brain stops for good: as it queues the job, or once it is queued. */
type StopsAt = "queue" | "queued";

function setup(stopsAt?: StopsAt): Setup {
  let broken = false;
  const kept = createMemoryRuntimeStateNamespace();
  const { state, stop } = untilStopped(kept);
  const queued: DrawPieceInput[] = [];
  const pieces = new Map<string, string>();
  const jobs = new Map<string, string>();
  const clock = { now: 1_000_000 };
  const runtime: DrawRuntime = {
    queue: async (input): Promise<string> => {
      if (stopsAt === "queue") stop();
      if (broken || stopsAt === "queue") throw new Error("No handler");
      queued.push(input);
      const id = `job-${queued.length}`;
      jobs.set(id, "pending");
      if (stopsAt === "queued") stop();
      return id;
    },
    keyed: async (key): Promise<string | undefined> => {
      const at = queued.findIndex(({ id }) => id === key);
      return at < 0 ? undefined : `job-${at + 1}`;
    },
    jobPlace: async (id): Promise<JobPlace | null> => {
      const status = jobs.get(id);
      if (status === undefined) return null;
      // Ahead: the jobs queued before it that still wait.
      const before = [...jobs].slice(0, [...jobs.keys()].indexOf(id));
      return {
        status,
        ahead: before.filter(([, other]) => other === "pending").length,
      };
    },
    storedPiece: async (id): Promise<string | null> => pieces.get(id) ?? null,
    readAsset: async (): Promise<Uint8Array> =>
      new Uint8Array([82, 73, 70, 70]),
    state,
    paid: fakeBudget(10),
  };
  return {
    drawing: new PieceDrawing(runtime, () => clock.now),
    restarted: () =>
      new PieceDrawing({ ...runtime, state: kept }, () => clock.now),
    queued,
    pieces,
    jobs,
    clock,
    failEnqueue: (): void => {
      broken = true;
    },
  };
}

const progressSchema = z.object({
  id: z.string(),
  status: z.string(),
  ahead: z.number().optional(),
  url: z.string().optional(),
});
const read = async (
  response: Response,
): Promise<z.output<typeof progressSchema>> =>
  progressSchema.parse(await response.json());

const ask = (body: unknown, origin = ORIGIN): Request =>
  new Request(`${ORIGIN}/paperstage/draw`, {
    method: "POST",
    headers: { origin, "content-type": "application/json" },
    body: JSON.stringify(body),
  });

const ASK = { prompt: "a lighthouse in a storm", stage: "riso" };

describe("drawing a piece on request", () => {
  it("queues a draw under a fresh id and reports it waiting, drawing, then drawn", async () => {
    const { drawing, queued, pieces, jobs } = setup();
    const started = await drawing.start(ask(ASK), {
      remoteAddress: "203.0.113.9",
    });
    expect(started.status).toBe(202);
    const { id } = await read(started);
    expect(id).toMatch(/^drawn-[a-f0-9]{20}$/);
    expect(queued).toEqual([
      { ...ASK, id, kind: "piece", spendLeaseId: "lease-1" },
    ]);

    const polled = await drawing.progress(
      new Request(`${ORIGIN}/paperstage/draw/${id}`),
    );
    expect(await read(polled)).toEqual({ id, status: "waiting", ahead: 0 });

    jobs.set("job-1", "processing");
    const started2 = await drawing.progress(
      new Request(`${ORIGIN}/paperstage/draw/${id}`),
    );
    expect(await read(started2)).toEqual({ id, status: "drawing" });

    pieces.set(id, REF);
    const done = await drawing.progress(
      new Request(`${ORIGIN}/paperstage/draw/${id}`),
    );
    expect(await read(done)).toEqual({
      id,
      status: "drawn",
      url: `/paperstage/drawn/${id}.webp`,
    });
    const file = await drawing.piece(
      new Request(`${ORIGIN}/paperstage/drawn/${id}.webp`),
    );
    expect(file.headers.get("content-type")).toBe("image/webp");
    expect(file.headers.get("cache-control")).toContain("immutable");
  });

  it("says how many drawings wait ahead of a queued one", async () => {
    const { drawing } = setup();
    await drawing.start(ask(ASK), { remoteAddress: "203.0.113.1" });
    await drawing.start(ask(ASK), { remoteAddress: "203.0.113.2" });
    const { id } = await read(
      await drawing.start(ask(ASK), { remoteAddress: "203.0.113.3" }),
    );

    const polled = await drawing.progress(
      new Request(`${ORIGIN}/paperstage/draw/${id}`),
    );
    expect(await read(polled)).toEqual({ id, status: "waiting", ahead: 2 });
  });

  it("says a draw failed when its job did", async () => {
    const { drawing, jobs } = setup();
    const { id } = await read(
      await drawing.start(ask(ASK), { remoteAddress: "203.0.113.9" }),
    );
    jobs.set("job-1", "failed");
    const polled = await drawing.progress(
      new Request(`${ORIGIN}/paperstage/draw/${id}`),
    );
    expect(await read(polled)).toEqual({ id, status: "failed" });
  });

  it("refuses another site's page, an unknown peer, and a bad description", async () => {
    const { drawing, queued } = setup();
    expect(
      (
        await drawing.start(ask(ASK, "https://evil.test"), {
          remoteAddress: "203.0.113.9",
        })
      ).status,
    ).toBe(403);
    expect((await drawing.start(ask(ASK), {})).status).toBe(403);
    expect(
      (
        await drawing.start(ask({ prompt: "x", stage: "riso" }), {
          remoteAddress: "203.0.113.9",
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await drawing.start(ask({ ...ASK, id: "drawn-chosenbyvisitor" }), {
          remoteAddress: "203.0.113.9",
        })
      ).status,
    ).toBe(202);
    expect(queued).toHaveLength(1);
    expect(queued[0]?.id).not.toBe("drawn-chosenbyvisitor");
  });

  it("holds each network to its hour, and lets it draw again after", async () => {
    const { drawing, queued, clock } = setup();
    const statuses = await Array.from(
      { length: DRAW_LIMITS.perAskerPerHour + 1 },
      () => (): Promise<Response> =>
        drawing.start(ask(ASK), { remoteAddress: "203.0.113.9" }),
    ).reduce<Promise<number[]>>(
      async (done, next) => [...(await done), (await next()).status],
      Promise.resolve([]),
    );
    expect(statuses.at(-1)).toBe(429);
    expect(queued).toHaveLength(DRAW_LIMITS.perAskerPerHour);
    expect(
      (await drawing.start(ask(ASK), { remoteAddress: "198.51.100.4" })).status,
    ).toBe(202);
    clock.now += 3_600_000;
    expect(
      (await drawing.start(ask(ASK), { remoteAddress: "203.0.113.9" })).status,
    ).toBe(202);
  });

  it("knows the visitor behind the brain's own proxy: its https origin and the address the host resolved", async () => {
    const { drawing, queued } = setup();
    const route = drawing.startRoute();
    // A brain behind a reverse proxy (`http.proxy: reverse-proxy`): the host
    // names the visitor from X-Forwarded-For. A CF-Connecting-IP the client
    // wrote itself passes that proxy unchanged and names no one.
    const proxied = (visitor: string, forged: string): Promise<Response> =>
      Promise.resolve(
        route.handler(
          new Request("http://paperstage.test/paperstage/draw", {
            method: "POST",
            headers: {
              origin: ORIGIN,
              "content-type": "application/json",
              "x-forwarded-proto": "https",
              "x-forwarded-for": visitor,
              "cf-connecting-ip": forged,
            },
            body: JSON.stringify(ASK),
          }),
          { remoteAddress: "10.0.1.5", visitorAddress: visitor },
        ),
      );
    const statuses = await Array.from(
      { length: DRAW_LIMITS.perAskerPerHour + 1 },
      (_, i) => (): Promise<Response> =>
        proxied("203.0.113.9", `198.51.${i}.7`),
    ).reduce<Promise<number[]>>(
      async (done, next) => [...(await done), (await next()).status],
      Promise.resolve([]),
    );
    expect(statuses.slice(0, -1).every((status) => status === 202)).toBe(true);
    expect(statuses.at(-1)).toBe(429);
    expect(queued).toHaveLength(DRAW_LIMITS.perAskerPerHour);
    // Another visitor through the same proxy has an hour of their own.
    expect((await proxied("198.51.100.4", "203.0.113.9")).status).toBe(202);
  });

  it("takes no forwarded address or protocol from a public peer", async () => {
    const { drawing } = setup();
    const spoofed = new Request("http://paperstage.test/paperstage/draw", {
      method: "POST",
      headers: {
        origin: ORIGIN,
        "content-type": "application/json",
        "x-forwarded-proto": "https",
      },
      body: JSON.stringify(ASK),
    });
    expect(
      (await drawing.start(spoofed, { remoteAddress: "203.0.113.9" })).status,
    ).toBe(403);
  });

  it("draws an ask sent again once", async () => {
    const { drawing, queued } = setup();
    const named = { ...ASK, ask: "a1".repeat(16) };
    const peer = { remoteAddress: "203.0.113.9" };
    const answers = await Promise.all(
      [1, 2].map(async () => drawing.start(ask(named), peer)),
    );
    expect(answers.map(({ status }) => status)).toEqual([202, 202]);
    const ids = await Promise.all(
      answers.map(async (answer) => (await read(answer)).id),
    );
    expect(ids[0]).toMatch(/^drawn-[a-f0-9]{20}$/);
    expect(ids[1]).toBe(ids[0] ?? "");
    expect(queued).toHaveLength(1);
  });

  it("finds a drawing again after the brain stopped right after queueing it, and pays for it once", async () => {
    const s = setup("queued");
    const named = { ...ASK, ask: "a1".repeat(16) };
    const peer = { remoteAddress: "203.0.113.9" };
    await expect(s.drawing.start(ask(named), peer)).rejects.toThrow(
      "The brain stopped",
    );
    const drawing = s.restarted();
    const { id } = await read(await drawing.start(ask(named), peer));
    expect(s.queued.map((one) => one.id)).toEqual([id]);
    s.jobs.set("job-1", "processing");
    const poll = async (): Promise<string> =>
      (
        await read(
          await drawing.progress(
            new Request(`${ORIGIN}/paperstage/draw/${id}`),
          ),
        )
      ).status;
    expect(await poll()).toBe("drawing");
    s.pieces.set(id, REF);
    expect(await poll()).toBe("drawn");
  });

  it("says a drawing failed that never got a job, once that is certain", async () => {
    const s = setup("queue");
    const named = { ...ASK, ask: "a1".repeat(16) };
    const peer = { remoteAddress: "203.0.113.9" };
    await expect(s.drawing.start(ask(named), peer)).rejects.toThrow(
      "The brain stopped",
    );
    const drawing = s.restarted();
    const { id } = await read(await drawing.start(ask(named), peer));
    const poll = async (): Promise<string> =>
      (
        await read(
          await drawing.progress(
            new Request(`${ORIGIN}/paperstage/draw/${id}`),
          ),
        )
      ).status;
    expect(await poll()).toBe("drawing");
    s.clock.now += 60_000;
    expect(await poll()).toBe("failed");
    expect(s.queued).toHaveLength(0);
  });

  it("says drawing is unavailable on a brain that cannot queue it", async () => {
    const { drawing, failEnqueue } = setup();
    failEnqueue();
    expect(
      (await drawing.start(ask(ASK), { remoteAddress: "203.0.113.9" })).status,
    ).toBe(503);
  });

  it("serves nothing that is not a drawn piece", async () => {
    const { drawing, pieces } = setup();
    pieces.set("landscape-moon", REF);
    for (const path of [
      "/paperstage/drawn/landscape-moon.webp",
      "/paperstage/drawn/drawn-a1b2c3d4e5f6a1b2c3d4.png",
      "/paperstage/drawn/drawn-a1b2c3d4e5f6a1b2c3d4.webp",
    ])
      expect(
        (await drawing.piece(new Request(`${ORIGIN}${path}`))).status,
      ).toBe(404);
  });
});

describe("drawing a layer of scenery on request", () => {
  const STRIP = {
    ...ASK,
    prompt: "rolling hills",
    kind: "strip",
    depth: "near",
  };

  it("queues a strip at the depth asked for", async () => {
    const { drawing, queued } = setup();
    expect(
      (await drawing.start(ask(STRIP), { remoteAddress: "203.0.113.9" }))
        .status,
    ).toBe(202);
    expect(queued[0]).toMatchObject({ kind: "strip", depth: "near" });
  });

  it("refuses a strip with no depth, a depth it does not know, and a kind it does not draw", async () => {
    const { drawing, queued } = setup();
    const { depth: _depth, ...depthless } = STRIP;
    for (const body of [
      depthless,
      { ...STRIP, depth: "behind" },
      { ...ASK, kind: "backdrop" },
    ])
      expect(
        (await drawing.start(ask(body), { remoteAddress: "203.0.113.9" }))
          .status,
      ).toBe(400);
    expect(queued).toHaveLength(0);
  });

  it("counts strips against the same hour as pieces", async () => {
    const { drawing, queued } = setup();
    const statuses = await Array.from(
      { length: DRAW_LIMITS.perAskerPerHour + 1 },
      (_, index) => (): Promise<Response> =>
        drawing.start(ask(index % 2 ? STRIP : ASK), {
          remoteAddress: "203.0.113.9",
        }),
    ).reduce<Promise<number[]>>(
      async (done, next) => [...(await done), (await next()).status],
      Promise.resolve([]),
    );
    expect(statuses.at(-1)).toBe(429);
    expect(queued).toHaveLength(DRAW_LIMITS.perAskerPerHour);
  });
});

describe("drawing against the brain's budget for calls made for others", () => {
  const runtimeWith = (
    paid: FakeBudget,
    queued: DrawPieceInput[],
    queue?: () => Promise<string>,
  ): DrawRuntime => ({
    queue:
      queue ??
      (async (input): Promise<string> => {
        queued.push(input);
        return `job-${queued.length}`;
      }),
    jobPlace: async (): Promise<JobPlace | null> => ({
      status: "pending",
      ahead: 0,
    }),
    keyed: async (): Promise<string | undefined> => undefined,
    storedPiece: async (): Promise<string | null> => null,
    readAsset: async (): Promise<Uint8Array> => new Uint8Array(),
    state: createMemoryRuntimeStateNamespace(),
    paid,
  });

  it("draws nothing while the owner has set no budget", async () => {
    const queued: DrawPieceInput[] = [];
    const drawing = new PieceDrawing(
      runtimeWith(fakeBudget(undefined), queued),
    );
    const refused = await drawing.start(ask(ASK), {
      remoteAddress: "203.0.113.1",
    });
    expect(refused.status).toBe(429);
    expect(await refused.json()).toEqual({ error: "spent" });
    expect(queued).toHaveLength(0);
  });

  it("hands each queued draw its lease, held at its quote, and refuses as spent once the budget is used", async () => {
    const queued: DrawPieceInput[] = [];
    // Room for one piece and one strip: $0.10.
    const paid = fakeBudget(0.1);
    const drawing = new PieceDrawing(runtimeWith(paid, queued));
    expect(
      (await drawing.start(ask(ASK), { remoteAddress: "203.0.113.1" })).status,
    ).toBe(202);
    expect(
      (
        await drawing.start(ask({ ...ASK, kind: "strip", depth: "far" }), {
          remoteAddress: "198.51.100.2",
        })
      ).status,
    ).toBe(202);
    // Held at their quotes until each draw job settles its own lease.
    expect(paid.charged()).toBe(
      PAID_CALL_COST_MICRO_USD.piece + PAID_CALL_COST_MICRO_USD.strip,
    );
    expect(paid.open()).toBe(2);
    expect(queued.map((draw) => draw.spendLeaseId)).toEqual([
      "lease-1",
      "lease-2",
    ]);
    const refused = await drawing.start(ask(ASK), {
      remoteAddress: "192.0.2.3",
    });
    expect(refused.status).toBe(429);
    expect(await refused.json()).toEqual({ error: "spent" });
    expect(queued).toHaveLength(2);
  });

  it("charges nothing for a draw that is never queued", async () => {
    const paid = fakeBudget(10);
    const drawing = new PieceDrawing(
      runtimeWith(paid, [], async () =>
        Promise.reject(new Error("No handler")),
      ),
    );
    expect(
      (await drawing.start(ask(ASK), { remoteAddress: "203.0.113.1" })).status,
    ).toBe(503);
    expect(paid.charged()).toBe(0);
    expect(paid.open()).toBe(0);
  });

  it("draws as many as the budget pays for: no count of its own caps the brain", async () => {
    const queued: DrawPieceInput[] = [];
    const pieces = 150;
    const drawing = new PieceDrawing(
      runtimeWith(
        fakeBudget((pieces * PAID_CALL_COST_MICRO_USD.piece) / 1_000_000),
        queued,
      ),
    );
    const statuses = await Array.from(
      { length: pieces + 1 },
      (_, index) => (): Promise<Response> =>
        drawing.start(ask(ASK), {
          remoteAddress: `198.${18 + Math.floor(index / 250)}.${index % 250}.9`,
        }),
    ).reduce<Promise<number[]>>(
      async (done, next) => [...(await done), (await next()).status],
      Promise.resolve([]),
    );
    expect(queued).toHaveLength(pieces);
    expect(statuses.at(-1)).toBe(429);
  });
});
