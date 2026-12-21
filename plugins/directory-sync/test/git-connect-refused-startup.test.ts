import { afterEach, describe, expect, it } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createPluginHarness } from "@brains/plugins/test";
import { createSilentLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import {
  createDirectorySyncPlugin,
  type DirectorySyncPlugin,
} from "./directory-sync-plugins";
import { startGitBrokerHost } from "../src/lib/broker/host";
import { gitBrokerSocketPath } from "../src/lib/broker/server";
import { GIT_CONNECT_REFUSED } from "../src/lib/git-connect-refusal";
import type { DirectorySyncConfigInput } from "../src/types";
import { runGit } from "./git/real-git";

/**
 * A brain whose content directory holds content is started with a
 * repository that has commits. The connection is refused: the brain starts,
 * runs on its own content without Git, and says so where an operator looks.
 */

const cleanups: Array<() => Promise<void>> = [];

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) {
    await cleanup();
  }
});

const issuesSchema = z.looseObject({
  issues: z.array(z.looseObject({ kind: z.string(), message: z.string() })),
});

type Harness = ReturnType<typeof createPluginHarness<DirectorySyncPlugin>>;

interface Started {
  checkout: string;
  harness: Harness;
  plugin: DirectorySyncPlugin;
  tools: Awaited<ReturnType<Harness["installPlugin"]>>["tools"];
}

/** With `refusedBefore`, the start before this one recorded its refusal. */
async function start(
  options: { whenBothHaveContent?: "keep-brain"; refusedBefore?: boolean } = {},
): Promise<Started> {
  const { whenBothHaveContent } = options;
  const root = mkdtempSync(join(tmpdir(), "test-connect-refused-"));
  cleanups.push(async () => rmSync(root, { recursive: true, force: true }));
  const checkout = join(root, "checkout");
  const remotePath = join(root, "remote.git");
  mkdirSync(join(checkout, "note"), { recursive: true });
  writeFileSync(join(checkout, "note", "mine.md"), "Mine\n");
  // A repository as GitHub creates one with a README.
  const seed = join(root, "seed");
  mkdirSync(remotePath);
  await runGit(["init", "--bare", "--initial-branch=main"], remotePath);
  await runGit(["clone", remotePath, seed], root);
  writeFileSync(join(seed, "README.md"), "# Content\n");
  await runGit(["add", "-A"], seed);
  await runGit(
    [
      "-c",
      "user.name=Seed",
      "-c",
      "user.email=seed@example.com",
      "commit",
      "-m",
      "Initial commit",
    ],
    seed,
  );
  await runGit(["push", "origin", "HEAD:main"], seed);

  const socketPath = gitBrokerSocketPath(join(root, "runtime"));
  const config: DirectorySyncConfigInput = {
    syncPath: checkout,
    autoSync: false,
    initialSync: false,
    seedContent: false,
    git: {
      gitUrl: `file://${remotePath}`,
      branch: "main",
      authorName: "Test",
      authorEmail: "test@example.com",
      bootstrapFromSeed: false,
      ...(whenBothHaveContent ? { whenBothHaveContent } : {}),
    },
  };
  const owner = await startGitBrokerHost({
    socketPath,
    cwd: root,
    dataDir: checkout,
    pluginConfig: config,
    logger: createSilentLogger(),
  });
  cleanups.push(() => owner.stop());
  const harness = createPluginHarness<DirectorySyncPlugin>({
    dataDir: checkout,
    gitBrokerSocket: socketPath,
    gitBrokerCheckout: checkout,
  });
  cleanups.push(() => harness.reset());
  if (options.refusedBefore) {
    await statusStore(harness).set("current", {
      recentRuns: [],
      issues: [
        {
          id: "connection:refused",
          kind: "connection",
          message: GIT_CONNECT_REFUSED,
          occurredAt: "2025-01-01T00:00:00.000Z",
        },
      ],
    });
  }
  const plugin = createDirectorySyncPlugin(config);
  cleanups.push(() => plugin.shutdown());
  const { tools } = await harness.installPlugin(plugin);
  return { checkout, harness, plugin, tools };
}

function statusStore(harness: Harness): {
  get(key: string): Promise<unknown>;
  set(key: string, value: unknown): Promise<void>;
} {
  return harness.getMockShell().getRuntimeState().scoped<unknown>({
    namespace: "directory-sync.operation-status",
    schema: z.unknown(),
  });
}

async function connectionIssues(harness: Harness): Promise<string[]> {
  const stored = await statusStore(harness).get("current");
  return issuesSchema
    .parse(stored ?? { issues: [] })
    .issues.filter((issue) => issue.kind === "connection")
    .map((issue) => issue.message);
}

async function connectionHealth(harness: Harness): Promise<unknown> {
  const checks = await harness
    .getMockShell()
    .getOperationalHealthRegistry()
    .getChecks();
  return checks.find(({ name }) => name === "directory-sync:git-connection");
}

describe("a start that refuses to connect the repository", () => {
  it("names both sides and every way forward, within a recorded issue", () => {
    expect(GIT_CONNECT_REFUSED.length).toBeLessThanOrEqual(400);
    for (const part of [
      "both hold content",
      "nothing was checked out or deleted",
      "plugins.directory-sync.git.whenBothHaveContent",
      "keep-brain",
      "keep-repository",
      "empty repository",
    ])
      expect(GIT_CONNECT_REFUSED).toContain(part);
  });

  it("starts on the brain's own content, without Git, and reports why", async () => {
    const { checkout, harness, plugin, tools } = await start();

    expect(readFileSync(join(checkout, "note", "mine.md"), "utf8")).toBe(
      "Mine\n",
    );
    expect(existsSync(join(checkout, ".git"))).toBe(false);
    expect(existsSync(join(checkout, "README.md"))).toBe(false);
    expect(plugin.hasGitSync()).toBe(false);

    expect(await connectionIssues(harness)).toEqual([GIT_CONNECT_REFUSED]);
    expect(await connectionHealth(harness)).toEqual({
      name: "directory-sync:git-connection",
      status: "degraded",
      message: GIT_CONNECT_REFUSED,
    });
    const status = tools.find((tool) => tool.name === "directory-sync_status");
    if (!status) throw new Error("No status tool");
    const answer = await status.handler(
      {},
      {
        interfaceType: "test",
        actor: { kind: "user", userId: "test-user" },
        userPermissionLevel: "admin",
      },
    );
    expect(JSON.stringify(answer)).toContain(
      JSON.stringify({
        configured: true,
        connected: false,
        refused: GIT_CONNECT_REFUSED,
      }).slice(1, -1),
    );
  }, 60_000);

  it("clears the report once a later start connects", async () => {
    const { checkout, harness, plugin } = await start({
      whenBothHaveContent: "keep-brain",
      refusedBefore: true,
    });

    expect(plugin.hasGitSync()).toBe(true);
    expect(readFileSync(join(checkout, "note", "mine.md"), "utf8")).toBe(
      "Mine\n",
    );
    expect(await connectionIssues(harness)).toEqual([]);
    expect(await connectionHealth(harness)).toMatchObject({
      status: "healthy",
    });
  }, 60_000);
});
