import { describe, expect, it } from "bun:test";
import { mkdir, mkdtemp, readFile, readdir, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { runProcess } from "@brains/utils/run-process";
import { parse as parseYaml } from "yaml";
import {
  deployScriptNames,
  renderDeployWorkflow,
  renderExtractBrainConfigScript,
  renderKamalDeploy,
} from "../src";
import { buildHomeserverReloadScript } from "../src/deploy-scripts/reload-homeserver";
import { buildHomeserverRestoreScript } from "../src/deploy-scripts/restore-homeserver";
import { renderPredeployBackupRemoteScript } from "../src/deploy-scripts/create-predeploy-backup";
import { renderHomeserverBackupStep } from "../src/deploy-scripts/predeploy-backup-remote-steps";
import { startHomeserverProcess } from "./homeserver-process";

const deploy = renderKamalDeploy({ serviceName: "rover" });

/**
 * The template as Kamal sees it once ERB has run: conditionals kept or
 * dropped, and the remaining ERB tags replaced by stand-in values.
 */
function evaluated(env: {
  LOCAL_MODELS?: string;
  MATRIX_ENABLED?: string;
}): unknown {
  const kept = deploy
    .split("\n")
    .reduce<{ lines: string[]; skipping: boolean }>(
      ({ lines, skipping }, line) => {
        const opening = line.match(/^\s*# <% if (.+) %>$/);
        if (opening) {
          const condition = opening[1] ?? "";
          const localModels = Boolean(env.LOCAL_MODELS);
          const matrix = env.MATRIX_ENABLED === "true";
          const holds = condition.includes("||")
            ? localModels || matrix
            : condition.includes("LOCAL_MODELS")
              ? localModels
              : condition.includes("MATRIX_ENABLED")
                ? matrix
                : condition.includes("WWW_DOMAIN")
                  ? false
                  : true;
          return { lines, skipping: !holds };
        }
        if (/^\s*# <% end %>$/.test(line)) return { lines, skipping: false };
        return skipping
          ? { lines, skipping }
          : { lines: [...lines, line], skipping };
      },
      { lines: [], skipping: false },
    )
    .lines.join("\n")
    .replace(/<%= ENV\['BRAIN_DOMAIN'\] %>/g, "brain.example.com")
    .replace(/<%= ENV\['[A-Z_]+'\] %>/g, "value");
  return parseYaml(kept);
}

describe("the Matrix homeserver accessory", () => {
  it("runs the pinned homeserver on the directory it shares with the brain, only with the matrix bundle", () => {
    const withMatrix = evaluated({ MATRIX_ENABLED: "true" });
    expect(withMatrix).toMatchObject({
      accessories: {
        matrix: {
          image: "ghcr.io/matrix-construct/tuwunel:v2.0.0",
          env: { clear: { TUWUNEL_CONFIG: "/data/tuwunel.toml" } },
          volumes: ["/opt/brain-matrix:/data"],
        },
      },
    });
    expect(evaluated({})).not.toHaveProperty("accessories");
  });

  it("gives the brain the homeserver's address and the shared directory, and no secret", () => {
    const config = evaluated({ MATRIX_ENABLED: "true" });
    expect(config).toMatchObject({
      env: {
        clear: {
          MATRIX_HOMESERVER_URL: "http://rover-matrix:6167",
          MATRIX_BASE_URL: "http://rover-matrix:6167",
          MATRIX_SERVER_NAME: "brain.example.com",
          MATRIX_USER_ID: "@_brain:brain.example.com",
          MATRIX_DATA_DIR: "/app/matrix",
        },
      },
      volumes: expect.arrayContaining(["/opt/brain-matrix:/app/matrix"]),
    });
    expect(deploy).not.toMatch(/MATRIX_[A-Z_]*(PASSWORD|TOKEN|SECRET)/);
  });

  it("lets the proxy hold a 30-second /sync open, only with the matrix bundle", () => {
    expect(evaluated({ MATRIX_ENABLED: "true" })).toMatchObject({
      proxy: { response_timeout: 120 },
    });
    expect(evaluated({})).not.toMatchObject({
      proxy: { response_timeout: 120 },
    });
  });

  it("keeps both accessories when local models and the homeserver run together", () => {
    expect(
      evaluated({ LOCAL_MODELS: "qwen3:4b", MATRIX_ENABLED: "true" }),
    ).toMatchObject({
      accessories: {
        models: expect.objectContaining({ image: expect.any(String) }),
        matrix: expect.objectContaining({ image: expect.any(String) }),
      },
    });
  });
});

describe("the standalone deploy", () => {
  it("turns the homeserver on when brain.yaml's bundles include matrix", () => {
    const script = renderExtractBrainConfigScript();
    expect(script).toContain(
      'Array(config["bundles"]).map(&:to_s).include?("matrix")',
    );
    expect(script).toContain('file.puts("MATRIX_ENABLED=#{matrix_enabled}")');
  });
});

describe("restarting the homeserver on a new configuration", () => {
  async function runReload(dir: string, fakeBin: string): Promise<string[]> {
    const calls = join(dir, "docker-calls");
    await writeFile(
      join(fakeBin, "docker"),
      `#!/usr/bin/env bash\necho "$@" >> "${calls}"\n`,
      { mode: 0o755 },
    );
    const result = await runProcess(["bash", "-s"], {
      stdin: buildHomeserverReloadScript("rover", dir, { sudo: false }),
      env: { ...process.env, PATH: `${fakeBin}:${process.env["PATH"] ?? ""}` },
    });
    expect(result.exitCode).toBe(0);
    return (await readFile(calls, "utf8").catch(() => ""))
      .split("\n")
      .filter(Boolean);
  }

  it("records the first configuration, leaves an unchanged one alone, and restarts the homeserver on a changed one", async () => {
    const dir = await mkdtemp(join(tmpdir(), "brains-matrix-reload-"));
    const fakeBin = await mkdtemp(join(tmpdir(), "brains-fake-docker-"));
    await writeFile(join(dir, "tuwunel.toml"), "first");

    expect(await runReload(dir, fakeBin)).toEqual([]);
    expect(await runReload(dir, fakeBin)).toEqual([]);
    await writeFile(join(dir, "tuwunel.toml"), "second");
    expect(await runReload(dir, fakeBin)).toEqual(["restart rover-matrix"]);
    expect(await runReload(dir, fakeBin)).toEqual(["restart rover-matrix"]);
  });

  it("does nothing before the brain has written a configuration", async () => {
    const dir = await mkdtemp(join(tmpdir(), "brains-matrix-reload-"));
    const fakeBin = await mkdtemp(join(tmpdir(), "brains-fake-docker-"));

    expect(await runReload(dir, fakeBin)).toEqual([]);
  });

  it("runs after Kamal has started the brain, only with the homeserver", () => {
    const workflow = renderDeployWorkflow({
      secretNames: [],
      bootstrapSecrets: [],
    });
    const reload = workflow.indexOf("deploy/scripts/reload-homeserver.ts");
    expect(reload).toBeGreaterThan(workflow.indexOf("kamal setup --skip-push"));
    expect(workflow).toContain("if: env.MATRIX_ENABLED == 'true'");
    expect(deployScriptNames).toContain("reload-homeserver.ts");
  });
});

describe("backing up the homeserver before a deploy", () => {
  async function runBackupStep(options: {
    running: boolean;
    producesBackup: boolean;
    restarting?: boolean;
  }): Promise<{
    exitCode: number;
    stderr: string;
    backups: string[];
    media: string[];
    /** What Docker was asked, by subcommand. */
    docker: string[];
  }> {
    const dir = await mkdtemp(join(tmpdir(), "brains-matrix-backup-"));
    const fakeBin = await mkdtemp(join(tmpdir(), "brains-fake-docker-"));
    await mkdir(join(dir, "backup", "meta"), { recursive: true });
    await writeFile(join(dir, "backup", "meta", "1"), "");
    await mkdir(join(dir, "db", "media"), { recursive: true });
    await writeFile(join(dir, "db", "media", "photo"), "a photo");
    // From an earlier deploy; its file was deleted since.
    await mkdir(join(dir, "backup-media"));
    await writeFile(join(dir, "backup-media", "deleted"), "");
    const pid = options.restarting
      ? 0
      : await startHomeserverProcess(
          options.producesBackup
            ? `rm "${dir}/backup/meta/1" && touch "${dir}/backup/meta/2"`
            : "true",
        );
    await writeFile(
      join(fakeBin, "docker"),
      `#!/usr/bin/env bash
echo "$1" >> "${dir}/calls"
case "$1" in
  ps) ${options.running ? 'echo "rover-matrix"' : "true"} ;;
  inspect) echo ${pid} ;;
esac
`,
      { mode: 0o755 },
    );
    // A moment for each second: many when a backup comes, two when none does.
    await writeFile(
      join(fakeBin, "sleep"),
      `#!/usr/bin/env bash\nexec ${Bun.which("sleep")} 0.02\n`,
      { mode: 0o755 },
    );
    const waitSeconds = options.producesBackup ? 200 : 2;
    const result = await runProcess(["bash", "-s"], {
      stdin: `set -euo pipefail\nSERVICE_NAME=rover\n${renderHomeserverBackupStep({ dir, waitSeconds })}`,
      env: { ...process.env, PATH: `${fakeBin}:${process.env["PATH"] ?? ""}` },
    });
    const backups = (await readdir(join(dir, "backup", "meta"))).sort();
    const media = await readdir(join(dir, "backup-media"));
    const calls = await readFile(join(dir, "calls"), "utf8");
    return {
      exitCode: result.exitCode,
      stderr: result.stderr,
      backups,
      media,
      docker: calls.split("\n").filter(Boolean),
    };
  }

  it("takes a fresh online backup of a running homeserver", async () => {
    expect(
      await runBackupStep({ running: true, producesBackup: true }),
    ).toMatchObject({
      exitCode: 0,
      backups: ["2"],
      // Tuwunel's own backup leaves out the files people sent.
      media: ["photo"],
    });
  });

  it("leaves the signal to the host: Docker no longer restarts a container it signaled", async () => {
    const { docker } = await runBackupStep({
      running: true,
      producesBackup: true,
    });
    expect(docker).toEqual(["ps", "inspect"]);
  });

  it("signals nothing while the homeserver restarts, and refuses the deploy", async () => {
    const result = await runBackupStep({
      running: true,
      producesBackup: true,
      restarting: true,
    });
    expect(result).toMatchObject({
      exitCode: 1,
      stderr: "pre-deploy snapshot: the homeserver is not running\n",
      backups: ["1"],
    });
  });

  it("refuses the deploy when no new backup appears", async () => {
    const result = await runBackupStep({
      running: true,
      producesBackup: false,
    });
    expect(result.exitCode).not.toBe(0);
    expect(result.stderr).toContain("the homeserver's backup did not appear");
  });

  it("does nothing when no homeserver runs", async () => {
    expect(
      await runBackupStep({ running: false, producesBackup: false }),
    ).toMatchObject({
      exitCode: 0,
      backups: ["1"],
    });
  });

  it("runs inside the predeploy backup", () => {
    expect(renderPredeployBackupRemoteScript()).toContain(
      'homeserver="${SERVICE_NAME}-matrix"',
    );
  });
});

describe("restoring the homeserver", () => {
  async function restore(options: {
    hasBackup?: boolean;
    succeeds?: boolean;
  }): Promise<{
    exitCode: number;
    calls: string[];
    database: string[];
    media: string[];
    kept: number;
    cleared: string[];
  }> {
    const dir = await mkdtemp(join(tmpdir(), "brains-matrix-restore-"));
    const fakeBin = await mkdtemp(join(tmpdir(), "brains-fake-docker-"));
    await mkdir(join(dir, "backup", "meta"), { recursive: true });
    if (options.hasBackup !== false) {
      await writeFile(join(dir, "backup", "meta", "2"), "");
    }
    await mkdir(join(dir, "backup-media"));
    await writeFile(join(dir, "backup-media", "lost"), "");
    await writeFile(join(dir, "backup-media", "both"), "");
    await mkdir(join(dir, "db", "media"), { recursive: true });
    await writeFile(join(dir, "db", "media", "both"), "");
    await writeFile(join(dir, "db", "media", "newer"), "");
    await writeFile(join(dir, "db", "broken"), "");
    await writeFile(join(dir, "tuwunel.toml"), "");
    await writeFile(
      join(fakeBin, "docker"),
      `#!/usr/bin/env bash
echo "$1" >> "${dir}/calls"
[ "$1" != ps ] || echo brain
[ "$1" != run ] || printf '%s\\n' "$@" | grep '^query' > "${dir}/cleared"
[ "$1" != run ] || ${options.succeeds === false ? "exit 1" : `touch "${dir}/db/restored"`}
`,
      { mode: 0o755 },
    );
    const { exitCode } = await runProcess(["bash", "-s"], {
      stdin: buildHomeserverRestoreScript("rover", dir),
      env: { ...process.env, PATH: `${fakeBin}:${process.env["PATH"] ?? ""}` },
    });
    const calls = await readFile(join(dir, "calls"), "utf8").catch(() => "");
    return {
      exitCode,
      calls: calls.split("\n").filter((call) => call && call !== "inspect"),
      cleared: (await readFile(join(dir, "cleared"), "utf8").catch(() => ""))
        .split("\n")
        .filter(Boolean),
      database: (await readdir(join(dir, "db"))).sort(),
      media: (await readdir(join(dir, "db", "media"))).sort(),
      kept: (await readdir(dir)).filter((name) => name.startsWith("db."))
        .length,
    };
  }

  it("puts back the backup with every file, and keeps what it replaced", async () => {
    expect(await restore({})).toEqual({
      exitCode: 0,
      // The brain last, so that its bot signs in to the restored homeserver.
      calls: ["stop", "run", "start", "ps", "restart"],
      database: ["media", "restored"],
      media: ["both", "lost", "newer"],
      kept: 1,
      // One-time keys may be used by now. Apps are ahead of the backup, and
      // would pass over new messages unless they sign in again.
      cleared: [
        "query raw clear onetimekeyid4225_otk --confirm",
        "query raw clear token_userdeviceid --confirm",
        "query raw clear userdeviceid_token --confirm",
      ],
    });
  });

  it("goes on with the database it had when the restore fails", async () => {
    expect(await restore({ succeeds: false })).toMatchObject({
      exitCode: 1,
      calls: ["stop", "run", "start"],
      database: ["broken", "media"],
      media: ["both", "newer"],
      kept: 0,
    });
  });

  it("touches nothing without a backup", async () => {
    expect(await restore({ hasBackup: false })).toMatchObject({
      exitCode: 1,
      calls: [],
      database: ["broken", "media"],
    });
  });
});
