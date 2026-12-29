import { describe, expect, it } from "bun:test";
import { createClient } from "@libsql/client";
import { createSilentLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { JobQueueService } from "../src";
import {
  batchMachine,
  batchState,
  inBatchStates,
  type BatchState,
  type BatchStep,
} from "../src/batch-machine";
import { createTestJobQueueDatabase } from "./helpers/test-job-queue-db";

const rowSchema = z.object({
  id: z.string(),
  expiresAt: z.number().nullable(),
  admissionError: z.string().nullable(),
  terminalAt: z.number().nullable(),
  failed: z.number(),
});

const metadata = {
  rootJobId: "batch",
  operationType: "file_operations",
} as const;

type Act = "admit" | "finish" | "interrupt";

describe("batch machine", () => {
  it.each<[string, number, [Act, BatchStep | undefined][]]>([
    [
      "a batch whose jobs finish after its last slot",
      2,
      [
        ["admit", undefined],
        ["admit", "seal"],
        ["finish", undefined],
        ["finish", "complete"],
      ],
    ],
    [
      "a producer that breaks off with a job still queued",
      3,
      [
        ["admit", undefined],
        ["interrupt", "interrupt"],
        ["finish", "fail"],
      ],
    ],
    [
      "a producer that breaks off once its jobs have finished",
      2,
      [
        ["admit", undefined],
        ["finish", undefined],
        ["interrupt", "breakOff"],
        ["interrupt", undefined],
      ],
    ],
    [
      "a finished batch that is interrupted late",
      1,
      [
        ["admit", "seal"],
        ["interrupt", undefined],
        ["finish", "complete"],
        ["interrupt", undefined],
      ],
    ],
  ])(
    "the database takes the declared steps for %s",
    async (_name, expected, acts) => {
      const db = await createTestJobQueueDatabase();
      const queue = db.track(
        JobQueueService.createFresh(db.config, createSilentLogger()),
      );
      queue.registerHandler("import", {
        validateAndParse: (data) => data,
        process: async () => {},
      });
      const client = db.track(createClient({ url: db.url }));
      const read = async (): Promise<BatchState> => {
        const result = await client.execute("SELECT * FROM job_batches");
        const state = batchState(rowSchema.parse(result.rows[0]));
        const matching = await Promise.all(
          batchMachine.states.map(async (candidate) => {
            const rows = await client.execute(
              `SELECT id FROM job_batches WHERE ${inBatchStates([candidate])}`,
            );
            return rows.rows.length > 0 ? [candidate] : [];
          }),
        );
        expect(matching.flat()).toEqual([state]);
        return state;
      };
      try {
        const admissionId = await queue.batchStore.begin(
          "batch",
          expected,
          "test",
          metadata,
        );
        let admitted = 0;
        const perform: Record<Act, () => Promise<unknown>> = {
          admit: () =>
            queue.enqueue({
              type: "import",
              data: {},
              options: { source: "test", metadata },
              batchSlot: { batchId: "batch", admissionId, ordinal: admitted++ },
            }),
          finish: async () => {
            const job = await queue.dequeue();
            if (!job?.attemptId) throw new Error("Expected a queued job");
            await queue.complete(job.id, {}, job.attemptId);
          },
          interrupt: () =>
            queue.batchStore.interrupt({ batchId: "batch", admissionId }),
        };
        await acts.reduce<Promise<BatchState>>(
          async (previous, [act, step]) => {
            const from = await previous;
            await perform[act]();
            const to = await read();
            expect(to).toBe(step ? batchMachine.take(from, step) : from);
            return to;
          },
          read(),
        );
      } finally {
        await db.cleanup();
      }
    },
  );
});
