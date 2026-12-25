import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import {
  mkdirSync,
  mkdtempSync,
  readFileSync,
  realpathSync,
  renameSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import commentsPackage from "@brains/comments";
import conflictPackage from "@brains/conflict";
import {
  commentActContract,
  commentListContract,
  type CommentPerson,
} from "@brains/contracts";
import {
  createDirectorySyncPackage,
  gitBrokerSocketPath,
  type DirectorySync,
  type DirectorySyncState,
} from "@brains/directory-sync";
import {
  startGitBrokerHost,
  type GitBrokerServer,
} from "@brains/directory-sync/broker-runtime";
import { EntityRegistry, EntityService } from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import { createRefusingEmbeddingService } from "@brains/entity-service/test";
import notePackage from "@brains/note";
import {
  createServicePluginContext,
  instantiatePluginPackageDefinition,
  type ServicePluginContext,
} from "@brains/plugins";
import {
  createMockShell,
  isDeclaredEntityType,
  registerAll,
  type MockShell,
} from "@brains/plugins/test";
import {
  createMockProgressReporter,
  createSilentLogger,
  waitUntil,
} from "@brains/test-utils";
import { makePassageAnchor } from "@brains/utils/passage-anchor";

/**
 * The seam between directory-sync and whatever is kept per entry: a renamed
 * file is the same entry under another name, so its comments go with it.
 */

const noor: CommentPerson = {
  userId: "user-noor",
  displayName: "Noor Reed",
  permissionLevel: "trusted",
};
const PASSAGE = "The lanterns go out at eleven, before the last ferry.";
const NOTE = [
  "---",
  "title: Lantern night",
  "---",
  "",
  "Doors open at six. The choir begins on the quay at eight.",
  "",
  PASSAGE,
  "",
  "Volunteers meet at the boathouse to bring the boats in.",
  "",
].join("\n");

async function git(args: string[], cwd: string): Promise<string> {
  const child = Bun.spawn(
    ["git", "-c", "user.name=Ada", "-c", "user.email=ada@example.com", ...args],
    { cwd, stdout: "pipe", stderr: "pipe" },
  );
  const [out, error, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  if (code !== 0) throw new Error(`git ${args.join(" ")}: ${error}`);
  return out;
}

describe("the comments on an entry whose file is renamed", () => {
  let root: string;
  let syncPath: string;
  let shell: MockShell;
  let service: EntityService;
  let closePlugins: () => Promise<unknown>;
  let broker: GitBrokerServer | undefined;
  let sync: DirectorySync;

  beforeEach(() => {
    root = realpathSync(
      mkdtempSync(join(tmpdir(), "test-renamed-file-comments-")),
    );
    syncPath = join(root, "brain-data");
    mkdirSync(syncPath);
  });

  afterEach(async () => {
    await closePlugins();
    service.close();
    await broker?.stop();
    broker = undefined;
    rmSync(root, { recursive: true, force: true });
  });

  async function openBrain(gitUrl?: string): Promise<void> {
    const pluginConfig = {
      syncPath,
      autoSync: false,
      initialSync: false,
      seedContent: false,
      ...(gitUrl === undefined ? {} : { git: { gitUrl } }),
    };
    const runtimeDir = join(root, "runtime");
    const socketPath = gitBrokerSocketPath(runtimeDir);
    if (gitUrl !== undefined) {
      mkdirSync(runtimeDir);
      broker = await startGitBrokerHost({
        socketPath,
        runtimeDir,
        cwd: root,
        dataDir: syncPath,
        pluginConfig,
        logger: createSilentLogger(),
      });
    }
    const held: { state?: DirectorySyncState } = {};
    const metadata = { name: "@rizom/brain", version: "0.0.0" };
    const plugins = [
      ...instantiatePluginPackageDefinition(notePackage, {}, metadata, {
        pluginId: "note",
      }),
      ...instantiatePluginPackageDefinition(conflictPackage, {}, metadata, {
        pluginId: "conflicts",
      }),
      ...instantiatePluginPackageDefinition(commentsPackage, {}, metadata, {
        pluginId: "comments",
      }),
      ...instantiatePluginPackageDefinition(
        createDirectorySyncPackage({
          onSetup: (state): void => {
            held.state = state;
          },
        }),
        pluginConfig,
        metadata,
        { pluginId: "directory-sync" },
      ),
    ];
    // The brain's own store, whose renames and removals the bus carries.
    const logger = createSilentLogger();
    const dbConfig = { url: `file:${root}/entities.db` };
    await migrateEntities(dbConfig, logger);
    const registry = EntityRegistry.createFresh(logger);
    plugins.filter(isDeclaredEntityType).forEach((plugin) => {
      registry.registerEntityType(
        plugin.entityType,
        plugin.schema,
        plugin.adapter,
      );
    });
    const messageBus = createMockShell({ logger }).getMessageBus();
    service = EntityService.createFresh({
      dbConfig,
      embeddingDbConfig: { url: `file:${root}/embeddings.db` },
      entityRegistry: registry,
      logger,
      messageBus,
      jobQueueService: createMockShell({ logger }).getJobQueueService(),
      embeddingsEnabled: false,
      embeddingService: createRefusingEmbeddingService(),
    });
    shell = createMockShell({
      logger,
      messageBus,
      entityService: service,
      dataDir: syncPath,
      ...(gitUrl === undefined
        ? {}
        : { gitBrokerSocket: socketPath, gitBrokerCheckout: syncPath }),
    });
    closePlugins = (): Promise<unknown> =>
      Promise.all(plugins.map(async (plugin) => plugin.shutdown?.()));
    await registerAll(shell, plugins);
    const directorySync = held.state?.sync.getDirectorySync();
    if (!directorySync) throw new Error("Directory sync is not running");
    sync = directorySync;
  }

  /** Run every queued job, and those the runs queue, as the worker does. */
  async function runQueuedJobs(): Promise<void> {
    const queue = shell.getJobQueueService();
    const [job] = await queue.getActiveJobs();
    if (!job) return;
    const handler =
      queue.getHandler(job.type) ??
      queue.getHandler(`directory-sync:${job.type}`);
    if (!handler) throw new Error(`Nothing runs ${job.type}`);
    const result = await handler.process(
      handler.validateAndParse(JSON.parse(job.data)),
      job.id,
      createMockProgressReporter(),
      new AbortController().signal,
    );
    await queue.complete(job.id, result);
    await runQueuedJobs();
  }

  /** Pull and import, as the periodic sync and the sync tool do. */
  async function pull(): Promise<void> {
    await shell.getJobQueueService().enqueue({
      type: "directory-sync:sync-request",
      data: { source: "test" },
    });
    await runQueuedJobs();
  }

  const messaging = (): ServicePluginContext["messaging"] =>
    createServicePluginContext(shell, "studio").messaging;

  async function comment(entityId: string): Promise<void> {
    const entry = await service.getEntity({
      entityType: "note",
      id: entityId,
      source: true,
    });
    if (!entry) throw new Error(`No note ${entityId}`);
    const from = entry.content.indexOf(PASSAGE);
    const answer = await messaging().request(commentActContract, {
      action: {
        act: "open",
        entityType: "note",
        entityId,
        passage: makePassageAnchor(entry.content, {
          from,
          to: from + PASSAGE.length,
        }),
        text: "Is eleven right?",
      },
      person: noor,
    });
    if (answer.status !== "answered") throw new Error("Nobody took the remark");
  }

  /** What was remarked on an entry; nothing when there is no such entry. */
  async function remarks(entityId: string): Promise<string[]> {
    const answer = await messaging().request(commentListContract, {
      entityType: "note",
      entityId,
      person: noor,
    });
    return answer.status === "answered"
      ? answer.data.threads.flatMap((thread) =>
          thread.remarks.map((remark) => remark.text),
        )
      : [];
  }

  const everyThread = async (): Promise<string[]> =>
    (
      await service.listEntities({
        entityType: "comment",
        options: { filter: { visibilityScope: "restricted" } },
      })
    ).map((thread) => thread.id);

  const notes = async (): Promise<string[]> =>
    (await service.listEntities({ entityType: "note" }))
      .map((note) => note.id)
      .sort();

  describe("arriving with a Git pull", () => {
    let remote: string;
    let clone: string;

    beforeEach(async () => {
      remote = join(root, "remote.git");
      clone = join(root, "clone");
      mkdirSync(remote);
      await git(["init", "--bare", "--initial-branch=main"], remote);
      await git(["clone", remote, clone], root);
      writeFileSync(join(clone, "lantern-night.md"), NOTE);
      await push("Add the note");
      await openBrain(remote);
      await pull();
      expect(await notes()).toEqual(["lantern-night"]);
      await comment("lantern-night");
      expect(await remarks("lantern-night")).toEqual(["Is eleven right?"]);
    }, 60_000);

    async function push(message: string): Promise<void> {
      await git(["add", "-A"], clone);
      await git(["commit", "-m", message], clone);
      // The brain may have written the note back in its stored form.
      if ((await git(["ls-remote", "origin"], clone)).trim() !== "")
        await git(["pull", "--rebase", "origin", "main"], clone);
      await git(["push", "origin", "HEAD:main"], clone);
    }

    it("go with it to its new name", async () => {
      await git(["mv", "lantern-night.md", "lantern-evening.md"], clone);
      await push("Rename the note");
      await pull();

      expect(await notes()).toEqual(["lantern-evening"]);
      expect(await remarks("lantern-evening")).toEqual(["Is eleven right?"]);
      expect(await everyThread()).toHaveLength(1);
    }, 60_000);

    it("are removed when the same commit edits it, which is no certain rename", async () => {
      await git(["mv", "lantern-night.md", "lantern-evening.md"], clone);
      writeFileSync(
        join(clone, "lantern-evening.md"),
        NOTE.replace("Doors open at six.", "Doors open at seven."),
      );
      await push("Rename the note and move the doors");
      await pull();

      expect(await notes()).toEqual(["lantern-evening"]);
      expect(
        (
          await service.getEntity({
            entityType: "note",
            id: "lantern-evening",
          })
        )?.content,
      ).toContain("Doors open at seven.");
      expect(await remarks("lantern-evening")).toEqual([]);
      expect(await everyThread()).toEqual([]);
    }, 60_000);

    /** Another event, written from the same template as the first. */
    const HARVEST = NOTE.replace("Lantern night", "Harvest fair").replace(
      PASSAGE,
      "The stalls close at four, after the last tasting.",
    );
    const text = async (id: string): Promise<string | undefined> =>
      (await service.getEntity({ entityType: "note", id }))?.content;
    async function replaceWithHarvest(): Promise<void> {
      await git(["rm", "lantern-night.md"], clone);
      writeFileSync(join(clone, "harvest-fair.md"), HARVEST);
      await push("Remove one event, add another");
      // Git's own threshold takes the one for the other.
      expect(
        await git(
          ["diff", "--name-status", "--find-renames", "HEAD~1", "HEAD"],
          clone,
        ),
      ).toMatch(/^R\d+/);
      await pull();
    }
    async function editInTheBrain(): Promise<void> {
      const held = await service.getEntity({
        entityType: "note",
        id: "lantern-night",
        source: true,
      });
      if (!held) throw new Error("No note to edit");
      await service.updateEntity({
        entity: {
          ...held,
          content: held.content.replace("Volunteers meet", "Everyone meets"),
        },
        options: { contentForm: "document" },
      });
    }

    it("never move to an unrelated note that resembles the deleted one", async () => {
      await replaceWithHarvest();

      expect(await notes()).toEqual(["harvest-fair"]);
      expect(await text("harvest-fair")).toContain("The stalls close at four");
      expect(await remarks("harvest-fair")).toEqual([]);
      expect(await everyThread()).toEqual([]);
    }, 60_000);

    it("stay with a deleted note the brain changed, beside the one that resembles it", async () => {
      await editInTheBrain();
      await replaceWithHarvest();

      expect(await notes()).toEqual(["harvest-fair", "lantern-night"]);
      expect(await text("harvest-fair")).toContain("The stalls close at four");
      expect(await text("lantern-night")).toContain("Everyone meets");
      expect(await remarks("lantern-night")).toEqual(["Is eleven right?"]);
      expect(await remarks("harvest-fair")).toEqual([]);
      expect(readFileSync(join(syncPath, "harvest-fair.md"), "utf8")).toContain(
        "The stalls close at four",
      );
      expect(
        readFileSync(join(syncPath, "lantern-night.md"), "utf8"),
      ).toContain("Everyone meets");
    }, 60_000);

    it("stay with a note the brain changed when its file is renamed", async () => {
      await editInTheBrain();
      await git(["mv", "lantern-night.md", "lantern-evening.md"], clone);
      await push("Rename the note");
      await pull();

      expect(await notes()).toEqual(["lantern-evening", "lantern-night"]);
      expect(await text("lantern-evening")).toContain("Volunteers meet");
      expect(await text("lantern-night")).toContain("Everyone meets");
      expect(await remarks("lantern-night")).toEqual(["Is eleven right?"]);
      expect(
        readFileSync(join(syncPath, "lantern-night.md"), "utf8"),
      ).toContain("Everyone meets");
    }, 60_000);

    it("are removed with an entry whose file is deleted", async () => {
      await git(["rm", "lantern-night.md"], clone);
      writeFileSync(join(clone, "ferry.md"), "The last ferry leaves late.\n");
      await push("Remove the note, add another");
      await pull();

      expect(await notes()).toEqual(["ferry"]);
      expect(await everyThread()).toEqual([]);
    }, 60_000);
  });

  describe("in the synced directory", () => {
    beforeEach(async () => {
      writeFileSync(join(syncPath, "lantern-night.md"), NOTE);
      await openBrain();
      await sync.sync();
      await comment("lantern-night");
    });

    const rename = (): void =>
      renameSync(
        join(syncPath, "lantern-night.md"),
        join(syncPath, "lantern-evening.md"),
      );

    it("go with it on the next sync", async () => {
      rename();
      await sync.sync();

      expect(await notes()).toEqual(["lantern-evening"]);
      expect(await remarks("lantern-evening")).toEqual(["Is eleven right?"]);
      expect(await everyThread()).toHaveLength(1);
    });

    it("go with it while the directory is watched", async () => {
      sync.setJobQueueCallback(async ({ type, data }) =>
        shell.getJobQueueService().enqueue({ type, data }),
      );
      await sync.startWatching();
      rename();
      await waitUntil(
        async () => {
          await runQueuedJobs();
          return (await notes()).includes("lantern-evening");
        },
        "the renamed note to arrive",
        { timeoutMs: 20_000 },
      );

      // The new id is visible before the rename event moves the threads.
      // Drain the active watcher callback before checking both stores.
      await sync.stopWatching();
      await runQueuedJobs();
      expect(await notes()).toEqual(["lantern-evening"]);
      expect(await remarks("lantern-evening")).toEqual(["Is eleven right?"]);
    }, 30_000);

    it("are removed with an entry whose file is deleted", async () => {
      rmSync(join(syncPath, "lantern-night.md"));
      await sync.sync();

      expect(await notes()).toEqual([]);
      expect(await everyThread()).toEqual([]);
    });
  });
});
