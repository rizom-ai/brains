import { randomBytes } from "node:crypto";
import type {
  IRuntimeStateNamespace,
  IRuntimeStateStore,
} from "@brains/sdk/internal/service-runtime";
import { sha256Hex } from "@brains/utils/hash";
import { writeStored } from "@brains/utils/write-stored";
import { z } from "@brains/utils/zod";
import type { FindKeyed } from "./job-place";

/** An ask becomes a job at once; one older than this without a job never will. */
export const ASK_LIFE_MS = 60_000;

/** What a browser calls one ask, so that it can send it again. */
const namedAskSchema = z.object({ ask: z.string().regex(/^[a-f0-9]{32}$/) });

/**
 * The id of what a visitor asks for, as `<prefix>-<20 hex digits>`: the same
 * for the same ask sent again, by the name the browser gave it, and a random
 * one for an ask without a name. Never one a visitor picks.
 */
export function idOfAsk(prefix: string, body: unknown): string {
  const named = namedAskSchema.safeParse(body);
  const digits = named.success
    ? sha256Hex(`${prefix}:${named.data.ask}`).slice(0, 20)
    : randomBytes(10).toString("hex");
  return `${prefix}-${digits}`;
}

const askedJobSchema = z.object({
  /** Absent until its job is queued. */
  jobId: z.string().optional(),
  /** The stage it was asked from; paper where none is kept. */
  stage: z.string().default("paper"),
  at: z.number(),
});

/** An ask as it is kept: its job, once it has one, the stage it was asked from, and when. */
export interface AskedJob {
  readonly jobId?: string | undefined;
  readonly stage: string;
  readonly at: number;
}

/**
 * Paid jobs, by the id their visitor follows them under. An ask is stored
 * before its job is queued, and the job carries the ask's id as its key: a
 * brain that stopped in between finds the job again, and the same ask never
 * queues, or pays for, a second one.
 */
export class AskedJobs {
  private readonly store: IRuntimeStateStore<
    AskedJob,
    z.input<typeof askedJobSchema>
  >;
  private readonly keyed: FindKeyed;
  private readonly now: () => number;

  constructor(
    state: Pick<IRuntimeStateNamespace, "scoped">,
    namespace: string,
    keyed: FindKeyed,
    now: () => number,
  ) {
    this.store = state.scoped({ namespace, schema: askedJobSchema });
    this.keyed = keyed;
    this.now = now;
  }

  /** Ask for a job; false when this ask was made before: its job is there, or on its way. */
  async ask(id: string, stage: string): Promise<boolean> {
    // One that never got a job makes way.
    await this.find(id);
    return this.store.setIfNotExists(id, { stage, at: this.now() });
  }

  /** The ask has its job. */
  async queued(id: string, jobId: string): Promise<void> {
    await writeStored(this.store, id, (asked) =>
      asked.jobId === undefined ? { ...asked, jobId } : undefined,
    );
  }

  /** The ask got no job: it is forgotten, so it can be made again. */
  async refused(id: string): Promise<void> {
    await this.store.delete(id);
  }

  /** An ask as it stands, its job found again where it was not written down; undefined for none, or one that never got a job. */
  async find(id: string): Promise<AskedJob | undefined> {
    const asked = await this.store.get(id);
    if (!asked) return undefined;
    if (asked.jobId !== undefined) return asked;
    const jobId = await this.keyed(id, asked.at);
    if (jobId !== undefined) {
      await this.queued(id, jobId);
      return { ...asked, jobId };
    }
    if (this.now() - asked.at < ASK_LIFE_MS) return asked;
    await this.refused(id);
    return undefined;
  }
}
