import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { createPluginHarness } from "@brains/plugins/test";
import { waitUntil } from "@brains/test-utils";
import { mkdtemp, mkdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SYSTEM_CHANNELS } from "@brains/plugins";
import { siteBuildRequestContract } from "@brains/contracts";
import {
  createSiteBuilderPlugin,
  type SiteBuilderTestPlugin,
} from "./site-builder-plugin";

// A start, an upgrade included, may bring new renderer code that the input
// fingerprint cannot see; the renderer identity is fresh per process so a
// requested build renders again. Nothing requested one at start, so a
// deployed brain kept serving the site its previous version built. Now every
// environment that already has an output is built again once the brain's
// startup content has settled — never before a queued startup import is in —
// and an environment never built stays untouched.
/**
 * A request that should not come cannot be waited for: give it the time a
 * build request takes to reach the queue, then look.
 */
const longerThanABuildRequestTakes = (): Promise<void> => Bun.sleep(300);

describe("the site builder at start", () => {
  let dir: string;
  let harness: ReturnType<typeof createPluginHarness<SiteBuilderTestPlugin>>;

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), "site-builder-start-"));
    harness = createPluginHarness<SiteBuilderTestPlugin>({
      dataDir: join(dir, "data"),
    });
  });

  afterEach(async () => {
    await harness.reset();
    await rm(dir, { recursive: true, force: true });
  });

  const isSiteBuild = (data: unknown): data is { environment: string } =>
    typeof data === "object" &&
    data !== null &&
    "environment" in data &&
    typeof data.environment === "string";

  const start = async (
    expected: number,
    options: { settle: boolean } = { settle: true },
  ): Promise<string[]> => {
    const plugin = createSiteBuilderPlugin({
      productionOutputDir: join(dir, "site-production"),
      previewOutputDir: join(dir, "site-preview"),
      autoRebuild: false,
    });
    await harness.installPlugin(plugin);
    await plugin.ready();
    if (options.settle) {
      await harness.sendMessage(SYSTEM_CHANNELS.startupContentSettled, {});
    }
    const queue = harness.getMockShell().getJobQueueService();
    const environments = async (): Promise<string[]> =>
      (await queue.getActiveJobs())
        .filter((job) => job.type.endsWith(":site-build"))
        .map((job) =>
          typeof job.data === "string" ? JSON.parse(job.data) : job.data,
        )
        .filter(isSiteBuild)
        .map((data) => data.environment)
        .sort();
    // The request is debounced: give it its leading edge.
    await waitUntil(
      async () => (await environments()).length >= expected,
      "the start to request its builds",
      { timeoutMs: 2_000 },
    ).catch(() => undefined);
    return environments();
  };

  it("requests nothing when no environment has been built yet", async () => {
    expect(await start(0)).toEqual([]);
  });

  it("builds the production site again when one exists", async () => {
    await mkdir(join(dir, "site-production"), { recursive: true });
    await writeFile(
      join(dir, "site-production", "index.html"),
      "<html></html>",
    );
    expect(await start(1)).toEqual(["production"]);
  });

  it("waits for startup content to settle before building", async () => {
    await mkdir(join(dir, "site-production"), { recursive: true });
    await writeFile(
      join(dir, "site-production", "index.html"),
      "<html></html>",
    );
    expect(await start(1, { settle: false })).toEqual([]);
    await harness.sendMessage(SYSTEM_CHANNELS.startupContentSettled, {});
    const queue = harness.getMockShell().getJobQueueService();
    await waitUntil(
      async () =>
        (await queue.getActiveJobs()).some((job) =>
          job.type.endsWith(":site-build"),
        ),
      "the settled content to request the build",
    );
  });

  it("builds every environment that has an output", async () => {
    for (const env of ["site-production", "site-preview"]) {
      await mkdir(join(dir, env), { recursive: true });
      await writeFile(join(dir, env, "index.html"), "<html></html>");
    }
    expect(await start(2)).toEqual(["preview", "production"]);
  });

  // A startup import with one file it could not read never settles the
  // startup content, so production kept the pages the previous version built
  // while preview, which builds on content changes, moved on. The renderer
  // changed all the same: the outputs are built again from what is stored.
  it("builds every environment that has an output when the startup import failed", async () => {
    for (const env of ["site-production", "site-preview"]) {
      await mkdir(join(dir, env), { recursive: true });
      await writeFile(join(dir, env, "index.html"), "<html></html>");
    }
    expect(await start(0, { settle: false })).toEqual([]);
    await harness.sendMessage(SYSTEM_CHANNELS.initialSyncCompleted, {
      success: false,
      error: "1 file could not be imported",
    });
    const queue = harness.getMockShell().getJobQueueService();
    await waitUntil(
      async () =>
        (await queue.getActiveJobs()).filter((job) =>
          job.type.endsWith(":site-build"),
        ).length === 2,
      "the failed import to request both builds",
    );
  });

  it("waits for the settled content after a startup import that succeeded", async () => {
    await mkdir(join(dir, "site-production"), { recursive: true });
    await writeFile(
      join(dir, "site-production", "index.html"),
      "<html></html>",
    );
    expect(await start(0, { settle: false })).toEqual([]);
    await harness.sendMessage(SYSTEM_CHANNELS.initialSyncCompleted, {
      success: true,
    });
    await longerThanABuildRequestTakes();
    const queue = harness.getMockShell().getJobQueueService();
    expect(
      (await queue.getActiveJobs()).filter((job) =>
        job.type.endsWith(":site-build"),
      ),
    ).toHaveLength(0);
  });

  // A page can render from runtime state that is not an entity, such as
  // whether the homepage offers the guest Ask box. Builds follow entity
  // changes, so when that state changes its owner asks for a build instead.
  it("builds every environment that has an output again when asked", async () => {
    for (const env of ["site-production", "site-preview"]) {
      await mkdir(join(dir, env), { recursive: true });
      await writeFile(join(dir, env, "index.html"), "<html></html>");
    }
    expect(await start(0, { settle: false })).toEqual([]);
    await harness.sendMessage(siteBuildRequestContract.name, {
      reason: "guest chat switched on",
    });
    const queue = harness.getMockShell().getJobQueueService();
    await waitUntil(
      async () =>
        (await queue.getActiveJobs()).filter((job) =>
          job.type.endsWith(":site-build"),
        ).length === 2,
      "the request to build both environments",
    );
  });
});
