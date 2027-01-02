import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import { mkdir, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createSilentLogger } from "@brains/test-utils";
import type { IGitSync } from "../../../src/types";
import { createBrokerGitSync } from "../broker-git-sync";
import { runGit } from "../real-git";

/**
 * Git takes settings from the computer and from whoever runs it. They are
 * that person's, for their own work: a brain on the same computer keeps its
 * history the same way with them as without.
 */

let scratch: string;
let content: string;
let remote: string;
let gitSync: IGitSync | undefined;
const own = { HOME: process.env["HOME"], XDG: process.env["XDG_CONFIG_HOME"] };

/** The settings of the person who runs the brain. */
async function settings(config: string): Promise<void> {
  await writeFile(join(scratch, ".gitconfig"), config);
}
const setting = (name: string, text: string): Promise<void> =>
  writeFile(join(scratch, ".config", "git", name), text);

const put = (name: string, text: string): Promise<void> =>
  writeFile(join(content, name), text);

/** What the remote holds of a file. */
const inRemote = (name: string): Promise<string> =>
  runGit(["show", `main:${name}`], remote);

async function started(): Promise<IGitSync> {
  gitSync = await createBrokerGitSync({
    logger: createSilentLogger(),
    dataDir: content,
    gitUrl: remote,
    authorName: "Brain",
    authorEmail: "brain@example.com",
  });
  await gitSync.initialize();
  return gitSync;
}

beforeEach(async () => {
  scratch = await mkdtemp(join(tmpdir(), "computer-git-settings-"));
  content = join(scratch, "content");
  remote = join(scratch, "remote.git");
  await mkdir(join(scratch, ".config", "git"), { recursive: true });
  await mkdir(content);
  await runGit(["init", "--bare", "--initial-branch=main", remote], scratch);
  process.env["HOME"] = scratch;
  process.env["XDG_CONFIG_HOME"] = join(scratch, ".config");
});

afterEach(async () => {
  process.env["HOME"] = own.HOME;
  if (own.XDG === undefined) delete process.env["XDG_CONFIG_HOME"];
  else process.env["XDG_CONFIG_HOME"] = own.XDG;
  await gitSync?.cleanup();
  gitSync = undefined;
  await rm(scratch, { recursive: true, force: true });
});

describe("the computer's own Git settings", () => {
  it("do not ask for a signature nobody is there to give", async () => {
    await settings("[commit]\n\tgpgsign = true\n[gpg]\n\tprogram = false\n");
    const git = await started();

    await put("plan.md", "The plan\n");
    await git.commit("plan");
    await git.push();

    expect(await inRemote("plan.md")).toBe("The plan\n");
  });

  it("do not leave a note out that a personal ignore file matches", async () => {
    await settings("");
    await setting("ignore", "plan.md\n");
    const git = await started();

    await put("plan.md", "The plan\n");
    await git.commit("plan");
    await git.push();

    expect(await inRemote("plan.md")).toBe("The plan\n");
  });

  it("do not rewrite the lines of a note on its way", async () => {
    await settings("[core]\n\tautocrlf = input\n");
    await setting("attributes", "*.md text\n");
    const git = await started();

    await put("plan.md", "One\r\nTwo\r\n");
    await git.commit("plan");
    await git.push();

    expect(await inRemote("plan.md")).toBe("One\r\nTwo\r\n");
    expect(await readFile(join(content, "plan.md"), "utf8")).toBe(
      "One\r\nTwo\r\n",
    );
  });

  it("do not stop a pull that has to merge", async () => {
    await settings("[merge]\n\tff = only\n[pull]\n\tff = only\n");
    const git = await started();
    await put("plan.md", "The plan\n");
    await git.commit("plan");
    await git.push();
    const clone = join(scratch, "clone");
    await runGit(["clone", remote, clone], scratch);
    await writeFile(join(clone, "theirs.md"), "Theirs\n");
    await runGit(["add", "-A"], clone);
    await runGit(
      ["-c", "user.name=Ann", "-c", "user.email=a@b.c", "commit", "-m", "a"],
      clone,
    );
    await runGit(["push"], clone);

    await put("ours.md", "Ours\n");
    await git.commit("ours");
    await git.pull();

    expect(await readFile(join(content, "theirs.md"), "utf8")).toBe("Theirs\n");
    expect(await readFile(join(content, "ours.md"), "utf8")).toBe("Ours\n");
  });
});
