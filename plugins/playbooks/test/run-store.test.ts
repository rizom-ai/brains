import { createMockShell } from "@brains/plugins/test";
import { describe, expect, it } from "bun:test";

import {
  PlaybookRunStore,
  createPlaybookRun,
  type PlaybookGateVerdict,
  type PlaybookRunEvidence,
} from "../src/run-store";

function createStore(): PlaybookRunStore {
  return new PlaybookRunStore(createMockShell().getRuntimeState());
}

function evidence(id: string): PlaybookRunEvidence {
  return {
    id,
    kind: "entity_event",
    stateId: "seed",
    observedAt: new Date("2026-06-07T12:00:00.000Z").toISOString(),
    data: { entityType: "note", entityId: "note-1", operation: "created" },
  };
}

function verdict(): PlaybookGateVerdict {
  return {
    stateId: "seed",
    goal: ["A note exists."],
    met: true,
    reason: "A note exists in the run evidence.",
    evaluatedAt: new Date("2026-06-07T12:01:00.000Z").toISOString(),
  };
}

describe("PlaybookRunStore", () => {
  it("keeps the run start for the first visit only, even when the initial write queues", async () => {
    const store = createStore();
    const start = "2020-01-01T00:00:00.000Z";
    const run = await store.upsert({
      ...createPlaybookRun({
        playbookId: "guide",
        playbookVersion: "version-1",
        initialState: "welcome",
      }),
      startedAt: start,
      stateEnteredAt: start,
    });
    expect(run.stateEnteredAt).toBe(start);
    await store.upsert({ ...run, currentState: "seed" });
    expect((await store.upsert(run)).stateEnteredAt).not.toBe(start);
  });

  it("appends evidence without reverting newer scalar run state", async () => {
    const store = createStore();
    const run = createPlaybookRun({
      playbookId: "rover-onboarding",
      playbookVersion: "version-1",
      initialState: "welcome",
    });
    await store.upsert(run);
    await store.upsert({ ...run, currentState: "seed" });

    const updated = await store.appendEvidence(run.id, evidence("evidence-1"));

    expect(updated.currentState).toBe("seed");
    expect(updated.evidence).toEqual([evidence("evidence-1")]);
  });

  it("preserves existing evidence when a stale run snapshot updates state", async () => {
    const store = createStore();
    const run = createPlaybookRun({
      playbookId: "rover-onboarding",
      playbookVersion: "version-1",
      initialState: "welcome",
    });
    await store.upsert(run);
    await store.appendEvidence(run.id, evidence("evidence-1"));

    const updated = await store.upsert({ ...run, currentState: "seed" });

    expect(updated.currentState).toBe("seed");
    expect(updated.evidence).toEqual([evidence("evidence-1")]);
  });

  it("keeps a run that ended as it ended when an older copy of it is written", async () => {
    const store = createStore();
    const run = await store.upsert(
      createPlaybookRun({
        playbookId: "guide",
        playbookVersion: "version-1",
        initialState: "welcome",
      }),
    );
    await store.upsert({ ...run, status: "dismissed" });

    expect((await store.upsert(run)).status).toBe("dismissed");
    expect((await store.findById(run.id))?.status).toBe("dismissed");
  });

  it("preserves existing gate results when a stale run snapshot updates state", async () => {
    const store = createStore();
    const run = createPlaybookRun({
      playbookId: "rover-onboarding",
      playbookVersion: "version-1",
      initialState: "welcome",
    });
    await store.upsert({ ...run, gateVerdicts: [verdict()] });

    const updated = await store.upsert({ ...run, currentState: "review" });

    expect(updated.currentState).toBe("review");
    expect(updated.gateVerdicts).toEqual([verdict()]);
  });
});
