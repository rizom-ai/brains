import { randomBytes } from "node:crypto";
import {
  writeOutlineInputSchema,
  writeOutlineJobContract,
  writtenOutlineFile,
  writtenOutlineSchema,
  type WriteOutlineInput,
} from "@brains/paperstage-format";
import type {
  IRuntimeStateNamespace,
  IRuntimeStateStore,
  ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import type {
  WebRouteDefinition,
  WebRouteTransportContext,
} from "@brains/sdk/internal/interface-runtime";
import { z } from "@brains/utils/zod";
import { aheadOf } from "./job-place";
import { busPaidCalls, type PaidCalls } from "./paid-calls";
import { PASTE_PAGE_PATH } from "./state";
import {
  VisitorLedger,
  answer,
  visitorNetwork,
  type VisitorLimits,
} from "./visitors";

/** Where a visitor asks for an outline, and where they wait for it. */
export const WRITE_PATH: string = `${PASTE_PAGE_PATH}/write`;

/** The ledger writing counts in, which tidying shares: one hour's limit for both. */
export const WRITE_ASKS = "paperstage-write-asks";

/** How many outlines one network may have written in an hour; the brain writes as many as its budget pays for. */
export const WRITE_LIMITS: VisitorLimits = { perAskerPerHour: 6 };

/** An outline's id: `outline-` and a random tail, never one a visitor picks. */
const OUTLINE_ID = /^outline-[a-f0-9]{20}$/;

/** Where each "Write it for me" run is kept, by the id the editor polls. */
export const OUTLINES_NAMESPACE = "paperstage-outlines";

const askedSchema = z.object({
  jobId: z.string(),
  stage: z.string(),
  at: z.number(),
});

/** A queued job as the editor's poll needs it: how it stands, and what it left. */
export interface OutlineJob {
  status: string;
  result: unknown;
  /** While it waits: how many outlines wait ahead of it. */
  ahead: number;
}

/** What writing takes: a queue for the job, its status, and a ledger. */
export interface OutlineRuntime {
  /** Queue an outline; its job id. */
  queue(input: WriteOutlineInput): Promise<string>;
  /** A queued outline's job; null once it is gone. */
  job(jobId: string): Promise<OutlineJob | null>;
  readonly state: IRuntimeStateNamespace;
  /** The brain's budget for calls made for other people. */
  readonly paid: PaidCalls;
}

/** Writing outlines, from a service's runtime. */
export function outlineRuntime(runtime: ServiceRuntime): OutlineRuntime {
  return {
    queue: (input) =>
      runtime.jobs.enqueue(writeOutlineJobContract, input, {
        options: {
          source: "paperstage-write",
          // Each outline costs money: a failed one is not written again.
          maxRetries: 0,
          // A visitor is waiting for it: it goes before background work.
          priority: -10,
          metadata: { operationType: "content_operations" },
        },
      }),
    job: async (jobId): Promise<OutlineJob | null> => {
      const job = await runtime.jobs.getStatus(jobId);
      return job
        ? {
            status: job.status,
            result: job.result ?? null,
            ahead: await aheadOf(runtime.jobs, job),
          }
        : null;
    },
    state: runtime.classRuntimeState,
    paid: busPaidCalls(runtime.messaging),
  };
}

/**
 * Writing an outline on request: a visitor says what their talk is, the
 * brain writes it as a paperstage staged with the stage's pieces, and the
 * editor polls until it is there. Every ask is counted against its
 * network's hour and the brain's day before it is queued, and never retried.
 */
export class OutlineWriting {
  private readonly ledger: VisitorLedger;
  private readonly asked: IRuntimeStateStore<z.output<typeof askedSchema>>;
  private readonly runtime: OutlineRuntime;
  private readonly now: () => number;

  constructor(runtime: OutlineRuntime, now: () => number = Date.now) {
    this.runtime = runtime;
    this.now = now;
    this.ledger = new VisitorLedger(
      runtime.state,
      WRITE_ASKS,
      WRITE_LIMITS,
      now,
      runtime.paid,
    );
    this.asked = runtime.state.scoped({
      namespace: OUTLINES_NAMESPACE,
      schema: askedSchema,
    });
  }

  /** The one route of its own: `POST /paperstage/write`. The paste page's
   * route hands on `write/<id>`, which sits under it. */
  startRoute(): WebRouteDefinition {
    return {
      path: WRITE_PATH,
      method: "POST",
      public: true,
      preview: true,
      handler: (request, transport) => this.start(request, transport),
    };
  }

  /** `POST /paperstage/write` `{prompt, stage}`: queue an outline, if the limits allow. */
  async start(
    request: Request,
    transport: WebRouteTransportContext | undefined,
  ): Promise<Response> {
    const network = visitorNetwork(request, transport, WRITE_PATH);
    if (network instanceof Response) return network;
    const body: unknown = await request.json().catch(() => null);
    const input = writeOutlineInputSchema.safeParse(body);
    if (!input.success) return answer(400, { error: "invalid" });
    const admitted = await this.ledger.admit(network, "outline");
    if (admitted.status !== "allowed")
      return answer(429, { error: admitted.status });
    // A brain without the paperstage package queues nothing.
    const jobId = await this.runtime.queue(input.data).catch(() => undefined);
    await this.ledger.settle(admitted.leaseId, jobId ? "unknown" : 0);
    if (!jobId) return answer(503, { error: "unavailable" });
    const id = `outline-${randomBytes(10).toString("hex")}`;
    await this.asked.set(id, {
      jobId,
      stage: input.data.stage,
      at: this.now(),
    });
    return answer(202, { id, status: "writing" });
  }

  /** `GET /paperstage/write/<id>`: writing, written (with the outline as a file), or failed. */
  async progress(request: Request): Promise<Response> {
    const id = new URL(request.url).pathname.slice(WRITE_PATH.length + 1);
    if (!OUTLINE_ID.test(id)) return answer(404, { error: "not-found" });
    const asked = await this.asked.get(id);
    if (!asked) return answer(404, { error: "not-found" });
    const job = await this.runtime.job(asked.jobId);
    if (job?.status === "completed") {
      const written = writtenOutlineSchema.safeParse(job.result);
      return written.success
        ? answer(200, {
            id,
            status: "written",
            outline: writtenOutlineFile(written.data, asked.stage),
          })
        : answer(200, { id, status: "failed" });
    }
    if (job === null || job.status === "failed")
      return answer(200, { id, status: "failed" });
    // Waiting for a slot: the page says how many are ahead.
    if (job.status === "pending")
      return answer(200, { id, status: "waiting", ahead: job.ahead });
    return answer(200, { id, status: "writing" });
  }
}
