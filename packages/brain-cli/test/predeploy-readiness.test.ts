import { afterEach, describe, expect, it } from "bun:test";
import { join } from "node:path";
import { renderPredeployReadinessProgram } from "@brains/deploy-support/predeploy-readiness";
import { ServerManager } from "@brains/http-host";
import type { RuntimeReadiness } from "@brains/plugins";
import { createSilentLogger, createTempDir } from "@brains/test-utils";

function readiness(processing: number): RuntimeReadiness {
  const workers = {
    total: 1,
    active: 1,
    stale: 0,
    latestHeartbeatAgeMs: 10,
  };
  return {
    status: "ready",
    operationalStatus: "operational",
    checkedAt: "2026-07-30T12:00:00.000Z",
    checks: [],
    resources: {
      memory: { rssBytes: 1, heapUsedBytes: 1, heapTotalBytes: 1 },
      fileDescriptors: null,
      processes: { total: null, zombies: null },
      queue: {
        totals: { pending: 0, processing, completed: 0, failed: 0 },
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
}

describe("the predeploy backup's readiness check against a brain", () => {
  let server: ServerManager | undefined;

  afterEach(async () => {
    await server?.stop();
    server = undefined;
  });

  async function check(
    processing: number,
  ): Promise<{ exitCode: number; stderr: string }> {
    const dir = await createTempDir("predeploy-readiness-");
    server = new ServerManager({
      logger: createSilentLogger("test"),
      hostname: "127.0.0.1",
      productionPort: 0,
      productionDistDir: join(dir, "production"),
      sharedImagesDir: join(dir, "images"),
      getReadinessData: async (): Promise<RuntimeReadiness> =>
        readiness(processing),
    });
    await server.start();
    const port = new URL(server.getStatus().productionUrl ?? "").port;
    const child = Bun.spawn(
      [
        process.execPath,
        "-e",
        renderPredeployReadinessProgram(
          `http://127.0.0.1:${port}/health/ready`,
        ),
      ],
      { stderr: "pipe" },
    );
    const stderr = await new Response(child.stderr).text();
    return { exitCode: await child.exited, stderr };
  }

  // A brain that kept its queue to itself here would be backed up mid-job.
  it("sees a running job without a session, and refuses", async () => {
    const result = await check(1);
    expect(result.exitCode).toBe(1);
    expect(result.stderr).toContain("job queue is not idle");
  });

  it("goes ahead on an idle queue", async () => {
    expect((await check(0)).exitCode).toBe(0);
  });
});
