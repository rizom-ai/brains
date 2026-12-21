import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import {
  EntityRegistry,
  EntityService,
  baseEntitySchema,
} from "@brains/entity-service";
import { migrateEntities } from "@brains/entity-service/migrate";
import { createRefusingEmbeddingService } from "@brains/entity-service/test";
import { BaseEntityAdapter, type BaseEntity } from "@brains/plugins";
import { createMockShell } from "@brains/plugins/test";
import { createSilentLogger } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { DirectorySync } from "../../src/lib/directory-sync";
import { memorySyncBase } from "../../src/lib/sync-base";
import { createBrokerGitSync } from "./broker-git-sync";
import { runGit } from "./real-git";

class PlainAdapter extends BaseEntityAdapter<BaseEntity> {
  constructor(entityType: string) {
    super({
      entityType,
      purpose: "Two-sided connect test type",
      schema: baseEntitySchema,
      frontmatterSchema: z.object({}),
    });
  }
  public override toMarkdown(entity: BaseEntity): string {
    return entity.content;
  }
  fromMarkdown(markdown: string): Partial<BaseEntity> {
    return { content: markdown };
  }
}

/**
 * A brain that ran without Git is given a remote that already has commits:
 * the brain's content directory and the repository both hold content.
 */
describe("connecting a repository with commits to a brain with content", () => {
  // Reproduced before the fix: the connection checked the repository out
  // over the directory and cleaned it, removing post/first.md and
  // post/second.md, and the orphan cleanup then deleted both entities.
  let root: string;
  let dataDir: string;
  let remoteDir: string;
  let service: EntityService;
  let sync: DirectorySync;

  beforeEach(async () => {
    root = mkdtempSync(join(tmpdir(), "test-two-sided-connect-"));
    dataDir = join(root, "brain-data");
    remoteDir = join(root, "remote.git");
    mkdirSync(dataDir);
    mkdirSync(remoteDir);
    await runGit(["init", "--bare", "--initial-branch=main"], remoteDir);

    const logger = createSilentLogger();
    const dbConfig = { url: `file:${root}/entities.db` };
    await migrateEntities(dbConfig, logger);
    const registry = EntityRegistry.createFresh(logger);
    registry.registerEntityType(
      "post",
      baseEntitySchema,
      new PlainAdapter("post"),
    );
    service = EntityService.createFresh({
      dbConfig,
      embeddingDbConfig: { url: `file:${root}/embeddings.db` },
      entityRegistry: registry,
      logger,
      jobQueueService: createMockShell().getJobQueueService(),
      embeddingsEnabled: false,
      embeddingService: createRefusingEmbeddingService(),
    });
    sync = new DirectorySync({
      syncPath: dataDir,
      entityService: service,
      logger,
      deleteOnFileRemoval: true,
      conflicts: {
        base: memorySyncBase(),
        record: async (): Promise<boolean> => true,
      },
    });
  });

  afterEach(() => {
    service.close();
    rmSync(root, { recursive: true, force: true });
  });

  const file = (path: string): string => join(dataDir, path);
  const write = (path: string, text: string): void => {
    mkdirSync(dirname(file(path)), { recursive: true });
    writeFileSync(file(path), text);
  };
  const posts = async (): Promise<string[]> =>
    (
      await service.listEntities({
        entityType: "post",
        options: { filter: { visibilityScope: "restricted" } },
      })
    )
      .map((entity) => entity.id)
      .sort();

  /** The brain as it ran without Git: files, entities and their sync bases. */
  async function brainWithContent(): Promise<void> {
    write("post/first.md", "First post\n");
    write("post/second.md", "Second post\n");
    await sync.importEntities(["post/first.md", "post/second.md"]);
    expect(await posts()).toEqual(["first", "second"]);
  }

  /** A repository as GitHub creates one with a README. */
  async function remoteWithReadme(
    others: Record<string, string> = {},
  ): Promise<void> {
    const seed = join(root, "seed");
    await runGit(["clone", remoteDir, seed], root);
    writeFileSync(join(seed, "README.md"), "# Content\n");
    Object.entries(others).forEach(([path, text]) => {
      mkdirSync(dirname(join(seed, path)), { recursive: true });
      writeFileSync(join(seed, path), text);
    });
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
  }

  const connect = (
    whenBothHaveContent?: "refuse" | "keep-brain" | "keep-repository",
  ): ReturnType<typeof createBrokerGitSync> =>
    createBrokerGitSync({
      logger: createSilentLogger(),
      dataDir,
      gitUrl: remoteDir,
      authorName: "Test",
      authorEmail: "test@example.com",
      ...(whenBothHaveContent ? { whenBothHaveContent } : {}),
    });

  /** What the repository's branch holds, and how many commits it has. */
  const remote = async (): Promise<{ files: string[]; commits: number }> => ({
    files: (await runGit(["ls-tree", "-r", "--name-only", "main"], remoteDir))
      .trim()
      .split("\n")
      .filter(Boolean)
      .sort(),
    commits: Number(await runGit(["rev-list", "--count", "main"], remoteDir)),
  });

  const brainIsIntact = async (): Promise<void> => {
    expect(readFileSync(file("post/first.md"), "utf8")).toBe("First post\n");
    expect(readFileSync(file("post/second.md"), "utf8")).toBe("Second post\n");
    expect((await sync.removeOrphanedEntities()).deleted).toBe(0);
    expect(await posts()).toEqual(["first", "second"]);
  };

  it("refuses, leaving every file and entity as it was", async () => {
    await brainWithContent();
    await remoteWithReadme();

    const gitSync = await connect();
    const refusal = await gitSync.initialize();

    expect(refusal).toEqual({ refused: "both-have-content" });
    expect(existsSync(file(".git"))).toBe(false);
    expect(existsSync(file("README.md"))).toBe(false);
    await brainIsIntact();
    expect(await remote()).toEqual({ files: ["README.md"], commits: 1 });
  }, 60_000);

  it("refuses again on the next start", async () => {
    await brainWithContent();
    await remoteWithReadme();
    await (await connect()).initialize();

    expect(await (await connect()).initialize()).toEqual({
      refused: "both-have-content",
    });
    await brainIsIntact();
  }, 60_000);

  it("refuses for a file nothing recognizes as content", async () => {
    write(".notes", "Mine\n");
    await remoteWithReadme();

    expect(await (await connect()).initialize()).toEqual({
      refused: "both-have-content",
    });
    expect(readFileSync(file(".notes"), "utf8")).toBe("Mine\n");
  }, 60_000);

  it("keep-brain: the brain's content becomes the repository's", async () => {
    await brainWithContent();
    // The repository has its own text of one of the brain's entries.
    await remoteWithReadme({ "post/first.md": "The repository's first\n" });

    const gitSync = await connect("keep-brain");
    expect(await gitSync.initialize()).toBeUndefined();

    await brainIsIntact();
    expect(existsSync(file("README.md"))).toBe(false);
    // Pushed over the repository's history, which keeps what it held.
    expect(await remote()).toEqual({
      files: ["post/first.md", "post/second.md"],
      commits: 2,
    });
    const status = await gitSync.getStatus();
    expect(status).toMatchObject({ hasChanges: false, ahead: 0, behind: 0 });
    expect((await gitSync.pull()).files).toEqual([]);
    await brainIsIntact();
    expect(await runGit(["show", "main:post/first.md"], remoteDir)).toBe(
      "First post\n",
    );
    expect(await runGit(["show", "main~1:post/first.md"], remoteDir)).toBe(
      "The repository's first\n",
    );
  }, 60_000);

  it("keep-brain: finishes a connection an earlier start left unfinished, whatever is configured now", async () => {
    await brainWithContent();
    await remoteWithReadme();
    await runGit(["init", "--initial-branch=main"], dataDir);
    writeFileSync(file(".git/brains-checkout-in-progress"), "keep-brain");

    expect(await (await connect()).initialize()).toBeUndefined();

    await brainIsIntact();
    expect((await remote()).files).toEqual(["post/first.md", "post/second.md"]);
  }, 60_000);

  it("keep-repository: the repository's content replaces the brain's", async () => {
    await brainWithContent();
    await remoteWithReadme();

    expect(
      await (await connect("keep-repository")).initialize(),
    ).toBeUndefined();

    expect(existsSync(file("post/first.md"))).toBe(false);
    expect(readFileSync(file("README.md"), "utf8")).toBe("# Content\n");
    expect((await sync.removeOrphanedEntities()).deleted).toBe(2);
    expect(await posts()).toEqual([]);
    expect(await remote()).toEqual({ files: ["README.md"], commits: 1 });
  }, 60_000);

  describe("connections with content on one side only", () => {
    it("clones into an empty content directory", async () => {
      await remoteWithReadme();

      expect(await (await connect()).initialize()).toBeUndefined();

      expect(readFileSync(file("README.md"), "utf8")).toBe("# Content\n");
    }, 60_000);

    it("clones into a content directory that holds only empty folders", async () => {
      mkdirSync(file("post"));
      await remoteWithReadme();

      expect(await (await connect()).initialize()).toBeUndefined();

      expect(readFileSync(file("README.md"), "utf8")).toBe("# Content\n");
    }, 60_000);

    it("finishes a clone an earlier start left unfinished, over its partial files", async () => {
      await remoteWithReadme();
      await runGit(["init", "--initial-branch=main"], dataDir);
      writeFileSync(file(".git/brains-checkout-in-progress"), "");
      write("partial.md", "Half written\n");

      expect(await (await connect()).initialize()).toBeUndefined();

      expect(readFileSync(file("README.md"), "utf8")).toBe("# Content\n");
      expect(existsSync(file("partial.md"))).toBe(false);
    }, 60_000);

    it("pushes the brain's content to an empty repository", async () => {
      await brainWithContent();

      const gitSync = await connect();
      expect(await gitSync.initialize()).toBeUndefined();
      await gitSync.pull();

      await brainIsIntact();
      expect((await remote()).files).toEqual([
        "post/first.md",
        "post/second.md",
      ]);
    }, 60_000);

    it("starts an already connected checkout as before", async () => {
      await brainWithContent();
      const first = await connect();
      await first.initialize();
      await first.pull();
      await first.cleanup();
      // The repository moves on while the brain is stopped.
      const other = join(root, "other");
      await runGit(["clone", remoteDir, other], root);
      writeFileSync(join(other, "README.md"), "# Content\n");
      await runGit(["add", "-A"], other);
      await runGit(
        [
          "-c",
          "user.name=Other",
          "-c",
          "user.email=other@example.com",
          "commit",
          "-m",
          "Add a README",
        ],
        other,
      );
      await runGit(["push"], other);

      const gitSync = await connect();
      expect(await gitSync.initialize()).toBeUndefined();
      expect((await gitSync.pull()).files).toEqual(["README.md"]);

      await brainIsIntact();
    }, 60_000);
  });
});
