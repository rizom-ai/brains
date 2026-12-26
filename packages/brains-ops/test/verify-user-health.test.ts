import { afterEach, describe, expect, it } from "bun:test";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
import { ServerManager, type ServerManagerOptions } from "@brains/http-host";
import { createSilentLogger, createTempDir } from "@brains/test-utils";
import { verifyPilotUser } from "../src/verify-user";

type Readiness = Awaited<
  ReturnType<NonNullable<ServerManagerOptions["getReadinessData"]>>
>;

type OperationalInfo = Awaited<
  ReturnType<NonNullable<ServerManagerOptions["getOperationalInfo"]>>
>;

const workers = { total: 1, active: 1, stale: 0, latestHeartbeatAgeMs: 10 };

const staleBackup: Readiness = {
  status: "ready",
  operationalStatus: "operational",
  checkedAt: "2026-07-30T12:00:00.000Z",
  checks: [
    { name: "job-worker", status: "healthy" },
    {
      name: "shell:nightly-backup",
      status: "warning",
      message: "The newest backup in /opt/backups is 3 days old",
    },
  ],
  resources: {
    memory: { rssBytes: 1, heapUsedBytes: 1, heapTotalBytes: 1 },
    fileDescriptors: null,
    processes: { total: null, zombies: null },
    queue: {
      totals: { pending: 0, processing: 0, completed: 0, failed: 0 },
      byType: [],
      oldestPendingAgeMs: null,
      duePending: 0,
      unclaimablePending: 0,
      oldestDuePendingAgeMs: null,
      latestClaimAgeMs: null,
      oldestProcessingAgeMs: null,
      staleLeaseCount: 0,
      workerSessions: workers,
    },
    projection: { initialized: true, trackedRoots: 0, openCircuits: [] },
    worker: workers,
  },
};

async function createPilotRepo(): Promise<string> {
  const root = await createTempDir("verify-user-health-");
  await Promise.all(["users", "cohorts"].map((dir) => mkdir(join(root, dir))));
  await Bun.write(
    join(root, "pilot.yaml"),
    `brainVersion: 0.1.1-alpha.14
bundleContract: capability-bundles-v1
githubOrg: rizom-ai
contentRepoPrefix: rover-
domainSuffix: .rizom.ai
bundles: [core]
openaiApiKey: OPENAI_API_KEY
gitSyncToken: GIT_SYNC_TOKEN
contentRepoAdminToken: CONTENT_REPO_ADMIN_TOKEN
agePublicKey: age1testpublickey
`,
  );
  await Bun.write(
    join(root, "users/alice.yaml"),
    "handle: alice\ndiscord:\n  enabled: false\n",
  );
  await Bun.write(join(root, "cohorts/one.yaml"), "members:\n  - alice\n");
  return root;
}

describe("verify-user against a brain", () => {
  let server: ServerManager | undefined;

  afterEach(async () => {
    await server?.stop();
    server = undefined;
  });

  // Without the check names the deploy would pass and nobody would hear that
  // the backup is stale.
  it("hears of a stale backup without a session, by name only", async () => {
    const dir = await createTempDir("verify-user-server-");
    server = new ServerManager({
      logger: createSilentLogger("test"),
      hostname: "127.0.0.1",
      productionPort: 0,
      productionDistDir: join(dir, "production"),
      sharedImagesDir: join(dir, "images"),
      getReadinessData: async (): Promise<Readiness> => staleBackup,
      getOperationalInfo: async (): Promise<OperationalInfo> => ({
        version: "0.2.0-test",
        uptime: 10,
        daemons: [],
      }),
    });
    await server.start();
    const origin = server.getStatus().productionUrl ?? "";
    const logged: string[] = [];
    const answers: string[] = [];

    const result = await verifyPilotUser(await createPilotRepo(), "alice", {
      logger: (message) => logged.push(message),
      operationalRetryAttempts: 1,
      fetchImpl: async (input) => {
        const url = new URL(
          typeof input === "string" || input instanceof URL ? input : input.url,
        );
        if (url.pathname === "/mcp") return new Response("", { status: 401 });
        const response = await fetch(`${origin}${url.pathname}`, {
          headers: { Host: url.host },
        });
        answers.push(await response.clone().text());
        return response;
      },
    });

    expect(result.failedChecks).toEqual([]);
    expect(logged).toContain(
      "WARN shell:nightly-backup needs attention: see the brain's log.",
    );
    expect(answers).toHaveLength(1);
    expect(answers.join()).not.toContain("/opt/backups");
    expect(answers.join()).not.toContain("resources");
  });
});
