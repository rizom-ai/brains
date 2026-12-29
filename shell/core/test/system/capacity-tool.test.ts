import { describe, expect, it } from "bun:test";
import { AgentCapabilityRegistry } from "@brains/plugins";
import { z } from "@brains/utils/zod";
import { createSystemTools } from "../../src/system/tools";
import { createMockSystemServices } from "./mock-services";

const toolContext = {
  interfaceType: "test",
  actor: { kind: "user" as const, userId: "test" },
  userPermissionLevel: "admin" as const,
};

describe("system_capacity tool", () => {
  it("keeps the report when a detail is unavailable without double counting or leaking the error", async () => {
    const agentCapabilities = new AgentCapabilityRegistry();
    const family = {};
    for (const member of ["storage", "spending"]) {
      agentCapabilities.register({
        pluginId: member,
        kind: "read",
        route: {
          tool: "system_capacity",
          member,
          family,
          description: "Capacity details",
        },
        operation: {
          definition: {
            name: "status",
            description: `Usage for ${member}`,
            input: z.object({}),
            output: z.object({ used: z.number() }),
            permission: "admin",
          },
          run: async () => {
            if (member === "storage") throw new Error("private failure");
            return { used: 42 };
          },
        },
      });
    }
    const tool = createSystemTools({
      ...createMockSystemServices(),
      agentCapabilities,
      getCapacity: async () => ({ limits: [], unanswered: 1 }),
    }).find(({ name }) => name === "system_capacity");
    const agent = tool?.agentVariant?.("admin");
    if (!agent) throw new Error("Missing capacity details");
    expect(await agent.handler({}, toolContext)).toEqual({
      success: true,
      data: {
        limits: [],
        unanswered: 1,
        details: { spending: { used: 42 } },
        unavailableDetails: ["storage"],
      },
    });
    expect(await tool?.handler({}, toolContext)).toEqual({
      success: true,
      data: { limits: [], unanswered: 1 },
    });
  });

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
