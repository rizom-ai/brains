import { describe, expect, it } from "bun:test";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  deployScriptNames,
  resolveDeployScriptPath,
} from "@brains/deploy-support";
import { z } from "@brains/utils/zod";

import packageJson from "../package.json";

const studioAssetManifestSchema = z.object({
  version: z.literal(2),
  entrypoints: z.object({ script: z.string(), stylesheet: z.string() }),
  assets: z.record(z.string(), z.string()),
});

const packageDir = dirname(
  fileURLToPath(new URL("../package.json", import.meta.url)),
);
function readPackageFile(relativePath: string): string {
  return readFileSync(join(packageDir, relativePath), "utf8");
}

describe("@rizom/brain package metadata", () => {
  it("ships third-party license notices with the minified bundles", () => {
    expect(packageJson.files).toContain("dist");
    const notices = readPackageFile("dist/THIRD-PARTY-NOTICES.txt");
    expect(notices).toContain("zod@");
    expect(notices).toMatch(/Copyright \(c\) \d{4} Colin McDonnell/u);
    expect(notices).toContain("Permission is hereby granted, free of charge");
    // React is external to the CLI but bundled in the copied browser UIs.
    expect(notices).toMatch(/^react-dom@\d/mu);
    expect(notices).toMatch(/^@codemirror\/view@\d/mu);
    expect(notices).not.toContain(packageDir);
  });

  it("uses Bun-native media rendering without browser wrapper dependencies", () => {
    expect(packageJson.optionalDependencies).not.toHaveProperty(
      "playwright-core",
    );
    expect(packageJson.optionalDependencies).not.toHaveProperty("sharp");
    expect(readPackageFile("scripts/build.ts")).not.toContain("playwright");
  });

  it("contains owned development and one-shot runner process trees", () => {
    for (const scriptName of [
      "start:minimal",
      "start:unified-inbox",
      "start:personal",
      "start:publishing",
      "start:team",
    ] as const) {
      expect(packageJson.scripts[scriptName]).toStartWith(
        "sh scripts/start-test-app.sh ",
      );
    }
    // The helper hands the shell's process to the bundled CLI, which owns
    // the app's children.
    expect(readPackageFile("scripts/start-test-app.sh")).toContain(
      "exec bun --no-orphans ../../dist/brain.js start",
    );

    const operateSource = readPackageFile("src/commands/operate.ts");
    expect(operateSource).toContain(
      'const runnerArgs = [\n    "--no-orphans",\n    "run",',
    );
  });

  it("publishes package-owned deploy scripts with expected runtime hooks", () => {
    const installHealthWatchdog = readPackageFile(
      "templates/deploy/scripts/install-health-watchdog.ts",
    );
    const provisionServer = readPackageFile(
      "templates/deploy/scripts/provision-server.ts",
    );
    const hetznerApi = readPackageFile(
      "templates/deploy/scripts/hetzner-api.ts",
    );
    const cloudflareApi = readPackageFile(
      "templates/deploy/scripts/cloudflare-api.ts",
    );
    const updateDns = readPackageFile("templates/deploy/scripts/update-dns.ts");
    const writeSshKey = readPackageFile(
      "templates/deploy/scripts/write-ssh-key.ts",
    );

    expect(installHealthWatchdog).toContain(
      "/usr/local/sbin/brains-health-watchdog",
    );
    expect(installHealthWatchdog).toContain(
      'BRAIN_WATCHDOG_LABEL = "ai.rizom.brain.watchdog"',
    );
    expect(installHealthWatchdog).toContain(
      "--filter label=${BRAIN_WATCHDOG_LABEL_FILTER}",
    );
    expect(installHealthWatchdog).not.toContain("--filter label=service ");
    expect(provisionServer).toContain('requireEnv("HCLOUD_TOKEN")');
    expect(provisionServer).toContain('from "./hetzner-api"');
    expect(hetznerApi).toContain("https://api.hetzner.cloud/v1");
    expect(updateDns).toContain('requireEnv("CF_API_TOKEN")');
    expect(updateDns).toContain('from "./cloudflare-api"');
    expect(cloudflareApi).toContain("https://api.cloudflare.com/client/v4");
    expect(writeSshKey).toContain('requireEnv("KAMAL_SSH_PRIVATE_KEY")');
    expect(writeSshKey).toContain("mode: 0o600");
  });

  it("keeps committed deploy script templates identical to @brains/deploy-support", () => {
    // templates/deploy/scripts is regenerated from @brains/deploy-support by
    // scripts/build.ts (copyDeployScripts); this guards against hand-edits.
    //
    // Derived rather than listed here. This template carries a subset of
    // `deployScriptNames` — it provisions a single brain and has no use for
    // the secrets scripts — and a hand-written list would let a script added
    // to the subset go unchecked. `deploy-support`'s own inventory test keeps
    // `deployScriptNames` complete, so filtering it by what this template
    // ships covers everything either side can add.
    const scriptDir = join(packageDir, "templates", "deploy", "scripts");
    const scripts = deployScriptNames.filter((script) =>
      existsSync(join(scriptDir, script)),
    );

    expect(scripts.length).toBeGreaterThan(0);

    for (const script of scripts) {
      const committed = readPackageFile(
        join("templates", "deploy", "scripts", script),
      );
      const canonical = readFileSync(resolveDeployScriptPath(script), "utf8");
      expect(committed).toBe(canonical);
    }
  });

  it("publishes a package-owned public instance tsconfig preset", () => {
    const tsconfig = JSON.parse(readPackageFile("tsconfig.instance.json"));

    expect(tsconfig).toMatchObject({
      display: "Rizom Brain Instance",
      compilerOptions: {
        strict: true,
        moduleResolution: "bundler",
        jsx: "react-jsx",
        jsxImportSource: "react",
        noEmit: true,
      },
    });
  });

  it("builds console UIs into the published dist contract", () => {
    const buildScript = readPackageFile("scripts/build.ts");

    expect(packageJson.files).toContain("dist");
    expect(buildScript).toContain(
      'join(monorepoRoot, "interfaces", "web-chat")',
    );
    expect(buildScript).toContain('await Bun.spawn(["bun", "run", "build"]');
    expect(buildScript).toContain('join(outdir, "ui")');
    expect(buildScript).not.toContain("webChatUiAssetPath");
    expect(buildScript).not.toContain("webChatUiStylesheetPath");
    for (const asset of [
      "guest.js",
      "guest.css",
      "ask.js",
      "ask.css",
      "dashboard.js",
      "dashboard.css",
    ])
      expect(buildScript).toContain(`"${asset}"`);
    expect(buildScript).toContain(
      "cpSync(studioUiDirectory, bundledWebChatUiDir",
    );
    expect(buildScript).toContain("studio-asset-manifest.json");
    expect(buildScript).not.toContain("Building bundled Admin console UI");
    expect(buildScript).not.toContain("adminUiAssetPath");
    expect(buildScript).not.toContain("accountUiAssetPath");
  });

  it("does not ship source maps in the runtime or Studio assets", () => {
    expect([
      ...new Bun.Glob("**/*.js.map").scanSync(join(packageDir, "dist")),
    ]).toEqual([]);
  });

  it("packages guest chat bundles without retired operator assets", () => {
    for (const asset of [
      "guest.js",
      "guest.css",
      "ask.js",
      "ask.css",
      "dashboard.js",
      "dashboard.css",
    ])
      expect(existsSync(join(packageDir, "dist", "ui", asset)), asset).toBe(
        true,
      );
    for (const asset of ["app.js", "app.css", "app.js.map"])
      expect(existsSync(join(packageDir, "dist", "ui", asset)), asset).toBe(
        false,
      );
  });

  it("copies every generated Studio entry and lazy chunk into packaged dist", () => {
    const manifest = studioAssetManifestSchema.parse(
      JSON.parse(readPackageFile("dist/ui/studio-asset-manifest.json")),
    );
    expect(manifest.entrypoints.script).toMatch(
      /^studio-app-[a-zA-Z0-9]+\.js$/,
    );
    expect(manifest.entrypoints.stylesheet).toMatch(
      /^studio-app-[a-zA-Z0-9]+\.css$/,
    );
    expect(manifest.assets[manifest.entrypoints.script]).toBe(
      manifest.entrypoints.script,
    );
    expect(manifest.assets[manifest.entrypoints.stylesheet]).toBe(
      manifest.entrypoints.stylesheet,
    );
    expect(manifest.assets["app.js"]).toBeUndefined();
    expect(manifest.assets["app.css"]).toBeUndefined();
    expect(
      Object.keys(manifest.assets).some((asset) =>
        /^studio-chunks\/account-view-[A-Za-z0-9]+\.js$/.test(asset),
      ),
    ).toBe(true);
    for (const file of Object.values(manifest.assets)) {
      expect(existsSync(join(packageDir, "dist", "ui", file)), file).toBe(true);
    }
  });

  it("bundles package-owned onboarding markdown in dist", () => {
    const sourceDir = join(
      packageDir,
      "..",
      "..",
      "plugins",
      "onboarding",
      "content",
      "playbook",
    );

    for (const fileName of ["onboarding.md", "first-knowledge-loop.md"]) {
      expect(readPackageFile(join("dist", "onboarding", fileName))).toBe(
        readFileSync(join(sourceDir, fileName), "utf8"),
      );
    }
  });

  it("declares deploy helper scripts in the package files contract", () => {
    expect(packageJson.files).toContain("templates");
    expect(packageJson.files).toContain("tsconfig.instance.json");

    for (const relativePath of [
      "templates/deploy/scripts/create-predeploy-backup.ts",
      "templates/deploy/scripts/predeploy-backup-capture.ts",
      "templates/deploy/scripts/predeploy-backup-remote-steps.ts",
      "templates/deploy/scripts/predeploy-backup-report.ts",
      "templates/deploy/scripts/install-health-watchdog.ts",
      "templates/deploy/scripts/provision-server.ts",
      "templates/deploy/scripts/update-dns.ts",
      "templates/deploy/scripts/write-ssh-key.ts",
      "tsconfig.instance.json",
    ]) {
      expect(existsSync(join(packageDir, relativePath))).toBeTrue();
    }
  });
});
