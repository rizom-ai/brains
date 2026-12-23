import { describe, expect, it as bunIt } from "bun:test";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { getErrorMessage } from "@brains/utils/error";
import { z } from "@brains/utils/zod";
import { checkMcpConsumer } from "./helpers/mcp-consumer";
import {
  buildAndPackFixturePackage,
  combinedOutput,
  installPackedConsumer,
  packBuiltPublishable,
  packedCompatibilityEvidenceEnabled,
  packPackages,
  runCommand,
  startCommand,
  stopProcess,
  type StartedCommand,
} from "./helpers/packed-consumer";

const brainPackageDirectory = join(import.meta.dir, "..");
const siteSdkDirectory = join(import.meta.dir, "../../site");
const uiDirectory = join(import.meta.dir, "../../ui");
const publicFixtureRoot = join(import.meta.dir, "fixtures", "public-authoring");
const siteFixture = join(publicFixtureRoot, "site");
// The site reads a record the reading service shares, so it is built with it.
const siteDependencyFixtures = [
  join(publicFixtureRoot, "entity"),
  join(publicFixtureRoot, "service"),
];
const consumerFixture = join(
  import.meta.dir,
  "fixtures",
  "public-authoring-phase4-consumer",
);

const it = bunIt.skipIf(!packedCompatibilityEvidenceEnabled());
const remoteToken = "packed-phase4-static-operator-token-0001";
const runtimeEnv = {
  ...process.env,
  OPENAI_API_KEY: "packed-hermetic-runtime",
  MCP_AUTH_TOKEN: remoteToken,
};

function startRuntime(consumerDirectory: string): StartedCommand {
  return startCommand(["bun", "run", "brain", "start"], consumerDirectory, {
    env: runtimeEnv,
  });
}

async function stopRuntime(runtime: StartedCommand): Promise<string> {
  await stopProcess(runtime.process, 10_000);
  return combinedOutput(await runtime.completed);
}

// Logged once per build that goes on to publish, as its staging is finished.
const publishedBuildMarker = "Generated staged SEO files with";
const unchangedBuildMarker =
  "Skipping site publication because inputs are unchanged";

function markerCount(output: string, marker: string): number {
  return output.split(marker).length - 1;
}

function buildSettlementCount(runtime: StartedCommand): number {
  const output = combinedOutput(runtime.getOutput());
  return (
    markerCount(output, publishedBuildMarker) +
    markerCount(output, unchangedBuildMarker)
  );
}

async function waitForAdditionalBuildSettlement(
  runtime: StartedCommand,
  previousCount: number,
): Promise<void> {
  const deadline = Date.now() + 60_000;
  while (Date.now() < deadline) {
    if (buildSettlementCount(runtime) > previousCount) return;
    await Bun.sleep(250);
  }
  throw new Error(
    `Triggered preview build did not settle\n${combinedOutput(runtime.getOutput())}`,
  );
}

async function waitForBuiltFile(
  path: string,
  expected: string,
  runtime: StartedCommand,
): Promise<string> {
  const deadline = Date.now() + 60_000;
  let diagnostic = "site output was not read";
  while (Date.now() < deadline) {
    try {
      const content = await readFile(path, "utf8");
      diagnostic = content;
      if (content.includes(expected)) return content;
    } catch (error) {
      diagnostic = getErrorMessage(error);
    }
    await Bun.sleep(250);
  }
  throw new Error(
    `Site output ${path} did not contain ${JSON.stringify(expected)}\n${diagnostic}\n--- runtime ---\n${combinedOutput(runtime.getOutput())}`,
  );
}

describe("public authoring Phase 4 packed site contract", () => {
  it("builds every stable site field and public UI component through the running app", async () => {
    const temporaryDirectory = await mkdtemp(
      join(tmpdir(), "public-authoring-phase4-"),
    );
    let runtime: StartedCommand | undefined;
    try {
      const tarballDirectory = join(temporaryDirectory, "tarballs");
      const tarballs = new Map(
        await packPackages(
          [brainPackageDirectory, siteSdkDirectory],
          tarballDirectory,
        ),
      );
      // The site compiles against the library's packed declarations and the
      // brain renders it from the packed build.
      tarballs.set(
        ...(await packBuiltPublishable(uiDirectory, tarballDirectory)),
      );
      for (const fixture of siteDependencyFixtures) {
        tarballs.set(
          ...(await buildAndPackFixturePackage(
            fixture,
            join(temporaryDirectory, "build"),
            tarballDirectory,
            tarballs,
          )),
        );
      }
      const site = await buildAndPackFixturePackage(
        siteFixture,
        join(temporaryDirectory, "build"),
        tarballDirectory,
        tarballs,
      );
      tarballs.set(...site);

      const consumerDirectory = join(temporaryDirectory, "consumer");
      await installPackedConsumer(consumerFixture, consumerDirectory, tarballs);

      const generatedSourceDirectory = join(consumerDirectory, "generated");
      await runCommand(
        [
          "bun",
          "run",
          "brain",
          "init",
          "generated",
          "--recipe",
          "professional",
        ],
        consumerDirectory,
        { env: runtimeEnv, timeoutMs: 90_000 },
      );
      const generatedSite = await readFile(
        join(generatedSourceDirectory, "src/site.example.tsx"),
        "utf8",
      );
      expect(generatedSite).toContain('from "@rizom/site"');
      expect(generatedSite).toContain("export default defineSite");

      const generatedConsumerDirectory = join(
        temporaryDirectory,
        "generated-consumer",
      );
      await installPackedConsumer(
        generatedSourceDirectory,
        generatedConsumerDirectory,
        tarballs,
      );
      await runCommand(
        ["bun", "x", "tsc", "--noEmit"],
        generatedConsumerDirectory,
        { timeoutMs: 120_000 },
      );

      runtime = startRuntime(consumerDirectory);
      await runtime.waitForOutput("Brain worker runtime ready", 60_000);

      await runtime.waitForOutput(publishedBuildMarker, 60_000);
      await checkMcpConsumer(
        consumerDirectory,
        "http://127.0.0.1:8085",
        remoteToken,
        "debug",
      );
      const settledBuilds = buildSettlementCount(runtime);
      try {
        await runCommand(
          [
            "bun",
            "run",
            "brain",
            "site-builder_act",
            "--action",
            "build-preview",
            "--items",
            "[{}]",
            "--remote",
            "http://127.0.0.1:8085",
            "--token",
            remoteToken,
          ],
          consumerDirectory,
          { env: runtimeEnv, timeoutMs: 90_000 },
        );
      } catch (error) {
        throw new Error(
          `${getErrorMessage(error)}\n--- runtime ---\n${combinedOutput(runtime.getOutput())}`,
          { cause: error },
        );
      }
      await waitForAdditionalBuildSettlement(runtime, settledBuilds);

      const outputDirectory = join(consumerDirectory, "dist", "site-preview");
      const html = await waitForBuiltFile(
        join(outputDirectory, "index.html"),
        "Read with intention",
        runtime,
      );
      expect(html).toContain("Reading library");
      expect(html).toContain("Saved pages and their digests");
      expect(html).toContain('class="hero"');
      expect(html).toContain("application/ld+json");
      expect(html).toContain("CollectionPage");

      // The shelf is drawn from the site's own data source, which renders its
      // own heading here: this brain installs neither package it reads.
      // The shelf renders with the packed @rizom/brain-ui components.
      expect(html).toContain("On the shelf");
      expect(html).toContain(
        '<a href="https://example.com/maintenance" class="hover:text-brand">The maintenance of things</a>',
      );
      expect(html).toContain("Saved March 14, 2026");
      expect(html).toContain(">infrastructure</span>");
      expect(html).toContain("<strong>slowly</strong>");
      expect(html).toContain('class="prose prose-lg');

      const css = await readFile(
        join(outputDirectory, "styles/main.css"),
        "utf8",
      );
      // The packed Brain runs its bundled Tailwind in production mode, which
      // minifies; the declarations are what the site asked for either way.
      expect(css).toMatch(/max-width:\s*48rem/);
      expect(css).toMatch(/letter-spacing:\s*0?\.12em/);
      // The components' utilities reach the build's stylesheet.
      expect(css).toContain(".prose-lg");

      const installedSite = z
        .looseObject({ exports: z.record(z.string(), z.unknown()) })
        .parse(
          JSON.parse(
            await readFile(
              join(consumerDirectory, "node_modules/@rizom/site/package.json"),
              "utf8",
            ),
          ),
        );
      expect(Object.keys(installedSite.exports)).toEqual(["."]);
      const installedUi = z
        .looseObject({
          license: z.string(),
          exports: z.record(z.string(), z.unknown()),
          dependencies: z.record(z.string(), z.string()),
        })
        .parse(
          JSON.parse(
            await readFile(
              join(
                consumerDirectory,
                "node_modules/@rizom/brain-ui/package.json",
              ),
              "utf8",
            ),
          ),
        );
      expect(installedUi.license).toBe("Apache-2.0");
      expect(Object.keys(installedUi.exports)).toEqual(["."]);
      expect(
        Object.keys(installedUi.dependencies).filter((name) =>
          name.startsWith("@brains/"),
        ),
      ).toEqual([]);

      const robots = await readFile(
        join(outputDirectory, "robots.txt"),
        "utf8",
      );
      expect(robots).toBe("User-agent: *\nAllow: /\n");

      const shutdown = await stopRuntime(runtime);
      runtime = undefined;
      expect(shutdown).not.toContain("missed its worker heartbeat");
      expect(shutdown).not.toContain("api.openai.com");
    } finally {
      if (runtime) await stopRuntime(runtime);
      await rm(temporaryDirectory, { recursive: true, force: true });
    }
  }, 240_000);
});
