import { createTempDirSync } from "@brains/test-utils";
import { describe, expect, it } from "bun:test";
import { runProcess } from "@brains/utils/run-process";
import { existsSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  deployScriptNames,
  resolveDeployScriptPath,
} from "@brains/deploy-support";
import { z } from "@brains/utils/zod";
import { findInternalDeclarationImports } from "@brains/build-tools";

import packageJson from "../package.json";

const packageDir = dirname(
  fileURLToPath(new URL("../package.json", import.meta.url)),
);
const monorepoRoot = dirname(dirname(packageDir));

function readDeployTemplateFile(relativePath: string): string {
  return readFileSync(
    join(monorepoRoot, "shared", "deploy-support", "src", relativePath),
    "utf8",
  );
}

// Heavy end-to-end smoke tests (build + npm pack + bun add + CLI subprocesses)
// run only when RUN_SMOKE_TESTS=1. They exceed the 20s default timeout on
// congested CI runners, so they're gated to the Release workflow's pre-publish
// step rather than per-commit CI.
const RUN_SMOKE = process.env["RUN_SMOKE_TESTS"] === "1";

const npmPackJsonSchema = z.array(
  z.looseObject({
    files: z
      .array(
        z.looseObject({
          path: z.string(),
        }),
      )
      .optional(),
  }),
);

describe("@rizom/ops package metadata", () => {
  it("keeps the shared deploy template source up to date", async () => {
    const deployTemplate = readDeployTemplateFile("kamal-deploy.yml");
    const dockerfile = readDeployTemplateFile("Dockerfile");

    expect(deployTemplate).toContain("/opt/brain-state:/data");
    expect(deployTemplate).toContain("/opt/brain-config:/config");
    expect(deployTemplate).toContain("/opt/brain-dist:/app/dist");
    expect(dockerfile).toContain("ENV XDG_DATA_HOME=/data");
    expect(dockerfile).toContain("ENV XDG_CONFIG_HOME=/config");
    expect(dockerfile).toContain('LABEL ai.rizom.brain.watchdog="true"');
  });

  it("keeps committed deploy script templates identical to @brains/deploy-support", async () => {
    // templates/rover-pilot/deploy/scripts is regenerated from
    // @brains/deploy-support by scripts/build.ts (copyDeployScripts); this
    // guards against hand-edits.
    const installHealthWatchdog = readFileSync(
      join(
        packageDir,
        "templates",
        "rover-pilot",
        "deploy",
        "scripts",
        "install-health-watchdog.ts",
      ),
      "utf8",
    );
    expect(installHealthWatchdog).toContain(
      'BRAIN_WATCHDOG_LABEL = "ai.rizom.brain.watchdog"',
    );
    expect(installHealthWatchdog).toContain(
      "--filter label=${BRAIN_WATCHDOG_LABEL_FILTER}",
    );
    expect(installHealthWatchdog).not.toContain("--filter label=service ");

    for (const script of deployScriptNames) {
      const committed = readFileSync(
        join(
          packageDir,
          "templates",
          "rover-pilot",
          "deploy",
          "scripts",
          script,
        ),
        "utf8",
      );
      const canonical = readFileSync(resolveDeployScriptPath(script), "utf8");
      expect(committed).toBe(canonical);
    }
  });

  it("publishes built dist entrypoints and templates", async () => {
    expect(packageJson.main).toBe("./dist/index.js");
    expect(packageJson.types).toBe("./dist/index.d.ts");
    expect(packageJson.bin["brains-ops"]).toBe("./dist/brains-ops.js");
    expect(packageJson.files).toEqual(["dist", "templates"]);
    expect(packageJson.scripts.build).toBeDefined();
    expect(packageJson.scripts.prepublishOnly).toBeDefined();
  });

  it("publishes the deploy subpath in the packed artifact", async () => {
    const build = await runProcess(["bun", "run", "build"], {
      cwd: packageDir,
    });
    expect(build.exitCode).toBe(0);
    const bundledCli = readFileSync(
      join(packageDir, "dist", "brains-ops.js"),
      "utf8",
    );
    expect(bundledCli).toContain("watchdog-smoke-brain");
    expect(bundledCli).toContain("recover:retire-legacy-projection-job");

    const pack = await runProcess(["npm", "pack", "--json", "--dry-run"], {
      cwd: packageDir,
    });
    expect(pack.exitCode).toBe(0);

    const tarballs = npmPackJsonSchema.parse(JSON.parse(pack.stdout));
    const filePaths = new Set(
      tarballs[0]?.files?.map((file) => file.path) ?? [],
    );

    expect(filePaths.has("dist/deploy.js")).toBeTrue();
    expect(filePaths.has("dist/deploy.d.ts")).toBeTrue();

    // A consumer installs from npm, where no @brains/* package exists: a
    // declaration that imports one leaves its types unresolved.
    const privateImports = [...filePaths]
      .filter((path) => path.endsWith(".d.ts"))
      .sort()
      .flatMap((path) =>
        findInternalDeclarationImports(
          readFileSync(join(packageDir, path), "utf8"),
          { internalPrefixes: ["@brains/"] },
        ).map((specifier) => `${path} imports ${specifier}`),
      );
    expect(privateImports).toEqual([]);
    expect(
      filePaths.has(
        "templates/rover-pilot/deploy/scripts/verify-runtime-image.ts",
      ),
    ).toBeTrue();
    expect(
      filePaths.has(
        "templates/rover-pilot/.github/actions/varlock-env/action.yml",
      ),
    ).toBeTrue();
    for (const script of [
      "create-predeploy-backup.ts",
      "predeploy-backup-capture.ts",
      "predeploy-backup-remote-steps.ts",
      "predeploy-backup-report.ts",
    ]) {
      expect(
        filePaths.has(`templates/rover-pilot/deploy/scripts/${script}`),
      ).toBeTrue();
    }
    expect(
      filePaths.has(
        "templates/rover-pilot/.github/workflows/directory-sync-stress.yml",
      ),
    ).toBeTrue();
    expect(
      filePaths.has(
        "templates/rover-pilot/.github/workflows/health-watchdog-smoke.yml",
      ),
    ).toBeTrue();
    // Timeout: cold `bun run build` + `npm pack --dry-run` exceeds bun's
    // 20s default on shared CI runners.
  }, 60000);

  it.skipIf(!RUN_SMOKE)(
    "works from a packed tarball outside the monorepo",
    async () => {
      const build = await runProcess(["bun", "run", "build"], {
        cwd: packageDir,
      });
      expect(build.exitCode).toBe(0);

      const packDir = createTempDirSync("rizom-ops-pack-");
      const pack = await runProcess(
        ["npm", "pack", "--pack-destination", packDir],
        { cwd: packageDir },
      );
      expect(pack.exitCode).toBe(0);

      const tarball = pack.stdout.trim().split(/\r?\n/).pop();
      expect(tarball).toBeDefined();
      if (!tarball) {
        throw new Error("npm pack did not return a tarball filename");
      }

      const projectDir = createTempDirSync("rizom-ops-smoke-");
      writeFileSync(
        join(projectDir, "package.json"),
        JSON.stringify(
          {
            name: "rizom-ops-smoke",
            private: true,
            type: "module",
          },
          null,
          2,
        ),
      );

      const install = await runProcess(["bun", "add", join(packDir, tarball)], {
        cwd: projectDir,
      });
      expect(install.exitCode).toBe(0);

      const inventoryExport = await runProcess(
        [
          "bun",
          "-e",
          'import { verifyRuntimeImage } from "@rizom/ops/deploy"; if (typeof verifyRuntimeImage !== "function") throw new Error("Missing image gate");',
        ],
        { cwd: projectDir },
      );
      expect(inventoryExport.exitCode).toBe(0);

      const version = await runProcess(
        ["./node_modules/.bin/brains-ops", "version"],
        { cwd: projectDir },
      );
      expect(version.exitCode).toBe(0);

      const help = await runProcess(
        ["./node_modules/.bin/brains-ops", "help"],
        { cwd: projectDir },
      );
      expect(help.exitCode).toBe(0);
      expect(help.stdout).toContain("recover:retire-legacy-projection-job");

      const recovery = await runProcess(
        [
          "./node_modules/.bin/brains-ops",
          "recover:retire-legacy-projection-job",
          "/missing/brain-jobs.db",
          "legacy-job",
          "--type",
          "skill:project",
          "--dry-run",
        ],
        { cwd: projectDir },
      );
      expect(recovery.exitCode).toBe(1);
      expect(recovery.stderr).toContain("Job database does not exist");

      const init = await runProcess(
        ["./node_modules/.bin/brains-ops", "init", "demo"],
        { cwd: projectDir },
      );
      expect(init.exitCode).toBe(0);
      expect(existsSync(join(projectDir, "demo", "pilot.yaml"))).toBeTrue();

      // Every scaffolded workflow starts with `bun install`, so the generated
      // repo must install outside the monorepo. Its @rizom/ops pin is this
      // unreleased version: point it at the tarball, keep everything else.
      const demoManifestPath = join(projectDir, "demo", "package.json");
      const demoManifest = z
        .looseObject({
          devDependencies: z.record(z.string(), z.string()),
        })
        .parse(JSON.parse(readFileSync(demoManifestPath, "utf8")));
      demoManifest.devDependencies["@rizom/ops"] = join(packDir, tarball);
      writeFileSync(demoManifestPath, JSON.stringify(demoManifest, null, 2));
      const demoInstall = await runProcess(["bun", "install"], {
        cwd: join(projectDir, "demo"),
      });
      expect(demoInstall.stderr).not.toContain("failed to resolve");
      expect(demoInstall.exitCode).toBe(0);
      expect(
        existsSync(
          join(projectDir, "demo", "docs", "canonical-crossover-record.md"),
        ),
      ).toBeTrue();
      expect(
        existsSync(
          join(
            projectDir,
            "demo",
            ".github",
            "workflows",
            "health-watchdog-smoke.yml",
          ),
        ),
      ).toBeTrue();
      for (const script of [
        "create-predeploy-backup.ts",
        "predeploy-backup-capture.ts",
        "predeploy-backup-remote-steps.ts",
        "predeploy-backup-report.ts",
      ]) {
        expect(
          existsSync(join(projectDir, "demo", "deploy", "scripts", script)),
        ).toBeTrue();
      }

      writeFileSync(
        join(projectDir, "smoke.ts"),
        [
          'import { parseArgs, renderHealthWatchdogSmokeRemoteScript } from "@rizom/ops";',
          'import { parseEnvSchema, parseEnvSchemaFile } from "@rizom/ops/deploy";',
          'import { writeFileSync } from "node:fs";',
          'const parsed = parseArgs(["render", "demo"]);',
          'if (parsed.command !== "render") throw new Error("bad command");',
          "const watchdogSmoke = renderHealthWatchdogSmokeRemoteScript();",
          'if (!watchdogSmoke.includes("$installed_watchdog")) throw new Error("missing installed watchdog smoke");',
          'writeFileSync(".env.schema", "# @required\\nSECRET=\\n", "utf8");',
          'const inline = parseEnvSchema("# @required\\nSECRET=\\n");',
          'const file = parseEnvSchemaFile(".env.schema");',
          "console.log(parsed.command, inline[0]?.key, file[0]?.key);",
        ].join("\n"),
        "utf8",
      );

      const smoke = await runProcess(["bun", "run", "smoke.ts"], {
        cwd: projectDir,
      });
      expect(smoke.exitCode).toBe(0);
    },
  );

  it("does not publish with workspace runtime dependencies", async () => {
    const dependencies = packageJson.dependencies;
    const dependencyValues = Object.values(dependencies);
    expect(
      dependencyValues.some((value) => value === "workspace:*"),
    ).toBeFalse();
    expect(Object.hasOwn(dependencies, "@brains/utils")).toBeFalse();
    // The bundle carries its own zod; the dependency is for the published
    // declarations, whose schema types import "zod/v4".
    expect(Object.hasOwn(dependencies, "zod")).toBeTrue();
  });
});
