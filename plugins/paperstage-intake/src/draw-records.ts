import type {
  IRuntimeStateNamespace,
  IRuntimeStateStore,
} from "@brains/sdk/internal/service-runtime";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import { writeStored } from "@brains/utils/write-stored";
import { z } from "@brains/utils/zod";
import type { DrawAccess } from "./access";

export type DrawState = "asked" | "queued" | "drawn" | "failed";

/**
 * A draw or redraw, from the ask to its piece. Asking comes before anything
 * is paid, so of two asks for one drawing only the first pays.
 */
export const drawMachine: StateMachine<
  DrawState,
  "ask" | "queue" | "refuse" | "draw" | "fail"
> = defineStateMachine({
  name: "paperstage draw",
  initial: ["asked", "queued"],
  states: ["asked", "queued", "drawn", "failed"],
  steps: {
    /** An ask is asked again only once it is stale: its process is gone. */
    ask: { from: ["asked", "drawn", "failed"], to: "asked" },
    queue: { from: ["asked"], to: "queued" },
    /** A limit or a missing queue stopped it before there was a job. */
    refuse: { from: ["asked"], to: "failed" },
    draw: { from: ["queued"], to: "drawn" },
    /** Whoever takes this step gives the draw back. */
    fail: { from: ["queued"], to: "failed" },
  },
});

/** An ask becomes a job at once; one older than this never will. */
const ASK_LIFE_MS = 60_000;

const drawStateSchema: z.ZodType<DrawState> = z.enum(drawMachine.states);

/** A draw as stored: where it is, its job, when, and whose day it was counted against. */
const drawRecordSchema = z.object({
  /** Absent from a record that only had a job, and said if it was given back. */
  state: drawStateSchema.optional(),
  refunded: z.boolean().optional(),
  jobId: z.string().optional(),
  at: z.number(),
  person: z.string().optional(),
});
type StoredDraw = z.output<typeof drawRecordSchema>;

export interface DrawRecord {
  readonly state: DrawState;
  readonly jobId?: string | undefined;
  readonly at: number;
  readonly person?: string | undefined;
}

function recordOf({ state, refunded, ...rest }: StoredDraw): DrawRecord {
  return { ...rest, state: state ?? (refunded ? "failed" : "queued") };
}

/** What a draw's outcome is read from. */
export interface DrawOutcomes {
  /** How a queued job stands; null once it is gone. */
  jobStatus(jobId: string): Promise<string | null>;
  /** Whether the piece is there. */
  drawn(id: string): Promise<boolean>;
}

/**
 * The draws and redraws the brain was asked for, by the id they will be
 * saved as. One that did not come out is given back to the day it was
 * counted on, once.
 */
export class DrawRecords {
  private readonly store: IRuntimeStateStore<StoredDraw>;
  private readonly outcomes: DrawOutcomes;
  private readonly now: () => number;
  private readonly access: Pick<DrawAccess, "refund"> | undefined;

  constructor(
    state: Pick<IRuntimeStateNamespace, "scoped">,
    outcomes: DrawOutcomes,
    now: () => number,
    access: Pick<DrawAccess, "refund"> | undefined,
  ) {
    this.store = state.scoped({
      namespace: "paperstage-draws",
      schema: drawRecordSchema,
    });
    this.outcomes = outcomes;
    this.now = now;
    this.access = access;
  }

  async get(id: string): Promise<DrawRecord | undefined> {
    const stored = await this.store.get(id);
    return stored ? recordOf(stored) : undefined;
  }

  /** Ask for a drawing; false when one is there, asked for or on its way. */
  async ask(id: string, person?: string): Promise<boolean> {
    const asked: DrawRecord = {
      state: "asked",
      at: this.now(),
      ...(person !== undefined && { person }),
    };
    await this.settle(id);
    if (await this.outcomes.drawn(id)) return false;
    if (await this.store.setIfNotExists(id, asked)) return true;
    const written = await writeStored(this.store, id, (stored) => {
      const current = recordOf(stored);
      const waiting =
        current.state === "asked" && this.now() - current.at < ASK_LIFE_MS;
      return waiting || !drawMachine.can(current.state, "ask")
        ? undefined
        : asked;
    });
    return written.outcome === "written";
  }

  /** An asked drawing has its job, or is new with it. */
  async queued(id: string, jobId: string, person?: string): Promise<void> {
    const queued: DrawRecord = {
      state: "queued",
      jobId,
      at: this.now(),
      ...(person !== undefined && { person }),
    };
    if (await this.store.setIfNotExists(id, queued)) return;
    await writeStored(this.store, id, (stored) =>
      drawMachine.can(recordOf(stored).state, "queue") ? queued : undefined,
    );
  }

  /** An asked drawing got no job: it can be asked for again. */
  async refused(id: string): Promise<void> {
    await this.step(id, "refuse");
  }

  /** Bring a queued draw up to date with its job, giving back one that failed. */
  async settle(id: string): Promise<DrawState | undefined> {
    const record = await this.get(id);
    if (record?.state !== "queued" || record.jobId === undefined)
      return record?.state;
    const status = await this.outcomes.jobStatus(record.jobId);
    if (status === "completed" || (await this.outcomes.drawn(id))) {
      await this.step(id, "draw", record.jobId);
      return "drawn";
    }
    if (status !== null && status !== "failed") return "queued";
    if ((await this.step(id, "fail", record.jobId)) && record.person)
      await this.access?.refund(record.person, record.at);
    return "failed";
  }

  /** Settle every draw nobody has watched to its end. */
  async settleAll(): Promise<void> {
    const queued = (await this.store.list()).filter(
      ({ value }) => recordOf(value).state === "queued",
    );
    await Promise.all(queued.map(({ key }) => this.settle(key)));
  }

  /** Take a step, of the draw that has this job when one is named; whether it was taken here. */
  private async step(
    id: string,
    step: "refuse" | "draw" | "fail",
    jobId?: string,
  ): Promise<boolean> {
    const { outcome } = await writeStored(this.store, id, (stored) => {
      const current = recordOf(stored);
      const state = drawMachine.next(current.state, step);
      return state === undefined || current.jobId !== jobId
        ? undefined
        : { ...current, state };
    });
    return outcome === "written";
  }
}
