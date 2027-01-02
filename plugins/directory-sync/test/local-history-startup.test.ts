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
import { createTestEntity } from "@brains/entity-service/test";
import {
  baseEntitySchema,
  createPluginHarness,
  recordStudioWorkspaces,
} from "@brains/plugins/test";
import type { StudioWorkspaceActor } from "@brains/plugins";
import { createSilentLogger, waitUntil } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { startGitBrokerHost } from "../src/lib/broker/host";
import { gitBrokerSocketPath } from "../src/lib/broker/server";
import type { DirectorySyncConfigInput } from "../src/types";
import {
  createDirectorySyncPlugin,
  type DirectorySyncPlugin,
} from "./directory-sync-plugins";
import { MockEntityAdapter } from "./fixtures";
import { runGit } from "./git/real-git";

/**
 * A brain without a Git remote, started as its supervisor starts it: with a
 * broker that owns the content directory. What is saved in the brain is
 * committed there, and the history tool reads it back.
 */

const cleanups: Array<() => Promise<unknown> | void> = [];

afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

type Harness = ReturnType<typeof createPluginHarness<DirectorySyncPlugin>>;
type Tools = Awaited<ReturnType<Harness["installPlugin"]>>["tools"];

/** Nothing connected in Studio, or no approved list to connect from. */
const unconnected: Array<[string, DirectorySyncConfigInput]> = [
  ["no connection settings", {}],
  [
    "an approved repository nobody connected",
    { ownerGit: { repositories: ["example/content"] } },
  ],
];

async function start(
  prepare: (checkout: string) => Promise<void> | void = (): void => {},
  config: DirectorySyncConfigInput = {},
): Promise<{
  checkout: string;
  harness: Harness;
  plugin: DirectorySyncPlugin;
  tools: Tools;
  studio: ReturnType<typeof recordStudioWorkspaces>;
}> {
  const root = mkdtempSync(join(tmpdir(), "test-local-startup-"));
  cleanups.push(() => rmSync(root, { recursive: true, force: true }));
  const checkout = join(root, "brain-data");
  mkdirSync(checkout);
  await prepare(checkout);
  const socketPath = gitBrokerSocketPath(join(root, "runtime"));
  const pluginConfig: DirectorySyncConfigInput = {
    autoSync: false,
    initialSync: false,
    commitDebounce: 100,
    ...config,
  };
  const owner = await startGitBrokerHost({
    socketPath,
    cwd: root,
    dataDir: "./brain-data",
    pluginConfig,
    ownerGit: {
      read: async () => null,
      lapse: async (): Promise<void> => {},
      settled: async (): Promise<void> => {},
      person: async () => ({ admin: true, owner: true, personal: true }),
    },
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
  harness
    .getEntityRegistry()
    .registerEntityType("note", baseEntitySchema, new MockEntityAdapter());
  const plugin = createDirectorySyncPlugin(pluginConfig);
  cleanups.push(() => plugin.shutdown());
  const { tools } = await harness.installPlugin(plugin);
  await plugin.ready();
  return { checkout, harness, plugin, tools, studio };
}

async function ask(
  tools: Tools,
  name: string,
  input: Record<string, unknown> = {},
): Promise<Record<string, unknown>> {
  const tool = tools.find((candidate) => candidate.name === name);
  if (!tool) throw new Error(`No ${name} tool`);
  const answer = await tool.handler(input, {
    interfaceType: "test",
    actor: { kind: "user", userId: "test-user" },
    userPermissionLevel: "admin",
  });
  return z
    .looseObject({ data: z.record(z.string(), z.unknown()) })
    .parse(answer).data;
}

const admin: StudioWorkspaceActor = {
  interfaceType: "studio",
  userId: "operator",
  actor: { kind: "user", userId: "operator" },
  userPermissionLevel: "admin",
  visibilityScope: "restricted",
  isAnchor: true,
};

const commitsSchema = z.looseObject({
  commits: z.array(z.looseObject({ sha: z.string() })),
});

describe.each(unconnected)(
  "a brain started without a remote, with %s",
  (_, config) => {
    it("commits what is saved in it, and its history tool reads the versions", async () => {
      const { checkout, harness, plugin, tools } = await start(
        undefined,
        config,
      );
      expect(plugin.hasGitSync()).toBe(true);
      const service = harness.getEntityService();
      const save = async (content: string): Promise<void> => {
        await service.upsertEntity({
          entity: createTestEntity("note", { id: "kept", content }),
        });
        await waitUntil(
          async () => !(await service.hasPendingEntityExports()),
          "the export",
          { timeoutMs: 20_000 },
        );
      };
      await save("First version");
      await save("Second version");

      const { commits } = commitsSchema.parse(
        await ask(tools, "directory-sync_history", {
          entityType: "note",
          id: "kept",
        }),
      );
      expect(commits).toHaveLength(2);
      expect(
        await ask(tools, "directory-sync_history", {
          entityType: "note",
          id: "kept",
          sha: commits[1]?.sha,
        }),
      ).toMatchObject({ content: expect.stringContaining("First version") });

      await service.deleteEntity({ entityType: "note", id: "kept" });
      await waitUntil(
        async () => !(await service.hasPendingEntityExports()),
        "the deletion",
        { timeoutMs: 20_000 },
      );
      expect(existsSync(join(checkout, "note", "kept.md"))).toBe(false);
      expect((await runGit(["status", "--porcelain"], checkout)).trim()).toBe(
        "",
      );
    }, 60_000);

    it("names an entry its .gitignore keeps out of the history", async () => {
      const { checkout, harness, tools, studio } = await start(
        undefined,
        config,
      );
      writeFileSync(join(checkout, ".gitignore"), "private-*\n");
      const service = harness.getEntityService();
      await service.upsertEntity({
        entity: createTestEntity("note", { id: "private-plan", content: "P" }),
      });
      await waitUntil(
        async () => !(await service.hasPendingEntityExports()),
        "the export",
        { timeoutMs: 20_000 },
      );

      expect(await ask(tools, "directory-sync_status")).toMatchObject({
        git: {
          localHistory: {
            hasChanges: false,
            leftOutByGitignore: ["private-plan.md"],
          },
        },
      });
      expect(
        JSON.stringify(await studio.registered.at(-1)?.dataProvider(admin)),
      ).toContain("1 file is left out of the history");
    }, 60_000);

    it("says it keeps local history, and reports nothing wrong", async () => {
      const { harness, tools, studio } = await start(undefined, config);

      expect(await ask(tools, "directory-sync_status")).toMatchObject({
        git: { configured: false, localHistory: { branch: "main" } },
      });
      const checks = await harness
        .getMockShell()
        .getOperationalHealthRegistry()
        .getChecks();
      expect(
        checks.find(({ name }) => name === "directory-sync:git-connection"),
      ).toMatchObject({ status: "healthy" });
      const page = JSON.stringify(
        await studio.registered.at(-1)?.dataProvider(admin),
      );
      expect(page).toContain('"value":"In order"');
      expect(page).toContain("Local history only");
      expect(page).not.toContain("Commits ahead");
      expect(page).not.toContain("Remote interval");
    }, 60_000);

    it("commits and scans on Sync now, with no Git job", async () => {
      const { checkout, harness, studio } = await start(undefined, config);
      mkdirSync(join(checkout, "note"), { recursive: true });
      writeFileSync(join(checkout, "note", "hand.md"), "By hand\n");

      await studio.registered
        .at(-1)
        ?.actionHandler?.({ actionId: "sync", input: {} }, admin);

      expect(await runGit(["show", "HEAD:note/hand.md"], checkout)).toBe(
        "By hand\n",
      );
      const jobs = await harness
        .getMockShell()
        .getJobQueueService()
        .getActiveJobs();
      expect(jobs.some(({ type }) => type.endsWith("sync-request"))).toBe(
        false,
      );
    }, 60_000);

    it("starts without history on a repository that is not the brain's, and says why", async () => {
      const { checkout, harness, plugin, tools } = await start(async (dir) => {
        writeFileSync(join(dir, "mine.md"), "Mine\n");
        await runGit(["init", "--initial-branch=main"], dir);
        await runGit(["add", "-A"], dir);
        await runGit(
          ["-c", "user.name=M", "-c", "user.email=m@x.io", "commit", "-m", "m"],
          dir,
        );
      }, config);

      expect(plugin.hasGitSync()).toBe(false);
      expect(readFileSync(join(checkout, "mine.md"), "utf8")).toBe("Mine\n");
      expect(await ask(tools, "directory-sync_status")).toMatchObject({
        git: {
          configured: false,
          noHistory: expect.stringContaining("did not make"),
        },
      });
      const checks = await harness
        .getMockShell()
        .getOperationalHealthRegistry()
        .getChecks();
      expect(
        checks.find(({ name }) => name === "directory-sync:git-connection"),
      ).toMatchObject({ status: "degraded" });
    }, 60_000);
  },
);
