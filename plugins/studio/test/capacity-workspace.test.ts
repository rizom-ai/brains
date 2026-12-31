import { describe, expect, it, spyOn } from "bun:test";
import { createMockShell } from "@brains/plugins/test";
import type { StudioWorkspaceActor } from "@brains/plugins";
import { createStudioCapacityWorkspace } from "../src/capacity-workspace";
import { studioContextOn } from "./studio-plugins";

const actor = (
  userPermissionLevel: StudioWorkspaceActor["userPermissionLevel"],
): StudioWorkspaceActor => ({
  interfaceType: "studio",
  userId: "fixture",
  actor: { kind: "user", userId: "fixture" },
  userPermissionLevel,
  visibilityScope: "restricted",
  isAnchor: false,
});

describe("Capacity workspace", () => {
  it("is for admins only, under Settings", async () => {
    const workspace = createStudioCapacityWorkspace(
      await studioContextOn(createMockShell()),
    );
    expect(workspace.permission).toBe("admin");
    expect(workspace.section).toBe("settings");
    expect(await workspace.accessHandler(actor("admin"))).toBe(true);
    expect(await workspace.accessHandler(actor("trusted"))).toBe(false);
  });

  it("shows every limit with its use and where it is set, and says when a plugin did not report", async () => {
    const shell = createMockShell();
    spyOn(shell, "getCapacity").mockResolvedValue({
      limits: [
        {
          area: "jobs",
          limit: "worker slots",
          value: 4,
          unit: "jobs",
          used: 3,
          setIn: "brain.yaml jobQueue.workerConcurrency",
        },
        {
          area: "http",
          limit: "idle connection timeout",
          value: 255,
          unit: "seconds",
          setIn: "built in",
        },
      ],
      unanswered: 1,
    });
    const workspace = createStudioCapacityWorkspace(
      await studioContextOn(shell),
    );
    const data = await workspace.dataProvider(actor("admin"), {});
    expect(data).toMatchObject({
      view: {
        title: "Capacity",
        blocks: [
          {
            type: "notice",
            id: "capacity-unanswered",
            tone: "warn",
          },
          {
            type: "table",
            id: "capacity-limits",
            rows: [
              {
                id: "limit-0",
                cells: {
                  area: "jobs",
                  limit: "worker slots",
                  value: "4 jobs",
                  used: "3 (75%)",
                  setIn: "brain.yaml jobQueue.workerConcurrency",
                },
              },
              {
                id: "limit-1",
                cells: {
                  area: "http",
                  limit: "idle connection timeout",
                  value: "255 seconds",
                  used: "",
                  setIn: "built in",
                },
              },
            ],
          },
        ],
      },
    });
  });
});
