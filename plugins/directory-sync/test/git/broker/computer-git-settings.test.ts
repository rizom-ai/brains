import { afterEach, beforeEach, describe, expect, it } from "bun:test";
import {
  appendFile,
  mkdir,
  mkdtemp,
  readFile,
  rm,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { createSilentLogger } from "@brains/test-utils";
import { settingsNotUsed } from "../../../src/lib/broker/computer-settings";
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
const own = {
  HOME: process.env["HOME"],
  XDG_CONFIG_HOME: process.env["XDG_CONFIG_HOME"],
  PATH: process.env["PATH"],
  GIT_CONFIG_SYSTEM: process.env["GIT_CONFIG_SYSTEM"],
};

/** The settings of the person who runs the brain. */
async function settings(config: string): Promise<void> {
  await writeFile(join(scratch, ".gitconfig"), config);
}
/** The settings of the whole computer, in place of those of the one it runs on. */
const computerSettings = (config: string): Promise<void> =>
  writeFile(join(scratch, "system.gitconfig"), config);
const setting = (name: string, text: string): Promise<void> =>
  writeFile(join(scratch, ".config", "git", name), text);

const put = (name: string, text: string): Promise<void> =>
  writeFile(join(content, name), text);

/** What the remote holds of a file. */
const inRemote = (name: string): Promise<string> =>
  runGit(["show", `main:${name}`], remote);

async function started(gitUrl = remote): Promise<IGitSync> {
  gitSync = await createBrokerGitSync({
    logger: createSilentLogger(),
    dataDir: content,
    gitUrl,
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
  await computerSettings("");
  process.env["GIT_CONFIG_SYSTEM"] = join(scratch, "system.gitconfig");
});

afterEach(async () => {
  for (const [name, value] of Object.entries(own)) {
    if (value === undefined) delete process.env[name];
    else process.env[name] = value;
  }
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

describe("folders of another account", () => {
  /** Git as it runs on a mounted folder: nothing belongs to who runs it. */
  async function anotherAccount(): Promise<void> {
    const bin = join(scratch, "bin");
    await mkdir(bin);
    await writeFile(
      join(bin, "git"),
      `#!/bin/sh\nGIT_TEST_ASSUME_DIFFERENT_OWNER=1 exec "${Bun.which("git")}" "$@"\n`,
      { mode: 0o755 },
    );
    process.env["PATH"] = `${bin}${delimiter}${own.PATH}`;
  }

  it("does not stop the history of the content", async () => {
    await settings("");
    await anotherAccount();
    const git = await started("");

    await put("plan.md", "The plan\n");
    await git.commit("plan");

    expect((await git.getStatus()).hasChanges).toBe(false);
    expect((await git.getStatus()).lastCommit).toBeString();
  });

  it("does not stop a transfer with a repository on this computer that its person trusts", async () => {
    await settings(`[safe]\n\tdirectory = ${remote}\n`);
    await anotherAccount();
    const git = await started();

    await put("plan.md", "The plan\n");
    await git.commit("plan");
    await git.push();
    await git.pull();

    process.env["PATH"] = own.PATH;
    expect(await inRemote("plan.md")).toBe("The plan\n");
  });

  it("leaves it to that person whether to trust a repository on this computer", async () => {
    await settings("");
    await anotherAccount();
    const git = await started();
    await put("plan.md", "The plan\n");
    await git.commit("plan");

    await expect(git.push()).rejects.toThrow("dubious ownership");
  });
});

describe("a setting of the computer that sync would need", () => {
  const github = "https://github.com/someone/notes.git";
  const named = (remoteUrl = github): Promise<string[]> =>
    settingsNotUsed(content, remoteUrl);

  beforeEach(async () => {
    await runGit(["init", "--initial-branch=main"], content);
  });

  it("is named, without what it holds", async () => {
    await settings(
      [
        "[http]",
        "\tproxy = http://ann:secret@proxy.example:3128",
        '[http "https://github.com/"]',
        "\tsslCAInfo = /etc/company.pem",
        '[url "https://ann:secret@mirror.example/"]',
        "\tinsteadOf = https://github.com/",
        "",
      ].join("\n"),
    );

    expect(await named()).toEqual([
      "http.proxy",
      "http.sslcainfo",
      "url.https://mirror.example/.insteadof",
    ]);
  });

  it("is named when it is set for everybody on the computer", async () => {
    await settings("");
    await computerSettings("[http]\n\tproxy = http://proxy.example:3128\n");

    expect(await named()).toEqual(["http.proxy"]);
  });

  it("is not named once the content folder has one of its own", async () => {
    await settings("[http]\n\tproxy = http://proxy.example:3128\n");
    await runGit(["config", "http.proxy", "http://other.example"], content);

    expect(await named()).toEqual([]);
  });

  it("is not named when this repository does not use it", async () => {
    await settings(
      [
        "[user]",
        "\tname = Ann",
        "[http]",
        "\tproxy = http://proxy.example:3128",
        '[http "https://git.example/"]',
        "\tsslVerify = false",
        "[core]",
        "\tsshCommand = ssh -i key",
        '[url "git@git.example:"]',
        "\tinsteadOf = https://git.example/",
        '[filter "lfs"]',
        "\tsmudge = git-lfs smudge -- %f",
        "",
      ].join("\n"),
    );

    expect(await named()).toEqual(["http.proxy"]);
    expect(await named(remote)).toEqual([]);
    expect(await named("")).toEqual([]);
  });

  it("is the command of an SSH remote", async () => {
    await settings("[core]\n\tsshCommand = ssh -i key\n");

    expect(await named("git@github.com:someone/notes.git")).toEqual([
      "core.sshcommand",
    ]);
    expect(await named("ssh://git@github.com/someone/notes.git")).toEqual([
      "core.sshcommand",
    ]);
  });

  it("is the filter some files of the content are kept with", async () => {
    await settings(
      '[filter "lfs"]\n\tclean = git-lfs clean -- %f\n\tsmudge = git-lfs smudge -- %f\n\trequired = true\n',
    );
    await mkdir(join(content, "image"));
    await writeFile(
      join(content, "image", ".gitattributes"),
      "*.png filter=lfs diff=lfs merge=lfs -text\n",
    );
    await runGit(["add", "-A"], content);

    expect(await named(remote)).toEqual(["filter.lfs"]);
    expect(await named("")).toEqual(["filter.lfs"]);
  });

  it("shows in the status, until the content folder has it", async () => {
    await settings("");
    // Nobody listens there, as behind a proxy that is not used.
    const git = await started("https://127.0.0.1:1/notes.git");
    expect((await git.getStatus()).settingsNotUsed).toBeUndefined();

    await appendFile(
      join(scratch, ".gitconfig"),
      "[http]\n\tproxy = http://127.0.0.1:1\n",
    );
    await git.pull().catch(() => {});
    expect((await git.getStatus()).settingsNotUsed).toEqual(["http.proxy"]);

    await runGit(["config", "http.proxy", "http://127.0.0.1:1"], content);
    await git.pull().catch(() => {});
    expect((await git.getStatus()).settingsNotUsed).toBeUndefined();
  });
});
