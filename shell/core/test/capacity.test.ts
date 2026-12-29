import { describe, expect, it } from "bun:test";
import { capacityReportContract, type CapacityLimit } from "@brains/contracts";
import { MessageBus } from "@brains/messaging-service";
import { createSilentLogger } from "@brains/test-utils";
import { createCapacityReport } from "../src/capacity";

const formLimit: CapacityLimit = {
  area: "form paste",
  limit: "submissions per window, all visitors",
  value: 500,
  unit: "submissions",
  used: 12,
  setIn: "brain.yaml plugins.paperstage-intake.intake",
};

function jobQueue(): Parameters<typeof createCapacityReport>[0]["jobQueue"] {
  return {
    getSlottedTypes: () => [
      { type: "paperstage:draw", slots: 2 },
      { type: "site-build", slots: 1 },
    ],
    getDiagnostics: async () => ({
      totals: { pending: 7, processing: 3, failed: 0, completed: 10 },
      byType: [
        { type: "paperstage:draw", status: "processing", count: 2 },
        { type: "paperstage:draw", status: "pending", count: 5 },
        { type: "site-build", status: "processing", count: 1 },
      ],
      oldestPendingAgeMs: null,
      duePending: 0,
      oldestDuePendingAgeMs: null,
      latestClaimAgeMs: null,
      oldestProcessingAgeMs: null,
      staleLeaseCount: 0,
      unclaimablePending: 0,
      workerSessions: {
        total: 1,
        active: 1,
        stale: 0,
        latestHeartbeatAgeMs: null,
      },
    }),
  };
}

describe("createCapacityReport", () => {
  it("lists the shell's limits with their use, then every plugin's", async () => {
    const bus = MessageBus.createFresh(createSilentLogger("test"));
    bus.subscribe(capacityReportContract.name, async () => ({
      success: true,
      data: [formLimit],
    }));
    const report = createCapacityReport({
      workerConcurrency: 4,
      configuredSlots: { "paperstage:draw": 2 },
      edgeCacheSeconds: 300,
      jobQueue: jobQueue(),
      messageBus: bus,
    });

    const { limits, unanswered } = await report();
    expect(unanswered).toBe(0);
    expect(limits).toEqual([
      {
        area: "jobs",
        limit: "worker slots",
        value: 4,
        unit: "jobs",
        used: 3,
        setIn: "brain.yaml jobQueue.workerConcurrency",
      },
      {
        area: "jobs",
        limit: "paperstage:draw slots",
        value: 2,
        unit: "jobs",
        used: 2,
        setIn: "brain.yaml jobQueue.slots.paperstage:draw",
      },
      {
        area: "jobs",
        limit: "site-build slots",
        value: 1,
        unit: "jobs",
        used: 1,
        setIn: "its plugin's default; brain.yaml jobQueue.slots.site-build",
      },
      {
        area: "http",
        limit: "idle connection timeout",
        value: 255,
        unit: "seconds",
        setIn: "built in",
      },
      {
        area: "http",
        limit: "edge cache time for site pages",
        value: 300,
        unit: "seconds",
        setIn: "brain.yaml http.edgeCacheSeconds",
      },
      formLimit,
    ]);
  });

  it("counts a plugin whose answer failed, and reports without plugins", async () => {
    const bus = MessageBus.createFresh(createSilentLogger("test"));
    bus.subscribe(capacityReportContract.name, async () => ({
      success: true,
      data: [{ area: "broken" }],
    }));
    const report = createCapacityReport({
      workerConcurrency: 4,
      configuredSlots: {},
      jobQueue: jobQueue(),
      messageBus: bus,
    });
    const { limits, unanswered } = await report();
    expect(unanswered).toBe(1);
    expect(limits.some((limit) => limit.area === "broken")).toBe(false);
    expect(
      limits.some(
        (limit) => limit.area === "http" && limit.limit.startsWith("edge"),
      ),
    ).toBe(false);

    const alone = createCapacityReport({
      workerConcurrency: 4,
      configuredSlots: {},
      jobQueue: jobQueue(),
      messageBus: MessageBus.createFresh(createSilentLogger("test")),
    });
    expect((await alone()).limits.length).toBe(4);
  });
});
