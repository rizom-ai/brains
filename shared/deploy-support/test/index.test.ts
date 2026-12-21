import { afterEach, describe, expect, it } from "bun:test";
import { createTempDirSync } from "@brains/test-utils";
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { z } from "@brains/utils/zod";
import {
  backendBootstrapEnvSchema,
  deployProvisionEnvSchema,
  deployScriptNames,
  ghcrImageRepository,
  isStaleDeployDockerfile,
  isStaleDeployMounts,
  isStaleDeployScript,
  renderDeployWorkflow,
  renderDockerfile,
  renderExtractBrainConfigScript,
  renderKamalDeploy,
  renderProvisionWorkflow,
  resolveDeployScriptPath,
  tlsCertEnvSchema,
  writeGitHubEnv,
} from "../src/index";

const originalGitHubEnv = process.env["GITHUB_ENV"];

afterEach(() => {
  if (originalGitHubEnv === undefined) {
    delete process.env["GITHUB_ENV"];
    return;
  }

  process.env["GITHUB_ENV"] = originalGitHubEnv;
});

describe("deploy templates", () => {
  it("renders shared Docker and Kamal templates", () => {
    const dockerfile = renderDockerfile();
    expect(dockerfile).toContain("ARG BUN_VERSION=1.5.0");
    expect(dockerfile).toContain("EXPOSE 8080");
    expect(dockerfile).toContain(
      "deploy/runtime/${RUNTIME_IMAGE_TAG}/package.json",
    );
    expect(dockerfile).toContain(
      "deploy/runtime/${RUNTIME_IMAGE_TAG}/bun.lock",
    );
    expect(dockerfile).toContain(
      "bun install --production --frozen-lockfile --ignore-scripts",
    );
    expect(dockerfile).not.toContain("bun add");
    const standalone = dockerfile.slice(
      dockerfile.indexOf("FROM runtime AS standalone"),
      dockerfile.indexOf("# --- fleet:"),
    );
    // The image installs what the commit's lockfile pins, as the Deploy job
    // does, and refuses to resolve afresh without one.
    expect(standalone).toContain("COPY package.json bun.lock* ./");
    expect(standalone).toContain("test -f bun.lock");
    expect(standalone).toContain(
      "bun install --production --frozen-lockfile --ignore-scripts",
    );
    expect(standalone.indexOf("COPY . .")).toBeGreaterThan(
      standalone.indexOf("--frozen-lockfile"),
    );
    const labelIndex = dockerfile.indexOf(
      'LABEL ai.rizom.brain.watchdog="true"',
    );
    expect(labelIndex).toBeGreaterThan(-1);
    expect(dockerfile.indexOf("FROM runtime AS standalone")).toBeGreaterThan(
      labelIndex,
    );
    expect(dockerfile.indexOf("FROM runtime AS fleet")).toBeGreaterThan(
      labelIndex,
    );
    expect(dockerfile).toContain("chromium-headless-shell");
    expect(dockerfile).toContain(
      "BUN_CHROME_PATH=/usr/bin/chromium-headless-shell",
    );
    expect(dockerfile).toContain("fonts-noto-color-emoji");
    expect(dockerfile).toContain("fonts-wqy-zenhei");
    expect(dockerfile).not.toContain("playwright");
    expect(dockerfile).toContain('ENTRYPOINT ["/usr/bin/tini", "--"]');
    expect(dockerfile).toContain(
      'CMD ["bun", "--no-orphans", "./node_modules/@rizom/brain/dist/brain.js", "start"]',
    );
    expect(dockerfile).toContain(
      "HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3",
    );
    expect(dockerfile).toContain("http://127.0.0.1:8080/health/live");
    const deploy = renderKamalDeploy({ serviceName: "brain" });
    expect(deploy).toContain("service: brain");
    expect(deploy).toContain("path: /health/ready");
    expect(deploy).toContain("- DISCORD_PUBLIC_KEY");
    expect(deploy).toContain("- DISCORD_APPLICATION_ID");
  });

  it("gives every job of the generated Deploy and Provision workflows a time limit", () => {
    const options = { secretNames: ["OPENAI_API_KEY"], bootstrapSecrets: [] };
    const jobs = z.object({
      jobs: z.record(z.string(), z.object({ "timeout-minutes": z.unknown() })),
    });
    for (const workflow of [
      renderDeployWorkflow(options),
      renderProvisionWorkflow(options),
    ]) {
      const parsed = jobs.parse(Bun.YAML.parse(workflow));
      for (const job of Object.values(parsed.jobs)) {
        expect(job["timeout-minutes"]).toBeNumber();
      }
    }
  });

  it("recognizes only the previous generated Docker runtime", () => {
    const priorUncontainedRuntime = renderDockerfile().replace(
      'CMD ["bun", "--no-orphans", "./node_modules/@rizom/brain/dist/brain.js", "start"]',
      'CMD ["bun", "./node_modules/@rizom/brain/dist/brain.js", "start"]',
    );
    const priorUnscopedRuntime = renderDockerfile().replace(
      '\nLABEL ai.rizom.brain.watchdog="true"\n',
      "\n",
    );
    const priorHealthlessRuntime = renderDockerfile().replace(
      /\nHEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \\\n {2}CMD curl --fail --silent --show-error http:\/\/127\.0\.0\.1:8080\/health\/live \|\| exit 1\n/,
      "\n",
    );
    const legacy = priorHealthlessRuntime
      .replace("curl ca-certificates git tini", "curl ca-certificates git")
      .replace('ENTRYPOINT ["/usr/bin/tini", "--"]\n', "")
      .replace(
        'CMD ["bun", "--no-orphans", "./node_modules/@rizom/brain/dist/brain.js", "start"]',
        'CMD ["./node_modules/.bin/brain", "start"]',
      );

    const priorFleetSection = `# --- fleet: install published brain at pinned version (ops deploy) ---
FROM runtime AS fleet
ARG BRAIN_VERSION
ARG SITE_PACKAGES
RUN test -n "$BRAIN_VERSION" \\
 && printf '{"name":"rover-pilot-runtime","private":true}\\n' > package.json \\
 && if [ -n "$SITE_PACKAGES" ]; then \\
      bun add @rizom/brain@$BRAIN_VERSION $SITE_PACKAGES; \\
    else \\
      bun add @rizom/brain@$BRAIN_VERSION; \\
    fi
`;
    const current = renderDockerfile();
    const standaloneStart = current.indexOf("# --- standalone:");
    const fleetStart = current.indexOf("# --- fleet:");
    const priorUnlockedStandalone = `${current.slice(0, standaloneStart)}# --- standalone: bake full project into image (brain-cli deploy) ---
FROM runtime AS standalone
COPY package.json ./package.json
RUN bun install --production --ignore-scripts
COPY . .

${current.slice(fleetStart)}`;
    const priorUnlockedFleet =
      priorUnlockedStandalone.slice(
        0,
        priorUnlockedStandalone.indexOf("# --- fleet:"),
      ) + priorFleetSection;
    expect(isStaleDeployDockerfile(priorUnlockedStandalone)).toBe(true);
    expect(
      isStaleDeployDockerfile(`${priorUnlockedStandalone}\nRUN echo custom\n`),
    ).toBe(false);
    expect(isStaleDeployDockerfile(priorUnlockedFleet)).toBe(true);
    expect(
      isStaleDeployDockerfile(`${priorUnlockedFleet}\nRUN echo custom\n`),
    ).toBe(false);
    expect(isStaleDeployDockerfile(priorUncontainedRuntime)).toBe(true);
    expect(isStaleDeployDockerfile(priorUnscopedRuntime)).toBe(true);
    expect(isStaleDeployDockerfile(priorHealthlessRuntime)).toBe(true);
    expect(isStaleDeployDockerfile(legacy)).toBe(true);
    expect(isStaleDeployDockerfile(renderDockerfile())).toBe(false);
    expect(isStaleDeployDockerfile("FROM scratch\n")).toBe(false);
  });

  it("recognizes the generated pre-readiness Kamal healthcheck", () => {
    const previous = renderKamalDeploy({ serviceName: "brain" }).replace(
      "path: /health/ready",
      "path: /health",
    );

    expect(isStaleDeployMounts(previous, "brain")).toBe(true);
    expect(isStaleDeployMounts("service: custom\n", "brain")).toBe(false);
  });

  it("checks proxied standalone hostnames and fails on TLS or origin errors", () => {
    const workflow = renderDeployWorkflow({
      secretNames: [],
      bootstrapSecrets: [],
    });
    const step = workflow
      .split("- name: Verify origin TLS")[1]
      ?.split("- name:")[0]
      ?.split("run: |\n")[1];
    if (!step) throw new Error("Missing origin check");
    const cwd = createTempDirSync("origin-check-");
    writeFileSync(
      join(cwd, "curl"),
      `#!/usr/bin/env bash
[[ "$*" != *--resolve* && "$*" != *" -k "* ]] || exit 1
echo "\${!#}" >> hosts
if [[ "$*" == *health/live* ]]; then exit "$PRIMARY_EXIT"; fi
echo "$ALIAS_CODE"
`,
      { mode: 0o700 },
    );
    const check = (code: string, primaryExit = "0"): number | null =>
      Bun.spawnSync(["bash", "-e", "-c", step], {
        cwd,
        env: {
          PATH: cwd + ":" + process.env["PATH"],
          BRAIN_DOMAIN: "example.org",
          WWW_DOMAIN: "www.example.org",
          PREVIEW_DOMAIN: "preview.example.org",
          ALIAS_CODE: code,
          PRIMARY_EXIT: primaryExit,
        },
      }).exitCode;
    expect(check("401")).toBe(0);
    expect(readFileSync(join(cwd, "hosts"), "utf8").trim().split("\n")).toEqual(
      [
        "https://example.org/health/live",
        "https://www.example.org/",
        "https://preview.example.org/",
      ],
    );
    expect(check("526")).not.toBe(0);
    expect(check("200", "60")).not.toBe(0);
  });

  it("ships one canonical verified predeploy backup command", () => {
    const snapshotScripts = [
      "create-predeploy-backup.ts",
      "predeploy-backup-capture.ts",
      "predeploy-backup-remote-steps.ts",
      "predeploy-backup-report.ts",
    ] as const;
    for (const script of snapshotScripts) {
      expect(deployScriptNames).toContain(script);
    }
    const snapshotCommand = snapshotScripts
      .map((script) => readFileSync(resolveDeployScriptPath(script), "utf8"))
      .join("\n");

    for (const marker of [
      "VACUUM INTO",
      "database.serialize()",
      "PRAGMA quick_check",
      "sha256sum --check",
      ".incomplete",
      "DEFAULT_PREDEPLOY_BACKUP_RETENTION_COUNT = 5",
    ]) {
      expect(snapshotCommand).toContain(marker);
    }
    expect(snapshotCommand).toMatch(/"bundle",\s*"verify"/);
    expect(snapshotCommand).not.toContain(".Config.Env");
    expect(snapshotCommand).not.toMatch(/cp\\s+[^\\n]*\\.db/);

    const workflow = renderDeployWorkflow({
      secretNames: [],
      bootstrapSecrets: [],
    });
    const backupIndex = workflow.indexOf(
      "bun deploy/scripts/create-predeploy-backup.ts",
    );
    const lockIndex = workflow.indexOf("kamal lock release");
    const deployIndex = workflow.indexOf("kamal setup --skip-push");
    expect(backupIndex).toBeGreaterThan(-1);
    expect(lockIndex).toBeGreaterThan(backupIndex);
    expect(deployIndex).toBeGreaterThan(lockIndex);
  });

  it("lets a dispatched deploy skip the predeploy backup, operator-confirmed", () => {
    const workflow = z
      .object({
        on: z.object({
          workflow_dispatch: z.object({
            inputs: z.record(z.string(), z.unknown()),
          }),
        }),
        jobs: z.object({
          deploy: z.object({
            steps: z.array(
              z.looseObject({
                name: z.string().optional(),
                if: z.string().optional(),
              }),
            ),
          }),
        }),
      })
      .parse(
        Bun.YAML.parse(
          renderDeployWorkflow({ secretNames: [], bootstrapSecrets: [] }),
        ),
      );

    // Off by default and only on a dispatched run: a deploy started by
    // Publish Image carries no inputs, so its backup always runs.
    expect(workflow.on.workflow_dispatch.inputs).toEqual({
      release_stale_lock: {
        description:
          "Release an operator-confirmed stale Kamal lock before retrying",
        required: false,
        type: "boolean",
        default: false,
      },
      skip_predeploy_backup: {
        description:
          "Skip the predeploy backup, operator-confirmed, when the running runtime cannot go idle; its last verified backup stands",
        required: false,
        type: "boolean",
        default: false,
      },
    });
    const gated = workflow.jobs.deploy.steps.filter((step) =>
      step.if?.includes("skip_predeploy_backup"),
    );
    expect(gated.map((step) => [step.name, step.if])).toEqual([
      [
        "Create verified predeploy backup",
        "${{ !inputs.skip_predeploy_backup }}",
      ],
    ]);
  });

  it("ships a dedicated host watchdog installer that records incidents before restart", () => {
    expect(deployScriptNames).toContain("install-health-watchdog.ts");
    const installer = readFileSync(
      resolveDeployScriptPath("install-health-watchdog.ts"),
      "utf8",
    );
    const logIndex = installer.indexOf(
      'docker logs --timestamps --tail 1000 "$container_id"',
    );
    const restartIndex = installer.indexOf('docker restart "$container_id"');

    expect(installer).toContain("/usr/local/sbin/brains-health-watchdog");
    expect(installer).toContain("--filter health=unhealthy");
    expect(installer).toContain(
      'BRAIN_WATCHDOG_LABEL = "ai.rizom.brain.watchdog"',
    );
    expect(installer).toContain(
      "--filter label=${BRAIN_WATCHDOG_LABEL_FILTER}",
    );
    expect(installer).not.toContain("--filter label=service ");
    expect(installer).toContain("no running Brain containers found");
    expect(installer).toContain("brains-health-watchdog.timer");
    expect(installer).toContain("MAX_RESTARTS=3");
    expect(installer).toContain("WINDOW_SECONDS=3600");
    expect(installer).toContain("restart-budget-exhausted");
    expect(installer).toContain(
      "systemctl enable --now brains-health-watchdog.timer",
    );
    expect(logIndex).toBeGreaterThan(-1);
    expect(restartIndex).toBeGreaterThan(logIndex);
    const workflow = renderDeployWorkflow({
      secretNames: [],
      bootstrapSecrets: [],
    });
    const deployIndex = workflow.indexOf("kamal setup --skip-push");
    const watchdogIndex = workflow.indexOf(
      "bun deploy/scripts/install-health-watchdog.ts",
    );
    expect(deployIndex).toBeGreaterThan(-1);
    expect(watchdogIndex).toBeGreaterThan(deployIndex);
  });

  it("reconciles prior generated deploy script vintages", () => {
    for (const script of deployScriptNames) {
      const canonical = readFileSync(resolveDeployScriptPath(script), "utf8");
      const priorVintage = `${canonical}\n// prior generated vintage\n`;
      const operatorOwned = '#!/usr/bin/env bun\nconsole.log("custom");\n';

      expect(isStaleDeployScript(script, canonical, canonical)).toBe(false);
      expect(isStaleDeployScript(script, priorVintage, canonical)).toBe(true);
      expect(isStaleDeployScript(script, operatorOwned, canonical)).toBe(false);
    }
  });

  it("flags the pre-label health watchdog installer as stale", () => {
    const canonical = readFileSync(
      resolveDeployScriptPath("install-health-watchdog.ts"),
      "utf8",
    );
    const preLabelInstaller = canonical
      .replace(/export const BRAIN_WATCHDOG_LABEL[^]*?\n\n/, "")
      .replace(
        "--filter label=${BRAIN_WATCHDOG_LABEL_FILTER}",
        "--filter label=service",
      );
    expect(preLabelInstaller).toContain("--filter label=service");
    expect(
      isStaleDeployScript(
        "install-health-watchdog.ts",
        preLabelInstaller,
        canonical,
      ),
    ).toBe(true);
  });

  it("exports deploy env schema fragments", () => {
    expect(deployProvisionEnvSchema).toContain("HCLOUD_TOKEN=");
    expect(tlsCertEnvSchema).toContain("CERTIFICATE_PEM=");
    expect(backendBootstrapEnvSchema("none")).toBe("");
    expect(backendBootstrapEnvSchema("1password")).toContain(
      "secret backend bootstrap",
    );
  });

  it("renders preview domains under the configured brain domain", () => {
    const script = renderExtractBrainConfigScript();

    expect(script).toContain('preview_domain = "preview.#{brain_domain}"');
    expect(script).not.toContain("preview_domain = if labels.length >= 3");
    expect(script).not.toContain("-preview");
  });

  it("writes multiline GitHub env values with heredoc syntax", () => {
    const envPath = join(createTempDirSync("deploy-support-env-"), "env");
    process.env["GITHUB_ENV"] = envPath;

    writeGitHubEnv("CERTIFICATE_PEM", "line 1\nline 2");

    const contents = readFileSync(envPath, "utf8");
    expect(contents).toContain("CERTIFICATE_PEM<<EOF_CERTIFICATE_PEM_");
    expect(contents).toContain("line 1\nline 2\nEOF_CERTIFICATE_PEM_");
  });

  it("resolves deploy script source paths", () => {
    expect(deployScriptNames).toContain("provision-server.ts");
    expect(resolveDeployScriptPath("provision-server.ts")).toContain(
      "deploy-scripts/provision-server.ts",
    );
  });

  it("explains which Git credential the deployment needs and why", () => {
    const cwd = createTempDirSync("deploy-token-");
    writeFileSync(
      join(cwd, ".env.schema"),
      "# @required @sensitive\nGIT_SYNC_TOKEN=\n",
    );
    const result = Bun.spawnSync(
      [process.execPath, resolveDeployScriptPath("validate-secrets.ts")],
      {
        cwd,
        env: { GIT_SYNC_TOKEN: "" },
      },
    );
    expect(result.exitCode).not.toBe(0);
    expect(result.stderr.toString()).toContain(
      "Missing required secrets: GIT_SYNC_TOKEN",
    );
    expect(result.stderr.toString()).toContain(
      "write access to the content repository",
    );
  });

  it("excludes the backend bootstrap token from runtime secret validation", () => {
    const script = readFileSync(
      resolveDeployScriptPath("validate-secrets.ts"),
      "utf8",
    );

    expect(script).toContain('entry.key !== "BWS_ACCESS_TOKEN"');
  });
});

describe("deploy script inventory", () => {
  it("lists every script in src/deploy-scripts", () => {
    // `deployScriptNames` drives both `copyDeployScripts` and the drift guards
    // in each consuming package's `package-metadata.test.ts`. A script added to
    // the directory but left off the list is never copied into a template and
    // never checked against one, so it goes wrong quietly.
    //
    // `helpers.ts` is excluded deliberately: it is the one per-template file,
    // re-exporting `@brains/deploy-support` for brain-cli and
    // `@rizom/ops/deploy` for the rover pilot, so those copies are meant to
    // differ.
    const directory = dirname(
      resolveDeployScriptPath("create-predeploy-backup.ts"),
    );
    const present = readdirSync(directory)
      .filter((file) => file.endsWith(".ts"))
      .filter((file) => file !== "helpers.ts")
      .sort();

    expect(present).toEqual([...deployScriptNames].sort());
  });
});

describe("GHCR image name", () => {
  // GHCR rejects image references with capitals, so a repository under
  // MyOrg/Brain publishes to ghcr.io/myorg/brain (docker/metadata-action
  // lowercases what it pushes) and every deploy must pull that same name.
  it("lowercases the repository it names", () => {
    expect(ghcrImageRepository("MyOrg/Brain")).toBe("ghcr.io/myorg/brain");
  });

  it("lowercases the image the standalone deploy pulls", () => {
    const script = renderExtractBrainConfigScript();

    expect(script).toContain(
      'image_repository = "ghcr.io/#{registry_username}/#{repository_name}".downcase',
    );
    expect(script).toContain(
      'file.puts("IMAGE_REPOSITORY=#{image_repository}")',
    );
  });
});
