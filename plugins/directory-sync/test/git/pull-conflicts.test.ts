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
import { createSilentLogger } from "@brains/test-utils";
import type { IGitSync } from "../../src/types";
import { checkpointOf } from "../fixtures";
import { createBrokerGitSync } from "./broker-git-sync";
import { runGit } from "./real-git";

const BASE = ["# Post", "", "First paragraph.", "", "Second paragraph.", ""];
const text = (lines: string[]): string => lines.join("\n");

/**
 * A pull merges what the remote changed with what the brain changed. Where
 * git cannot merge the two, the brain's side stays and the remote's text is
 * handed back, to be kept as a conflict.
 */
describe("a pull over changes the brain made", () => {
  let testDir: string;
  let remoteDir: string;
  let dataDir: string;
  let cloneDir: string;
  let gitSync: IGitSync;

  const local = (path: string): string => join(dataDir, path);
  const remote = (path: string): string => join(cloneDir, path);

  beforeEach(async () => {
    testDir = mkdtempSync(join(tmpdir(), "test-pull-conflicts-"));
    remoteDir = join(testDir, "remote.git");
    dataDir = join(testDir, "brain-data");
    cloneDir = join(testDir, "clone");
    mkdirSync(remoteDir, { recursive: true });
    mkdirSync(dataDir, { recursive: true });
    await runGit(["init", "--bare", "--initial-branch=main"], remoteDir);
    gitSync = await createBrokerGitSync({
      logger: createSilentLogger(),
      dataDir,
      gitUrl: remoteDir,
      authorName: "Test",
      authorEmail: "test@example.com",
    });
    await gitSync.initialize();

    // One post both sides start from.
    mkdirSync(local("post"), { recursive: true });
    writeFileSync(local("post/a.md"), text(BASE));
    await gitSync.commit("base");
    await gitSync.push();
    await runGit(["clone", remoteDir, cloneDir], testDir);
    await runGit(["config", "user.name", "Remote"], cloneDir);
    await runGit(["config", "user.email", "remote@test.com"], cloneDir);
  });

  afterEach(async () => {
    await gitSync.cleanup();
    rmSync(testDir, { recursive: true, force: true });
  });

  const pushRemote = async (message: string): Promise<void> => {
    await runGit(["add", "-A"], cloneDir);
    await runGit(["commit", "-m", message], cloneDir);
    await runGit(["push"], cloneDir);
  };
  const brainWrites = async (lines: string[]): Promise<void> => {
    writeFileSync(local("post/a.md"), text(lines));
    await gitSync.commit("the brain's export");
  };
  const withLine = (index: number, line: string): string[] =>
    BASE.map((current, at) => (at === index ? line : current));

  it("takes a remote edit to a file the brain has not changed", async () => {
    writeFileSync(remote("post/a.md"), text(withLine(2, "Edited remotely.")));
    await pushRemote("remote edit");

    const result = await gitSync.pull();

    expect(readFileSync(local("post/a.md"), "utf8")).toBe(
      text(withLine(2, "Edited remotely.")),
    );
    expect(result.files).toContain("post/a.md");
    expect(result.conflicts ?? []).toEqual([]);
  });

  it("merges edits to different parts of a file", async () => {
    await brainWrites(withLine(2, "Edited in the brain."));
    writeFileSync(remote("post/a.md"), text(withLine(4, "Edited remotely.")));
    await pushRemote("remote edit");

    const result = await gitSync.pull();

    expect(readFileSync(local("post/a.md"), "utf8")).toBe(
      text(["# Post", "", "Edited in the brain.", "", "Edited remotely.", ""]),
    );
    expect(result.conflicts ?? []).toEqual([]);
  });

  it("keeps the brain's side of overlapping edits and hands back the remote's text", async () => {
    await brainWrites(withLine(2, "Edited in the brain."));
    writeFileSync(remote("post/a.md"), text(withLine(2, "Edited remotely.")));
    await pushRemote("remote edit");

    const result = await gitSync.pull();

    expect(readFileSync(local("post/a.md"), "utf8")).toBe(
      text(withLine(2, "Edited in the brain.")),
    );
    expect(
      (result.conflicts ?? []).map(({ path, text: lost }) => ({ path, lost })),
    ).toEqual([
      { path: "post/a.md", lost: text(withLine(2, "Edited remotely.")) },
    ]);
    // The checkout is clean and ahead of the remote: nothing is left to merge.
    expect((await runGit(["status", "--porcelain"], dataDir)).trim()).toBe("");
  });

  /** Both sides start from `base`; the brain then writes one text and the remote the other. */
  const bothChange = async (
    path: string,
    texts: { base: string; brain: string; remote: string },
  ): Promise<{ kept: string; lost: string[] }> => {
    mkdirSync(dirname(local(path)), { recursive: true });
    writeFileSync(local(path), texts.base);
    await gitSync.commit("base");
    await gitSync.push();
    await runGit(["pull"], cloneDir);
    writeFileSync(local(path), texts.brain);
    await gitSync.commit("the brain's export");
    writeFileSync(remote(path), texts.remote);
    await pushRemote("remote edit");

    const { conflicts = [] } = await gitSync.pull();

    expect((await runGit(["status", "--porcelain"], dataDir)).trim()).toBe("");
    expect(conflicts.map((conflict) => conflict.path)).toEqual(
      conflicts.map(() => path),
    );
    return {
      kept: readFileSync(local(path), "utf8"),
      lost: conflicts.map(({ text: lost }) => lost),
    };
  };

  it("keeps the brain's side of an entry stored as YAML, and hands back the remote's", async () => {
    const form = (intro: string): string =>
      `title: Contact\nintro: ${intro}\nsubmitLabel: Send\n`;

    expect(
      await bothChange("form/contact.yaml", {
        base: form("Write to us."),
        brain: form("The owner's words."),
        remote: form("A colleague's words."),
      }),
    ).toEqual({
      kept: form("The owner's words."),
      lost: [form("A colleague's words.")],
    });
  });

  describe("to the details file of a document", () => {
    const details = (fields: Record<string, unknown>): string =>
      `${JSON.stringify(fields, null, 2)}\n`;
    const base = {
      visibility: "shared",
      filename: "contract.pdf",
      origin: "uploaded",
    };
    const change = (
      brain: Record<string, unknown>,
      remoteText: string,
      start: Record<string, unknown> = base,
    ): Promise<{ kept: string; lost: string[] }> =>
      bothChange("document/contract.pdf.meta.json", {
        base: details(start),
        brain: details(brain),
        remote: remoteText,
      });

    it("takes the fields each side changed, so a document made private stays private", async () => {
      expect(
        await change(
          { ...base, visibility: "restricted" },
          details({ ...base, filename: "contract-2027.pdf" }),
        ),
      ).toEqual({
        kept: details({
          ...base,
          visibility: "restricted",
          filename: "contract-2027.pdf",
        }),
        lost: [],
      });
    });

    it("takes a document the remote made private, beside what the brain changed", async () => {
      expect(
        await change(
          { ...base, filename: "contract-2027.pdf" },
          details({ ...base, visibility: "restricted" }),
        ),
      ).toEqual({
        kept: details({
          ...base,
          visibility: "restricted",
          filename: "contract-2027.pdf",
        }),
        lost: [],
      });
    });

    it("keeps the brain's value of a field both changed, and hands back the remote's details", async () => {
      const theirs = details({
        ...base,
        filename: "theirs.pdf",
        description: "From the repository.",
      });
      expect(await change({ ...base, filename: "ours.pdf" }, theirs)).toEqual({
        kept: details({
          ...base,
          filename: "ours.pdf",
          description: "From the repository.",
        }),
        lost: [theirs],
      });
    });

    it("keeps who may read it as the brain has it when both changed that, groups included", async () => {
      // As the brain writes them: a public document states no audience.
      const { visibility, ...open } = base;
      const theirs = details({ visibility, groups: ["board"], ...open });
      expect(await change(open, theirs)).toEqual({
        kept: details(open),
        lost: [theirs],
      });
    });

    it("keeps the brain's details whole when the remote's cannot be read", async () => {
      const ours = { ...base, visibility: "restricted" };
      const broken = '{\n  "visibility": "public",\n  "filename":\n';
      expect(await change(ours, broken)).toEqual({
        kept: details(ours),
        lost: [broken],
      });
    });
  });

  it("hands a remote text back on every pull until it is acknowledged", async () => {
    await brainWrites(withLine(2, "Edited in the brain."));
    writeFileSync(remote("post/a.md"), text(withLine(2, "Edited remotely.")));
    await pushRemote("remote edit");
    const first = (await gitSync.pull()).conflicts ?? [];
    expect(first).toHaveLength(1);

    const again = (await gitSync.pull()).conflicts ?? [];
    expect(again).toEqual(first);

    await gitSync.acknowledgePullConflicts(first.map(({ id }) => id));
    expect((await gitSync.pull()).conflicts ?? []).toEqual([]);
  });

  it("keeps a file the brain changed when the remote deleted it", async () => {
    await brainWrites(withLine(2, "Edited in the brain."));
    const checkpoint = checkpointOf(
      await gitSync.getReconciliationDelta(undefined),
    );
    await runGit(["rm", "post/a.md"], cloneDir);
    await pushRemote("remote delete");

    const result = await gitSync.pull();

    expect(readFileSync(local("post/a.md"), "utf8")).toBe(
      text(withLine(2, "Edited in the brain.")),
    );
    expect(result.deletedFiles ?? []).toEqual([]);
    expect(result.conflicts ?? []).toEqual([]);
    const delta = await gitSync.getReconciliationDelta(checkpoint);
    if (delta.mode !== "incremental") throw new Error("Expected a delta");
    expect(delta.deletedFiles).toEqual([]);
  });

  it("still deletes a file the brain has not changed when the remote deleted it", async () => {
    await runGit(["rm", "post/a.md"], cloneDir);
    await pushRemote("remote delete");

    const result = await gitSync.pull();

    expect(existsSync(local("post/a.md"))).toBe(false);
    expect(result.deletedFiles).toEqual(["post/a.md"]);
  });

  /** A merge git stopped on, left before the brain settled it. */
  const mergeLeftUnmerged = async (): Promise<void> => {
    await runGit(["fetch", "origin", "main"], dataDir);
    await runGit(["merge", "--no-edit", "origin/main"], dataDir).then(
      () => {
        throw new Error("Expected the merge to stop on a conflict");
      },
      () => undefined,
    );
    expect((await runGit(["ls-files", "--unmerged"], dataDir)).trim()).not.toBe(
      "",
    );
  };

  it("never commits a file git left unmerged, and hands back the remote's text", async () => {
    await brainWrites(withLine(2, "Edited in the brain."));
    writeFileSync(remote("post/a.md"), text(withLine(2, "Edited remotely.")));
    await pushRemote("remote edit");
    await mergeLeftUnmerged();

    writeFileSync(local("post/b.md"), "Another post.\n");
    await gitSync.commit("the brain's next export");

    expect(await runGit(["show", "HEAD:post/a.md"], dataDir)).toBe(
      text(withLine(2, "Edited in the brain.")),
    );
    expect(await runGit(["show", "HEAD:post/b.md"], dataDir)).toBe(
      "Another post.\n",
    );
    expect((await runGit(["ls-files", "--unmerged"], dataDir)).trim()).toBe("");
    expect(
      ((await gitSync.pull()).conflicts ?? []).map(({ path, text: lost }) => ({
        path,
        lost,
      })),
    ).toEqual([
      { path: "post/a.md", lost: text(withLine(2, "Edited remotely.")) },
    ]);
  });

  it("does not stop later commits over a file git left unmerged that the brain deleted", async () => {
    rmSync(local("post/a.md"));
    await gitSync.commit("the brain's delete");
    writeFileSync(remote("post/a.md"), text(withLine(2, "Edited remotely.")));
    await pushRemote("remote edit");
    await mergeLeftUnmerged();

    writeFileSync(local("post/b.md"), "Another post.\n");
    await gitSync.commit("the brain's next export");
    writeFileSync(local("post/c.md"), "A third post.\n");
    await gitSync.commit("the brain's export after that");

    expect(await runGit(["show", "HEAD:post/a.md"], dataDir)).toBe(
      text(withLine(2, "Edited remotely.")),
    );
    expect(await runGit(["show", "HEAD:post/c.md"], dataDir)).toBe(
      "A third post.\n",
    );
    expect((await runGit(["status", "--porcelain"], dataDir)).trim()).toBe("");
  });

  it("restores a file the brain deleted when the remote changed it", async () => {
    rmSync(local("post/a.md"));
    await gitSync.commit("the brain's delete");
    writeFileSync(remote("post/a.md"), text(withLine(2, "Edited remotely.")));
    await pushRemote("remote edit");

    const result = await gitSync.pull();

    expect(readFileSync(local("post/a.md"), "utf8")).toBe(
      text(withLine(2, "Edited remotely.")),
    );
    expect(result.conflicts ?? []).toEqual([]);
  });
});
