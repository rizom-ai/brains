import { createTestPipelineContext } from "../pipeline-context";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  mock,
  spyOn,
} from "bun:test";
import { createTestEntity } from "@brains/entity-service/test";
import { createHash } from "crypto";
import {
  siteBuildStagingContract,
  siteEdgePurgeContract,
} from "@brains/contracts";
import { promises as fs } from "fs";
import { tmpdir } from "os";
import { dirname, join } from "path";
import type { BuildPipelineContext } from "../../src/lib/build-pipeline-context";
import { runSiteBuild } from "../../src/lib/run-site-build";
import type { StaticSiteBuilderFactory } from "../../src/lib/static-site-builder";
import type { SiteBuildContext } from "@brains/site-engine";
import {
  createTestSiteBuildOutputLifecycle,
  TestLayout,
} from "../test-helpers";

function createPipelineContext(): BuildPipelineContext {
  return createTestPipelineContext().pipeline;
}

// The real builder writes the prepared static assets (the default icon among
// them) before anything can fail late; the mocks do the same, so the output
// commit finds every asset the build declared.
/** Every path under a directory, sorted: what a build left behind. */
async function listTree(directory: string): Promise<string[]> {
  const entries = await fs.readdir(directory, { recursive: true });
  return entries.map(String).sort();
}

async function writeStaticAssets(
  context: SiteBuildContext,
  outputDir: string,
): Promise<void> {
  for (const [path, content] of Object.entries(
    context.preparedBuild.staticAssets,
  )) {
    const file = join(outputDir, path.replace(/^\//, ""));
    await fs.mkdir(dirname(file), { recursive: true });
    await fs.writeFile(file, content);
  }
}

describe("runSiteBuild transactional output", () => {
  let testDir: string;
  let outputDir: string;

  beforeEach(async () => {
    testDir = await fs.mkdtemp(join(tmpdir(), "run-site-build-transaction-"));
    outputDir = join(testDir, "site-preview");
  });

  afterEach(async () => {
    await fs.rm(testDir, { recursive: true, force: true });
  });

  it("keeps the last successful output active after a late renderer failure", async () => {
    const successfulFactory: StaticSiteBuilderFactory = (options) => ({
      clean: mock(async () => undefined),
      build: mock(async (context: SiteBuildContext) => {
        await writeStaticAssets(context, options.outputDir);
        await fs.mkdir(join(options.outputDir, "styles"), { recursive: true });
        await fs.writeFile(
          join(options.outputDir, "index.html"),
          "stable output",
        );
        await fs.writeFile(
          join(options.outputDir, "styles/main.css"),
          "body{}",
        );
      }),
    });
    const buildOptions = {
      environment: "preview" as const,
      outputDir,
      sharedImagesDir: join(testDir, "images"),
      enableContentGeneration: false,
      cleanBeforeBuild: true,
      siteConfig: {
        title: "Transactional Site",
        description: "Transactional fixture",
      },
      siteUrl: "https://transaction.example",
      layouts: { default: TestLayout },
    };

    const firstResult = await runSiteBuild({
      buildOptions,
      progress: undefined,
      pipelineContext: createPipelineContext(),
      staticSiteBuilderFactory: successfulFactory,
      signal: new AbortController().signal,
    });

    expect(firstResult.success).toBe(true);
    expect(await fs.readFile(join(outputDir, "index.html"), "utf8")).toBe(
      "stable output",
    );
    expect(await fs.readFile(join(outputDir, "robots.txt"), "utf8")).toContain(
      "Sitemap: https://transaction.example/sitemap.xml",
    );
    expect(
      await fs.readFile(join(outputDir, ".site-build-manifest.json"), "utf8"),
    ).toContain('"kind": "seo"');

    const failingFactory: StaticSiteBuilderFactory = (options) => ({
      clean: mock(async () => undefined),
      build: mock(async (context: SiteBuildContext) => {
        await writeStaticAssets(context, options.outputDir);
        await fs.writeFile(
          join(options.outputDir, "index.html"),
          "partial replacement",
        );
        throw new Error("late renderer failure");
      }),
    });
    const failedResult = await runSiteBuild({
      buildOptions,
      progress: undefined,
      pipelineContext: createPipelineContext(),
      staticSiteBuilderFactory: failingFactory,
      signal: new AbortController().signal,
    });

    expect(failedResult).toMatchObject({
      success: false,
      errors: [
        "[build-failed] Site build process failed: late renderer failure",
      ],
    });
    expect(await fs.readFile(join(outputDir, "index.html"), "utf8")).toBe(
      "stable output",
    );

    const invalidFactory: StaticSiteBuilderFactory = (options) => ({
      clean: mock(async () => undefined),
      build: mock(async (context: SiteBuildContext) => {
        await writeStaticAssets(context, options.outputDir);
        await fs.writeFile(
          join(options.outputDir, "index.html"),
          "unvalidated replacement",
        );
      }),
    });
    const invalidResult = await runSiteBuild({
      buildOptions,
      progress: undefined,
      pipelineContext: createPipelineContext(),
      staticSiteBuilderFactory: invalidFactory,
      signal: new AbortController().signal,
    });

    expect(invalidResult).toMatchObject({
      success: false,
      errors: [
        "[output-commit-failed] Site output commit failed: Expected CSS artifact is missing: styles/main.css",
      ],
      diagnostics: [expect.objectContaining({ code: "output-commit-failed" })],
    });
    expect(await fs.readFile(join(outputDir, "index.html"), "utf8")).toBe(
      "stable output",
    );
    expect((await fs.lstat(outputDir)).isSymbolicLink()).toBe(true);
    const generations = await fs.readdir(
      join(testDir, ".site-builds", "preview"),
    );
    expect(generations).toHaveLength(1);
  });

  it("publishes nothing new when the site input fingerprint is unchanged", async () => {
    let renderCount = 0;
    const factory: StaticSiteBuilderFactory = (options) => ({
      clean: mock(async () => undefined),
      build: mock(async (context: SiteBuildContext) => {
        await writeStaticAssets(context, options.outputDir);
        renderCount += 1;
        await fs.mkdir(join(options.outputDir, "styles"), { recursive: true });
        await fs.writeFile(join(options.outputDir, "index.html"), "stable");
        await fs.writeFile(
          join(options.outputDir, "styles/main.css"),
          "body{}",
        );
      }),
    });
    const buildOptions = {
      environment: "preview" as const,
      outputDir,
      sharedImagesDir: join(testDir, "images"),
      enableContentGeneration: false,
      cleanBeforeBuild: true,
      siteConfig: {
        title: "Fingerprint Site",
        description: "Fingerprint fixture",
      },
      siteUrl: "https://fingerprint.example",
      layouts: { default: TestLayout },
    };

    const first = await runSiteBuild({
      buildOptions,
      progress: undefined,
      pipelineContext: createPipelineContext(),
      staticSiteBuilderFactory: factory,
      signal: new AbortController().signal,
    });
    const manifestPath = join(outputDir, ".site-build-manifest.json");
    const published = await fs.readFile(manifestPath, "utf8");
    const generations = await listTree(testDir);
    const second = await runSiteBuild({
      buildOptions,
      progress: undefined,
      pipelineContext: createPipelineContext(),
      staticSiteBuilderFactory: factory,
      signal: new AbortController().signal,
    });

    expect(first.success).toBe(true);
    expect(second).toMatchObject({ success: true, skipped: true });
    // Pages are rendered as they are prepared, so the second build renders
    // into staging; its output is discarded and the first stays published.
    expect(renderCount).toBe(2);
    expect(await fs.readFile(manifestPath, "utf8")).toBe(published);
    expect(await listTree(testDir)).toEqual(generations);
    expect(
      JSON.parse(
        await fs.readFile(join(outputDir, ".site-build-manifest.json"), "utf8"),
      ).inputFingerprint,
    ).toMatch(/^[a-f0-9]{64}$/);
  });

  it("publishes unchanged inputs again when asked to", async () => {
    const factory: StaticSiteBuilderFactory = (options) => ({
      clean: mock(async () => undefined),
      build: mock(async (context: SiteBuildContext) => {
        await writeStaticAssets(context, options.outputDir);
        await fs.mkdir(join(options.outputDir, "styles"), { recursive: true });
        await fs.writeFile(join(options.outputDir, "index.html"), "stable");
        await fs.writeFile(
          join(options.outputDir, "styles/main.css"),
          "body{}",
        );
      }),
    });
    const buildOptions = {
      environment: "preview" as const,
      outputDir,
      sharedImagesDir: join(testDir, "images"),
      enableContentGeneration: false,
      cleanBeforeBuild: true,
      siteConfig: { title: "Retried Site", description: "Retry fixture" },
      siteUrl: "https://retried.example",
      layouts: { default: TestLayout },
    };
    const build = (
      publishUnchanged: boolean,
    ): ReturnType<typeof runSiteBuild> =>
      runSiteBuild({
        buildOptions: { ...buildOptions, publishUnchanged },
        progress: undefined,
        pipelineContext: createPipelineContext(),
        staticSiteBuilderFactory: factory,
        signal: new AbortController().signal,
      });

    await build(false);
    const before = await fs.readlink(outputDir);
    const republished = await build(true);

    expect(republished.success).toBe(true);
    expect(republished.skipped).not.toBe(true);
    expect(await fs.readlink(outputDir)).not.toBe(before);
  });

  it("renders again after a restart, which may bring new renderer code", async () => {
    let renderCount = 0;
    const factory: StaticSiteBuilderFactory = (options) => ({
      clean: mock(async () => undefined),
      build: mock(async (context: SiteBuildContext) => {
        await writeStaticAssets(context, options.outputDir);
        renderCount += 1;
        await fs.mkdir(join(options.outputDir, "styles"), { recursive: true });
        await fs.writeFile(join(options.outputDir, "index.html"), "stable");
        await fs.writeFile(
          join(options.outputDir, "styles/main.css"),
          "body{}",
        );
      }),
    });
    const buildOptions = {
      environment: "preview" as const,
      outputDir,
      sharedImagesDir: join(testDir, "images"),
      enableContentGeneration: false,
      cleanBeforeBuild: true,
      siteConfig: {
        title: "Upgraded Site",
        description: "Upgrade fixture",
      },
      siteUrl: "https://upgrade.example",
      layouts: { default: TestLayout },
    };
    const buildIn = (
      rendererIdentity: string,
    ): ReturnType<typeof runSiteBuild> =>
      runSiteBuild({
        buildOptions,
        progress: undefined,
        pipelineContext: createPipelineContext(),
        staticSiteBuilderFactory: factory,
        signal: new AbortController().signal,
        rendererIdentity,
      });

    const beforeUpgrade = await buildIn("process-before-upgrade");
    const afterUpgrade = await buildIn("process-after-upgrade");

    expect(beforeUpgrade.success).toBe(true);
    expect(afterUpgrade.success).toBe(true);
    expect(afterUpgrade.skipped).not.toBe(true);
    expect(renderCount).toBe(2);
  });

  it("treats the bounded output commit section as non-interruptible", async () => {
    const controller = new AbortController();
    const lifecycle = createTestSiteBuildOutputLifecycle();
    const commit = lifecycle.commit;
    lifecycle.commit = async (options): ReturnType<typeof commit> => {
      controller.abort(new Error("cancel arrived during commit"));
      return commit(options);
    };
    const result = await runSiteBuild({
      buildOptions: {
        environment: "preview",
        outputDir,
        sharedImagesDir: join(testDir, "images"),
        enableContentGeneration: false,
        cleanBeforeBuild: true,
        siteConfig: {
          title: "Commit Site",
          description: "Commit fixture",
        },
        siteUrl: undefined,
        layouts: { default: TestLayout },
      },
      progress: undefined,
      pipelineContext: createPipelineContext(),
      staticSiteBuilderFactory: () => ({
        clean: mock(async () => undefined),
        build: mock(async () => undefined),
      }),
      outputLifecycle: lifecycle,
      signal: controller.signal,
    });

    expect(result).toMatchObject({ success: true });
    expect(result.cancelled).toBeUndefined();
  });

  it("cleans cancelled staging without replacing the active generation", async () => {
    const buildOptions = {
      environment: "preview" as const,
      outputDir,
      sharedImagesDir: join(testDir, "images"),
      enableContentGeneration: false,
      cleanBeforeBuild: true,
      siteConfig: {
        title: "Cancellation Site",
        description: "Cancellation fixture",
      },
      siteUrl: "https://cancellation.example",
      layouts: { default: TestLayout },
    };
    const successfulFactory: StaticSiteBuilderFactory = (options) => ({
      clean: mock(async () => undefined),
      build: mock(async (context: SiteBuildContext) => {
        await writeStaticAssets(context, options.outputDir);
        await fs.mkdir(join(options.outputDir, "styles"), { recursive: true });
        await fs.writeFile(join(options.outputDir, "index.html"), "stable");
        await fs.writeFile(
          join(options.outputDir, "styles/main.css"),
          "body{}",
        );
      }),
    });
    expect(
      (
        await runSiteBuild({
          buildOptions,
          progress: undefined,
          pipelineContext: createPipelineContext(),
          staticSiteBuilderFactory: successfulFactory,
          signal: new AbortController().signal,
        })
      ).success,
    ).toBe(true);

    const controller = new AbortController();
    const cancellingFactory: StaticSiteBuilderFactory = (options) => ({
      clean: mock(async () => undefined),
      build: mock(async (_context, _onProgress, signal) => {
        await fs.writeFile(join(options.outputDir, "index.html"), "partial");
        controller.abort(new Error("operator cancelled build"));
        signal.throwIfAborted();
      }),
    });
    const cancelled = await runSiteBuild({
      buildOptions,
      progress: undefined,
      pipelineContext: createPipelineContext(),
      staticSiteBuilderFactory: cancellingFactory,
      signal: controller.signal,
    });

    expect(cancelled).toMatchObject({
      success: false,
      cancelled: true,
      errors: [
        "[build-cancelled] Site build cancelled: operator cancelled build",
      ],
      diagnostics: [expect.objectContaining({ code: "build-cancelled" })],
    });
    expect(await fs.readFile(join(outputDir, "index.html"), "utf8")).toBe(
      "stable",
    );
    expect(
      await fs.readdir(join(testDir, ".site-builds", "preview")),
    ).toHaveLength(1);
  });

  it("reports a staged SEO write failure as a build failure, not a commit failure", async () => {
    // SEO artifacts are written into staging, before the generation is
    // validated or published, so a failure there has not reached the commit.
    const buildOptions = {
      environment: "preview" as const,
      outputDir,
      sharedImagesDir: join(testDir, "images"),
      enableContentGeneration: false,
      cleanBeforeBuild: true,
      siteConfig: {
        title: "Transactional Site",
        description: "Transactional fixture",
      },
      siteUrl: "https://seo.example",
      layouts: { default: TestLayout },
    };
    const successfulFactory: StaticSiteBuilderFactory = (options) => ({
      clean: mock(async () => undefined),
      build: mock(async (context: SiteBuildContext) => {
        await writeStaticAssets(context, options.outputDir);
        await fs.mkdir(join(options.outputDir, "styles"), { recursive: true });
        await fs.writeFile(join(options.outputDir, "index.html"), "stable");
        await fs.writeFile(
          join(options.outputDir, "styles/main.css"),
          "body{}",
        );
      }),
    });

    expect(
      (
        await runSiteBuild({
          buildOptions,
          progress: undefined,
          pipelineContext: createPipelineContext(),
          staticSiteBuilderFactory: successfulFactory,
          signal: new AbortController().signal,
        })
      ).success,
    ).toBe(true);

    // Occupying the robots.txt path with a directory makes the staged write
    // fail with EISDIR through the real code path.
    const blockingFactory: StaticSiteBuilderFactory = (options) => ({
      clean: mock(async () => undefined),
      build: mock(async (context: SiteBuildContext) => {
        await writeStaticAssets(context, options.outputDir);
        await fs.mkdir(join(options.outputDir, "styles"), { recursive: true });
        await fs.writeFile(join(options.outputDir, "index.html"), "blocked");
        await fs.writeFile(
          join(options.outputDir, "styles/main.css"),
          "body{}",
        );
        await fs.mkdir(join(options.outputDir, "robots.txt"), {
          recursive: true,
        });
      }),
    });
    const result = await runSiteBuild({
      buildOptions,
      progress: undefined,
      pipelineContext: createPipelineContext(),
      staticSiteBuilderFactory: blockingFactory,
      signal: new AbortController().signal,
    });

    expect(result.success).toBe(false);
    expect(result.diagnostics).toEqual([
      expect.objectContaining({ code: "build-failed" }),
    ]);
    expect(await fs.readFile(join(outputDir, "index.html"), "utf8")).toBe(
      "stable",
    );
    expect(
      await fs.readdir(join(testDir, ".site-builds", "preview")),
    ).toHaveLength(1);
  });

  it("fails the build when a staging subscriber reports a failed artifact", async () => {
    // Staging artifacts are produced by broadcast subscribers, and the message
    // bus swallows their errors. Without a reported failure the generation
    // would publish with the artifact missing and still report success.
    const buildOptions = {
      environment: "preview" as const,
      outputDir,
      sharedImagesDir: join(testDir, "images"),
      enableContentGeneration: false,
      cleanBeforeBuild: true,
      siteConfig: {
        title: "Transactional Site",
        description: "Transactional fixture",
      },
      siteUrl: "https://staging.example",
      layouts: { default: TestLayout },
    };
    const successfulFactory: StaticSiteBuilderFactory = (options) => ({
      clean: mock(async () => undefined),
      build: mock(async (context: SiteBuildContext) => {
        await writeStaticAssets(context, options.outputDir);
        await fs.mkdir(join(options.outputDir, "styles"), { recursive: true });
        await fs.writeFile(join(options.outputDir, "index.html"), "stable");
        await fs.writeFile(
          join(options.outputDir, "styles/main.css"),
          "body{}",
        );
      }),
    });

    expect(
      (
        await runSiteBuild({
          buildOptions,
          progress: undefined,
          pipelineContext: createPipelineContext(),
          staticSiteBuilderFactory: successfulFactory,
          signal: new AbortController().signal,
        })
      ).success,
    ).toBe(true);

    const baseContext = createPipelineContext();
    const reportingContext: BuildPipelineContext = {
      ...baseContext,
      services: {
        ...baseContext.services,
        command: async (contract, payload) => {
          if (contract.name === siteBuildStagingContract.name) {
            // Checked rather than asserted: the staging payload carries a
            // callback, and a build that stopped supplying one would otherwise
            // fail here with "not a function" rather than saying so.
            if (typeof payload !== "object" || payload === null) {
              throw new Error("Expected a staging payload object");
            }
            const reportFailure = Reflect.get(payload, "reportFailure");
            if (typeof reportFailure !== "function") {
              throw new Error("Staging payload carried no reportFailure");
            }
            reportFailure("RSS feed generation failed: ENOENT");
          }
          return baseContext.services.command(contract, payload);
        },
      },
    };

    const result = await runSiteBuild({
      buildOptions,
      progress: undefined,
      pipelineContext: reportingContext,
      staticSiteBuilderFactory: successfulFactory,
      signal: new AbortController().signal,
    });

    expect(result).toMatchObject({
      success: false,
      errors: [
        "[staged-artifact-failed] Staged site artifact failed: RSS feed generation failed: ENOENT",
      ],
      diagnostics: [
        expect.objectContaining({ code: "staged-artifact-failed" }),
      ],
    });
    expect(await fs.readFile(join(outputDir, "index.html"), "utf8")).toBe(
      "stable",
    );
    expect(
      await fs.readdir(join(testDir, ".site-builds", "preview")),
    ).toHaveLength(1);
  });

  describe("publishing site generations", () => {
    const stableFactory: StaticSiteBuilderFactory = (options) => ({
      clean: mock(async () => undefined),
      build: mock(async (context: SiteBuildContext) => {
        await writeStaticAssets(context, options.outputDir);
        await fs.mkdir(join(options.outputDir, "styles"), { recursive: true });
        await fs.writeFile(join(options.outputDir, "index.html"), "stable");
        await fs.writeFile(
          join(options.outputDir, "styles/main.css"),
          "body{}",
        );
      }),
    });
    const optionsFor = (
      environment: "preview" | "production",
    ): Parameters<typeof runSiteBuild>[0]["buildOptions"] => ({
      environment,
      outputDir,
      sharedImagesDir: join(testDir, "images"),
      enableContentGeneration: false,
      cleanBeforeBuild: true,
      siteConfig: { title: "Edge Site", description: "Edge fixture" },
      siteUrl: "https://edge.example",
      layouts: { default: TestLayout },
    });
    const purging = (
      purge: () => Promise<void> = async (): Promise<void> => undefined,
    ): { context: BuildPipelineContext; purges: () => number } => {
      const base = createPipelineContext();
      let count = 0;
      return {
        purges: (): number => count,
        context: {
          ...base,
          services: {
            ...base.services,
            command: async (contract, payload): Promise<void> => {
              if (contract.name === siteEdgePurgeContract.name) {
                count += 1;
                return purge();
              }
              return base.services.command(contract, payload);
            },
          },
        },
      };
    };
    const build = (
      environment: "preview" | "production",
      context: BuildPipelineContext,
    ): ReturnType<typeof runSiteBuild> =>
      runSiteBuild({
        buildOptions: optionsFor(environment),
        progress: undefined,
        pipelineContext: context,
        staticSiteBuilderFactory: stableFactory,
        signal: new AbortController().signal,
      });

    it("publishes only live image references, including shared ones, independently of preview", async () => {
      const { context } = purging();
      const reads = context.services.entityService;
      const draft = createTestEntity("post", {
        id: "draft",
        metadata: { status: "draft" },
        content:
          "---\ncoverImageId: cover\nogImageId: card\n---\n![Photo](entity://image/photo) ![Shared](entity://image/shared)",
      });
      const live = createTestEntity("post", {
        id: "live",
        metadata: { status: "published" },
        content: "![Shared](entity://image/shared)",
      });
      const tiny = Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
        "base64",
      );
      const photo = Buffer.from(
        await new Bun.Image(tiny).resize(960, 480).png().bytes(),
      );
      const hash = createHash("sha256")
        .update(photo)
        .digest("hex")
        .slice(0, 16);
      let published = false;
      let shared = tiny;
      spyOn(reads, "getEntityTypes").mockReturnValue(["post", "image"]);
      spyOn(reads, "listEntities").mockImplementation(async ({ options }) =>
        options?.publishedOnly && !published ? [live] : [live, draft],
      );
      spyOn(reads, "getEntity").mockImplementation(
        async ({ entityType, id }) => {
          if (entityType !== "image") return null;
          const bytes = id === "photo" ? photo : shared;
          return createTestEntity("image", {
            id,
            content: `data:image/png;base64,${bytes.toString("base64")}`,
          });
        },
      );
      const previewImages = join(testDir, "images");
      const production = join(testDir, "site-production");
      const images = join(production, "images");
      const names = [
        "card.png",
        "cover.png",
        "photo.png",
        "shared.png",
        `${hash}-480w.webp`,
        `${hash}-960w.webp`,
      ].sort();
      expect((await build("preview", context)).success).toBe(true);
      expect(await listTree(previewImages)).toEqual(names);
      outputDir = production;
      expect((await build("production", context)).success).toBe(true);
      const manifest = join(production, ".site-build-manifest.json");
      expect(await fs.readFile(manifest, "utf8")).not.toContain("photo.png");
      expect(await listTree(images)).toEqual(["shared.png"]);
      published = true;
      expect((await build("production", context)).success).toBe(true);
      expect(await listTree(images)).toEqual(names);
      published = false;
      expect((await build("production", context)).success).toBe(true);
      expect(await listTree(images)).toEqual(["shared.png"]);
      shared = Buffer.from(
        await new Bun.Image(tiny).resize(2, 2).png().bytes(),
      );
      outputDir = join(testDir, "site-preview");
      expect((await build("preview", context)).success).toBe(true);
      expect(await fs.readFile(join(images, "shared.png"))).toEqual(tiny);
      outputDir = production;
      expect((await build("production", context)).success).toBe(true);
      expect(await fs.readFile(join(images, "shared.png"))).toEqual(shared);
    });

    it("asks once, after a production build publishes", async () => {
      const { context, purges } = purging();
      expect((await build("production", context)).success).toBe(true);
      expect(purges()).toBe(1);
    });

    it("does not ask after a preview build", async () => {
      const preview = purging();
      expect((await build("preview", preview.context)).success).toBe(true);
      expect(preview.purges()).toBe(0);
    });

    it("does not ask when nothing new was published", async () => {
      // One context for both: the fingerprint includes its command.
      const { context, purges } = purging();
      await build("production", context);
      expect(await build("production", context)).toMatchObject({
        skipped: true,
      });
      expect(purges()).toBe(1);
    });

    it("keeps a published build a success when the purge fails", async () => {
      const { context, purges } = purging(async () => {
        throw new Error("zone unreachable");
      });
      expect((await build("production", context)).success).toBe(true);
      expect(purges()).toBe(1);
    });
  });
});
