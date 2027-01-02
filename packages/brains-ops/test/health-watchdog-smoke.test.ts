import { describe, expect, it } from "bun:test";
import { runProcess } from "@brains/utils/run-process";
import { mkdir, mkdtemp, readdir, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";

import { healthWatchdogScript } from "@brains/deploy-support/health-watchdog";

import {
  assertHealthWatchdogSmokeTarget,
  renderHealthWatchdogSmokeRemoteScript,
  runHealthWatchdogSmoke,
} from "../src/health-watchdog-smoke";
import type { StressCommandRunner } from "../src/stress-command";

async function createSmokePilotRepo(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "brains-ops-watchdog-smoke-test-"));
  const files = {
    "deploy/hosts/rover-smoke.json": JSON.stringify({
      instance: "rover-smoke",
      project: "test",
      serverId: 1,
      method: "verified",
      approvedBy: "fixture",
      state: "active",
      key: "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIAcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcH",
    }),
    "pilot.yaml": `brainVersion: 0.2.0-alpha.260
bundleContract: capability-bundles-v1
githubOrg: rizom-ai
contentRepoPrefix: rover-
domainSuffix: .rizom.ai
bundles:
  - core
openaiApiKey: OPENAI_API_KEY
gitSyncToken: GIT_SYNC_TOKEN
contentRepoAdminToken: CONTENT_REPO_ADMIN_TOKEN
agePublicKey: age1testpublickey
`,
    "users/smoke.yaml": `handle: smoke
discord:
  enabled: false
`,
    "cohorts/smoke.yaml": `members:
  - smoke
`,
  } satisfies Record<string, string>;
  for (const [relativePath, content] of Object.entries(files)) {
    const path = join(root, relativePath);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, content);
  }
  return root;
}

describe("health watchdog fleet smoke", () => {
  it("renders valid remote Bash with the canonical packaged watchdog", async () => {
    const script = renderHealthWatchdogSmokeRemoteScript();
    const syntax = await runProcess(["bash", "-n"], { stdin: script });

    expect(syntax.exitCode).toBe(0);
    expect(syntax.stderr).toBe("");
    expect(script).not.toContain("__WATCHDOG_PAYLOAD_BASE64__");
    expect(script).not.toContain("__WATCHDOG_LABEL_FILTER__");
    expect(script).toContain(
      'watchdog_label_filter="ai.rizom.brain.watchdog=true"',
    );
    expect(script).toContain(
      'cmp -s "$expected_watchdog" "$installed_watchdog"',
    );
    expect(script).toContain('    "$installed_watchdog" \\');
    const encodedPayload = script.match(
      /watchdog_payload_base64="([A-Za-z0-9+/=]+)"/,
    )?.[1];
    expect(encodedPayload).toBeDefined();
    expect(Buffer.from(encodedPayload ?? "", "base64").toString("utf8")).toBe(
      healthWatchdogScript,
    );
  });

  it("leaves no incident of the deployed brain among the evidence", async () => {
    const runId = `test-${crypto.randomUUID()}`;
    const remoteDir = `/tmp/brains-health-watchdog-smoke-${runId}`;
    const bin = await mkdtemp(join(tmpdir(), "brains-ops-watchdog-bin-"));
    const fixture = `20270102T000000Z-watchdog-smoke-brain-brains-watchdog-smoke-${runId}-brain-abc.log`;
    const stubs = {
      id: "echo 0",
      docker: "exit 0",
      logger: "exit 0",
      // Meanwhile the watchdog found the deployed brain unhealthy as well. Then
      // the smoke gives up, which still leaves its evidence to be copied.
      systemctl: `echo 'Sign in: /setup?token=private' >"${remoteDir}/incidents/20270102T000000Z-rover-rover-web-abc.log"
echo smoke-brain-start >"${remoteDir}/incidents/${fixture}"
exit 1`,
    };
    for (const [name, body] of Object.entries(stubs))
      await writeFile(join(bin, name), `#!/usr/bin/env bash\n${body}\n`, {
        mode: 0o755,
      });
    try {
      const result = await runProcess(["bash", "-s", "--", "run", runId], {
        stdin: renderHealthWatchdogSmokeRemoteScript(),
        env: { PATH: `${bin}:${process.env["PATH"] ?? ""}` },
      });
      expect(result.stderr).toContain("watchdog timer is not enabled");
      expect(await readdir(join(remoteDir, "incidents"))).toEqual([fixture]);
    } finally {
      await rm(remoteDir, { recursive: true, force: true });
      await rm(bin, { recursive: true, force: true });
    }
  });

  it("accepts only an explicitly confirmed smoke fleet target", async () => {
    expect(() =>
      assertHealthWatchdogSmokeTarget({
        handle: "smoke",
        domain: "smoke.rizom.ai",
        confirmation: "watchdog-smoke:smoke",
        runId: "gha-123-1",
      }),
    ).not.toThrow();
    expect(() =>
      assertHealthWatchdogSmokeTarget({
        handle: "alice",
        domain: "alice.rizom.ai",
        confirmation: "watchdog-smoke:alice",
        runId: "gha-123-1",
      }),
    ).toThrow("smoke-only");
    expect(() =>
      assertHealthWatchdogSmokeTarget({
        handle: "smoke",
        domain: "smoke.rizom.ai",
        confirmation: "yes",
        runId: "gha-123-1",
      }),
    ).toThrow("--confirm watchdog-smoke:smoke");
    expect(() =>
      assertHealthWatchdogSmokeTarget({
        handle: "smoke",
        domain: "smoke.rizom.ai",
        confirmation: "watchdog-smoke:smoke",
        runId: "../unsafe",
      }),
    ).toThrow("run ID is invalid");
  });

  it("resolves the smoke fleet host and preserves workflow evidence", async () => {
    const rootDir = await createSmokePilotRepo();
    const artifactsDir = join(rootDir, "artifacts");
    const calls: Array<{ command: string; args: readonly string[] }> = [];
    const runner: StressCommandRunner = async (command, args, options) => {
      calls.push({ command, args });
      expect(args[0]).toBe("-F");
      if (command === "scp") {
        await writeFile(join(artifactsDir, "summary.txt"), "success=true\n");
        return { exitCode: 0, stdout: "", stderr: "" };
      }
      if (command === "ssh") {
        expect(options?.stdin).toContain("watchdog_label_filter=");
        return { exitCode: 0, stdout: "PASS\n", stderr: "" };
      }
      throw new Error(`Unexpected command: ${command}`);
    };
    const requestedUrls: string[] = [];

    const result = await runHealthWatchdogSmoke({
      rootDir,
      handle: "smoke",
      confirmation: "watchdog-smoke:smoke",
      runId: "gha-123-1",
      artifactsDir,
      env: {
        HCLOUD_PROJECT: "test",
        HCLOUD_TOKEN: "hetzner-token",
        KAMAL_SSH_PRIVATE_KEY: "PRIVATE KEY",
      },
      fetchImpl(input) {
        requestedUrls.push(input.toString());
        return Promise.resolve(
          Response.json({
            servers: [
              {
                id: 1,
                labels: { brain: "rover-smoke" },
                status: "running",
                public_net: { ipv4: { ip: "203.0.113.10" } },
              },
            ],
          }),
        );
      },
      commandRunner: runner,
      logger: () => undefined,
    });

    expect(result).toMatchObject({
      success: true,
      runId: "gha-123-1",
      artifactsDir,
      target: {
        handle: "smoke",
        domain: "smoke.rizom.ai",
        serverIp: "203.0.113.10",
      },
    });
    expect(requestedUrls[0]).toContain("label_selector=brain%3Drover-smoke");
    expect(calls.map((call) => call.command)).toEqual(["ssh", "scp", "ssh"]);
    expect(calls[0]?.args).toContain("run");
    expect(calls[2]?.args).toContain("cleanup");
  });

  it("fails closed when scp succeeds without the required remote summary", async () => {
    const rootDir = await createSmokePilotRepo();
    const calls: string[] = [];
    const runner: StressCommandRunner = async (command) => {
      calls.push(command);
      return { exitCode: 0, stdout: "", stderr: "" };
    };

    await expect(
      runHealthWatchdogSmoke({
        rootDir,
        handle: "smoke",
        confirmation: "watchdog-smoke:smoke",
        runId: "gha-124-1",
        env: {
          HCLOUD_PROJECT: "test",
          HCLOUD_TOKEN: "hetzner-token",
          KAMAL_SSH_PRIVATE_KEY: "PRIVATE KEY",
        },
        fetchImpl() {
          return Promise.resolve(
            Response.json({
              servers: [
                {
                  id: 1,
                  labels: { brain: "rover-smoke" },
                  status: "running",
                  public_net: { ipv4: { ip: "203.0.113.10" } },
                },
              ],
            }),
          );
        },
        commandRunner: runner,
        logger: () => undefined,
      }),
    ).rejects.toThrow("evidence is missing summary.txt");
    expect(calls).toEqual(["ssh", "scp", "ssh"]);
  });
});
