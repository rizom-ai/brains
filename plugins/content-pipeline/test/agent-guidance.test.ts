import { describe, expect, it } from "bun:test";
import { createMockShell } from "@brains/plugins/test";
import { createContentPipelinePlugins } from "./content-pipeline-plugins";

// Publishing guidance travels with the declared actions: their descriptions
// reach the model only when the caller may publish, and once per step.
describe("content-pipeline agent guidance", () => {
  it("adds no prompt section beside the act tool's description", async () => {
    const shell = createMockShell();
    const registered = [];
    for (const plugin of createContentPipelinePlugins()) {
      registered.push(await plugin.register(shell));
    }
    expect(registered.map(({ instructions }) => instructions)).toEqual([
      undefined,
    ]);

    const act = registered
      .flatMap(({ tools }) => tools)
      .find((tool) => tool.name === "content-pipeline_act");
    expect(act?.agentSpecialty).toContain("schedule");
    expect(act?.description).toContain("(e.g. LinkedIn, Buttondown)");
    expect(act?.description).toContain(
      "Follow-ups like 'publish it now' target the entity just read, generated, or updated in the conversation, including a post just changed to draft.",
    );
    expect(act?.description).toContain(
      "Missing publish assets such as generated OG images are reconciled during publishing",
    );
  });
});
