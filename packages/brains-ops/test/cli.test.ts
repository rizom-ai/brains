import { createTempDir } from "@brains/test-utils";
import { fromYaml } from "@brains/utils/yaml";
import { getErrorMessage } from "@brains/utils/error";
import { describe, expect, it } from "bun:test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";

import packageJson from "../package.json";
import type { ResolvedUser } from "../src/load-registry";
import { parseArgs } from "../src/parse-args";
import { runCommand } from "../src/run-command";

async function createPilotRepo(files: Record<string, string>): Promise<string> {
  const root = await createTempDir("brains-ops-cli-");

  for (const [relativePath, content] of Object.entries(files)) {
    const filePath = join(root, relativePath);
    await mkdir(dirname(filePath), { recursive: true });
    await writeFile(filePath, content);
  }

  return root;
}

describe("brains-ops parseArgs", () => {
  it("parses render command with repo path", () => {
    const result = parseArgs(["render", "/tmp/rover-pilot"]);
    expect(result.command).toBe("render");
    expect(result.args).toEqual(["/tmp/rover-pilot"]);
  });

  it("parses onboard with repo path and handle", () => {
    const result = parseArgs(["onboard", "/tmp/rover-pilot", "alice"]);
    expect(result.command).toBe("onboard");
    expect(result.args).toEqual(["/tmp/rover-pilot", "alice"]);
  });

  it("parses user:add with Discord and anchor id flags", () => {
    const result = parseArgs([
      "user:add",
      "/tmp/rover-pilot",
      "alice",
      "--cohort",
      "cohort-1",
      "--discord",
      "--anchor-id",
      "1234567890",
    ]);
    expect(result.command).toBe("user:add");
    expect(result.args).toEqual(["/tmp/rover-pilot", "alice"]);
    expect(result.flags["cohort"]).toBe("cohort-1");
    expect(result.flags["discord"]).toBe(true);
    expect(result.flags["anchor-id"]).toBe("1234567890");
  });

  it("parses batch user offboarding with explicit apply confirmation", () => {
    const result = parseArgs([
      "user:offboard",
      "/tmp/rover-pilot",
      "bob",
      "alice",
      "--apply",
      "--confirm",
      "sunset:pilot:alice=41,bob=42",
    ]);
    expect(result.command).toBe("user:offboard");
    expect(result.args).toEqual(["/tmp/rover-pilot", "bob", "alice"]);
    expect(result.flags).toMatchObject({
      apply: true,
      confirm: "sunset:pilot:alice=41,bob=42",
    });
  });

  it("parses init command with repo path", () => {
    const result = parseArgs(["init", "/tmp/rover-pilot"]);
    expect(result.command).toBe("init");
    expect(result.args).toEqual(["/tmp/rover-pilot"]);
  });

  it("parses crossover staging with bundle review and site pins", () => {
    const result = parseArgs([
      "crossover:stage",
      "/tmp/rover-pilot",
      "/tmp/review",
      "/tmp/bundle-review.yaml",
      "/tmp/site-pins.yaml",
    ]);
    expect(result.command).toBe("crossover:stage");
    expect(result.args).toEqual([
      "/tmp/rover-pilot",
      "/tmp/review",
      "/tmp/bundle-review.yaml",
      "/tmp/site-pins.yaml",
    ]);
  });

  it("parses secrets:push with repo path and dry-run", () => {
    const result = parseArgs(["secrets:push", "/tmp/rover-pilot", "--dry-run"]);
    expect(result.command).toBe("secrets:push");
    expect(result.args).toEqual(["/tmp/rover-pilot"]);
    expect(result.flags["dry-run"]).toBe(true);
  });

  it("parses secrets:encrypt with repo path, handle, and dry-run", () => {
    const result = parseArgs([
      "secrets:encrypt",
      "/tmp/rover-pilot",
      "alice",
      "--dry-run",
    ]);
    expect(result.command).toBe("secrets:encrypt");
    expect(result.args).toEqual(["/tmp/rover-pilot", "alice"]);
    expect(result.flags["dry-run"]).toBe(true);
  });

  it("parses age-key:bootstrap with repo path and push target", () => {
    const result = parseArgs([
      "age-key:bootstrap",
      "/tmp/rover-pilot",
      "--push-to",
      "gh",
    ]);
    expect(result.command).toBe("age-key:bootstrap");
    expect(result.args).toEqual(["/tmp/rover-pilot"]);
    expect(result.flags["push-to"]).toBe("gh");
  });

  it("parses ssh-key:bootstrap with repo path and push target", () => {
    const result = parseArgs([
      "ssh-key:bootstrap",
      "/tmp/rover-pilot",
      "--push-to",
      "gh",
    ]);
    expect(result.command).toBe("ssh-key:bootstrap");
    expect(result.args).toEqual(["/tmp/rover-pilot"]);
    expect(result.flags["push-to"]).toBe("gh");
  });

  it("parses cert:bootstrap with repo path, handle, and push target", () => {
    const result = parseArgs([
      "cert:bootstrap",
      "/tmp/rover-pilot",
      "--handle",
      "rizom-ai",
      "--push-to",
      "gh",
    ]);
    expect(result.command).toBe("cert:bootstrap");
    expect(result.args).toEqual(["/tmp/rover-pilot"]);
    expect(result.flags["handle"]).toBe("rizom-ai");
    expect(result.flags["push-to"]).toBe("gh");
  });

  it("parses verify-user with repo path and handle", () => {
    const result = parseArgs(["verify-user", "/tmp/rover-pilot", "alice"]);
    expect(result.command).toBe("verify-user");
    expect(result.args).toEqual(["/tmp/rover-pilot", "alice"]);
  });

  it("parses smoke-only directory-sync stress options", () => {
    const result = parseArgs([
      "stress:directory-sync",
      "/tmp/rover-pilot",
      "smoke",
      "--profile",
      "load",
      "--confirm",
      "stress:smoke",
      "--artifacts-dir",
      "/tmp/artifacts",
    ]);
    expect(result.command).toBe("stress:directory-sync");
    expect(result.args).toEqual(["/tmp/rover-pilot", "smoke"]);
    expect(result.flags).toMatchObject({
      profile: "load",
      confirm: "stress:smoke",
      "artifacts-dir": "/tmp/artifacts",
    });
  });

  it("parses health watchdog smoke workflow options", () => {
    const result = parseArgs([
      "smoke:health-watchdog",
      "/tmp/rover-pilot",
      "smoke",
      "--confirm",
      "watchdog-smoke:smoke",
      "--run-id",
      "gha-123-1",
      "--artifacts-dir",
      "/tmp/artifacts",
    ]);
    expect(result.command).toBe("smoke:health-watchdog");
    expect(result.args).toEqual(["/tmp/rover-pilot", "smoke"]);
    expect(result.flags).toMatchObject({
      confirm: "watchdog-smoke:smoke",
      "run-id": "gha-123-1",
      "artifacts-dir": "/tmp/artifacts",
    });
  });

  it("parses the write-free directory-sync credential check", () => {
    const result = parseArgs([
      "stress:directory-sync:verify-access",
      "/tmp/rover-pilot",
      "smoke",
      "--confirm",
      "stress:smoke",
      "--artifacts-dir",
      "/tmp/artifacts",
    ]);
    expect(result.command).toBe("stress:directory-sync:verify-access");
    expect(result.args).toEqual(["/tmp/rover-pilot", "smoke"]);
    expect(result.flags).toMatchObject({
      confirm: "stress:smoke",
      "artifacts-dir": "/tmp/artifacts",
    });
  });

  it("parses exact legacy projection job recovery arguments", () => {
    const result = parseArgs([
      "recover:retire-legacy-projection-job",
      "/data/brain-jobs.db",
      "job-legacy",
      "--type",
      "skill:project",
      "--confirm",
      "retire:job-legacy",
    ]);
    expect(result.command).toBe("recover:retire-legacy-projection-job");
    expect(result.args).toEqual(["/data/brain-jobs.db", "job-legacy"]);
    expect(result.flags).toMatchObject({
      type: "skill:project",
      confirm: "retire:job-legacy",
    });
  });

  it("defaults to help when no args", () => {
    const result = parseArgs([]);
    expect(result.command).toBe("help");
  });
});

describe("brains-ops runCommand", () => {
  const baseFiles = {
    "pilot.yaml": `brainVersion: 0.1.1-alpha.14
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
    "users/alice.yaml": `handle: alice
discord:
  enabled: false
`,
    "users/bob.yaml": `handle: bob
discord:
  enabled: true
`,
    "cohorts/canary.yaml": `members:
  - alice
  - bob
`,
  } satisfies Record<string, string>;

  it("init names the edited scaffold files it kept", async () => {
    const repo = join(await createTempDir("brains-ops-cli-"), "rover-pilot");
    const first = await runCommand({
      command: "init",
      args: [repo],
      flags: {},
    });
    expect(first).toEqual({ success: true, message: `Initialized ${repo}` });

    const workflow = join(repo, ".github", "workflows", "offboard-backups.yml");
    await writeFile(workflow, "# operator-owned\n");
    const rerun = await runCommand({
      command: "init",
      args: [repo],
      flags: {},
    });

    expect(rerun.success).toBeTrue();
    expect(rerun.message).toContain("  .github/workflows/offboard-backups.yml");
    expect(rerun.message).toContain("bun x brains-ops init <empty-dir>");
    expect(await readFile(workflow, "utf8")).toBe("# operator-owned\n");
  });

  it("runs exact unowned legacy projection recovery behind confirmation", async () => {
    const calls: unknown[] = [];
    const result = await runCommand(
      {
        command: "recover:retire-legacy-projection-job",
        args: ["/data/brain-jobs.db", "job-legacy"],
        flags: {
          type: "skill:project",
          confirm: "retire:job-legacy",
        },
      },
      {
        legacyProjectionJobRecoveryRunner: async (options) => {
          calls.push(options);
          return {
            databasePath: "/data/brain-jobs.db",
            retired: true,
            job: {
              id: "job-legacy",
              type: "skill:project",
              status: "failed",
              retryCount: 0,
              maxRetries: 3,
              createdAt: 1,
              startedAt: 2,
              completedAt: 3,
            },
          };
        },
      },
    );

    expect(result).toEqual({
      success: true,
      message:
        "Retired unowned legacy projection job job-legacy (skill:project)",
    });
    expect(calls).toEqual([
      {
        databasePath: "/data/brain-jobs.db",
        jobId: "job-legacy",
        jobType: "skill:project",
        confirmation: "retire:job-legacy",
        dryRun: false,
      },
    ]);
  });

  it("requires dry-run or exact confirmation for legacy job recovery", async () => {
    const missingGate = await runCommand({
      command: "recover:retire-legacy-projection-job",
      args: ["/data/brain-jobs.db", "job-legacy"],
      flags: { type: "skill:project" },
    });
    const unsupportedType = await runCommand({
      command: "recover:retire-legacy-projection-job",
      args: ["/data/brain-jobs.db", "job-legacy"],
      flags: { type: "site-build", "dry-run": true },
    });

    expect(missingGate.success).toBe(false);
    expect(missingGate.message).toContain("Usage:");
    expect(unsupportedType).toEqual({
      success: false,
      message: "Unsupported legacy projection job type: site-build",
    });
  });

  it("creates repo skeleton for init command", async () => {
    const root = await createTempDir("brains-ops-run-");
    const repo = join(root, "rover-pilot");

    const result = await runCommand({
      command: "init",
      args: [repo],
      flags: {},
    });

    expect(result.success).toBe(true);
    expect(await readFile(join(repo, "pilot.yaml"), "utf8")).not.toContain(
      "schemaVersion:",
    );
  });

  it("renders table for render command", async () => {
    const root = await createPilotRepo(baseFiles);

    const result = await runCommand(
      {
        command: "render",
        args: [root],
        flags: {},
      },
      {
        resolveStatus() {
          return Promise.resolve(undefined);
        },
      },
    );

    expect(result.success).toBe(true);
    const table = await readFile(join(root, "views/users.md"), "utf8");
    expect(table).toContain("| alice | canary | core |  |  |");
    expect(table).toContain("| alice.rizom.ai | rover-alice-content |");
  });

  it("uses built-in live probes for render when no custom resolver is provided", async () => {
    const root = await createPilotRepo(baseFiles);

    const result = await runCommand(
      {
        command: "render",
        args: [root],
        flags: {},
      },
      {
        lookupHost(hostname) {
          expect(hostname).toBe("alice.rizom.ai");
          return Promise.resolve({ address: "203.0.113.10", family: 4 });
        },
        fetchImpl(input, init) {
          const url = typeof input === "string" ? input : input.toString();

          if (
            url === "https://alice.rizom.ai/health/ready" ||
            url === "https://alice.rizom.ai/health/operate"
          ) {
            expect(init?.method).toBe("GET");
            return Promise.resolve(new Response("ok", { status: 200 }));
          }

          if (url === "https://alice.rizom.ai/mcp") {
            expect(init?.method).toBe("POST");
            return Promise.resolve(
              new Response(
                JSON.stringify({
                  jsonrpc: "2.0",
                  error: {
                    code: -32001,
                    message: "Unauthorized: Bearer token required",
                  },
                  id: null,
                }),
                {
                  status: 401,
                  headers: { "content-type": "application/json" },
                },
              ),
            );
          }

          throw new Error(`Unexpected URL: ${url}`);
        },
      },
    );

    expect(result.success).toBe(true);
    const table = await readFile(join(root, "views/users.md"), "utf8");
    expect(table).toContain(
      "| alice | canary | core |  |  | 0.1.1-alpha.14 | alice.rizom.ai | rover-alice-content | off | ready | ready | ready | ready |",
    );
  });

  it("does not report a deployment ready when operational health is degraded", async () => {
    const root = await createPilotRepo(baseFiles);

    const result = await runCommand(
      {
        command: "render",
        args: [root],
        flags: {},
      },
      {
        lookupHost: async () => ({ address: "203.0.113.10", family: 4 }),
        fetchImpl(input) {
          const url = typeof input === "string" ? input : input.toString();
          if (url.endsWith("/health/ready")) {
            return Promise.resolve(new Response("ok", { status: 200 }));
          }
          if (url.endsWith("/health/operate")) {
            return Promise.resolve(new Response("degraded", { status: 503 }));
          }
          if (url.endsWith("/mcp")) {
            return Promise.resolve(
              new Response("Unauthorized", { status: 401 }),
            );
          }
          throw new Error(`Unexpected URL: ${url}`);
        },
      },
    );

    expect(result.success).toBe(true);
    const table = await readFile(join(root, "views/users.md"), "utf8");
    expect(table).toContain(
      "| alice | canary | core |  |  | 0.1.1-alpha.14 | alice.rizom.ai | rover-alice-content | off | ready | failed | ready | ready |",
    );
  });

  it("renders table with injected observed status", async () => {
    const root = await createPilotRepo(baseFiles);

    const result = await runCommand(
      {
        command: "render",
        args: [root],
        flags: {},
      },
      {
        resolveStatus(user) {
          return Promise.resolve(
            user.handle === "alice"
              ? {
                  serverStatus: "ready",
                  deployStatus: "ready",
                  dnsStatus: "ready",
                  mcpStatus: "failed",
                }
              : undefined,
          );
        },
      },
    );

    expect(result.success).toBe(true);
    const table = await readFile(join(root, "views/users.md"), "utf8");
    expect(table).toContain(
      "| alice | canary | core |  |  | 0.1.1-alpha.14 | alice.rizom.ai | rover-alice-content | off | ready | ready | ready | failed |",
    );
  });

  it("adds a pilot user from the CLI", async () => {
    const root = await createPilotRepo({
      "pilot.yaml": baseFiles["pilot.yaml"],
      "cohorts/cohort-1.yaml": `members:\n  - alice\n`,
    });

    const result = await runCommand({
      command: "user:add",
      args: [root, "bob"],
      flags: { cohort: "cohort-1", discord: true },
    });

    expect(result.success).toBe(true);
    expect(result.message).toBe(
      "Added bob to cohort-1. No content repository: set up its off-server backup before real use.",
    );
    expect(await readFile(join(root, "users/bob.yaml"), "utf8")).toContain(
      "enabled: true",
    );
    expect(
      await readFile(join(root, "users/bob.secrets.yaml"), "utf8"),
    ).toContain("discordBotToken: ");
    expect(await readFile(join(root, "cohorts/cohort-1.yaml"), "utf8")).toBe(
      `members:\n  - alice\n  - bob\n`,
    );
  });

  it.each(["person", "team", "organization"])(
    "stages reviewed %s ownership and setup together for a new handle",
    async (kind) => {
      const root = await createPilotRepo({
        "pilot.yaml": baseFiles["pilot.yaml"],
      });
      const email = "setup+first@example.com";
      const args = parseArgs([
        "user:add",
        root,
        "orchard",
        "--cohort",
        "trial",
        "--anchor-kind",
        kind,
        "--setup-email-stdin",
      ]);
      const result = await runCommand(args, {
        readSetupEmail: async () => `${email}\n`,
      });
      expect(result.success).toBe(true);
      expect(result.message).not.toContain(email);
      expect(result.message).toContain("No server created or email sent");
      expect(result.message).toContain("set up its off-server backup");
      const file = join(root, "users/orchard.yaml");
      const content = await readFile(file, "utf8");
      expect(fromYaml(content)).toEqual({
        handle: "orchard",
        contentRepoOverride: false,
        anchorKind: kind,
        setup: { delivery: "email", email },
        anchorProfile: { name: "Orchard" },
        discord: { enabled: false },
      });
      expect(
        await runCommand(
          {
            ...args,
            flags: {
              ...args.flags,
              cohort: "another",
            },
          },
          { readSetupEmail: async () => "other@example.com" },
        ).catch(getErrorMessage),
      ).toBe("Hosted setup requires a new handle");
      expect(await readFile(file, "utf8")).toBe(content);
      expect(await Bun.file(join(root, "cohorts/another.yaml")).exists()).toBe(
        false,
      );
    },
  );

  it.each([
    ["cohorts/other.yaml", "members: [orchard]\n"],
    ["deploy/hosts/rover-orchard.json", "{}"],
    ["users/orchard.secrets.yaml.age", "already staged"],
  ])("does not reuse a hosted handle from %s", async (path, content) => {
    const root = await createPilotRepo({ [path]: content });
    expect(
      await runCommand(
        {
          command: "user:add",
          args: [root, "orchard"],
          flags: {
            cohort: "trial",
            "anchor-kind": "person",
            "setup-email-stdin": true,
          },
        },
        { readSetupEmail: async () => "new@example.com" },
      ).catch(getErrorMessage),
    ).toBe("Hosted setup requires a new handle");
    expect(await Bun.file(join(root, "users/orchard.yaml")).exists()).toBe(
      false,
    );
  });

  it("preserves handle strings in the user and cohort across additions", async () => {
    const root = await createPilotRepo({});
    for (const handle of ["42", "true"]) {
      const result = await runCommand(
        {
          command: "user:add",
          args: [root, handle],
          flags: {
            cohort: "trial",
            "anchor-kind": "team",
            "setup-email-stdin": true,
          },
        },
        { readSetupEmail: async () => "new@example.com" },
      );
      expect(result.success).toBe(true);
      expect(
        fromYaml(await readFile(join(root, `users/${handle}.yaml`), "utf8")),
      ).toMatchObject({
        handle,
        anchorProfile: { name: handle === "42" ? "42" : "True" },
      });
    }
    expect(
      fromYaml(await readFile(join(root, "cohorts/trial.yaml"), "utf8")),
    ).toEqual({ members: ["42", "true"] });
  });

  it("refuses partial and invalid hosted setup before writing a user", async () => {
    const root = await createPilotRepo({});
    const args = [root, "orchard"];
    for (const partial of [
      { "setup-email-stdin": true },
      { "anchor-kind": "team" },
    ]) {
      const result = await runCommand({
        command: "user:add",
        args,
        flags: { cohort: "trial", ...partial },
      });
      expect(result.success).toBe(false);
    }
    for (const [kind, email] of [
      ["admin", "a@example.com"],
      ["team", "bad\nemail"],
      ["team", "\n"],
      ["team", "a@example.org\nb@example.org"],
    ] as const) {
      expect(
        await runCommand(
          {
            command: "user:add",
            args,
            flags: {
              cohort: "trial",
              "anchor-kind": kind,
              "setup-email-stdin": true,
            },
          },
          { readSetupEmail: async () => email },
        ).catch(getErrorMessage),
      ).toContain("valid setup email");
    }
    expect(await Bun.file(join(root, "users/orchard.yaml")).exists()).toBe(
      false,
    );
    expect(await Bun.file(join(root, "cohorts/trial.yaml")).exists()).toBe(
      false,
    );
  });

  it("keeps --anchor-id as enabling Discord", async () => {
    const root = await createPilotRepo({
      "pilot.yaml": baseFiles["pilot.yaml"],
      "cohorts/cohort-1.yaml": `members:\n  - alice\n`,
    });

    const result = await runCommand({
      command: "user:add",
      args: [root, "bob"],
      flags: { cohort: "cohort-1", "anchor-id": "1234567890" },
    });

    expect(result.success).toBe(true);
    expect(await readFile(join(root, "users/bob.yaml"), "utf8")).toContain(
      'enabled: true\n  anchorUserId: "1234567890"',
    );
    expect(
      await readFile(join(root, "users/bob.secrets.yaml"), "utf8"),
    ).toContain("discordBotToken: ");
  });

  it("returns usage error when user:add is missing cohort", async () => {
    const result = await runCommand({
      command: "user:add",
      args: ["/tmp/rover-pilot", "alice"],
      flags: {},
    });

    expect(result.success).toBe(false);
    expect(result.message).toContain(
      "Usage: brains-ops user:add <repo> <handle> --cohort <cohort> [--discord] [--anchor-id <id>]",
    );
  });

  it("returns usage error when user:offboard is missing handles", async () => {
    const result = await runCommand({
      command: "user:offboard",
      args: ["/tmp/rover-pilot"],
      flags: {},
    });

    expect(result.success).toBe(false);
    expect(result.message).toContain(
      "Usage: brains-ops user:offboard <repo> <handle>...",
    );
  });

  it("deletes expired offboard backups, or names them in a dry run", async () => {
    const held = [
      {
        id: "1",
        handle: "alice",
        serverId: 1,
        deleteAfter: "2000-01-01",
        location: "Hetzner image 1",
      },
      {
        id: "2",
        handle: "carol",
        serverId: 2,
        deleteAfter: "9999-01-01",
        location: "Hetzner image 2",
      },
    ];
    const removed: string[] = [];
    const lines: string[] = [];
    const offboardBackups = {
      kind: "Hetzner image",
      find: async (): Promise<undefined> => undefined,
      ranSince: async (): Promise<boolean> => false,
      capture: async (): Promise<never> => {
        throw new Error("not used");
      },
      expired: async (today: string): Promise<typeof held> =>
        held.filter((backup) => backup.deleteAfter <= today),
      remove: async (backup: { id: string }): Promise<void> => {
        removed.push(backup.id);
      },
    };
    const dependencies = {
      offboardBackups,
      logger: (line: string): void => {
        lines.push(line);
      },
    };
    const preview = await runCommand(
      parseArgs(["offboard:prune-backups", "--dry-run"]),
      dependencies,
    );
    expect(preview).toEqual({
      success: true,
      message: "Dry run: 1 expired offboard backup(s) to delete",
    });
    expect(removed).toEqual([]);
    const result = await runCommand(
      parseArgs(["offboard:prune-backups"]),
      dependencies,
    );
    expect(result).toEqual({
      success: true,
      message: "Deleted 1 expired offboard backup(s)",
    });
    expect(removed).toEqual(["1"]);
    expect(lines.at(-1)).toBe(
      "Deleted expired offboard backup Hetzner image 1 (alice, due 2000-01-01)",
    );
  });

  it("needs a Hetzner token to prune offboard backups", async () => {
    await expect(
      runCommand(parseArgs(["offboard:prune-backups"]), { env: {} }),
    ).rejects.toThrow("HCLOUD_TOKEN");
  });

  it("returns usage error when onboard missing handle", async () => {
    const result = await runCommand({
      command: "onboard",
      args: ["/tmp/rover-pilot"],
      flags: {},
    });

    expect(result.success).toBe(false);
    expect(result.message).toContain(
      "Usage: brains-ops onboard <repo> <handle>",
    );
  });

  it("runs an injected directory-sync stress driver", async () => {
    const result = await runCommand(
      {
        command: "stress:directory-sync",
        args: ["/tmp/rover-pilot", "smoke"],
        flags: {
          profile: "regression",
          confirm: "stress:smoke",
          "artifacts-dir": "/tmp/artifacts",
        },
      },
      {
        async directorySyncStressRunner(options) {
          expect(options).toMatchObject({
            rootDir: "/tmp/rover-pilot",
            handle: "smoke",
            profile: "regression",
            confirmation: "stress:smoke",
            artifactsDir: "/tmp/artifacts",
          });
          return {
            runId: "20260805170000",
            artifactsDir: "/tmp/artifacts",
            target: {
              handle: "smoke",
              domain: "smoke.rizom.ai",
              contentRepo: "rizom-ai/rover-smoke-content",
            },
            startedAt: "2026-08-05T17:00:00.000Z",
            completedAt: "2026-08-05T17:05:00.000Z",
            report: {
              profile: "regression",
              success: true,
              baseline: {
                entities: 41,
                notes: 7,
                version: "0.2.0-alpha.253",
              },
              phases: [],
              cleanup: {
                success: true,
                probesRemaining: 0,
                finalEntities: 41,
                finalNotes: 7,
              },
              metrics: { health: [], runtime: [] },
            },
          };
        },
      },
    );

    expect(result).toEqual({
      success: true,
      message:
        "Passed regression directory-sync stress for smoke; artifacts: /tmp/artifacts",
    });
  });

  it("runs injected health watchdog smoke and cleanup drivers", async () => {
    const smoke = await runCommand(
      {
        command: "smoke:health-watchdog",
        args: ["/tmp/rover-pilot", "smoke"],
        flags: {
          confirm: "watchdog-smoke:smoke",
          "run-id": "gha-123-1",
          "artifacts-dir": "/tmp/artifacts",
        },
      },
      {
        async healthWatchdogSmokeRunner(options) {
          expect(options).toMatchObject({
            rootDir: "/tmp/rover-pilot",
            handle: "smoke",
            confirmation: "watchdog-smoke:smoke",
            runId: "gha-123-1",
            artifactsDir: "/tmp/artifacts",
          });
          return {
            success: true,
            runId: "gha-123-1",
            artifactsDir: "/tmp/artifacts",
            target: {
              handle: "smoke",
              domain: "smoke.rizom.ai",
              serverIp: "203.0.113.10",
            },
          };
        },
      },
    );
    const cleanup = await runCommand(
      {
        command: "smoke:health-watchdog:cleanup",
        args: ["/tmp/rover-pilot", "smoke"],
        flags: {
          confirm: "watchdog-smoke:smoke",
          "run-id": "gha-123-1",
          "artifacts-dir": "/tmp/cleanup",
        },
      },
      {
        async healthWatchdogSmokeCleanupRunner(options) {
          expect(options).toMatchObject({
            rootDir: "/tmp/rover-pilot",
            handle: "smoke",
            confirmation: "watchdog-smoke:smoke",
            runId: "gha-123-1",
            artifactsDir: "/tmp/cleanup",
          });
          return {
            success: true,
            runId: "gha-123-1",
            artifactsDir: "/tmp/cleanup",
            target: {
              handle: "smoke",
              domain: "smoke.rizom.ai",
              serverIp: "203.0.113.10",
            },
          };
        },
      },
    );

    expect(smoke).toEqual({
      success: true,
      message:
        "Passed health watchdog smoke for smoke; artifacts: /tmp/artifacts",
    });
    expect(cleanup).toEqual({
      success: true,
      message:
        "Cleaned health watchdog smoke fixtures for smoke; artifacts: /tmp/cleanup",
    });
  });

  it("runs an injected directory-sync credential check", async () => {
    const result = await runCommand(
      {
        command: "stress:directory-sync:verify-access",
        args: ["/tmp/rover-pilot", "smoke"],
        flags: {
          confirm: "stress:smoke",
          "artifacts-dir": "/tmp/artifacts",
        },
      },
      {
        async directorySyncStressAccessRunner(options) {
          expect(options).toMatchObject({
            rootDir: "/tmp/rover-pilot",
            handle: "smoke",
            confirmation: "stress:smoke",
            artifactsDir: "/tmp/artifacts",
          });
          return {
            success: true,
            artifactsDir: "/tmp/artifacts",
            checkedAt: "2026-08-10T14:00:00.000Z",
            remoteHead: "abc123",
            target: {
              handle: "smoke",
              domain: "smoke.rizom.ai",
              contentRepo: "rizom-ai/rover-smoke-content",
            },
          };
        },
      },
    );

    expect(result).toEqual({
      success: true,
      message:
        "Verified directory-sync stress access for smoke at abc123; artifacts: /tmp/artifacts",
    });
  });

  it("verifies a site-enabled user from the CLI", async () => {
    const root = await createPilotRepo({
      ...baseFiles,
      "cohorts/canary.yaml": `bundlesOverride:
  - core
  - site
  - publishing
members:
  - alice
  - bob
`,
    });
    const requestedUrls: string[] = [];
    const warnings: string[] = [];

    const result = await runCommand(
      {
        command: "verify-user",
        args: [root, "alice"],
        flags: {},
      },
      {
        logger(message) {
          warnings.push(message);
        },
        fetchImpl(input, init) {
          const url = typeof input === "string" ? input : input.toString();
          requestedUrls.push(`${init?.method ?? "GET"} ${url}`);

          if (url === "https://alice.rizom.ai/health/operate") {
            return Promise.resolve(
              Response.json({
                status: "ready",
                operationalStatus: "operational",
                app: {
                  daemons: [{ name: "webserver", status: "running" }],
                },
              }),
            );
          }

          if (url === "https://alice.rizom.ai/mcp") {
            return Promise.resolve(
              new Response("Unauthorized", { status: 401 }),
            );
          }

          if (
            url === "https://alice.rizom.ai/" ||
            url === "https://alice.rizom.ai/studio"
          ) {
            return Promise.resolve(new Response("ok", { status: 200 }));
          }

          throw new Error(`Unexpected URL: ${url}`);
        },
      },
    );

    expect(result.success).toBe(true);
    expect(result.message).toBe(
      "Verified alice (core,site,publishing) at https://alice.rizom.ai: health, mcp-auth-gate, site, studio",
    );
    expect(requestedUrls).toEqual([
      "GET https://alice.rizom.ai/health/operate",
      "POST https://alice.rizom.ai/mcp",
      "GET https://alice.rizom.ai/",
      "GET https://alice.rizom.ai/studio",
    ]);
    expect(warnings).toEqual([
      "WARN Manual check still required: passkey setup/handoff completed from the setup email.",
    ]);
  });

  it("passes a deploy whose brain only warns, and reports the warning", async () => {
    const root = await createPilotRepo(baseFiles);
    const logged: string[] = [];

    const result = await runCommand(
      { command: "verify-user", args: [root, "alice"], flags: {} },
      {
        logger: (message) => logged.push(message),
        fetchImpl: async (input) => {
          const url = typeof input === "string" ? input : input.toString();
          if (url.endsWith("/mcp"))
            return new Response("Unauthorized", { status: 401 });
          if (!url.endsWith("/health/operate")) return new Response("ok");
          return Response.json({
            status: "ready",
            operationalStatus: "operational",
            checks: [
              { name: "job-worker", status: "healthy" },
              { name: "shell:nightly-backup", status: "warning" },
            ],
            app: { daemons: [{ name: "webserver", status: "running" }] },
          });
        },
      },
    );

    expect(result.success).toBe(true);
    expect(logged).toContain(
      "WARN shell:nightly-backup needs attention: see the brain's log.",
    );
  });

  it("returns usage error when verify-user is missing a handle", async () => {
    const result = await runCommand({
      command: "verify-user",
      args: ["/tmp/rover-pilot"],
      flags: {},
    });

    expect(result.success).toBe(false);
    expect(result.message).toContain(
      "Usage: brains-ops verify-user <repo> <handle>",
    );
  });

  it("retries transient operational degradation before passing", async () => {
    const root = await createPilotRepo(baseFiles);
    let healthAttempts = 0;
    const sleeps: number[] = [];

    const result = await runCommand(
      {
        command: "verify-user",
        args: [root, "alice"],
        flags: {},
      },
      {
        verificationRetryAttempts: 3,
        verificationRetryDelayMs: 25,
        sleep: async (delayMs) => {
          sleeps.push(delayMs);
        },
        fetchImpl(input) {
          const url = typeof input === "string" ? input : input.toString();
          if (url === "https://alice.rizom.ai/health/operate") {
            healthAttempts++;
            return Promise.resolve(
              healthAttempts === 1
                ? new Response("degraded", { status: 503 })
                : Response.json({
                    status: "ready",
                    operationalStatus: "operational",
                    app: { daemons: [] },
                  }),
            );
          }
          if (url === "https://alice.rizom.ai/mcp") {
            return Promise.resolve(
              new Response("Unauthorized", { status: 401 }),
            );
          }
          throw new Error(`Unexpected URL: ${url}`);
        },
      },
    );

    expect(result.success).toBe(true);
    expect(healthAttempts).toBe(2);
    expect(sleeps).toEqual([25]);
  });

  it("includes degraded operational check details in a failed health check", async () => {
    const root = await createPilotRepo(baseFiles);

    const result = await runCommand(
      {
        command: "verify-user",
        args: [root, "alice"],
        flags: {},
      },
      {
        verificationRetryAttempts: 1,
        fetchImpl(input) {
          const url = typeof input === "string" ? input : input.toString();
          if (url === "https://alice.rizom.ai/health/operate") {
            return Promise.resolve(
              Response.json(
                {
                  status: "ready",
                  operationalStatus: "degraded",
                  checks: [
                    {
                      name: "job-worker",
                      status: "degraded",
                      message: "No live worker session",
                    },
                  ],
                  app: { daemons: [] },
                },
                { status: 503 },
              ),
            );
          }
          if (url === "https://alice.rizom.ai/mcp") {
            return Promise.resolve(
              new Response("Unauthorized", { status: 401 }),
            );
          }
          throw new Error(`Unexpected URL: ${url}`);
        },
      },
    );

    expect(result.success).toBe(false);
    expect(result.message).toContain(
      "health: /health/operate returned 503, expected 200 (job-worker: No live worker session)",
    );
  });

  it("reports an unhealthy daemon as a failed health check", async () => {
    const root = await createPilotRepo(baseFiles);

    const result = await runCommand(
      {
        command: "verify-user",
        args: [root, "alice"],
        flags: {},
      },
      {
        verificationRetryAttempts: 1,
        fetchImpl(input) {
          const url = typeof input === "string" ? input : input.toString();
          if (url === "https://alice.rizom.ai/health/operate") {
            return Promise.resolve(
              Response.json({
                status: "ready",
                operationalStatus: "operational",
                app: {
                  daemons: [
                    {
                      name: "site-builder",
                      status: "error",
                      health: {
                        status: "unhealthy",
                        message: "build failed",
                      },
                    },
                  ],
                },
              }),
            );
          }
          if (url === "https://alice.rizom.ai/mcp") {
            return Promise.resolve(
              new Response("Unauthorized", { status: 401 }),
            );
          }
          throw new Error(`Unexpected URL: ${url}`);
        },
      },
    );

    expect(result.success).toBe(false);
    expect(result.message).toContain("passed mcp-auth-gate");
    expect(result.message).toContain("failed:");
    expect(result.message).toContain(
      "health: daemon site-builder is unhealthy",
    );
  });

  it("reports a non-gating /mcp response as a failed mcp-auth-gate check", async () => {
    const root = await createPilotRepo(baseFiles);

    const result = await runCommand(
      {
        command: "verify-user",
        args: [root, "alice"],
        flags: {},
      },
      {
        fetchImpl(input) {
          const url = typeof input === "string" ? input : input.toString();
          if (url === "https://alice.rizom.ai/health/operate") {
            return Promise.resolve(
              Response.json({
                status: "ready",
                operationalStatus: "operational",
                app: { daemons: [] },
              }),
            );
          }
          if (url === "https://alice.rizom.ai/mcp") {
            return Promise.resolve(new Response("ok", { status: 200 }));
          }
          throw new Error(`Unexpected URL: ${url}`);
        },
      },
    );

    expect(result.success).toBe(false);
    expect(result.message).toContain("passed health");
    expect(result.message).toContain(
      "mcp-auth-gate: unauthenticated POST /mcp returned 200",
    );
  });

  it("throws when verify-user is given an unknown handle", async () => {
    const root = await createPilotRepo(baseFiles);

    let caught: Error | undefined;
    try {
      await runCommand(
        {
          command: "verify-user",
          args: [root, "carol"],
          flags: {},
        },
        {
          fetchImpl() {
            throw new Error("fetch should not run for unknown handle");
          },
        },
      );
    } catch (err) {
      if (err instanceof Error) {
        caught = err;
      }
    }

    expect(caught?.message).toContain("Unknown pilot user: carol");
  });

  it("returns usage error when reconcile-cohort missing cohort", async () => {
    const result = await runCommand({
      command: "reconcile-cohort",
      args: ["/tmp/rover-pilot"],
      flags: {},
    });

    expect(result.success).toBe(false);
    expect(result.message).toContain(
      "Usage: brains-ops reconcile-cohort <repo> <cohort>",
    );
  });

  it("returns usage error when secrets:push missing repo", async () => {
    const result = await runCommand({
      command: "secrets:push",
      args: [],
      flags: {},
    });

    expect(result.success).toBe(false);
    expect(result.message).toContain("Usage: brains-ops secrets:push <repo>");
  });

  it("returns usage error when secrets:encrypt missing handle", async () => {
    const result = await runCommand({
      command: "secrets:encrypt",
      args: ["/tmp/rover-pilot"],
      flags: {},
    });

    expect(result.success).toBe(false);
    expect(result.message).toContain(
      "Usage: brains-ops secrets:encrypt <repo> <handle>",
    );
  });

  it("returns usage error when age-key:bootstrap missing repo", async () => {
    const result = await runCommand({
      command: "age-key:bootstrap",
      args: [],
      flags: {},
    });

    expect(result.success).toBe(false);
    expect(result.message).toContain(
      "Usage: brains-ops age-key:bootstrap <repo>",
    );
  });

  it("returns usage error when ssh-key:bootstrap missing repo", async () => {
    const result = await runCommand({
      command: "ssh-key:bootstrap",
      args: [],
      flags: {},
    });

    expect(result.success).toBe(false);
    expect(result.message).toContain(
      "Usage: brains-ops ssh-key:bootstrap <repo>",
    );
  });

  it("returns usage error when cert:bootstrap missing repo", async () => {
    const result = await runCommand({
      command: "cert:bootstrap",
      args: [],
      flags: {},
    });

    expect(result.success).toBe(false);
    expect(result.message).toContain("Usage: brains-ops cert:bootstrap <repo>");
  });

  it("never interprets an empty certificate handle as a fleet bootstrap", async () => {
    const result = await runCommand({
      command: "cert:bootstrap",
      args: ["./pilot"],
      flags: { handle: "", "push-to": "gh" },
    });
    expect(result.success).toBe(false);
    expect(result.message).toContain("Usage: brains-ops cert:bootstrap <repo>");
  });

  it("uses the default runner for onboard", async () => {
    const root = await createPilotRepo(baseFiles);

    const result = await runCommand({
      command: "onboard",
      args: [root, "alice"],
      flags: {},
    });

    expect(result.success).toBe(true);
    expect(
      fromYaml(await readFile(join(root, "users/alice/brain.yaml"), "utf8")),
    ).toEqual(
      fromYaml(
        "brain: brain\nbundleContract: capability-bundles-v1\nkind: professional\ndomain: alice.rizom.ai\nbundles:\n  - core\n\nanchors: []\n\nplugins:\n  directory-sync:\n    git:\n      repo: rizom-ai/rover-alice-content\n      authToken: ${GIT_SYNC_TOKEN}\n",
      ),
    );
    expect(await readFile(join(root, "users/alice/.env"), "utf8")).toBe(
      "BRAIN_VERSION=0.1.1-alpha.14\nCONTENT_REPO=rizom-ai/rover-alice-content\n",
    );
  });

  it("uses the default runner for onboard with a discord anchor user", async () => {
    const root = await createPilotRepo({
      ...baseFiles,
      "users/bob.yaml": `handle: bob\ndiscord:\n  enabled: true\n  anchorUserId: "123456789"\n`,
    });

    const result = await runCommand({
      command: "onboard",
      args: [root, "bob"],
      flags: {},
    });

    expect(result.success).toBe(true);
    expect(
      fromYaml(await readFile(join(root, "users/bob/brain.yaml"), "utf8")),
    ).toMatchObject({ anchors: ["discord:123456789"] });
  });

  it("uses injected operator runner for onboard", async () => {
    const root = await createPilotRepo(baseFiles);
    const calls: string[] = [];

    const runner = async (
      user: ResolvedUser,
    ): Promise<{ brainYaml: string }> => {
      calls.push(`${user.handle}:${user.cohort}:${user.bundles.join(",")}`);
      return {
        brainYaml: `brain: brain\nbundles:\n  - core\ndomain: ${user.domain}\n`,
      };
    };

    const result = await runCommand(
      {
        command: "onboard",
        args: [root, "alice"],
        flags: {},
      },
      { runner },
    );

    expect(result.success).toBe(true);
    expect(calls).toEqual(["alice:canary:core"]);
    expect(await readFile(join(root, "users/alice/brain.yaml"), "utf8")).toBe(
      "brain: brain\nbundles:\n  - core\ndomain: alice.rizom.ai\n",
    );
    expect(await readFile(join(root, "users/alice/.env"), "utf8")).toBe(
      "BRAIN_VERSION=0.1.1-alpha.14\nCONTENT_REPO=rizom-ai/rover-alice-content\n",
    );
  });

  it("uses the default runner for reconcile-all", async () => {
    const root = await createPilotRepo(baseFiles);

    const result = await runCommand({
      command: "reconcile-all",
      args: [root],
      flags: {},
    });

    expect(result.success).toBe(true);
    expect(await readFile(join(root, "users/alice/.env"), "utf8")).toContain(
      "CONTENT_REPO=rizom-ai/rover-alice-content",
    );
    expect(await readFile(join(root, "users/bob/.env"), "utf8")).toContain(
      "CONTENT_REPO=rizom-ai/rover-bob-content",
    );
  });

  it("dry-runs reconcile-all without writing the source repo", async () => {
    const root = await createPilotRepo(baseFiles);

    const result = await runCommand({
      command: "reconcile-all",
      args: [root],
      flags: { "dry-run": true },
    });

    expect(result.success).toBe(true);
    expect(result.message).toBe(
      [
        "Dry-run reconcile found 6 first-pass changed file(s); second pass converged with zero drift",
        "First-pass changed files:",
        "- users/alice/.env",
        "- users/alice/brain.yaml",
        "- users/alice/content/anchor-profile/anchor-profile.md",
        "- users/bob/.env",
        "- users/bob/brain.yaml",
        "- users/bob/content/anchor-profile/anchor-profile.md",
        "Second-pass changed files:",
        "- (none)",
      ].join("\n"),
    );
    expect(await Bun.file(join(root, "users/alice/brain.yaml")).exists()).toBe(
      false,
    );
  });

  it("uses injected operator runner for reconcile-all", async () => {
    const root = await createPilotRepo(baseFiles);
    const calls: string[] = [];

    const runner = async (user: ResolvedUser): Promise<void> => {
      calls.push(`${user.handle}:${user.cohort}:${user.bundles.join(",")}`);
    };

    const result = await runCommand(
      {
        command: "reconcile-all",
        args: [root],
        flags: {},
      },
      { runner },
    );

    expect(result.success).toBe(true);
    expect(calls).toEqual(["alice:canary:core", "bob:canary:core"]);
    expect(await readFile(join(root, "users/bob/.env"), "utf8")).toContain(
      "CONTENT_REPO=rizom-ai/rover-bob-content",
    );
  });

  it("shows help with init included", async () => {
    const result = await runCommand({ command: "help", args: [], flags: {} });

    expect(result.success).toBe(true);
    expect(result.message).toContain("brains-ops — operator CLI");
    expect(result.message).toContain("init <repo>");
    expect(result.message).toContain("render <repo>");
    expect(result.message).toContain(
      "user:add <repo> <handle> --cohort <cohort> [--discord] [--anchor-id <id>]",
    );
    expect(result.message).toContain("user:offboard <repo> <handle>...");
    expect(result.message).toContain("age-key:bootstrap <repo>");
    expect(result.message).toContain("ssh-key:bootstrap <repo>");
    expect(result.message).toContain("cert:bootstrap <repo>");
    expect(result.message).toContain("secrets:push <repo>");
    expect(result.message).toContain("secrets:encrypt <repo> <handle>");
    expect(result.message).toContain("verify-user <repo> <handle>");
    expect(result.message).toContain(
      "stress:directory-sync:verify-access <repo> <handle>",
    );
    expect(result.message).not.toContain("requires operator runner");
  });

  it("shows package version", async () => {
    const result = await runCommand({
      command: "version",
      args: [],
      flags: {},
    });

    expect(result.success).toBe(true);
    expect(result.message).toBe(`brains-ops ${packageJson.version}`);
  });
});
