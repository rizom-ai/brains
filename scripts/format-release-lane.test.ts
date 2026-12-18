import { expect, test } from "bun:test";
import { runProcess, runProcessOrThrow } from "@brains/utils/run-process";
import { mkdtemp, rm, symlink } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";

test("PR formatting checks changed files in its lane; main checks all tracked files", async () => {
  const cwd = await mkdtemp(join(tmpdir(), "format-lane-"));
  const env = {
    PATH: process.env["PATH"],
    HOME: cwd,
    GIT_AUTHOR_NAME: "Test",
    GIT_AUTHOR_EMAIL: "test@example.com",
    GIT_COMMITTER_NAME: "Test",
    GIT_COMMITTER_EMAIL: "test@example.com",
  };
  const git = (...args: string[]): Promise<string> =>
    runProcessOrThrow(["git", ...args], { cwd, env });
  const check = (lane: string, base = ""): ReturnType<typeof runProcess> =>
    runProcess(
      [process.execPath, join(import.meta.dir, "format-release-lane.ts"), lane],
      {
        cwd,
        env: { ...env, FORMAT_BASE: base },
      },
    );
  try {
    await git("init", "--quiet");
    await Bun.write(join(cwd, "bun.lock"), "{}");
    await Bun.write(
      join(cwd, "package.json"),
      JSON.stringify({
        name: "fixture",
        private: true,
        workspaces: ["packages/*"],
      }),
    );
    await Bun.write(
      join(cwd, "packages/site/package.json"),
      JSON.stringify({ name: "@rizom/site", version: "1.0.0" }),
    );
    await Bun.write(join(cwd, "unchanged.ts"), "const x=1");
    await Bun.write(join(cwd, "remove.ts"), "const x=1");
    await git("add", ".");
    await git("commit", "-qm", "base");
    const base = (await git("rev-parse", "HEAD")).trim();
    await git("rm", "remove.ts");
    await Bun.write(join(cwd, "new file.ts"), "const x = 1;\n");
    await Bun.write(join(cwd, "packages/site/changed.ts"), "const x=1");
    await git("add", ".");
    await git("commit", "-qm", "change");
    await symlink(
      join(import.meta.dir, "../node_modules"),
      join(cwd, "node_modules"),
      "dir",
    );
    expect(await check("core", base)).toMatchObject({ exitCode: 0 });
    expect((await check("site", base)).stderr).toContain(
      "packages/site/changed.ts",
    );
    expect((await check("core")).stderr).toContain("unchanged.ts");
    expect((await check("core", "missing-base")).exitCode).not.toBe(0);
  } finally {
    await rm(cwd, { recursive: true, force: true });
  }
}, 20_000);
