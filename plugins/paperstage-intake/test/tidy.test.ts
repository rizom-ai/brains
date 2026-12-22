import { describe, expect, it } from "bun:test";
import { createMemoryRuntimeStateNamespace } from "@brains/plugins/test";
import type { TidyOutlineInput } from "@brains/paperstage-format";
import { z } from "@brains/utils/zod";
import { PAID_CALL_COST_MICRO_USD } from "../src/paid-calls";
import { fakeBudget } from "./paid";
import {
  OutlineWriting,
  WRITE_LIMITS,
  type OutlineJob,
  type OutlineRuntime,
} from "../src/outline";
import { OutlineTidying, type TidyRuntime } from "../src/tidy";

const ORIGIN = "https://paperstage.test";
const OUTLINE =
  "# Quarterly review\n\n## Revenue grew 12%\n\n- North\n- South\n";

function setup(budgetUsd = 5): {
  tidying: OutlineTidying;
  writing: OutlineWriting;
  queued: TidyOutlineInput[];
  jobs: Map<string, OutlineJob>;
  paid: ReturnType<typeof fakeBudget>;
} {
  const state = createMemoryRuntimeStateNamespace();
  const paid = fakeBudget(budgetUsd);
  const queued: TidyOutlineInput[] = [];
  const jobs = new Map<string, OutlineJob>();
  const tidyRuntime: TidyRuntime = {
    queue: async (input): Promise<string> => {
      queued.push(input);
      const id = `job-${queued.length}`;
      jobs.set(id, { status: "pending", result: null, ahead: 1 });
      return id;
    },
    job: async (id): Promise<OutlineJob | null> => jobs.get(id) ?? null,
    state,
    paid,
  };
  // Writing on the same state: the two share one hour's limit.
  const writeRuntime: OutlineRuntime = {
    queue: async (): Promise<string> => "write-job",
    job: async (): Promise<OutlineJob | null> => null,
    state,
    paid,
  };
  return {
    tidying: new OutlineTidying(tidyRuntime, () => 1_000_000),
    writing: new OutlineWriting(writeRuntime, () => 1_000_000),
    queued,
    jobs,
    paid,
  };
}

const post = (path: string, body: unknown): Request =>
  new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { origin: ORIGIN, "content-type": "application/json" },
    body: JSON.stringify(body),
  });

const progressSchema = z.object({
  id: z.string().optional(),
  status: z.string().optional(),
  outline: z.string().optional(),
  error: z.string().optional(),
  ahead: z.number().optional(),
});
const read = async (
  response: Response,
): Promise<z.output<typeof progressSchema>> =>
  progressSchema.parse(await response.json());

describe("tidying an outline into layers", () => {
  it("queues the outline, then hands back the tidied one", async () => {
    const { tidying, queued, jobs, paid } = setup();
    const started = await tidying.start(
      post("/paperstage/tidy", { outline: OUTLINE, stage: "paper" }),
      { remoteAddress: "203.0.113.5" },
    );
    expect(started.status).toBe(202);
    const { id } = await read(started);
    expect(queued).toEqual([{ outline: OUTLINE.trim(), stage: "paper" }]);
    expect(paid.charged()).toBe(PAID_CALL_COST_MICRO_USD.tidy);

    const waiting = await read(
      await tidying.progress(new Request(`${ORIGIN}/paperstage/tidy/${id}`)),
    );
    expect(waiting).toMatchObject({ status: "waiting", ahead: 1 });

    jobs.set("job-1", {
      status: "completed",
      result: { outline: "# Quarterly review\n" },
      ahead: 0,
    });
    expect(
      await read(
        await tidying.progress(new Request(`${ORIGIN}/paperstage/tidy/${id}`)),
      ),
    ).toEqual({ id, status: "tidied", outline: "# Quarterly review\n" });
  });

  it("counts against the same hour as Write it for me", async () => {
    const { tidying, writing } = setup();
    const asks = Array.from({ length: WRITE_LIMITS.perAskerPerHour });
    for (const [index] of asks.entries())
      await (index % 2 === 0
        ? writing.start(
            post("/paperstage/write", {
              prompt: "A talk on why cities should plant more trees",
              stage: "paper",
            }),
            { remoteAddress: "203.0.113.5" },
          )
        : tidying.start(
            post("/paperstage/tidy", { outline: OUTLINE, stage: "paper" }),
            { remoteAddress: "203.0.113.5" },
          ));
    const over = await tidying.start(
      post("/paperstage/tidy", { outline: OUTLINE, stage: "paper" }),
      { remoteAddress: "203.0.113.5" },
    );
    expect(over.status).toBe(429);
    expect((await read(over)).error).toBe("rate-limited");
  });

  it("is refused when the budget is spent, and asks for nothing malformed", async () => {
    const { tidying, queued } = setup(0);
    const spent = await tidying.start(
      post("/paperstage/tidy", { outline: OUTLINE, stage: "paper" }),
      { remoteAddress: "203.0.113.5" },
    );
    expect(spent.status).toBe(429);
    expect((await read(spent)).error).toBe("spent");
    const empty = await tidying.start(
      post("/paperstage/tidy", { outline: "", stage: "paper" }),
      { remoteAddress: "203.0.113.5" },
    );
    expect(empty.status).toBe(400);
    expect(queued).toEqual([]);
  });

  it("knows no tidying it did not start", async () => {
    const { tidying } = setup();
    expect(
      (
        await tidying.progress(
          new Request(`${ORIGIN}/paperstage/tidy/tidy-0123456789abcdef0123`),
        )
      ).status,
    ).toBe(404);
  });
});
