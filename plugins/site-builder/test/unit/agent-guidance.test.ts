import { afterEach, describe, expect, it } from "bun:test";
import { createPluginHarness } from "@brains/plugins/test";
import { createSiteBuilderPlugin } from "../site-builder-plugin";

// The build guidance travels with the build actions: their descriptions reach
// the model only when the caller may build, and once per step.
describe("site-builder agent guidance", () => {
  const harness = createPluginHarness({ dataDir: "/tmp/test-site-guidance" });

  afterEach(async () => {
    await harness.reset();
  });

  it("describes when to build on the build actions", async () => {
    const plugin = createSiteBuilderPlugin({
      previewOutputDir: "/tmp/preview",
    });
    const capabilities = await plugin.register(harness.getMockShell());
    const act = capabilities.tools.find(
      (tool) => tool.name === "site-builder_act",
    );

    expect(act?.description).toContain(
      "build, rebuild or publish the site; every repeated request",
    );
    expect(act?.description).toContain(
      "Never say a build was started unless this turn ran it.",
    );
    expect(act?.description).toContain(
      "accepted does not mean built or published",
    );
  });

  it("keeps only the site facts in the prompt", async () => {
    const plugin = createSiteBuilderPlugin({});
    await plugin.register(harness.getMockShell());
    const instructions = await plugin.instructions();

    expect(instructions).toContain("## Your Site");
    expect(instructions).not.toContain("Site Builder Actions");
  });
});
