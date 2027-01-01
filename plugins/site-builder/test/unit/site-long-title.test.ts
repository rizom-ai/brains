import { afterEach, describe, expect, it } from "bun:test";
import { mkdir, mkdtemp, rm, utimes, writeFile } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";
import type { StudioWorkspaceActor } from "@brains/plugins";
import {
  createPluginHarness,
  recordStudioWorkspaces,
} from "@brains/plugins/test";
import { SITE_BUILD_MANIFEST_FILE } from "../../src/lib/site-build-artifact-manifest";
import {
  createSiteBuilderPlugin,
  type SiteBuilderTestPlugin,
} from "../site-builder-plugin";
import { createTestConfig } from "../test-helpers";

const admin: StudioWorkspaceActor = {
  interfaceType: "studio",
  userId: "operator",
  actor: { kind: "user", userId: "operator" },
  userPermissionLevel: "admin",
  visibilityScope: "restricted",
  isAnchor: true,
};

const directories: string[] = [];

afterEach(async () => {
  for (const path of directories.splice(0))
    await rm(path, { recursive: true, force: true });
});

/** A live site, published before anything in this test was written. */
async function publishedSite(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "site-long-title-"));
  directories.push(root);
  const output = join(root, "site-production");
  await mkdir(output, { recursive: true });
  const manifest = join(output, SITE_BUILD_MANIFEST_FILE);
  await writeFile(
    manifest,
    JSON.stringify({
      version: 1,
      buildId: "generation-1",
      environment: "production",
      routes: [{ routeId: "home", urlPath: "/", outputFile: "index.html" }],
      files: [],
      images: {},
      staticAssets: [],
      publicAssets: [],
      scripts: { global: [], byRoute: {} },
      warnings: [],
    }),
  );
  const published = new Date("2026-07-01T00:00:00Z");
  await utimes(manifest, published, published);
  return output;
}

describe("the Site page, however long a title is", () => {
  it("opens with a change whose title is longer than 120 characters, and links to it", async () => {
    const harness = createPluginHarness<SiteBuilderTestPlugin>();
    const studio = recordStudioWorkspaces(harness.getMockShell(), {
      host: () => "/studio/workspaces/site",
    });
    const plugin = createSiteBuilderPlugin(
      createTestConfig({ productionOutputDir: await publishedSite() }),
    );
    await harness.installPlugin(plugin);
    await plugin.ready();

    const title = `${"How the harbor team plans its week ".repeat(4)}now`;
    const id = title.toLowerCase().replaceAll(" ", "-");
    expect(id.length).toBeGreaterThan(120);
    harness.addEntities([
      {
        id,
        entityType: "post",
        content: title,
        metadata: { title },
        created: "2026-07-10T00:00:00.000Z",
        updated: "2026-07-10T00:00:00.000Z",
      },
    ]);

    const page = JSON.stringify(
      await studio.registered.at(-1)?.dataProvider(admin),
    );
    expect(page).toContain('"id":"site-changes"');
    expect(page).toContain(`"entityType":"post","id":"${id}"`);
    await harness.reset();
  });
});
