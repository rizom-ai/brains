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
import { ASK_LIFE_MS } from "./asked-jobs";
import type { FindKeyed } from "./job-place";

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
    /** Again once it failed, or its piece is gone; an ask still open is the same ask. */
    ask: { from: ["drawn", "failed"], to: "asked" },
    queue: { from: ["asked"], to: "queued" },
    /** A limit, a missing queue or a stopped brain ended it before there was a job. */
    refuse: { from: ["asked"], to: "failed" },
    draw: { from: ["queued"], to: "drawn" },
    /** Whoever takes this step gives the draw back. */
    fail: { from: ["queued"], to: "failed" },
  },
});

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
  /** The job queued under a draw's id, for one whose job was never written down. */
  readonly keyed: FindKeyed;
  /** Whether the piece is there. */
  drawn(id: string): Promise<boolean>;
}

/**
 * The draws and redraws the brain was asked for, by the id they will be
 * saved as. An ask is stored before its job is queued under that id, so a
 * brain that stopped in between finds the job again and pays for one. One
 * that did not come out is given back to the day it was counted on, once.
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
  async ask(id: string): Promise<boolean> {
    const asked: DrawRecord = { state: "asked", at: this.now() };
    await this.settle(id);
    if (await this.outcomes.drawn(id)) return false;
    if (await this.store.setIfNotExists(id, asked)) return true;
    const written = await writeStored(this.store, id, (stored) =>
      drawMachine.can(recordOf(stored).state, "ask") ? asked : undefined,
    );
    return written.outcome === "written";
  }

  /** An asked drawing was counted against a person's day, at `at`: theirs to be given back. */
  async counted(id: string, person: string, at: number): Promise<void> {
    await writeStored(this.store, id, (stored) => {
      const current = recordOf(stored);
      return current.state === "asked" ? { ...current, person, at } : undefined;
    });
  }

  /** An asked drawing has its job. */
  async queued(id: string, jobId: string): Promise<void> {
    await writeStored(this.store, id, (stored) => {
      const { state, ...current } = recordOf(stored);
      const next = drawMachine.next(state, "queue");
      return next === undefined
        ? undefined
        : { ...current, state: next, jobId };
    });
  }

  /** An asked drawing got no job: given back if it was counted, it can be asked for again. */
  async refused(id: string): Promise<void> {
    const record = await this.get(id);
    if (record) await this.giveUp(id, record, "refuse");
  }

  /** Bring a draw up to date with its job, giving back one that failed or never got one. */
  async settle(id: string): Promise<DrawState | undefined> {
    const record = await this.get(id);
    if (record?.state === "asked") {
      const jobId = await this.outcomes.keyed(id, record.at);
      if (jobId !== undefined) {
        await this.queued(id, jobId);
        return this.settle(id);
      }
      if (this.now() - record.at < ASK_LIFE_MS) return "asked";
      await this.giveUp(id, record, "refuse");
      return "failed";
    }
    if (record?.state !== "queued" || record.jobId === undefined)
      return record?.state;
    const status = await this.outcomes.jobStatus(record.jobId);
    if (status === "completed" || (await this.outcomes.drawn(id))) {
      await this.step(id, record, "draw");
      return "drawn";
    }
    if (status !== null && status !== "failed") return "queued";
    await this.giveUp(id, record, "fail");
    return "failed";
  }

  /** Settle every draw nobody has watched to its end. */
  async settleAll(): Promise<void> {
    const open = (await this.store.list()).filter(({ value }) => {
      const { state } = recordOf(value);
      return state === "asked" || state === "queued";
    });
    await Promise.all(open.map(({ key }) => this.settle(key)));
  }

  /** End a draw that did not come out, and give it back to the day it was counted on: whoever ends it does. */
  private async giveUp(
    id: string,
    record: DrawRecord,
    step: "refuse" | "fail",
  ): Promise<void> {
    if ((await this.step(id, record, step)) && record.person)
      await this.access?.refund(record.person, record.at);
  }

  /** Take a step of this very draw, not of one asked for later under its id; whether it was taken here. */
  private async step(
    id: string,
    record: DrawRecord,
    step: "refuse" | "draw" | "fail",
  ): Promise<boolean> {
    const { outcome } = await writeStored(this.store, id, (stored) => {
      const current = recordOf(stored);
      const state = drawMachine.next(current.state, step);
      return state === undefined ||
        current.jobId !== record.jobId ||
        current.at !== record.at
        ? undefined
        : { ...current, state };
    });
    return outcome === "written";
  }
}
