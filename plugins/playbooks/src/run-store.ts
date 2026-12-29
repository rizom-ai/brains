import type {
  ClassRuntimeState,
  ClassRuntimeStateStore,
} from "@brains/sdk/internal/service-runtime";
import { createPrefixedId } from "@brains/utils/id";
import { SerialQueue } from "@brains/utils/serial-queue";
import {
  defineStateMachine,
  type StateMachine,
} from "@brains/utils/state-machine";
import { writeStored } from "@brains/utils/write-stored";
import { z } from "@brains/utils/zod";

export const playbookRunStatusSchema: z.ZodEnum<{
  active: "active";
  completed: "completed";
  dismissed: "dismissed";
}> = z.enum(["active", "completed", "dismissed"]);

export type PlaybookRunStatus = z.output<typeof playbookRunStatusSchema>;

/**
 * A run of a guide: completed at a final step, or dismissed by leaving it or
 * by the guide changing under it. One that ended stays ended; taking the
 * guide up again starts another run.
 */
export const playbookRunMachine: StateMachine<
  PlaybookRunStatus,
  "complete" | "dismiss"
> = defineStateMachine({
  name: "playbook run",
  initial: ["active"],
  states: ["active", "completed", "dismissed"],
  steps: {
    complete: { from: ["active"], to: "completed" },
    dismiss: { from: ["active"], to: "dismissed" },
  },
});

export const playbookRunEvidenceSchema: z.ZodObject<
  {
    id: z.ZodString;
    kind: z.ZodEnum<{
      entity_event: "entity_event";
      assistant_reply: "assistant_reply";
    }>;
    stateId: z.ZodOptional<z.ZodString>;
    observedAt: z.ZodString;
    data: z.ZodRecord<z.ZodString, z.ZodUnknown>;
  },
  z.core.$strict
> = z
  .object({
    id: z.string().min(1),
    kind: z.enum(["entity_event", "assistant_reply"]),
    stateId: z.string().min(1).optional(),
    observedAt: z.string().datetime(),
    data: z.record(z.string(), z.unknown()),
  })
  .strict();

export type PlaybookRunEvidence = z.output<typeof playbookRunEvidenceSchema>;

export const playbookGateVerdictSchema: z.ZodObject<
  {
    stateId: z.ZodString;
    goal: z.ZodArray<z.ZodString>;
    met: z.ZodBoolean;
    reason: z.ZodString;
    evaluatedAt: z.ZodString;
  },
  z.core.$strict
> = z
  .object({
    stateId: z.string().min(1),
    goal: z.array(z.string().min(1)),
    met: z.boolean(),
    reason: z.string().min(1),
    evaluatedAt: z.string().datetime(),
  })
  .strict();

export type PlaybookGateVerdict = z.output<typeof playbookGateVerdictSchema>;

export const playbookRunSchema: z.ZodObject<
  {
    id: z.ZodString;
    playbookId: z.ZodString;
    playbookVersion: z.ZodString;
    lifecycle: z.ZodOptional<z.ZodString>;
    status: typeof playbookRunStatusSchema;
    conversationId: z.ZodOptional<z.ZodString>;
    currentState: z.ZodString;
    stateEnteredAt: z.ZodOptional<z.ZodString>;
    completedStates: z.ZodDefault<z.ZodArray<z.ZodString>>;
    skippedStates: z.ZodOptional<z.ZodArray<z.ZodString>>;
    snapshot: z.ZodOptional<z.ZodUnknown>;
    context: z.ZodDefault<z.ZodRecord<z.ZodString, z.ZodUnknown>>;
    evidence: z.ZodDefault<z.ZodArray<typeof playbookRunEvidenceSchema>>;
    gateVerdicts: z.ZodDefault<z.ZodArray<typeof playbookGateVerdictSchema>>;
    startedAt: z.ZodOptional<z.ZodString>;
    completedAt: z.ZodOptional<z.ZodString>;
    updatedAt: z.ZodString;
  },
  z.core.$strict
> = z
  .object({
    id: z.string().min(1),
    playbookId: z.string().min(1),
    playbookVersion: z.string().min(1),
    lifecycle: z.string().min(1).optional(),
    status: playbookRunStatusSchema,
    conversationId: z.string().min(1).optional(),
    currentState: z.string().min(1),
    /** When the run entered its current state; absent on runs stored before it was tracked. */
    stateEnteredAt: z.string().datetime().optional(),
    completedStates: z.array(z.string().min(1)).default([]),
    skippedStates: z.array(z.string().min(1)).optional(),
    /** Legacy XState snapshot. No longer read or written; kept so stored runs still parse. */
    snapshot: z.unknown().optional(),
    context: z.record(z.string(), z.unknown()).default({}),
    evidence: z.array(playbookRunEvidenceSchema).default([]),
    gateVerdicts: z.array(playbookGateVerdictSchema).default([]),
    startedAt: z.string().datetime().optional(),
    completedAt: z.string().datetime().optional(),
    updatedAt: z.string().datetime(),
  })
  .strict();

export type PlaybookRun = z.output<typeof playbookRunSchema>;
export type PlaybookRunInput = z.input<typeof playbookRunSchema>;

const playbookRunsNamespace = "playbooks.runs";

export class PlaybookRunStore {
  private readonly store: ClassRuntimeStateStore<PlaybookRun, PlaybookRunInput>;
  private readonly writeQueue = new SerialQueue();

  constructor(runtimeState: ClassRuntimeState) {
    this.store = runtimeState.scoped<PlaybookRun, PlaybookRunInput>({
      namespace: playbookRunsNamespace,
      schema: playbookRunSchema,
    });
  }

  async list(): Promise<PlaybookRun[]> {
    await this.waitForWrites();
    const records = await this.store.list();
    return records.map((record) => record.value);
  }

  async findById(runId: string): Promise<PlaybookRun | undefined> {
    return (await this.store.get(runId)) ?? undefined;
  }

  /** The run a lifecycle offer depends on: an open one before a closed one. */
  async findByLifecycle(lifecycle: string): Promise<PlaybookRun | undefined> {
    const runs = (await this.list()).filter(
      (run) => run.lifecycle === lifecycle,
    );
    return runs.find(({ status }) => status === "active") ?? runs[0];
  }

  /** Write a run, or answer it as it ended when it has ended since. */
  async upsert(run: PlaybookRun): Promise<PlaybookRun> {
    return this.enqueueMutation(async () => {
      const stored = await writeStored(this.store, run.id, (existing) =>
        existing.status !== "active" && run.status !== existing.status
          ? undefined
          : nextVersion(existing, run),
      );
      if (stored.outcome !== "gone")
        return playbookRunSchema.parse(stored.value);
      const now = new Date().toISOString();
      const created = playbookRunSchema.parse({
        ...run,
        // The first visit began when the run was created, not when this
        // queued write reached the store.
        stateEnteredAt: run.stateEnteredAt ?? now,
        updatedAt: now,
      });
      await this.store.set(created.id, created);
      return created;
    });
  }

  async appendEvidence(
    runId: string,
    evidence: PlaybookRunEvidence,
  ): Promise<PlaybookRun> {
    return this.enqueueMutation(async () => {
      const stored = await writeStored(this.store, runId, (existing) => ({
        ...existing,
        evidence: mergeEvidence(existing.evidence, [evidence]),
        updatedAt: new Date().toISOString(),
      }));
      if (stored.outcome === "gone") {
        throw new Error(`Playbook run not found: ${runId}`);
      }
      return playbookRunSchema.parse(stored.value);
    });
  }

  async reset(runId?: string): Promise<void> {
    await this.enqueueMutation(async () => {
      if (!runId) {
        await this.store.clear();
        return;
      }
      await this.store.delete(runId);
    });
  }

  private async enqueueMutation<T>(operation: () => Promise<T>): Promise<T> {
    return this.writeQueue.run(operation);
  }

  private async waitForWrites(): Promise<void> {
    await this.writeQueue.idle();
  }
}

/**
 * A stored run as `run` changes it, with the evidence and verdicts either
 * holds. Entering a step starts a visit: its time is now, and a verdict from
 * an earlier visit to it no longer counts.
 */
function nextVersion(existing: PlaybookRun, run: PlaybookRun): PlaybookRun {
  const now = new Date().toISOString();
  const entered = existing.currentState !== run.currentState;
  const verdicts = mergeGateVerdicts(existing.gateVerdicts, run.gateVerdicts);
  return playbookRunSchema.parse({
    ...run,
    stateEnteredAt: entered
      ? now
      : (existing.stateEnteredAt ?? run.stateEnteredAt),
    evidence: mergeEvidence(existing.evidence, run.evidence),
    gateVerdicts: entered
      ? verdicts.filter(({ stateId }) => stateId !== run.currentState)
      : verdicts,
    updatedAt: now,
  });
}

export function createPlaybookRun(input: {
  playbookId: string;
  playbookVersion: string;
  initialState: string;
  lifecycle?: string | undefined;
  conversationId?: string | undefined;
}): PlaybookRun {
  const now = new Date().toISOString();
  return playbookRunSchema.parse({
    id: createPrefixedId("playbook_run"),
    playbookId: input.playbookId,
    playbookVersion: input.playbookVersion,
    ...(input.lifecycle ? { lifecycle: input.lifecycle } : {}),
    status: "active",
    ...(input.conversationId ? { conversationId: input.conversationId } : {}),
    currentState: input.initialState,
    stateEnteredAt: now,
    completedStates: [],
    context: {},
    evidence: [],
    gateVerdicts: [],
    startedAt: now,
    updatedAt: now,
  });
}

function mergeEvidence(
  existing: PlaybookRunEvidence[],
  incoming: PlaybookRunEvidence[],
): PlaybookRunEvidence[] {
  const merged = new Map<string, PlaybookRunEvidence>();
  for (const evidence of [...existing, ...incoming]) {
    merged.set(evidence.id, evidence);
  }
  return Array.from(merged.values());
}

function mergeGateVerdicts(
  existing: PlaybookGateVerdict[],
  incoming: PlaybookGateVerdict[],
): PlaybookGateVerdict[] {
  const merged = new Map<string, PlaybookGateVerdict>();
  for (const verdict of [...existing, ...incoming]) {
    merged.set(gateVerdictKey(verdict), verdict);
  }
  return Array.from(merged.values());
}

function gateVerdictKey(verdict: PlaybookGateVerdict): string {
  return [verdict.stateId, ...verdict.goal].join("\u0000");
}
