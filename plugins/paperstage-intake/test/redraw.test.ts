import { describe, expect, it } from "bun:test";
import { createMemoryRuntimeStateNamespace } from "@brains/plugins/test";
import type { RedrawPieceInput, DrawnFamily } from "@brains/paperstage-format";
import { z } from "@brains/utils/zod";
import { PieceDrawing, type DrawGate, type DrawRuntime } from "../src/draw";
import { PieceRedrawing, type RedrawRuntime } from "../src/redraw";
import { untilStopped } from "./wrapped-state";
import { fakeBudget, type FakeBudget } from "./paid";

const ORIGIN = "https://paperstage.test";
const REF = `asset://sha256/${"a".repeat(64)}`;
const DRAWN = "drawn-a1b2c3d4e5f6";

interface Setup {
  redrawing: PieceRedrawing;
  drawing: PieceDrawing;
  queued: RedrawPieceInput[];
  records: Map<string, Record<string, unknown>>;
  shelf: Record<string, DrawnFamily>;
  jobs: Map<string, string>;
  budget: FakeBudget;
  taken: string[];
  refunded: string[];
  clock: { now: number };
  /** The brain started again, over the state and the queue it left. */
  restarted: () => { redrawing: PieceRedrawing; drawing: PieceDrawing };
}

/** The brain: one drawn piece in cut paper, a shelf with a cut-paper tree and a print bin. */
function setup(
  options: {
    person?: string;
    left?: number;
    budgetUsd?: number;
    /** Where the brain stops for good: as it queues a redraw, or once it is queued. */
    stopsAt?: "queue" | "queued";
  } = {},
): Setup {
  let { stopsAt } = options;
  const clock = { now: 1_000_000 };
  const queued: RedrawPieceInput[] = [];
  const records = new Map<string, Record<string, unknown>>([
    [DRAWN, { stage: "paper", mediaType: "image/webp" }],
  ]);
  const jobs = new Map<string, string>();
  const kept = createMemoryRuntimeStateNamespace();
  const { state, stop } = untilStopped(kept);
  const budget = fakeBudget(options.budgetUsd ?? 10);
  const shelf: Record<string, DrawnFamily> = {
    "org-tree": "cut-paper",
    "pit-bin": "print",
  };
  const keyed = async (key: string): Promise<string | undefined> => {
    const at = queued.findIndex(
      ({ from, family }) => `${from}--${family}` === key,
    );
    return at < 0 ? undefined : `job-${at + 1}`;
  };
  const runtime: RedrawRuntime = {
    queue: async (input): Promise<string> => {
      const stopsNow = stopsAt;
      stopsAt = undefined;
      if (stopsNow === "queue") {
        stop();
        throw new Error("No handler");
      }
      queued.push(input);
      const id = `job-${queued.length}`;
      jobs.set(id, "pending");
      if (stopsNow === "queued") stop();
      return id;
    },
    keyed,
    jobStatus: async (id): Promise<string | null> => jobs.get(id) ?? null,
    piece: async (id) => {
      const metadata = records.get(id);
      return metadata ? { metadata } : null;
    },
    shelf: async () => shelf,
    state,
    paid: budget,
  };
  const taken: string[] = [];
  const refunded: string[] = [];
  let left = options.left ?? 5;
  const access: DrawGate = {
    drawerOf: async () => options.person,
    take: async (person) => {
      if (left === 0) return "used-up";
      left -= 1;
      taken.push(person);
      return "allowed";
    },
    refund: async (person) => {
      left += 1;
      refunded.push(person);
    },
  };
  const drawRuntime: DrawRuntime = {
    queue: async () => "job-draw",
    keyed,
    jobPlace: async (id) => {
      const status = jobs.get(id);
      return status === undefined ? null : { status, ahead: 0 };
    },
    storedPiece: async (id) => {
      const content = records.get(id)?.["content"];
      return typeof content === "string"
        ? content
        : records.has(id)
          ? REF
          : null;
    },
    readAsset: async () =>
      new TextEncoder().encode(
        '<svg><path fill="var(--ps-flat-mid, #5B556B)" d="M0 0h1v1H0Z"/></svg>',
      ),
    state,
    paid: budget,
  };
  return {
    redrawing: new PieceRedrawing(runtime, () => clock.now, access),
    drawing: new PieceDrawing(drawRuntime, () => clock.now),
    restarted: () => ({
      redrawing: new PieceRedrawing(
        { ...runtime, state: kept },
        () => clock.now,
        access,
      ),
      drawing: new PieceDrawing(
        { ...drawRuntime, state: kept },
        () => clock.now,
        access,
      ),
    }),
    clock,
    queued,
    records,
    shelf,
    jobs,
    budget,
    taken,
    refunded,
  };
}

const ask = (body: unknown): Request =>
  new Request(`${ORIGIN}/paperstage/redraw`, {
    method: "POST",
    headers: { origin: ORIGIN, "content-type": "application/json" },
    body: JSON.stringify(body),
  });

const startedSchema = z.object({
  family: z.string(),
  drawings: z.array(
    z.object({
      from: z.string(),
      id: z.string(),
      status: z.string(),
      url: z.string().optional(),
    }),
  ),
  stopped: z.string().optional(),
});

describe("the families a talk's pictures are in", () => {
  it("names each served piece's own family and the drawings it has; leaves out any other", async () => {
    const { redrawing, records } = setup();
    records.set("org-tree--print", { family: "print", from: "org-tree" });
    records.set(`${DRAWN}--flat`, { family: "flat", from: DRAWN });

    expect(
      await redrawing.families([DRAWN, "org-tree", "pit-bin", "private-photo"]),
    ).toEqual({
      [DRAWN]: {
        family: "cut-paper",
        drawings: { flat: `/paperstage/drawn/${DRAWN}--flat.svg` },
      },
      "org-tree": {
        family: "cut-paper",
        drawings: { print: "/paperstage/drawn/org-tree--print.webp" },
      },
      "pit-bin": { family: "print", drawings: {} },
    });
  });

  it("serves them as JSON for the editor", async () => {
    const { redrawing } = setup();
    const response = await redrawing.lookup(
      new Request(`${ORIGIN}/paperstage/drawings?ids=org-tree,${DRAWN}`),
    );
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({
      pieces: {
        "org-tree": { family: "cut-paper", drawings: {} },
        [DRAWN]: { family: "cut-paper", drawings: {} },
      },
    });
  });
});

describe("drawing a talk's pictures in another family", () => {
  it("passes on the stage it was asked from, so Theatre draws in its own colors", async () => {
    const { redrawing, queued } = setup({ person: "p1" });
    const response = await redrawing.start(
      ask({ ids: ["pit-bin"], family: "cut-paper", stage: "theatre" }),
      { remoteAddress: "203.0.113.9" },
    );
    expect(response.status).toBe(202);
    expect(queued).toMatchObject([
      { from: "pit-bin", family: "cut-paper", stage: "theatre" },
    ]);
    expect(
      (
        await redrawing.start(
          ask({ ids: ["pit-bin"], family: "cut-paper", stage: "Not A Stage" }),
          { remoteAddress: "203.0.113.9" },
        )
      ).status,
    ).toBe(400);
  });

  it("asks for an email first, as drawing does", async () => {
    const { redrawing, queued } = setup();
    const response = await redrawing.start(
      ask({ ids: ["org-tree"], family: "print" }),
      { remoteAddress: "203.0.113.9" },
    );
    expect(response.status).toBe(401);
    expect(await response.json()).toEqual({ error: "email-needed" });
    expect(queued).toEqual([]);
  });

  it("queues each piece that has no drawing in the family yet, each counted and reserved", async () => {
    const { redrawing, queued, records, taken, budget } = setup({
      person: "p1",
    });
    records.set("org-tree--print", { family: "print", from: "org-tree" });

    const response = await redrawing.start(
      ask({
        ids: ["org-tree", DRAWN, "pit-bin", "private-photo"],
        family: "print",
      }),
      { remoteAddress: "203.0.113.9" },
    );

    expect(response.status).toBe(202);
    expect(startedSchema.parse(await response.json())).toEqual({
      family: "print",
      drawings: [
        {
          from: "org-tree",
          id: "org-tree--print",
          status: "drawn",
          url: "/paperstage/drawn/org-tree--print.webp",
        },
        { from: DRAWN, id: `${DRAWN}--print`, status: "drawing" },
      ],
    });
    // The bin is a print already; a picture the brain does not serve is never drawn.
    expect(queued).toEqual([
      { from: DRAWN, family: "print", spendLeaseId: "lease-1" },
    ]);
    expect(taken).toEqual(["p1"]);
    expect(budget.open()).toBe(1);
  });

  it("does not queue a drawing already on its way", async () => {
    const { redrawing, queued } = setup({ person: "p1" });
    const body = { ids: [DRAWN], family: "flat" };
    await redrawing.start(ask(body), { remoteAddress: "203.0.113.9" });
    const again = startedSchema.parse(
      await (
        await redrawing.start(ask(body), { remoteAddress: "203.0.113.9" })
      ).json(),
    );
    expect(again.drawings).toEqual([
      { from: DRAWN, id: `${DRAWN}--flat`, status: "drawing" },
    ]);
    expect(queued).toHaveLength(1);
  });

  it("queues one drawing for two asks at once, and counts one", async () => {
    const { redrawing, queued, taken, budget } = setup({ person: "p1" });
    const start = async (): Promise<z.output<typeof startedSchema>> =>
      startedSchema.parse(
        await (
          await redrawing.start(ask({ ids: [DRAWN], family: "flat" }), {
            remoteAddress: "203.0.113.9",
          })
        ).json(),
      );

    const both = await Promise.all([start(), start()]);

    expect(queued).toHaveLength(1);
    expect(taken).toEqual(["p1"]);
    expect(budget.open()).toBe(1);
    const drawing = [{ from: DRAWN, id: `${DRAWN}--flat`, status: "drawing" }];
    expect(both.map(({ drawings }) => drawings)).toEqual([drawing, drawing]);
  });

  it("draws one again that failed, and gives the failed one back", async () => {
    const { redrawing, queued, refunded, jobs } = setup({ person: "p1" });
    const start = (): Promise<Response> =>
      redrawing.start(ask({ ids: [DRAWN], family: "flat" }), {
        remoteAddress: "203.0.113.9",
      });
    await start();
    jobs.set("job-1", "failed");
    await start();

    expect(queued).toHaveLength(2);
    expect(refunded).toEqual(["p1"]);
  });

  it("finds a redraw again after the brain stopped right after queueing it, however much later, and pays for it once", async () => {
    const s = setup({ person: "p1", stopsAt: "queued" });
    const start = (redrawing: PieceRedrawing): Promise<Response> =>
      redrawing.start(ask({ ids: [DRAWN], family: "flat" }), {
        remoteAddress: "203.0.113.9",
      });
    await expect(start(s.redrawing)).rejects.toThrow("The brain stopped");

    s.clock.now += 10 * 60_000;
    const { redrawing } = s.restarted();
    const again = startedSchema.parse(await (await start(redrawing)).json());
    expect(again.drawings).toEqual([
      { from: DRAWN, id: `${DRAWN}--flat`, status: "drawing" },
    ]);
    expect(s.queued).toHaveLength(1);
    expect(s.taken).toEqual(["p1"]);
    expect(s.refunded).toEqual([]);

    // It counts as any other: given back when it fails.
    s.jobs.set("job-1", "failed");
    await s.restarted().drawing.settleDraws();
    expect(s.refunded).toEqual(["p1"]);
  });

  it("gives back a redraw the brain stopped over before it had a job, once, and draws it when asked again", async () => {
    const s = setup({ person: "p1", stopsAt: "queue" });
    const start = (redrawing: PieceRedrawing): Promise<Response> =>
      redrawing.start(ask({ ids: [DRAWN], family: "flat" }), {
        remoteAddress: "203.0.113.9",
      });
    await expect(start(s.redrawing)).rejects.toThrow("The brain stopped");
    expect(s.taken).toEqual(["p1"]);
    const { drawing, redrawing } = s.restarted();
    await drawing.settleDraws();
    expect(s.refunded).toEqual([]);
    s.clock.now += 60_000;
    await drawing.settleDraws();
    await drawing.settleDraws();
    expect(s.refunded).toEqual(["p1"]);

    await start(redrawing);
    expect(s.queued).toHaveLength(1);
    expect(s.taken).toEqual(["p1", "p1"]);
  });

  it("stops at the address's day, keeping what it queued", async () => {
    const { redrawing, queued } = setup({ person: "p1", left: 1 });
    const started = startedSchema.parse(
      await (
        await redrawing.start(
          ask({ ids: [DRAWN, "org-tree"], family: "flat" }),
          { remoteAddress: "203.0.113.9" },
        )
      ).json(),
    );
    expect(queued).toHaveLength(1);
    expect(started.drawings).toHaveLength(1);
    expect(started.stopped).toBe("allowance");
  });

  it("stops when the brain's budget has no room, and gives the day back", async () => {
    const { redrawing, queued, refunded } = setup({
      person: "p1",
      budgetUsd: 0,
    });
    const started = startedSchema.parse(
      await (
        await redrawing.start(ask({ ids: [DRAWN], family: "flat" }), {
          remoteAddress: "203.0.113.9",
        })
      ).json(),
    );
    expect(queued).toEqual([]);
    expect(started.stopped).toBe("spent");
    expect(refunded).toEqual(["p1"]);
  });

  it("refuses a family with no drawings of its own, or no pieces", async () => {
    const { redrawing } = setup({ person: "p1" });
    expect(
      (
        await redrawing.start(ask({ ids: [DRAWN], family: "one-ink" }), {
          remoteAddress: "203.0.113.9",
        })
      ).status,
    ).toBe(400);
    expect(
      (
        await redrawing.start(ask({ ids: [], family: "print" }), {
          remoteAddress: "203.0.113.9",
        })
      ).status,
    ).toBe(400);
  });
});

describe("a redraw's progress and file", () => {
  it("reports waiting, then drawn with the drawing's own URL, and serves a flat one as SVG", async () => {
    const { redrawing, drawing, records } = setup({ person: "p1" });
    await redrawing.start(ask({ ids: [DRAWN], family: "flat" }), {
      remoteAddress: "203.0.113.9",
    });
    const id = `${DRAWN}--flat`;
    const poll = (): Promise<Response> =>
      drawing.progress(new Request(`${ORIGIN}/paperstage/draw/${id}`));

    expect(await (await poll()).json()).toEqual({
      id,
      status: "waiting",
      ahead: 0,
    });
    records.set(id, { family: "flat", from: DRAWN });
    expect(await (await poll()).json()).toEqual({
      id,
      status: "drawn",
      url: `/paperstage/drawn/${id}.svg`,
    });

    const file = await drawing.piece(
      new Request(`${ORIGIN}/paperstage/drawn/${id}.svg`),
    );
    expect(file.status).toBe(200);
    expect(file.headers.get("content-type")).toBe("image/svg+xml");
    // A drawing traced in an older second tone is served in today's.
    expect(await file.text()).toContain("var(--ps-flat-mid, #8A84A0)");
    expect(file.headers.get("content-security-policy")).toContain(
      "script-src 'none'",
    );
    // A flat drawing is never served as WebP, nor a raster one as SVG.
    expect(
      (
        await drawing.piece(
          new Request(`${ORIGIN}/paperstage/drawn/${id}.webp`),
        )
      ).status,
    ).toBe(404);
  });
});

describe("a flat drawing read back from its file", () => {
  it("is served from the SVG it holds inline, in today's tones", async () => {
    const { drawing, records } = setup();
    const svg =
      '<svg><path fill="var(--ps-flat-mid, #5B556B)" d="M0 0h1v1H0Z"/></svg>';
    const id = `${DRAWN}--flat`;
    records.set(id, {
      family: "flat",
      content: `data:image/svg+xml;base64,${Buffer.from(svg).toString("base64")}`,
    });

    const file = await drawing.piece(
      new Request(`${ORIGIN}/paperstage/drawn/${id}.svg`),
    );

    expect(file.status).toBe(200);
    expect(file.headers.get("content-type")).toBe("image/svg+xml");
    expect(await file.text()).toContain("var(--ps-flat-mid, #8A84A0)");
  });
});

describe("drawing every shelf piece in the other families", () => {
  it("plans the drawings the shelves lack, with what they will cost", async () => {
    const { redrawing, records } = setup();
    records.set("org-tree--print", { family: "print", from: "org-tree" });

    expect(await redrawing.shelfPlan()).toEqual({
      pieces: 2,
      existing: 1,
      missing: [
        { from: "org-tree", family: "flat" },
        { from: "pit-bin", family: "cut-paper" },
        { from: "pit-bin", family: "flat" },
      ],
      estimatedMicroUsd: 3 * 63_000,
    });
  });

  it("takes a drawn piece on a shelf in the family it was drawn in", async () => {
    const { redrawing, records, shelf } = setup();
    records.set(DRAWN, { stage: "riso", mediaType: "image/webp" });
    shelf[DRAWN] = "cut-paper";

    const plan = await redrawing.shelfPlan();
    expect(plan.missing.filter((one) => one.from === DRAWN)).toEqual([
      { from: DRAWN, family: "cut-paper" },
      { from: DRAWN, family: "flat" },
    ]);
  });

  it("queues the planned drawings, with no lease: the owner pays, not the visitors' budget", async () => {
    const { redrawing, queued } = setup();
    const plan = await redrawing.shelfPlan();
    expect(plan.missing).toHaveLength(4);
    expect(await redrawing.queueShelf(plan)).toBe(4);
    expect(queued).toEqual(plan.missing);
  });
});
