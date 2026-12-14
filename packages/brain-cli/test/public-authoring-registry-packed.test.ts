import { expect, it } from "bun:test";
import { mkdtemp, readFile, readdir, rm, writeFile } from "node:fs/promises";
import { checkMcpConsumer } from "./helpers/mcp-consumer";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { z } from "@brains/utils/zod";
import {
  buildAndPackFixturePackage,
  combinedOutput,
  installPackedConsumer,
  registryEvidenceEnabled,
  runCommand,
  startCommand,
  stopProcess,
  type RegistryPackageVersions,
} from "./helpers/packed-consumer";

const publicFixtureRoot = join(import.meta.dir, "fixtures", "public-authoring");
const consumerFixture = join(
  import.meta.dir,
  "fixtures",
  "public-authoring-registry-consumer",
);
const runRegistryEvidence = registryEvidenceEnabled();
const exactVersionPattern = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/u;
const originalAuthoringBrainPeerRange = ">=0.2.0-alpha.272 <0.3.0";
const accountSettingsBrainPeerRange = ">=0.2.0-alpha.304 <0.3.0";
const operatorCompositionBrainPeerRange = ">=0.2.0-alpha.339 <0.3.0";

function requiredVersion(variable: string, pattern: RegExp): string {
  const value = process.env[variable];
  if (!value || !exactVersionPattern.test(value) || !pattern.test(value)) {
    throw new Error(
      `${variable} must name one exact nominated version matching ${pattern}`,
    );
  }
  return value;
}

async function packageManifest(
  consumerDirectory: string,
  packageName: string,
): Promise<Record<string, unknown>> {
  return z
    .record(z.string(), z.unknown())
    .parse(
      JSON.parse(
        await readFile(
          join(consumerDirectory, "node_modules", packageName, "package.json"),
          "utf8",
        ),
      ),
    );
}

async function declarationText(directory: string): Promise<string> {
  const entries = await readdir(directory, { recursive: true });
  const declarations = entries.filter((entry) => entry.endsWith(".d.ts"));
  return (
    await Promise.all(
      declarations.map((entry) => readFile(join(directory, entry), "utf8")),
    )
  ).join("\n");
}

it.skipIf(!runRegistryEvidence)(
  "packs all eight authoring packages against one nominated published alpha",
  async () => {
    const brainVersion = requiredVersion(
      "RIZOM_PUBLIC_API_BRAIN_VERSION",
      /^0\.2\.0-alpha\.\d+$/u,
    );
    const siteVersion = requiredVersion(
      "RIZOM_PUBLIC_API_SITE_VERSION",
      /^0\.2\.0(?:-alpha\.\d+)?$/u,
    );
    // The component library versions with the brain: one release names both.
    const registryVersions: RegistryPackageVersions = {
      "@rizom/brain": brainVersion,
      "@rizom/brain-ui": brainVersion,
      "@rizom/site": siteVersion,
    };
    const temporaryDirectory = await mkdtemp(
      join(tmpdir(), "public-authoring-registry-"),
    );

    try {
      const tarballDirectory = join(temporaryDirectory, "tarballs");
      const stagingDirectory = join(temporaryDirectory, "build");
      const tarballs = new Map<string, string>();
      for (const fixtureName of [
        "entity",
        "service",
        "site",
        "interface",
        "message-interface",
        "brain-definition",
        "operator-surface",
        "account-settings-interface",
      ]) {
        const fixtureDirectory = join(publicFixtureRoot, fixtureName);
        const fixtureManifest = z
          .looseObject({
            peerDependencies: z.record(z.string(), z.string()).optional(),
          })
          .parse(
            JSON.parse(
              await readFile(join(fixtureDirectory, "package.json"), "utf8"),
            ),
          );
        const expectedBrainPeer =
          fixtureName === "operator-surface"
            ? operatorCompositionBrainPeerRange
            : fixtureName === "account-settings-interface"
              ? accountSettingsBrainPeerRange
              : originalAuthoringBrainPeerRange;
        expect(fixtureManifest.peerDependencies?.["@rizom/brain"]).toBe(
          expectedBrainPeer,
        );
        expect(Bun.semver.satisfies(brainVersion, expectedBrainPeer)).toBe(
          true,
        );
        const packed = await buildAndPackFixturePackage(
          fixtureDirectory,
          stagingDirectory,
          tarballDirectory,
          tarballs,
          registryVersions,
        );
        tarballs.set(...packed);
      }
      expect(tarballs.size).toBe(8);

      const consumerDirectory = join(temporaryDirectory, "consumer");
      await installPackedConsumer(
        consumerFixture,
        consumerDirectory,
        tarballs,
        registryVersions,
      );

      const brainManifest = await packageManifest(
        consumerDirectory,
        "@rizom/brain",
      );
      const siteManifest = await packageManifest(
        consumerDirectory,
        "@rizom/site",
      );
      expect(brainManifest["version"]).toBe(brainVersion);
      expect(brainManifest["license"]).toBe("AGPL-3.0-only");
      expect(siteManifest["version"]).toBe(siteVersion);
      expect(siteManifest["license"]).toBe("Apache-2.0");
      const uiManifest = await packageManifest(
        consumerDirectory,
        "@rizom/brain-ui",
      );
      expect(uiManifest["version"]).toBe(brainVersion);
      expect(uiManifest["license"]).toBe("Apache-2.0");
      expect(
        await declarationText(
          join(consumerDirectory, "node_modules", "@rizom", "brain-ui", "dist"),
        ),
      ).not.toContain('from "@brains/');
      expect(brainManifest["exports"]).not.toHaveProperty("./site");

      const brainDeclarations = await declarationText(
        join(consumerDirectory, "node_modules", "@rizom", "brain", "dist"),
      );
      expect(brainDeclarations).not.toContain('from "@brains/');
      const siteDeclarations = await readFile(
        join(
          consumerDirectory,
          "node_modules",
          "@rizom",
          "site",
          "dist",
          "index.d.ts",
        ),
        "utf8",
      );
      expect(siteDeclarations).toContain("defineSite");
      expect(siteDeclarations).toContain("defineSection");
      expect(siteDeclarations).not.toContain("RizomFrameProps");

      await runCommand(["bun", "run", "import-smoke.ts"], consumerDirectory);
      const startup = await runCommand(
        ["bun", "run", "brain", "start", "--startup-check"],
        consumerDirectory,
        {
          env: {
            ...process.env,
            OPENAI_API_KEY: "registry-startup-check",
          },
          timeoutMs: 120_000,
        },
      );
      expect(combinedOutput(startup)).toContain(
        "Default brain-character created successfully",
      );

      // Exercise the installed runtime's built-in MCP interface separately from
      // the reader definition, which intentionally has no MCP transport.
      for (const mode of ["basic", "debug"] as const) {
        const portProbe = Bun.listen({
          hostname: "127.0.0.1",
          port: 0,
          socket: { data() {} },
        });
        const { port } = portProbe;
        portProbe.stop(true);
        const token = crypto.randomUUID();
        await writeFile(
          join(consumerDirectory, "brain.yaml"),
          [
            "brain: brain",
            "bundleContract: capability-bundles-v1",
            "bundles: [core]",
            `port: ${port}`,
            "http: { enabled: true, hostname: 127.0.0.1 }",
            `database: file:./mcp-${mode}.db`,
            "embedding: { enabled: false }",
            "model: local:qwen3:14b",
            "modelRuntime: { url: 'http://127.0.0.1:1' }",
            "plugins:",
            `  mcp: { mode: ${mode}, transport: http }`,
            "  directory-sync: { autoSync: false, initialSync: false }",
          ].join("\n"),
        );
        const server = startCommand(
          ["bun", "run", "brain", "start"],
          consumerDirectory,
          {
            env: {
              ...process.env,
              OPENAI_API_KEY: "registry-check",
              MCP_AUTH_TOKEN: token,
            },
          },
        );
        try {
          await server.waitForOutput("Brain worker runtime ready", 60_000);
          await checkMcpConsumer(
            consumerDirectory,
            `http://127.0.0.1:${port}`,
            token,
            mode,
          );
        } finally {
          await stopProcess(server.process, 10_000);
        }
      }
    } finally {
      await rm(temporaryDirectory, { recursive: true, force: true });
    }
  },
  300_000,
);
