import { afterEach, describe, expect, it } from "bun:test";
import { mkdir, mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createPluginHarness } from "@brains/plugins/test";
import { createSilentLogger, waitUntil } from "@brains/test-utils";
import {
  createDirectorySyncPlugin,
  type DirectorySyncPlugin,
} from "../../directory-sync-plugins";
import { BrokerConnection } from "../../../src/lib/broker/client";
import { startGitBrokerHost } from "../../../src/lib/broker/host";
import { gitBrokerSocketPath } from "../../../src/lib/broker/server";
import { getGitRemoteFingerprint } from "../../../src/lib/git-options";

const LINUX = process.platform === "linux";
const cleanups: Array<() => Promise<unknown>> = [];

afterEach(async () => {
  await cleanups
    .splice(0)
    .reverse()
    .reduce<Promise<unknown>>(
      (previous, cleanup) => previous.then(cleanup),
      Promise.resolve(),
    );
});

describe.skipIf(!LINUX)(
  "once the broker's journal can be written again",
  () => {
    it("admits changes again, whichever process met the failure", async () => {
      const root = await mkdtemp(join(tmpdir(), "broker-journal-recovery-"));
      cleanups.push(() => rm(root, { recursive: true, force: true }));
      const checkout = join(root, "checkout");
      const runtimeDir = join(root, "runtime");
      const socketPath = gitBrokerSocketPath(runtimeDir);
      const gitUrl = `file://${join(root, "missing-remote.git")}`;
      const config = {
        syncPath: checkout,
        autoSync: false,
        initialSync: false,
        seedContent: false,
        git: {
          gitUrl,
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
      cleanups.push(async () => harness.reset());
      const plugin = createDirectorySyncPlugin(config);
      cleanups.push(() => plugin.shutdown());
      await harness.installPlugin(plugin);
      await plugin.ready();

      // Another process of the same brain, as the worker is.
      const worker = await BrokerConnection.connect(socketPath);
      cleanups.push(async () => worker.close());
      await worker.registerCheckout({
        checkoutPath: checkout,
        branch: "main",
        remoteFingerprint: getGitRemoteFingerprint(gitUrl),
      });

      // A directory where the journal belongs: no line can be appended to it.
      const journal = join(runtimeDir, "broker-journal.jsonl");
      await rm(journal);
      await mkdir(journal);
      await expect(
        worker.execute(checkout, { name: "commit" }),
      ).rejects.toThrow("mutation admission is closed");
      expect((await worker.status()).admitsMutations).toBe(false);

      await rm(journal, { recursive: true });
      await waitUntil(
        async () => (await worker.status()).admitsMutations,
        "changes to be admitted again",
        { timeoutMs: 20_000, intervalMs: 100 },
      );

      await worker.execute(checkout, { name: "commit" });
    }, 60_000);
  },
);
