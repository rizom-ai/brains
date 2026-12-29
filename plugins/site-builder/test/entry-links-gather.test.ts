import { afterEach, describe, expect, it } from "bun:test";
import { createPluginHarness } from "@brains/plugins/test";
import { createServicePluginContext } from "@brains/plugins";
import { siteEntryLinksContract } from "@brains/contracts";
import { createSiteBuilderPlugin } from "./site-builder-plugin";

// A link to another brain's entry becomes a link to its page when the site
// builds, from the pages the plugins that resolve such links answer with.
describe("pages of other brains' entries at build time", () => {
  const harness = createPluginHarness({ dataDir: "/tmp/test-entry-links" });

  afterEach(async () => {
    await harness.reset();
  });

  function contribute(pluginId: string, data: unknown): void {
    createServicePluginContext(harness.getMockShell(), pluginId, {
      executionOnly: true,
    }).messaging.subscribeExecution(siteEntryLinksContract.name, async () => ({
      success: true,
      data,
    }));
  }

  it("collects them in the worker, and skips an answer that is not pages", async () => {
    const plugin = createSiteBuilderPlugin();
    await plugin.register(harness.getMockShell(), { executionOnly: true });
    expect(await plugin.getEntryLinks()).toEqual({});

    contribute("broken", { "@yeehaa.io/post/x": 42 });
    contribute("agent-discovery", {
      "@yeehaa.io/post/scale": "https://yeehaa.io/essays/scale",
    });

    expect(await plugin.getEntryLinks()).toEqual({
      "@yeehaa.io/post/scale": "https://yeehaa.io/essays/scale",
    });
  });
});
