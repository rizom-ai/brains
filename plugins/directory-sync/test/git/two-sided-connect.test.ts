import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  renameSync,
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
    repository: string = remoteDir,
    branch: string = "main",
  ): Promise<void> {
    const seed = join(root, "seed");
    rmSync(seed, { recursive: true, force: true });
    await runGit(["clone", repository, seed], root);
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
    await runGit(["push", "origin", `HEAD:${branch}`], seed);
  }

  const connect = (
    whenBothHaveContent?: "refuse" | "keep-brain" | "keep-repository",
    gitUrl: string = remoteDir,
    branch: string = "main",
  ): ReturnType<typeof createBrokerGitSync> =>
    createBrokerGitSync({
      logger: createSilentLogger(),
      dataDir,
      gitUrl,
      branch,
      authorName: "Test",
      authorEmail: "test@example.com",
      ...(whenBothHaveContent ? { whenBothHaveContent } : {}),
    });

  /** What the repository's branch holds, and how many commits it has. */
  const remote = async (
    repository: string = remoteDir,
  ): Promise<{ files: string[]; commits: number }> => ({
    files: (await runGit(["ls-tree", "-r", "--name-only", "main"], repository))
      .trim()
      .split("\n")
      .filter(Boolean)
      .sort(),
    commits: Number(await runGit(["rev-list", "--count", "main"], repository)),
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

  describe("a repository without the configured branch", () => {
    // Reproduced before the fix: fetching the branch failed, and with it the
    // whole plugin, while the brain started and reported itself as well.
    it("is refused by naming the branches it has, and nothing is changed", async () => {
      await brainWithContent();
      await remoteWithReadme({}, remoteDir, "master");
      await remoteWithReadme({ "extra.md": "More\n" }, remoteDir, "drafts/a");

      const refusal = await (await connect("keep-repository")).initialize();

      expect(refusal).toEqual({
        refused: "branch-missing",
        branches: ["drafts/a", "master"],
      });
      expect(existsSync(file(".git"))).toBe(false);
      await brainIsIntact();
      expect(
        await runGit(["for-each-ref", "--format=%(refname)"], remoteDir),
      ).toBe("refs/heads/drafts/a\nrefs/heads/master\n");
    }, 60_000);

    it("is connected once its branch is configured", async () => {
      await remoteWithReadme({}, remoteDir, "master");
      expect(await (await connect()).initialize()).toMatchObject({
        refused: "branch-missing",
      });

      const gitSync = await connect(undefined, remoteDir, "master");

      expect(await gitSync.initialize()).toBeUndefined();
      expect(readFileSync(file("README.md"), "utf8")).toBe("# Content\n");
    }, 60_000);

    it("is not taken for one whose branch name only ends the same", async () => {
      await remoteWithReadme({}, remoteDir, "old/main");

      expect(await (await connect()).initialize()).toEqual({
        refused: "branch-missing",
        branches: ["old/main"],
      });
    }, 60_000);
  });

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

    /** The repository out of reach for one start. */
    async function startUnreached(): Promise<void> {
      renameSync(remoteDir, `${remoteDir}.away`);
      const gitSync = await connect();
      expect(await gitSync.initialize()).toBeUndefined();
      await gitSync.cleanup();
      renameSync(`${remoteDir}.away`, remoteDir);
    }

    it("keeps what was written after a start that could not finish a clone", async () => {
      await remoteWithReadme();
      // Stopped before anything was fetched.
      await runGit(["init", "--initial-branch=main"], dataDir);
      writeFileSync(file(".git/brains-checkout-in-progress"), "");

      await startUnreached();
      await brainWithContent();

      expect(await (await connect()).initialize()).toEqual({
        refused: "both-have-content",
      });
      await brainIsIntact();
      expect(await remote()).toEqual({ files: ["README.md"], commits: 1 });
    }, 60_000);

    it("finishes a clone from what it fetched, without the repository", async () => {
      await remoteWithReadme();
      await runGit(["init", "--initial-branch=main"], dataDir);
      await runGit(["remote", "add", "origin", remoteDir], dataDir);
      await runGit(["fetch", "--no-tags", "origin", "main"], dataDir);
      writeFileSync(file(".git/brains-checkout-in-progress"), "");
      write("partial.md", "Half written\n");

      await startUnreached();
      expect(readFileSync(file("README.md"), "utf8")).toBe("# Content\n");
      expect(existsSync(file("partial.md"))).toBe(false);
      await brainWithContent();

      const gitSync = await connect();
      expect(await gitSync.initialize()).toBeUndefined();
      await gitSync.commitAndPush();
      await brainIsIntact();
      expect((await remote()).files).toEqual([
        "README.md",
        "post/first.md",
        "post/second.md",
      ]);
    }, 60_000);

    it("does not finish a clone from another repository's content", async () => {
      await remoteWithReadme();
      const earlier = join(root, "earlier.git");
      await runGit(["init", "--bare", "--initial-branch=main", earlier], root);
      await remoteWithReadme({ "earlier.md": "Earlier\n" }, earlier);
      await runGit(["init", "--initial-branch=main"], dataDir);
      await runGit(["remote", "add", "origin", earlier], dataDir);
      await runGit(["fetch", "--no-tags", "origin", "main"], dataDir);
      writeFileSync(file(".git/brains-checkout-in-progress"), "");

      await startUnreached();

      expect(existsSync(file("earlier.md"))).toBe(false);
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

  /**
   * The first connection could not reach the repository: the network was
   * down, the token was wrong, or the repository did not exist yet.
   */
  describe("a repository the first connection could not reach", () => {
    // Reproduced before the fix: the brain initialized locally as if the
    // repository were empty, and the first pull that reached it merged the
    // two unrelated histories with the repository winning, so post/first.md
    // took the repository's text and README.md appeared, with no refusal.
    let laterDir: string;

    beforeEach(() => {
      laterDir = join(root, "later.git");
    });

    const createLater = async (): Promise<void> => {
      mkdirSync(laterDir);
      await runGit(["init", "--bare", "--initial-branch=main"], laterDir);
    };

    /** Somebody else commits one file to the repository. */
    const pushFromElsewhere = async (
      repository: string,
      path: string,
      text: string,
    ): Promise<void> => {
      const other = join(root, "other");
      rmSync(other, { recursive: true, force: true });
      await runGit(["clone", repository, other], root);
      writeFileSync(join(other, path), text);
      await runGit(["add", "-A"], other);
      await runGit(
        [
          "-c",
          "user.name=Other",
          "-c",
          "user.email=other@example.com",
          "commit",
          "-m",
          `Add ${path}`,
        ],
        other,
      );
      await runGit(["push", "origin", "HEAD:main"], other);
    };

    it("is not connected yet: the brain keeps its content and status says so", async () => {
      await brainWithContent();

      const gitSync = await connect(undefined, laterDir);
      expect(await gitSync.initialize()).toBeUndefined();

      expect((await gitSync.getStatus()).connected).toBe(false);
      await expect(gitSync.pull()).rejects.toThrow(/not connected yet/);
      await brainIsIntact();
    }, 60_000);

    it("refuses when it is first reached holding content, before any merge", async () => {
      await brainWithContent();
      const gitSync = await connect(undefined, laterDir);
      await gitSync.initialize();
      await createLater();
      await remoteWithReadme(
        { "post/first.md": "The repository's first\n" },
        laterDir,
      );

      await expect(gitSync.pull()).rejects.toThrow(/both hold content/);

      await brainIsIntact();
      expect(existsSync(file("README.md"))).toBe(false);
      expect(await remote(laterDir)).toEqual({
        files: ["README.md", "post/first.md"],
        commits: 1,
      });
      // Every later sync and start refuses again until a choice is made.
      await expect(gitSync.pull()).rejects.toThrow(/both hold content/);
      await gitSync.cleanup();
      expect(await (await connect(undefined, laterDir)).initialize()).toEqual({
        refused: "both-have-content",
      });
      await brainIsIntact();
    }, 60_000);

    it("keep-brain: when first reached, the brain's content becomes the repository's", async () => {
      await brainWithContent();
      const gitSync = await connect("keep-brain", laterDir);
      await gitSync.initialize();
      await createLater();
      await remoteWithReadme(
        { "post/first.md": "The repository's first\n" },
        laterDir,
      );

      expect((await gitSync.pull()).files).toEqual([]);

      await brainIsIntact();
      expect(existsSync(file("README.md"))).toBe(false);
      expect((await remote(laterDir)).files).toEqual([
        "post/first.md",
        "post/second.md",
      ]);
      expect(await runGit(["show", "main:post/first.md"], laterDir)).toBe(
        "First post\n",
      );
      // The repository's earlier content stays in its history.
      expect(await runGit(["log", "--all", "--format=%s"], laterDir)).toContain(
        "Initial commit",
      );
      expect(await gitSync.getStatus()).toMatchObject({
        connected: true,
        ahead: 0,
        behind: 0,
      });
    }, 60_000);

    it("keep-repository: when first reached, the repository's content replaces the brain's", async () => {
      await brainWithContent();
      const gitSync = await connect("keep-repository", laterDir);
      await gitSync.initialize();
      await createLater();
      await remoteWithReadme({}, laterDir);

      const pulled = await gitSync.pull();

      expect(pulled.files).toContain("README.md");
      expect(existsSync(file("post/first.md"))).toBe(false);
      expect(readFileSync(file("README.md"), "utf8")).toBe("# Content\n");
      expect((await sync.removeOrphanedEntities()).deleted).toBe(2);
      expect(await remote(laterDir)).toEqual({
        files: ["README.md"],
        commits: 1,
      });
      expect((await gitSync.getStatus()).connected).toBe(true);
    }, 60_000);

    it("takes the repository's content when the brain had none", async () => {
      const gitSync = await connect(undefined, laterDir);
      await gitSync.initialize();
      await createLater();
      await remoteWithReadme({}, laterDir);

      expect((await gitSync.pull()).files).toContain("README.md");

      expect(readFileSync(file("README.md"), "utf8")).toBe("# Content\n");
      expect((await gitSync.getStatus()).connected).toBe(true);
    }, 60_000);

    it("pushes the brain's content to a repository that is empty when first reached", async () => {
      await brainWithContent();
      const gitSync = await connect(undefined, laterDir);
      await gitSync.initialize();
      await createLater();

      await gitSync.pull();

      await brainIsIntact();
      expect((await remote(laterDir)).files).toEqual([
        "post/first.md",
        "post/second.md",
      ]);
      expect((await gitSync.getStatus()).connected).toBe(true);
    }, 60_000);

    it("once connected, going offline and coming back merges as an established connection does", async () => {
      await brainWithContent();
      const gitSync = await connect(undefined, laterDir);
      await gitSync.initialize();
      await createLater();
      await gitSync.pull();

      const away = join(root, "away.git");
      renameSync(laterDir, away);
      await expect(gitSync.pull()).rejects.toThrow(/Failed to pull/);
      renameSync(away, laterDir);
      await pushFromElsewhere(laterDir, "README.md", "# Content\n");

      expect((await gitSync.pull()).files).toEqual(["README.md"]);
      await brainIsIntact();
      expect((await gitSync.getStatus()).connected).toBe(true);
    }, 60_000);
  });

  it("an established connection that goes offline and comes back merges as before", async () => {
    await brainWithContent();
    const gitSync = await connect();
    await gitSync.initialize();
    await gitSync.pull();
    expect((await gitSync.getStatus()).connected).toBe(true);

    const away = join(root, "away.git");
    renameSync(remoteDir, away);
    await expect(gitSync.pull()).rejects.toThrow(/Failed to pull/);
    renameSync(away, remoteDir);
    await gitSync.cleanup();
    // The repository moves on while the brain is offline, then restarts.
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

    const restarted = await connect();
    expect(await restarted.initialize()).toBeUndefined();
    expect((await restarted.pull()).files).toEqual(["README.md"]);
    await brainIsIntact();
  }, 60_000);
});
