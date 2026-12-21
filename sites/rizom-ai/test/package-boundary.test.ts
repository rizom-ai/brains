import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { describe, expect, test } from "bun:test";
import {
  installPackedConsumer,
  packPublishable,
  packedSiteEvidenceEnabled,
  publishManifestFor,
  runCommand,
  workspaceCopy,
} from "@brains/build-tools";
import { z } from "@brains/utils/zod";

const packageDir = join(import.meta.dir, "..");
const sdkPackageDir = join(packageDir, "../../packages/site");
const repoRoot = join(packageDir, "../..");

async function readSourceManifest(dir: string): Promise<{
  version: string;
  dependencies: Record<string, string>;
  peerDependencies?: Record<string, string>;
  publishPeerDependencies?: Record<string, string>;
  scripts: Record<string, string>;
}> {
  return JSON.parse(await readFile(join(dir, "package.json"), "utf8"));
}

const packedTarballsSchema = z.tuple([
  z.looseObject({ files: z.array(z.looseObject({ path: z.string() })) }),
]);

describe("@rizom/site-rizom-ai package boundary", () => {
  test("owns its Rizom implementation without a second public site package", async () => {
    const manifest = JSON.parse(
      await readFile(join(packageDir, "package.json"), "utf8"),
    );

    expect(manifest.dependencies).not.toHaveProperty("@rizom/site-rizom");
  });

  test("publishes a manifest that pins @rizom deps and ships its runtime peer", async () => {
    const source = await readSourceManifest(packageDir);
    const sdk = await readSourceManifest(sdkPackageDir);
    const published = await publishManifestFor(packageDir);

    expect(JSON.stringify(published)).not.toContain("workspace:");
    expect(published["dependencies"]).toMatchObject({
      "@rizom/site": sdk.version,
    });
    expect(published["dependencies"]).not.toHaveProperty("@rizom/site-rizom");
    expect(published).not.toHaveProperty("devDependencies");

    // npm builds the registry dependency metadata from the on-disk
    // manifest before prepack rewrites it, so a workspace: range here
    // ships a broken packument even when the tarball manifest is
    // clean (@rizom/site-rizom-ai@0.2.0-alpha.145). The repo manifest
    // must pin the concrete version of published @rizom deps.
    expect(source.dependencies["@rizom/site"]).toBe(sdk.version);
    expect(source.dependencies).not.toHaveProperty("@rizom/site-rizom");

    // The runtime peer range must reach the published manifest even
    // though the repo manifest omits it (it would close a workspace
    // dependency cycle through @rizom/brain).
    expect(source.peerDependencies).toBeUndefined();
    expect(published["peerDependencies"]).toEqual(
      source.publishPeerDependencies,
    );
    expect(published["peerDependencies"]).toHaveProperty("@rizom/brain");
    // The in-repo "bun" source export condition must not ship: the
    // published artifact resolves to dist only.
    expect(source.scripts["prepack"]).toBe("publish-manifest prepare");
    expect(JSON.stringify(published["exports"])).not.toContain("src/");
    expect(published).not.toHaveProperty("publishExports");
  });

  test("packs only what the published exports resolve to", async () => {
    await runCommand(["bun", "run", "build"], packageDir);
    // --ignore-scripts: prepack would rewrite the manifest for a dry run.
    const [tarball] = packedTarballsSchema.parse(
      JSON.parse(
        await runCommand(
          ["npm", "pack", "--dry-run", "--json", "--ignore-scripts"],
          packageDir,
        ),
      ),
    );

    // The exports resolve to dist alone. The sources import private
    // @brains/* packages, so a consumer cannot use them, and a source map
    // twice the bundle's size serves nobody who installs it.
    expect(tarball.files.map((file) => file.path).sort()).toEqual([
      "LICENSE",
      "README.md",
      "dist/index.d.ts",
      "dist/index.js",
      "package.json",
    ]);
  }, 60_000);

  // Installs real tarballs, so it runs in the packed site evidence step
  // (bun run test:packed:sites), not in every workspace test run.
  test.skipIf(!packedSiteEvidenceEnabled())(
    "installs from packed tarballs and imports cleanly",
    async () => {
      const tempDir = await mkdtemp(join(tmpdir(), "site-rizom-ai-pack-"));
      try {
        const sdkTarball = await packPublishable(sdkPackageDir, tempDir);
        const siteTarball = await packPublishable(packageDir, tempDir);
        const declarations = await readFile(
          join(packageDir, "dist/index.d.ts"),
          "utf8",
        );
        expect(declarations).not.toMatch(/\bSiteContent\w*Definition\b/u);
        expect(declarations).not.toContain("@rizom/site/internal");
        expect(declarations).toContain("SiteDefinitionOverrides");
        const brainPeerDir = join(tempDir, "brain-peer");
        await mkdir(brainPeerDir);
        await writeFile(
          join(brainPeerDir, "package.json"),
          JSON.stringify({ name: "@rizom/brain", version: "0.2.0-alpha.136" }),
        );
        const consumerDir = join(tempDir, "consumer");
        await mkdir(consumerDir);
        // Third-party deps come from the workspace install, so the test
        // does not depend on the registry; the @rizom/* packages stay on
        // tarballs, which is what is under test.
        await installPackedConsumer(consumerDir, {
          dependencies: {
            "@rizom/brain": `file:${brainPeerDir}`,
            "@rizom/site-rizom-ai": `file:${siteTarball}`,
            react: workspaceCopy(repoRoot, "react"),
            "react-dom": workspaceCopy(repoRoot, "react-dom"),
          },
          overrides: {
            "@rizom/site": `file:${sdkTarball}`,
            clsx: workspaceCopy(repoRoot, "clsx"),
            "tailwind-merge": workspaceCopy(repoRoot, "tailwind-merge"),
            zod: workspaceCopy(repoRoot, "zod"),
            react: workspaceCopy(repoRoot, "react"),
            "react-dom": workspaceCopy(repoRoot, "react-dom"),
          },
        });

        const output = await runCommand(
          [
            "bun",
            "-e",
            'const site = await import("@rizom/site-rizom-ai"); console.log(site.default.routes[0].id, site.default.routes[0].path, typeof site.createRizomSite, typeof site.Header)',
          ],
          consumerDir,
        );
        expect(output.trim()).toBe("foundation / function function");

        const productionRender = await runCommand(
          [
            "bun",
            "-e",
            [
              'import site from "@rizom/site-rizom-ai";',
              'import { createElement } from "react";',
              'import { renderToStaticMarkup } from "react-dom/server";',
              "const Layout = site.layouts.default;",
              'const siteInfo = { title: "Rizom", description: "Production render", url: "https://rizom.ai", copyright: "© 2026 Rizom", navigation: { primary: [], secondary: [] } };',
              'console.log(renderToStaticMarkup(createElement(Layout, { sections: [], title: "Rizom", description: siteInfo.description, path: "/", siteInfo })));',
            ].join(" "),
          ],
          consumerDir,
          { NODE_ENV: "production" },
        );
        expect(productionRender).toContain('id="themeToggle"');

        // The tarball carries the manifest the fast check inspects.
        const installed = JSON.parse(
          await readFile(
            join(consumerDir, "node_modules/@rizom/site-rizom-ai/package.json"),
            "utf8",
          ),
        );
        const published = await publishManifestFor(packageDir);
        expect(installed.dependencies).toEqual(published["dependencies"]);
        expect(installed.peerDependencies).toEqual(
          published["peerDependencies"],
        );
        expect(installed.exports).toEqual(published["exports"]);
      } finally {
        await rm(tempDir, { recursive: true, force: true });
      }
    },
    120_000,
  );
});
