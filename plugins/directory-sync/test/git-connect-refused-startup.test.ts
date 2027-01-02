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
import {
  type StudioWorkspaceActor,
  type StudioWorkspaceRegistration,
} from "@brains/plugins";
import {
  createPluginHarness,
  recordStudioWorkspaces,
} from "@brains/plugins/test";
import {
  createMockProgressReporter,
  createSilentLogger,
} from "@brains/test-utils";
import { getErrorMessage } from "@brains/utils/error";
import { z } from "@brains/utils/zod";
import {
  createDirectorySyncPlugin,
  type DirectorySyncPlugin,
} from "./directory-sync-plugins";
import { startGitBrokerHost } from "../src/lib/broker/host";
import { gitBrokerSocketPath } from "../src/lib/broker/server";
import {
  GIT_CONNECT_REFUSED,
  GIT_CONNECT_REFUSED_AT_SYNC,
  GIT_NOT_CONNECTED_YET,
  refusalMessage,
} from "../src/lib/git-connect-refusal";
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
  options: {
    whenBothHaveContent?: "keep-brain";
    refusedBefore?: boolean;
    /** The branch the repository's commits are on. */
    remoteBranch?: string;
  } = {},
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
  await runGit(
    ["push", "origin", `HEAD:${options.remoteBranch ?? "main"}`],
    seed,
  );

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

/** The status tool's git block, as an admin reads it. */
async function gitStatus(tools: Started["tools"]): Promise<unknown> {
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
  return z
    .looseObject({ data: z.looseObject({ git: z.unknown() }) })
    .parse(answer).data.git;
}

describe("what an operator reads while Git is not connected", () => {
  // Each says what happened, whether Git sync runs, and what to do.
  it.each([
    {
      text: GIT_CONNECT_REFUSED_AT_SYNC,
      says: [
        "Git sync is on",
        "not connected to this repository",
        "reached",
        "both hold content",
        "nothing was merged, pushed or deleted",
        "plugins.directory-sync.git.whenBothHaveContent",
        "keep-brain",
        "keep-repository",
        "empty repository",
      ],
      never: ["Git sync is off", "could not be reached"],
    },
    {
      text: GIT_NOT_CONNECTED_YET,
      says: [
        "not connected yet",
        "could not be reached",
        "tries again at every sync",
        "plugins.directory-sync.git.whenBothHaveContent",
      ],
      never: ["Git sync is off", "both hold content"],
    },
  ])("$text", ({ text, says, never }) => {
    expect(text.length).toBeLessThanOrEqual(400);
    for (const part of says) expect(text).toContain(part);
    for (const part of never) expect(text).not.toContain(part);
  });
});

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

  it("names a few of many branches, within a recorded issue", () => {
    const branches = Array.from(
      { length: 12 },
      (_, index) => `${index}-${"long".repeat(50)}`,
    );
    const text = refusalMessage(
      { refused: "branch-missing", branches },
      "x".repeat(200),
    );

    expect(text.length).toBeLessThanOrEqual(400);
    expect(text).toContain("0-long");
    expect(text).toContain("and 9 more");
    expect(text).toEndWith("Then restart.");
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

  it("starts without Git when the repository lacks the branch, and says which it has", async () => {
    const { harness, plugin, tools } = await start({ remoteBranch: "master" });

    expect(plugin.hasGitSync()).toBe(false);
    const [reason, ...others] = await connectionIssues(harness);
    expect(others).toEqual([]);
    for (const part of [
      'has no branch "main"',
      "It has: master.",
      "Nothing was checked out or changed",
      "plugins.directory-sync.git.branch",
    ])
      expect(reason).toContain(part);
    expect(await connectionHealth(harness)).toMatchObject({
      status: "degraded",
      message: reason,
    });
    expect(await gitStatus(tools)).toEqual({
      configured: true,
      connected: false,
      refused: reason,
    });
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

/**
 * A running brain whose first connection could not reach the repository: the
 * first sync that reaches it finds content on both sides and refuses. That
 * refusal is the one a start makes, so it is reported the same way.
 */
describe("a sync that refuses on first reaching the repository", () => {
  const admin: StudioWorkspaceActor = {
    interfaceType: "studio",
    userId: "operator",
    actor: { kind: "user", userId: "operator" },
    userPermissionLevel: "admin",
    visibilityScope: "restricted",
    isAnchor: true,
  };

  /** Sync now, its job run by the worker and its outcome left in the queue. */
  async function syncNow(
    harness: Harness,
    studio: StudioWorkspaceRegistration,
  ): Promise<void> {
    await studio.actionHandler?.({ actionId: "sync", input: {} }, admin);
    const queue = harness.getMockShell().getJobQueueService();
    const job = (await queue.getActiveJobs()).find(({ type }) =>
      type.endsWith("sync-request"),
    );
    const handler = job ? queue.getHandler(job.type) : undefined;
    if (!job || !handler) throw new Error("Sync now queued no Git sync");
    try {
      const result: unknown = await handler.process(
        job.data,
        job.id,
        createMockProgressReporter(),
        new AbortController().signal,
      );
      Object.assign(job, { status: "completed", result });
    } catch (error) {
      Object.assign(job, {
        status: "failed",
        lastError: getErrorMessage(error, "Git sync failed"),
      });
    }
    // Studio reads the outcome back, as the serving role does.
    await studio.dataProvider(admin);
  }

  it("records the refused start's standing issue and health, until a sync connects", async () => {
    const root = mkdtempSync(join(tmpdir(), "test-connect-refused-sync-"));
    cleanups.push(async () => rmSync(root, { recursive: true, force: true }));
    const checkout = join(root, "checkout");
    const remotePath = join(root, "remote.git");
    mkdirSync(join(checkout, "note"), { recursive: true });
    writeFileSync(join(checkout, "note", "mine.md"), "Mine\n");
    const socketPath = gitBrokerSocketPath(join(root, "runtime"));
    const config: DirectorySyncConfigInput = {
      syncPath: checkout,
      autoSync: false,
      initialSync: false,
      seedContent: false,
      git: {
        // Not created yet: the first connection cannot reach it.
        gitUrl: `file://${remotePath}`,
        branch: "main",
        authorName: "Test",
        authorEmail: "test@example.com",
        bootstrapFromSeed: false,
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
    const studio = recordStudioWorkspaces(harness.getMockShell(), {
      host: () => "/studio/workspaces/sync",
    });
    const plugin = createDirectorySyncPlugin(config);
    cleanups.push(() => plugin.shutdown());
    const { tools } = await harness.installPlugin(plugin);
    await plugin.ready();
    const registration = studio.registered.at(-1);
    if (!registration) throw new Error("Content sync was not registered");
    expect(plugin.hasGitSync()).toBe(true);
    expect(await connectionHealth(harness)).toMatchObject({
      status: "healthy",
    });
    expect(await gitStatus(tools)).toMatchObject({
      connected: false,
      notConnected: GIT_NOT_CONNECTED_YET,
    });

    // The repository appears, holding a README as GitHub creates it.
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

    await syncNow(harness, registration);

    expect(existsSync(join(checkout, "README.md"))).toBe(false);
    // Git sync stays on: the refusal says so, not that Git is off.
    expect(await connectionIssues(harness)).toEqual([
      GIT_CONNECT_REFUSED_AT_SYNC,
    ]);
    expect(await connectionHealth(harness)).toEqual({
      name: "directory-sync:git-connection",
      status: "degraded",
      message: GIT_CONNECT_REFUSED_AT_SYNC,
    });
    expect(await gitStatus(tools)).toMatchObject({
      connected: false,
      notConnected: GIT_CONNECT_REFUSED_AT_SYNC,
    });

    // Emptied, the repository takes the brain's history when next reached.
    await runGit(["update-ref", "-d", "refs/heads/main"], remotePath);
    await syncNow(harness, registration);

    expect(await connectionIssues(harness)).toEqual([]);
    expect(await connectionHealth(harness)).toMatchObject({
      status: "healthy",
    });
  }, 60_000);
});
