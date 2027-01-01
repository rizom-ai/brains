import { describe, expect, it } from "bun:test";
import { randomUUID } from "node:crypto";
import { assessmentGapsContract } from "@brains/contracts";
import {
  createPluginHarness,
  type PluginTestHarness,
} from "@brains/plugins/test";
import { createSwotContent } from "../src";
import {
  createAssessmentGapsPlugins,
  createAssessmentPlugins,
} from "./assessment-plugins";

describe("the gaps an assessment names, for other plugins", () => {
  async function brain(): Promise<PluginTestHarness> {
    const harness = createPluginHarness({
      dataDir: `/tmp/test-swot-gaps-${randomUUID()}`,
    });
    for (const plugin of [
      ...createAssessmentPlugins(),
      ...createAssessmentGapsPlugins(),
    ])
      await harness.installPlugin(plugin);
    return harness;
  }
  const ask = (
    harness: PluginTestHarness,
    visibilityScope: "public" | "restricted",
  ): Promise<unknown> =>
    harness.sendMessage(assessmentGapsContract.name, { visibilityScope });

  it("says what the SWOT lists as weaknesses, to who may read it", async () => {
    const harness = await brain();
    expect(await ask(harness, "restricted")).toEqual({ assessment: null });
    const derivedAt = "2026-05-01T00:00:00.000Z";
    await harness.getEntityService().createEntity({
      entity: {
        id: "swot",
        entityType: "swot",
        content: createSwotContent({
          strengths: [{ title: "Research edge" }],
          weaknesses: [
            { title: "Little about funding", detail: "Two notes mention it." },
            { title: "No design skill" },
          ],
          opportunities: [],
          threats: [],
          derivedAt,
        }),
        metadata: { derivedAt },
        visibility: "restricted",
      },
    });
    expect(await ask(harness, "restricted")).toEqual({
      assessment: {
        entityType: "swot",
        id: "swot",
        gaps: [
          { title: "Little about funding", detail: "Two notes mention it." },
          { title: "No design skill" },
        ],
      },
    });
    expect(await ask(harness, "public")).toEqual({ assessment: null });
  });
});
