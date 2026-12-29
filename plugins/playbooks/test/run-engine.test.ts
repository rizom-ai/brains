import type { EntityChangePayload } from "@brains/plugins";
import { createMockShell } from "@brains/plugins/test";
import { describe, it, expect } from "bun:test";

import {
  parsePlaybookBody,
  playbookBodySchema,
  type PlaybookBody,
} from "../src/entity";
import { PlaybookRunStore, type PlaybookRun } from "../src/run-store";
import { RunEngine, type GoalCheckResult } from "../src/lib/run-engine";
import { RunResolver, type RunGuide } from "../src/lib/run-resolver";

const body: PlaybookBody = playbookBodySchema.parse({
  purpose: "Test playbook",
  initialState: "draft",
  states: [
    {
      id: "draft",
      title: "Draft",
      doneWhen: ["outline saved"],
      transitions: [{ event: "NEXT", target: "review" }],
    },
    {
      id: "review",
      title: "Review",
      transitions: [
        { event: "NEXT", target: "done" },
        { event: "BACK", target: "draft" },
      ],
    },
    { id: "done", title: "Done" },
  ],
  finalStates: ["done"],
});

function createEngine(options?: {
  playbook?: PlaybookBody;
  goalCheckResult?: GoalCheckResult;
  goalCheckError?: Error;
}): {
  engine: RunEngine;
  store: PlaybookRunStore;
  goalCheckCalls: number[];
} {
  const store = new PlaybookRunStore(createMockShell().getRuntimeState());
  const goalCheckCalls: number[] = [];
  const getPlaybook = async (
    playbookId: string,
  ): Promise<RunGuide | undefined> =>
    playbookId === "test-playbook"
      ? {
          version: "hash-1",
          body: options?.playbook ?? body,
          entity: { metadata: { title: "Test", audience: "admin" } },
        }
      : undefined;
  const engine = new RunEngine({
    store,
    resolver: new RunResolver({
      store,
      getPlaybook,
      isReview: (): boolean => false,
    }),
    goalCheck: {
      evaluate: async (): Promise<GoalCheckResult> => {
        goalCheckCalls.push(1);
        if (options?.goalCheckError) throw options.goalCheckError;
        return (
          options?.goalCheckResult ?? {
            met: false,
            reason: "No evidence yet",
          }
        );
      },
    },
    getPlaybook,
    withRunLock: <T>(_runId: string, operation: () => Promise<T>): Promise<T> =>
      operation(),
  });
  return { engine, store, goalCheckCalls };
}

async function startRun(
  engine: RunEngine,
  conversationId?: string,
): Promise<PlaybookRun> {
  return engine.createStartedRun({
    playbookId: "test-playbook",
    playbookVersion: "hash-1",
    body,
    conversationId,
  });
}

describe("short guides", () => {
  it("judges a first-turn review only for the run that turn actually started", async () => {
    const playbook = parsePlaybookBody(`# Review

Identify the most important work.

## Decide

Choose a priority.

Done when:
- The reply recommends a priority.

## Finish

The review is ready.`);
    const { engine, store, goalCheckCalls } = createEngine({
      playbook,
      goalCheckResult: { met: true, reason: "Prioritized" },
    });
    const run = await engine.createStartedRun({
      playbookId: "test-playbook",
      playbookVersion: "hash-1",
      body: playbook,
      conversationId: "review",
    });
    for (const [startedRunId, ok] of [
      ["another-run", true],
      [run.id, false],
      [run.id, true],
    ] as const) {
      const result = await engine.recordAssistantReplyEvidence(
        "conversation-service",
        {
          conversationId: "review",
          role: "assistant",
          messageId: "answer",
          content: "Resolve access first.",
          timestamp: new Date().toISOString(),
          metadata: {
            userPermissionLevel: "admin",
            assistantTurn: {
              startedAt: "2020-01-01T00:00:00.000Z",
              retrieved: [],
              toolCalls: [{ toolName: "playbook_manage", ok, startedRunId }],
            },
          },
        },
      );
      expect(result.recorded).toBe(ok && startedRunId === run.id);
    }
    expect(goalCheckCalls).toHaveLength(1);
    expect((await store.findById(run.id))?.status).toBe("completed");
  });

  const guide = parsePlaybookBody(`# First idea

Make one thought useful.

## Capture

Save the original.

Done when:
- Created: note or link

## Transform

Make an outline from the saved idea.

Done when:
- The reply contains an outline.

## Personalize

This step is optional.

Offer to remember a preference.

Done when:
- Updated: anchor-profile

## Finish

Your original is saved.`);

  it.each(["note", "link"])(
    "accepts a new %s, judges only the reply, and lets the user decline",
    async (entityType) => {
      const { engine, store, goalCheckCalls } = createEngine({
        playbook: guide,
        goalCheckResult: { met: true, reason: "An outline was delivered" },
      });
      const conversationId = "guide";
      const run = await engine.createStartedRun({
        playbookId: "test-playbook",
        playbookVersion: "hash-1",
        body: guide,
        conversationId,
      });
      const item = {
        userPermissionLevel: "admin" as const,
        conversationId,
        entityType,
        entityId: "first",
      };
      await engine.recordEntityEventEvidence("updated", item);
      await engine.recordEntityEventEvidence("created", {
        ...item,
        entityType: "post",
      });
      expect((await store.findById(run.id))?.currentState).toBe("capture");
      await engine.recordEntityEventEvidence("created", item);
      await engine.recordEntityEventEvidence("created", {
        userPermissionLevel: "admin",
        conversationId,
        entityType: "note",
        entityId: "garden",
      });
      const waiting = await store.findById(run.id);
      if (!waiting) throw new Error("Missing run");
      expect(waiting.currentState).toBe("transform");
      // A start is not permission to count the same answer on a later step.
      expect(
        await engine.recordAssistantReplyEvidence("conversation-service", {
          conversationId,
          role: "assistant",
          messageId: "start",
          content: "Here is the outline.",
          timestamp: new Date().toISOString(),
          metadata: {
            userPermissionLevel: "admin",
            assistantTurn: {
              startedAt: "2020-01-01T00:00:00.000Z",
              retrieved: [],
              toolCalls: [
                { toolName: "playbook_manage", ok: true, startedRunId: run.id },
              ],
            },
          },
        }),
      ).toEqual({ recorded: false });
      expect((await engine.transitionRun(waiting, guide, "NEXT")).success).toBe(
        false,
      );
      expect(goalCheckCalls).toHaveLength(0);
      const timestamp = new Date().toISOString();
      await engine.recordAssistantReplyEvidence("conversation-service", {
        conversationId,
        role: "assistant",
        messageId: "answer",
        content: "1. Problem\n2. Solution",
        timestamp,
        metadata: {
          userPermissionLevel: "admin",
          assistantTurn: {
            startedAt: timestamp,
            retrieved: [{ entityType, entityId: "first" }],
          },
        },
      });
      const current = await store.findById(run.id);
      if (!current) throw new Error("Missing run");
      expect(current.currentState).toBe("personalize");
      expect(current.evidence.at(-1)?.data["retrieved"]).toEqual([
        { entityType, entityId: "first", savedEarlierInRun: true },
      ]);
      expect((await engine.transitionRun(current, guide, "NEXT")).success).toBe(
        false,
      );
      expect(await engine.transitionRun(current, guide, "SKIP")).toMatchObject({
        success: true,
        currentState: "finish",
      });
      await engine.recordEntityEventEvidence("updated", {
        userPermissionLevel: "admin",
        conversationId,
        entityType: "anchor-profile",
        entityId: "anchor-profile",
      });
      expect(await store.findById(run.id)).toMatchObject({
        status: "completed",
        currentState: "finish",
      });
      expect(goalCheckCalls).toHaveLength(1);
    },
  );
});

describe("createStartedRun", () => {
  it("persists an active run at the initial state", async () => {
    const { engine, store } = createEngine();
    const run = await startRun(engine);

    const stored = await store.findById(run.id);
    expect(stored?.currentState).toBe("draft");
    expect(stored?.status).toBe("active");
  });
});

describe("transitionRun", () => {
  it("rejects unknown states and invalid events", async () => {
    const { engine } = createEngine();
    const run = await startRun(engine);

    const missing = await engine.transitionRun(
      { ...run, currentState: "nope" },
      body,
      "NEXT",
    );
    expect(missing).toEqual({
      success: false,
      error: "Playbook state not found: nope",
    });

    const invalid = await engine.transitionRun(run, body, "WHATEVER");
    expect(invalid.success).toBe(false);
    if (!invalid.success) {
      expect(invalid.error).toContain("Invalid playbook event");
    }
  });

  it("blocks gated NEXT when the goal check is not met", async () => {
    const { engine, goalCheckCalls } = createEngine();
    const run = await startRun(engine);

    const result = await engine.transitionRun(run, body, "NEXT");

    expect(goalCheckCalls.length).toBe(1);
    expect(result.success).toBe(false);
    if (!result.success) {
      // The unmet gate guard makes the event invalid at the machine level.
      expect(result.error).toContain("Invalid playbook event 'NEXT'");
      expect(result.gateVerdicts?.[0]?.met).toBe(false);
    }
  });

  it("allows gated NEXT once the goal check passes", async () => {
    const { engine } = createEngine({
      goalCheckResult: { met: true, reason: "Outline exists" },
    });
    const run = await startRun(engine);

    const result = await engine.transitionRun(run, body, "NEXT");

    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.currentState).toBe("review");
      expect(result.gateVerdicts[0]?.met).toBe(true);
    }
  });

  it("treats a failing goal check as not met", async () => {
    const { engine } = createEngine({
      goalCheckError: new Error("judge unavailable"),
    });
    const run = await startRun(engine);

    const result = await engine.transitionRun(run, body, "NEXT");

    expect(result.success).toBe(false);
    if (!result.success) {
      expect(result.gateVerdicts?.[0]?.reason).toContain("judge unavailable");
    }
  });

  it("passes ungated events straight through", async () => {
    const { engine, goalCheckCalls } = createEngine();
    const run = await startRun(engine);

    const result = await engine.transitionRun(
      { ...run, currentState: "review" },
      body,
      "BACK",
    );

    expect(goalCheckCalls.length).toBe(0);
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.currentState).toBe("draft");
    }
  });
});

describe("recordEntityEventEvidence", () => {
  const payload = (run: PlaybookRun): EntityChangePayload => ({
    entityType: "note",
    entityId: "note-1",
    userPermissionLevel: "admin",
    runId: run.id,
  });

  it("ignores a change no active run asked for", async () => {
    const { engine, store } = createEngine();
    const run = await startRun(engine);

    expect(
      await engine.recordEntityEventEvidence("created", {
        userPermissionLevel: "admin",
        entityType: "note",
        entityId: "note-1",
      }),
    ).toEqual({ recorded: false });

    await store.upsert({ ...run, status: "dismissed" });
    expect(
      await engine.recordEntityEventEvidence("created", payload(run)),
    ).toEqual({ recorded: false });
  });

  it("records evidence for the current state and advances a satisfied gate", async () => {
    const { engine, store } = createEngine({
      goalCheckResult: { met: true, reason: "Outline exists" },
    });
    const run = await startRun(engine, "conv-1");

    const result = await engine.recordEntityEventEvidence("created", {
      userPermissionLevel: "admin",
      entityType: "note",
      entityId: "note-1",
      conversationId: "conv-1",
    });
    expect(result).toEqual({ recorded: true });

    const updated = await store.findById(run.id);
    expect(updated?.evidence[0]?.data["entityId"]).toBe("note-1");
    expect(updated?.evidence[0]?.stateId).toBe("draft");
    // Goal met + single NEXT: the run auto-advances.
    expect(updated?.currentState).toBe("review");
    expect(updated?.completedStates).toEqual(["draft"]);
  });

  it("requires the exact write even on manual NEXT and never asks the judge", async () => {
    const playbook = {
      ...body,
      states: body.states.map((state) =>
        state.id === "draft"
          ? { ...state, provenBy: ["updated:note:note-1"] }
          : state,
      ),
    };
    const { engine, store, goalCheckCalls } = createEngine({ playbook });
    const run = await startRun(engine);
    expect((await engine.transitionRun(run, playbook, "NEXT")).success).toBe(
      false,
    );
    await engine.recordEntityEventEvidence("created", payload(run));
    await engine.recordEntityEventEvidence("updated", {
      ...payload(run),
      entityId: "note-2",
    });
    await engine.recordEntityEventEvidence("updated", {
      ...payload(run),
      entityType: "post",
    });
    expect((await store.findById(run.id))?.currentState).toBe("draft");
    await engine.recordEntityEventEvidence("updated", payload(run));
    expect((await store.findById(run.id))?.currentState).toBe("review");
    expect(goalCheckCalls).toHaveLength(0);
  });

  it("judges a step again when the guide comes back to it", async () => {
    const options = {
      goalCheckResult: { met: true, reason: "Outline exists" },
    };
    const { engine, store } = createEngine(options);
    const started = await startRun(engine);
    await engine.recordEntityEventEvidence("created", payload(started));
    const reviewing = await store.findById(started.id);
    if (!reviewing) throw new Error("Expected a stored run");
    expect(reviewing.currentState).toBe("review");

    const back = await engine.transitionRun(reviewing, body, "BACK");
    if (!back.success) throw new Error(back.error);
    const again = await store.upsert({
      ...reviewing,
      currentState: back.currentState,
      gateVerdicts: back.gateVerdicts,
    });
    expect(again.gateVerdicts).toEqual([]);

    options.goalCheckResult = { met: false, reason: "The outline is empty." };
    expect((await engine.transitionRun(again, body, "NEXT")).success).toBe(
      false,
    );
  });

  it("persists a not-met verdict without advancing", async () => {
    const { engine, store } = createEngine();
    const run = await startRun(engine);

    await engine.recordEntityEventEvidence("created", payload(run));

    const updated = await store.findById(run.id);
    expect(updated?.currentState).toBe("draft");
    expect(updated?.gateVerdicts[0]?.met).toBe(false);
  });
});
