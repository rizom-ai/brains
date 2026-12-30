import {
  tidiedOutlineSchema,
  tidyOutlineInputSchema,
  tidyOutlineJobContract,
  type TidyOutlineInput,
} from "@brains/paperstage-format";
import type {
  IRuntimeStateNamespace,
  ServiceRuntime,
} from "@brains/sdk/internal/service-runtime";
import type {
  WebRouteDefinition,
  WebRouteTransportContext,
} from "@brains/sdk/internal/interface-runtime";
import { AskedJobs, idOfAsk } from "./asked-jobs";
import { aheadOf, findKeyed, type FindKeyed } from "./job-place";
import { WRITE_ASKS, WRITE_LIMITS, type OutlineJob } from "./outline";
import { busPaidCalls, type PaidCalls } from "./paid-calls";
import { PASTE_PAGE_PATH } from "./state";
import { VisitorLedger, answer, visitorNetwork } from "./visitors";

/** Where a visitor asks for their outline tidied, and waits for it. */
export const TIDY_PATH: string = `${PASTE_PAGE_PATH}/tidy`;

/** A tidying's id: `tidy-` and a random tail, never one a visitor picks. */
const TIDY_ID = /^tidy-[a-f0-9]{20}$/;

/** What tidying takes: a queue for the job, its status, and the ledger's state and budget. */
export interface TidyRuntime {
  /** Queue a tidying under a key; its job id. */
  queue(input: TidyOutlineInput, key: string): Promise<string>;
  /** The job queued under a key. */
  readonly keyed: FindKeyed;
  job(jobId: string): Promise<OutlineJob | null>;
  readonly state: IRuntimeStateNamespace;
  readonly paid: PaidCalls;
}

/** Tidying outlines, from a service's runtime. */
export function tidyRuntime(runtime: ServiceRuntime): TidyRuntime {
  return {
    queue: (input, key) =>
      runtime.jobs.enqueue(tidyOutlineJobContract, input, {
        options: {
          source: "paperstage-tidy",
          deduplicationKey: key,
          // Each tidying costs money: a failed one is not tried again.
          maxRetries: 0,
          // A visitor is waiting for it.
          priority: -10,
          metadata: { operationType: "content_operations" },
        },
      }),
    keyed: findKeyed(runtime.jobs, [tidyOutlineJobContract.type]),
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
 * Tidying an imported outline into layers, on request: counted with Write it
 * for me against its network's hour and the brain's budget, never retried;
 * one sent again under the same name is followed, not tidied twice. Nothing
 * but the outline is sent; the editor polls until it is back.
 */
export class OutlineTidying {
  private readonly ledger: VisitorLedger;
  private readonly asked: AskedJobs;
  private readonly runtime: TidyRuntime;

  constructor(runtime: TidyRuntime, now: () => number = Date.now) {
    this.runtime = runtime;
    // The same ledger as writing: one hour's limit for both.
    this.ledger = new VisitorLedger(
      runtime.state,
      WRITE_ASKS,
      WRITE_LIMITS,
      now,
      runtime.paid,
    );
    this.asked = new AskedJobs(
      runtime.state,
      "paperstage-tidyings",
      runtime.keyed,
      now,
    );
  }

  /** `POST /paperstage/tidy`. Its progress, `tidy/<id>`, is read through the page's route. */
  startRoute(): WebRouteDefinition {
    return {
      path: TIDY_PATH,
      method: "POST",
      public: true,
      preview: true,
      handler: (request, transport) => this.start(request, transport),
    };
  }

  /** `POST /paperstage/tidy` `{outline, stage}`: queue a tidying, if the limits allow. */
  async start(
    request: Request,
    transport: WebRouteTransportContext | undefined,
  ): Promise<Response> {
    const network = visitorNetwork(request, transport, TIDY_PATH);
    if (network instanceof Response) return network;
    const body: unknown = await request.json().catch(() => null);
    const input = tidyOutlineInputSchema.safeParse(body);
    if (!input.success) return answer(400, { error: "invalid" });
    const id = idOfAsk("tidy", body);
    if (!(await this.asked.ask(id, input.data.stage)))
      return answer(202, { id, status: "tidying" });
    const admitted = await this.ledger.admit(network, "tidy");
    if (admitted.status !== "allowed") {
      await this.asked.refused(id);
      return answer(429, { error: admitted.status });
    }
    const jobId = await this.runtime
      .queue(input.data, id)
      .catch(() => undefined);
    await this.ledger.settle(admitted.leaseId, jobId ? "unknown" : 0);
    if (!jobId) {
      await this.asked.refused(id);
      return answer(503, { error: "unavailable" });
    }
    await this.asked.queued(id, jobId);
    return answer(202, { id, status: "tidying" });
  }

  /** `GET /paperstage/tidy/<id>`: tidying, tidied (with the outline), or failed. */
  async progress(request: Request): Promise<Response> {
    const id = new URL(request.url).pathname.slice(TIDY_PATH.length + 1);
    if (!TIDY_ID.test(id)) return answer(404, { error: "not-found" });
    const asked = await this.asked.find(id);
    if (!asked) return answer(404, { error: "not-found" });
    if (asked.jobId === undefined)
      return answer(200, { id, status: "tidying" });
    const job = await this.runtime.job(asked.jobId);
    if (job?.status === "completed") {
      const tidied = tidiedOutlineSchema.safeParse(job.result);
      return tidied.success
        ? answer(200, { id, status: "tidied", outline: tidied.data.outline })
        : answer(200, { id, status: "failed" });
    }
    if (job === null || job.status === "failed")
      return answer(200, { id, status: "failed" });
    if (job.status === "pending")
      return answer(200, { id, status: "waiting", ahead: job.ahead });
    return answer(200, { id, status: "tidying" });
  }
}
