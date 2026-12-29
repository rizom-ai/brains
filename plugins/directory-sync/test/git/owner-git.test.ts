import { afterEach, describe, expect, it, spyOn } from "bun:test";
import {
  mkdtemp,
  rm,
  mkdir,
  writeFile,
  readFile,
  readdir,
} from "node:fs/promises";
import { join } from "node:path";
import { tmpdir } from "node:os";
import {
  createMockShell,
  createMockAuthBackend,
  registerAll,
} from "@brains/plugins/test";
import { createSilentLogger } from "@brains/test-utils";
import { simpleGit } from "simple-git";
import { createDirectorySyncPlugin } from "../directory-sync-plugins";
import { approvedCheckout } from "../../src/lib/broker/owner-checkout";
import { CheckoutOperationExecutor } from "../../src/lib/broker/checkout-executor";
import {
  bindingName,
  ownerGitPolicy,
  type OwnerGitAccount,
} from "../../src/lib/owner-git-policy";

const repo = "example/notes";
const input = {
  repo,
  branch: "main",
  token: "fixture_only",
  confirm: true,
  interval: "5",
};
const policy = { repositories: [repo] };
const paths: string[] = [];
async function directory(): Promise<string> {
  const dir = await mkdtemp(join(tmpdir(), "studio-git-"));
  paths.push(dir);
  return dir;
}
afterEach(async () => {
  for (const dir of paths.splice(0))
    await rm(dir, { recursive: true, force: true });
});

function github(): {
  answers: Record<string, unknown>;
  calls: string[];
  restore: () => void;
} {
  const calls: string[] = [];
  const answers: Record<string, unknown> = {
    "": {
      id: 42,
      full_name: repo,
      private: true,
      visibility: "private",
      archived: false,
      disabled: false,
      fork: false,
      permissions: { push: true },
    },
    "/branches?per_page=1": [],
  };
  const request = spyOn(globalThis, "fetch").mockImplementation(
    Object.assign(
      async (
        url: unknown,
        options?: { redirect?: string | undefined },
      ): Promise<Response> => {
        const path = String(url).split(`https://api.github.com/repos/${repo}`);
        if (
          path[0] !== "" ||
          !Object.hasOwn(answers, path[1] ?? "missing") ||
          options?.redirect !== "error"
        )
          throw new Error("Unexpected destination");
        const key = path[1] ?? "missing";
        calls.push(key);
        return Response.json(answers[key]);
      },
      { preconnect: fetch.preconnect },
    ),
  );
  return { answers, calls, restore: () => request.mockRestore() };
}

async function install(dir: string): Promise<{
  call: (body?: unknown, origin?: string) => Promise<Response>;
  close: () => Promise<void>;
}> {
  const shell = createMockShell({
    dataDir: dir,
    encryptionKey: "a".repeat(32),
  });
  shell.getAuthRegistry().bindBackend(
    createMockAuthBackend({
      resolveSession: async () => ({
        userId: "owner",
        personId: "person",
        displayName: "Owner",
        status: "active",
        permissionLevel: "admin",
        role: "admin",
        isAnchor: true,
      }),
    }),
  );
  const plugin = createDirectorySyncPlugin({
    autoSync: false,
    initialSync: false,
    ownerGit: policy,
  });
  await registerAll(shell, [plugin]);
  return {
    close: () => plugin.shutdown(),
    call: async (body, origin = "https://brain.test"): Promise<Response> => {
      const method = body ? "POST" : "GET";
      const route = plugin
        .getWebRoutes?.()
        .find((r) => r.method === method && r.path === "/api/connections/git");
      if (!route) throw new Error("No connection route");
      return route.handler(
        new Request(`https://brain.test${route.path}`, {
          method,
          headers: { origin, "content-type": "application/json" },
          ...(body ? { body: JSON.stringify(body) } : {}),
        }),
      );
    },
  };
}

describe("owner GitHub content sync", () => {
  it("accepts only repository names, not URLs, traversal or credentials", () => {
    for (const name of [
      "file:///tmp/repo",
      "https://other.test/org/name",
      "org/..",
      "org/name?query",
      "user@host/name",
      "org/name.git",
    ])
      expect(ownerGitPolicy.safeParse({ repositories: [name] }).success).toBe(
        false,
      );
  });
  it("requires explicit consent, rejects unrelated destinations before using credentials, and never returns the token", async () => {
    const dir = await directory();
    const app = await install(dir);
    const api = github();
    try {
      const save = { revision: 0, action: "save", input };
      expect((await app.call(save, "https://elsewhere.test")).status).toBe(403);
      for (const change of [
        { confirm: false },
        { interval: "0" },
        { branch: "--force" },
        { branch: "../main" },
        { repo: "another/team" },
      ])
        expect(
          (await app.call({ ...save, input: { ...input, ...change } })).ok,
        ).toBe(false);
      expect(api.calls).toEqual([]);
      const original = api.answers[""];
      api.answers[""] = { ...Object(original), private: false };
      expect((await app.call(save)).status).toBe(422);
      api.answers[""] = original;
      api.answers["/branches?per_page=1"] = [{ name: "old" }];
      expect((await app.call(save)).status).toBe(422);
      api.answers["/branches?per_page=1"] = [];
      expect(
        await (await app.call({ ...save, action: "test" })).json(),
      ).toMatchObject({ revision: 0, instances: [] });
      const result = await app.call(save);
      expect(result.ok).toBe(true);
      expect(await result.text()).not.toContain(input.token);
      expect((await app.call(save)).status).toBe(409);
      expect(await (await app.call()).json()).toMatchObject({
        revision: 1,
        instances: [
          { state: "saved", values: { repo, branch: "main", interval: "5" } },
        ],
      });
      expect((await readdir(dir)).includes(".git")).toBe(false);
      expect(
        (
          await app.call({
            action: "pause",
            revision: 1,
            instanceId: "primary",
          })
        ).ok,
      ).toBe(true);
      expect(
        await (
          await app.call({
            action: "disconnect",
            revision: 2,
            instanceId: "primary",
          })
        ).json(),
      ).toMatchObject({ revision: 3, instances: [] });
    } finally {
      api.restore();
      await app.close();
    }
  });
  it("will not adopt an unrelated local repository", async () => {
    const dir = await directory();
    await mkdir(join(dir, ".git"));
    const api = github();
    const app = await install(dir);
    try {
      expect(
        (await app.call({ action: "save", revision: 0, input })).status,
      ).toBe(422);
      expect(api.calls).toEqual([]);
    } finally {
      api.restore();
      await app.close();
    }
  });
  it("takes along the history the brain kept without a remote", async () => {
    const dataDir = await directory();
    const base = { dataDir, timeoutMs: 2000, logger: createSilentLogger() };
    const local = new CheckoutOperationExecutor({
      ...base,
      branch: "main",
      remoteUrl: "",
      remoteFingerprint: "local",
      authorName: "Brain",
      authorEmail: "brain@localhost",
    });
    await writeFile(join(dataDir, "note.md"), "keep this");
    await local.execute({ name: "initialize" });
    const git = simpleGit(dataDir);
    const kept = (await git.revparse(["HEAD"])).trim();
    const api = github();
    const app = await install(dataDir);
    try {
      const save = {
        action: "save",
        revision: 0,
        input: { ...input, branch: "content" },
      };
      expect((await app.call(save)).ok).toBe(true);
      const account: OwnerGitAccount = {
        repo,
        branch: "content",
        repositoryId: 42,
        interval: 5,
        token: input.token,
      };
      const config = await approvedCheckout(base, policy, async () => account);
      if (!config?.owner) throw new Error("Missing owner");
      const broker = new CheckoutOperationExecutor(config);
      await broker.execute({ name: "initialize" });

      expect((await git.revparse(["content"])).trim()).toBe(kept);
      expect(await broker.execute({ name: "get-status" })).toMatchObject({
        branch: "content",
        connected: true,
        ahead: 1,
      });
      // Bound, on the approved branch and to the approved address.
      await config.owner.authorize();
    } finally {
      api.restore();
      await app.close();
    }
  });
  it("still refuses a checkout that names an earlier remote", async () => {
    const dir = await directory();
    const git = simpleGit(dir);
    await git.init();
    await git.addRemote("origin", "https://elsewhere.invalid/old.git");
    await writeFile(join(dir, ".git", "brains-awaiting-repository"), "");
    const api = github();
    const app = await install(dir);
    try {
      expect(
        (await app.call({ action: "save", revision: 0, input })).status,
      ).toBe(422);
    } finally {
      api.restore();
      await app.close();
    }
  });
  it("initializes in place without fetching and gates each transfer on the current credential, private ID and exact push destination", async () => {
    const dataDir = await directory();
    const base = { dataDir, timeoutMs: 2000, logger: createSilentLogger() };
    const initial = {
      repo,
      branch: "main",
      repositoryId: 42,
      interval: 2,
      token: input.token,
    };
    let current: OwnerGitAccount | null = initial;
    const read = async (): Promise<OwnerGitAccount | null> => current;
    const api = github();
    try {
      expect(
        await approvedCheckout(base, { repositories: [] }, read),
      ).toBeUndefined();
      const config = await approvedCheckout(base, policy, read);
      if (!config?.owner) throw new Error("Missing owner");
      const broker = new CheckoutOperationExecutor(config);
      const note = join(dataDir, "note.md");
      await writeFile(note, "keep this");
      await broker.execute({ name: "initialize" });
      await broker.execute({ name: "initialize" });
      expect(api.calls).toEqual([]);
      expect(await readFile(note, "utf8")).toBe("keep this");
      for (const name of ["config", bindingName])
        expect(
          await readFile(join(dataDir, ".git", name), "utf8"),
        ).not.toContain(input.token);
      const permit = config.owner.authorize;
      const env = await permit();
      expect(env["GIT_ALLOW_PROTOCOL"]).toBe("https");
      const blocked = (): Promise<boolean> =>
        permit().then(
          () => false,
          (error: unknown) =>
            error instanceof Error && error.message.includes("blocked"),
        );
      current = null;
      expect(await blocked()).toBe(true);
      current = { ...initial, token: "replacement" };
      expect(JSON.stringify(await permit()) !== JSON.stringify(env)).toBe(true);
      const original = api.answers[""];
      for (const delta of [
        { id: 43 },
        { private: false },
        { full_name: "other/name" },
        { archived: true },
        { permissions: { push: false } },
      ]) {
        api.answers[""] = { ...Object(original), ...delta };
        expect(await blocked()).toBe(true);
      }
      api.answers[""] = original;
      api.answers["/branches?per_page=1"] = [{ name: "intervening" }];
      expect(await blocked()).toBe(true);
      api.answers["/branches?per_page=1"] = [];
      await simpleGit(dataDir).raw([
        "remote",
        "set-url",
        "--push",
        "origin",
        "https://other.invalid/repository",
      ]);
      expect(await blocked()).toBe(true);
    } finally {
      api.restore();
    }
  });
});
