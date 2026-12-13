import { describe, expect, it } from "bun:test";
import { createSystemTools } from "../../src/system/tools";
import { createMockSystemServices } from "./mock-services";

const toolContext = {
  interfaceType: "test",
  actor: { kind: "user" as const, userId: "test" },
  userPermissionLevel: "admin" as const,
};

describe("system_capacity tool", () => {
  it("lists every limit for admins only, with plugins that did not answer", async () => {
    const services = createMockSystemServices();
    const tool = createSystemTools({
      ...services,
      getCapacity: async () => ({
        limits: [
          {
            area: "jobs",
            limit: "worker slots",
            value: 4,
            unit: "jobs",
            used: 1,
            setIn: "brain.yaml jobQueue.workerConcurrency",
          },
        ],
        unanswered: 1,
      }),
    }).find((candidate) => candidate.name === "system_capacity");
    if (!tool) throw new Error("system_capacity missing");

    expect(tool.visibility).toBe("admin");
    expect(tool.sideEffects).toBe("none");
    const result = await tool.handler({}, toolContext);
    expect(result).toEqual({
      success: true,
      data: {
        limits: [
          {
            area: "jobs",
            limit: "worker slots",
            value: 4,
            unit: "jobs",
            used: 1,
            setIn: "brain.yaml jobQueue.workerConcurrency",
          },
        ],
        unanswered: 1,
      },
    });
  });
});
