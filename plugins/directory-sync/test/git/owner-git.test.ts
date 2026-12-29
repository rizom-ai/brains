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
import { join } from "node:path";
import {
  connectionViewSchema,
  type ConnectionView,
} from "@brains/contracts/owner-connection";
import type { StudioWorkspaceActor } from "@brains/plugins";
import type { AuthPrincipal } from "@brains/contracts";
import {
  ownerSettingsFor,
  type OwnerSetting,
} from "@brains/plugins/internal/owner-setting";
import {
  baseEntitySchema,
  createMockAuthBackend,
  createPluginHarness,
  recordStudioWorkspaces,
} from "@brains/plugins/test";
import {
  createMockProgressReporter,
  createSilentLogger,
  waitUntil,
} from "@brains/test-utils";
import { getErrorMessage } from "@brains/utils/error";
import { z } from "@brains/utils/zod";
import { startGitBrokerHost } from "../../src/lib/broker/host";
import { gitBrokerSocketPath } from "../../src/lib/broker/server";
import {
  ownerGitPolicy,
  ownerGitSetting,
  ownerGitState,
  type OwnerGitSetting,
} from "../../src/lib/owner-git-policy";
import { connectsInStudio } from "../../src/lib/owner-git";
import { directorySyncConfigSchema } from "../../src/types/config";
import {
  createDirectorySyncPlugin,
  type DirectorySyncPlugin,
} from "../directory-sync-plugins";
import { MockEntityAdapter } from "../fixtures";
import { fakeGitHub, TOKEN, type FakeGitHub } from "./fake-github";
import { runGit } from "./real-git";

/**
 * Connecting a repository in Studio on a running brain: the form, the broker
 * that reads what it saved, and what an owner then sees.
 */

const repo = "example/notes";
const input = {
  repo,
  branch: "main",
  token: TOKEN,
  confirm: true,
  interval: "5",
};
const save = { action: "save", revision: 0, input };
const on = (action: string, revision: number): Record<string, unknown> => ({
  action,
  revision,
  instanceId: "primary",
});

let root: string;
let checkout: string;
let github: FakeGitHub;
const running: Array<() => Promise<unknown>> = [];

beforeEach(async () => {
  root = mkdtempSync(join(tmpdir(), "studio-git-"));
  checkout = join(root, "brain-data");
  mkdirSync(checkout);
  writeFileSync(join(checkout, "first.md"), "First\n");
  github = fakeGitHub(root);
  await github.create(repo);
});
afterEach(async () => {
  for (const stop of running.splice(0).reverse()) await stop();
  await github.stop();
  rmSync(root, { recursive: true, force: true });
});

const admin: StudioWorkspaceActor = {
  interfaceType: "studio",
  userId: "owner",
  actor: { kind: "user", userId: "owner" },
  userPermissionLevel: "admin",
  visibilityScope: "restricted",
  isAnchor: true,
};

interface Studio {
  call(body?: unknown, origin?: string): Promise<Response>;
  view(): Promise<ConnectionView>;
  /** How many syncs are queued. */
  pending(): Promise<number>;
  /** Run the sync the brain queued, as its worker does. */
  work(): Promise<string | undefined>;
  contentSync(): Promise<string>;
  health(): Promise<{ status: string; message?: string | undefined }>;
  gitStatus(): Promise<unknown>;
  /** The Admin who is signed in from here on. */
  signIn(person: Partial<AuthPrincipal>): void;
  /** Somebody loses the Admin role, or gets it back. */
  setAdmin(userId: string, admin: boolean): void;
  /** What the broker reads can't be opened from here on. */
  loseKey(): void;
}

async function until(done: () => Promise<boolean>): Promise<void> {
  for (const _ of Array.from({ length: 100 })) {
    if (await done()) return;
    await Bun.sleep(20);
  }
  throw new Error("It did not happen");
}

/** Start a brain with the operator's list, or null for none. */
async function start(
  repositories: string[] | null = [repo],
  anchor: "person" | "organization" = "person",
  /** The repository brain.yaml names. */
  deployed?: string,
): Promise<Studio> {
  const socketPath = gitBrokerSocketPath(join(root, "runtime"));
  const pluginConfig = {
    autoSync: false,
    initialSync: false,
    ...(deployed && {
      git: {
        gitUrl: `${github.host.git}/${deployed}.git`,
        authorName: "Brain",
        authorEmail: "brain@example.com",
        bootstrapFromSeed: false,
      },
    }),
    ...(repositories && { ownerGit: { repositories } }),
  };
  const harness = createPluginHarness<DirectorySyncPlugin>({
    dataDir: checkout,
    gitBrokerSocket: socketPath,
    gitBrokerCheckout: checkout,
    encryptionKey: "a".repeat(32),
  });
  const shell = harness.getMockShell();
  let lost = false;
  const setting = (): OwnerSetting<OwnerGitSetting> => {
    const store = ownerSettingsFor(shell.getRuntimeState(), shell.getSealing())(
      "connection.git",
      ownerGitSetting,
    );
    if (!store) throw new Error("No key");
    return store;
  };
  const demoted = new Set<string>();
  let principal: AuthPrincipal = {
    userId: "owner",
    personId: "person",
    displayName: "Owner",
    status: "active",
    permissionLevel: "admin",
    role: "admin",
    isAnchor: anchor === "person",
  };
  const owner = await startGitBrokerHost({
    socketPath,
    cwd: root,
    dataDir: "./brain-data",
    pluginConfig,
    ownerGit: ownerGitState({
      open: async (use) => {
        if (lost) throw new Error(`Cannot open ${TOKEN}`);
        return use(setting());
      },
      person: async (userId) => ({
        admin: !demoted.has(userId),
        owner: anchor === "person" && userId === "owner",
        personal: anchor === "person",
      }),
    }),
    github: github.host,
    logger: createSilentLogger(),
  });
  shell.getAuthRegistry().bindBackend(
    createMockAuthBackend({
      resolveSession: async () => principal,
      getBrainAnchor: async () => ({
        kind: anchor === "person" ? "person" : "collective",
        configuredKind: anchor,
        subjectId: "person",
        displayName: "Owner",
        administeredBy: 1,
      }),
    }),
  );
  const studio = recordStudioWorkspaces(shell, {
    host: () => "/studio/workspaces/sync",
  });
  harness
    .getEntityRegistry()
    .registerEntityType("note", baseEntitySchema, new MockEntityAdapter());
  const plugin = createDirectorySyncPlugin(pluginConfig, {
    github: github.host,
  });
  running.push(async () => {
    await plugin.shutdown();
    await harness.reset();
    await owner.stop();
  });
  const { tools } = await harness.installPlugin(plugin);
  await plugin.ready();
  const call: Studio["call"] = async (body, origin = "https://brain.test") => {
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
      { remoteAddress: "127.0.0.1" },
    );
  };
  const queue = shell.getJobQueueService();
  return {
    call,
    view: async () => connectionViewSchema.parse(await (await call()).json()),
    pending: async (): Promise<number> =>
      (await queue.getActiveJobs()).filter(({ type }) =>
        type.endsWith("sync-request"),
      ).length,
    work: async (): Promise<string | undefined> => {
      const job = (await queue.getActiveJobs()).find(({ type }) =>
        type.endsWith("sync-request"),
      );
      if (!job) throw new Error("No sync was queued");
      return Promise.resolve(
        queue
          .getHandler(job.type)
          ?.process(
            JSON.parse(job.data),
            job.id,
            createMockProgressReporter(),
            new AbortController().signal,
          ),
      ).then(
        async (result) => {
          await queue.complete(job.id, result);
          return undefined;
        },
        async (error: unknown) => {
          const message = getErrorMessage(error);
          await queue.fail(job.id, new Error(message));
          return message;
        },
      );
    },
    contentSync: async () =>
      JSON.stringify(await studio.registered.at(-1)?.dataProvider(admin)),
    health: async (): ReturnType<Studio["health"]> => {
      const checks = await shell.getOperationalHealthRegistry().getChecks();
      const check = checks.find(
        ({ name }) => name === "directory-sync:git-connection",
      );
      if (!check) throw new Error("No connection health");
      return check;
    },
    gitStatus: async (): Promise<unknown> => {
      const tool = tools.find(({ name }) => name === "directory-sync_status");
      const answer = await tool?.handler(
        {},
        {
          interfaceType: "test",
          actor: { kind: "user", userId: "owner" },
          userPermissionLevel: "admin",
        },
      );
      return z
        .looseObject({ data: z.looseObject({ git: z.unknown() }) })
        .parse(answer).data.git;
    },
    signIn: (person): void => {
      principal = { ...principal, ...person };
    },
    setAdmin: (userId, admin): void => {
      if (admin) demoted.delete(userId);
      else demoted.add(userId);
    },
    loseKey: (): void => {
      lost = true;
    },
  };
}

const remoteHead = (of = repo): Promise<string> =>
  github.git(of, "for-each-ref", "--format=%(objectname)", "refs/heads/main");
const localHead = async (): Promise<string> =>
  (await runGit(["rev-parse", "HEAD"], checkout)).trim();

describe("connecting GitHub in Studio", () => {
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

  it("goes from local history to connected without a restart", async () => {
    const studio = await start();
    expect(await studio.view()).toMatchObject({
      management: "owner",
      instances: [],
    });
    expect(await studio.contentSync()).toContain("Local history only");
    const kept = await localHead();

    const saved = await studio.call(save);
    expect(saved.ok).toBe(true);
    expect(await saved.text()).not.toContain(TOKEN);
    // Stored is not connected: the repository holds nothing yet.
    expect(await studio.view()).toMatchObject({
      instances: [
        {
          identity: "example/notes · main",
          status: { ok: false, text: expect.stringContaining("Not connected") },
        },
      ],
    });
    expect(await studio.contentSync()).toContain("Not connected yet");

    expect(await studio.work()).toBeUndefined();
    expect(await remoteHead()).toBe(kept);
    expect(await studio.view()).toMatchObject({
      instances: [
        {
          status: { ok: true, text: "Connected" },
          values: { repo, branch: "main", interval: "5" },
        },
      ],
    });
    const page = await studio.contentSync();
    expect(page).toContain(repo);
    expect(page).toContain('"5 min"');
    expect(await studio.gitStatus()).toMatchObject({ connected: true });
    expect(await studio.health()).toMatchObject({ status: "healthy" });
  });

  it("needs consent and an approved repository before it uses the token", async () => {
    const studio = await start();
    expect((await studio.call(save, "https://elsewhere.test")).status).toBe(
      403,
    );
    for (const change of [
      { confirm: false },
      { interval: "0" },
      { branch: "--force" },
      { branch: "../main" },
      { repo: "another/team" },
    ])
      expect(
        (await studio.call({ ...save, input: { ...input, ...change } })).ok,
      ).toBe(false);
    expect(github.requests).toEqual([]);
  });

  it("says why GitHub's repository can't be used, and stores nothing", async () => {
    const studio = await start();
    const refused = async (body: unknown = save): Promise<string> => {
      const response = await studio.call(body);
      expect(response.status).toBe(422);
      return z.object({ reason: z.string() }).parse(await response.json())
        .reason;
    };
    expect(
      await refused({ ...save, input: { ...input, token: "wrong" } }),
    ).toContain("did not accept the token");
    github.describe(repo, { private: false });
    expect(await refused()).toContain("not private");
    github.describe(repo, { private: true });
    const commit = await runGit(
      ["commit-tree", "HEAD^{tree}", "-m", "x"],
      checkout,
    );
    await runGit(
      [
        "push",
        `${github.host.git}/${repo}.git`,
        `${commit.trim()}:refs/heads/old`,
      ],
      checkout,
    );
    expect(await refused()).toContain("not empty");
    expect(await studio.view()).toMatchObject({ revision: 0, instances: [] });

    await github.git(repo, "update-ref", "-d", "refs/heads/old");
    // Testing it stores nothing either.
    expect(
      await (await studio.call({ ...save, action: "test" })).json(),
    ).toMatchObject({
      revision: 0,
      instances: [],
      verified: "example/notes · main",
    });
  });

  it("changes the interval and the token, pauses, resumes and disconnects while it runs", async () => {
    const studio = await start();
    await studio.call(save);
    await studio.work();
    const { token: _token, ...kept } = input;
    expect(
      (
        await studio.call({
          ...on("save", 1),
          input: { ...kept, interval: "9" },
        })
      ).ok,
    ).toBe(true);
    await studio.work();
    expect(await studio.contentSync()).toContain('"9 min"');

    const before = await remoteHead();
    expect((await studio.call(on("pause", 2))).ok).toBe(true);
    writeFileSync(join(checkout, "second.md"), "Second\n");
    await studio.contentSync();
    expect(await studio.view()).toMatchObject({
      instances: [
        { state: "paused", status: { ok: false, text: "Paused in Studio." } },
      ],
    });
    expect(await studio.contentSync()).toContain('"value":"Paused"');
    expect(await studio.health()).toMatchObject({ status: "healthy" });
    expect(await remoteHead()).toBe(before);

    expect((await studio.call(on("resume", 3))).ok).toBe(true);
    await studio.work();
    expect(await remoteHead()).toBe(await localHead());
    expect(await remoteHead()).not.toBe(before);

    expect(await (await studio.call(on("disconnect", 4))).json()).toMatchObject(
      { revision: 5, instances: [] },
    );
    expect(await studio.contentSync()).toContain("Local history only");
    expect(readFileSync(join(checkout, "second.md"), "utf8")).toBe("Second\n");
    expect(await remoteHead()).toBe(await localHead());
  });

  it("pauses when its approver is no longer an Admin, until an Admin approves it again", async () => {
    const studio = await start();
    await studio.call(save);
    await studio.work();
    const before = await remoteHead();

    studio.setAdmin("owner", false);
    writeFileSync(join(checkout, "second.md"), "Second\n");
    studio.signIn({ userId: "ada", personId: "ada", isAnchor: false });
    const reason = "Paused, approval required.";
    // The broker paused it, and the page can act on what it shows.
    expect(await studio.view()).toMatchObject({
      revision: 2,
      instances: [
        {
          state: "paused",
          status: { ok: false, text: expect.stringContaining(reason) },
        },
      ],
    });
    studio.setAdmin("owner", true);
    expect(await studio.view()).toMatchObject({
      instances: [{ state: "paused" }],
    });
    expect(await remoteHead()).toBe(before);

    const resumed = await studio.call(on("resume", 2));
    expect(resumed.ok).toBe(true);
    expect(await resumed.text()).not.toContain("ada");
    expect(await studio.work()).toBeUndefined();
    expect(await remoteHead()).toBe(await localHead());
    // It is Ada's approval now.
    studio.setAdmin("owner", false);
    expect((await studio.view()).instances[0]?.status?.ok).toBe(true);
    studio.setAdmin("ada", false);
    expect((await studio.view()).instances[0]?.status?.text).toContain(reason);
  });

  it("lets the person a brain belongs to choose any private repository", async () => {
    const studio = await start(null);
    expect(await studio.view()).toMatchObject({
      management: "owner",
      instances: [],
    });
    github.describe(repo, { private: false });
    expect((await studio.call(save)).status).toBe(422);
    github.describe(repo, { private: true });
    expect((await studio.call(save)).ok).toBe(true);
    expect(await studio.work()).toBeUndefined();
    expect(await remoteHead()).toBe(await localHead());

    // Another Admin may stop it, not start it again.
    studio.signIn({ userId: "ada", personId: "ada", isAnchor: false });
    expect((await studio.view()).prerequisite).toContain(
      "Only the person this brain belongs to",
    );
    expect((await studio.call(on("pause", 1))).ok).toBe(true);
    expect((await studio.call(on("resume", 2))).status).toBe(422);
    expect((await studio.call(on("disconnect", 2))).ok).toBe(true);
  });

  it.each([
    ["person", "Only the person this brain belongs to"],
    ["organization", "operator can approve a list"],
  ] as const)(
    "tells an Admin of a brain of a %s without a list who can connect one",
    async (anchor, reason) => {
      const studio = await start(null, anchor);
      studio.signIn({ userId: "ada", personId: "ada", isAnchor: false });
      expect(await studio.view()).toMatchObject({
        management: "refused",
        prerequisite: expect.stringContaining(reason),
      });
      const refused = await studio.call(save);
      expect(refused.status).toBe(422);
      expect(await refused.text()).toContain(reason);
      expect(github.requests).toEqual([]);
      expect(await studio.contentSync()).toContain("Local history only");
    },
  );

  it("offers nothing where the operator closed it", () => {
    for (const git of [undefined, { repo }])
      expect(
        connectsInStudio(
          directorySyncConfigSchema.parse({ git, ownerGit: false }),
        ),
      ).toBe(false);
    expect(
      connectsInStudio(directorySyncConfigSchema.parse({ git: { repo } })),
    ).toBe(true);
  });

  it("moves a brain from the repository in brain.yaml, and back on disconnect", async () => {
    const deployed = "operator/content";
    await github.create(deployed);
    await runGit(["init", "--initial-branch=main"], checkout);
    await runGit(["add", "-A"], checkout);
    await runGit(
      ["-c", "user.name=B", "-c", "user.email=b@x.io", "commit", "-m", "one"],
      checkout,
    );
    await runGit(
      ["push", `${github.host.git}/${deployed}.git`, "main"],
      checkout,
    );
    const studio = await start(null, "person", deployed);
    expect(await studio.view()).toMatchObject({
      management: "owner",
      instances: [],
    });
    expect((await studio.call(save)).ok).toBe(true);
    expect(await studio.view()).toMatchObject({
      instances: [
        { status: { ok: true, text: expect.stringContaining("Moving") } },
      ],
    });
    expect(await studio.contentSync()).toContain("Moving to another");
    expect(await studio.work()).toBeUndefined();

    expect(await remoteHead()).toBe(await localHead());
    const kept = await remoteHead(deployed);
    expect(await studio.view()).toMatchObject({
      instances: [{ status: { ok: true, text: "Connected" } }],
    });
    const page = await studio.contentSync();
    expect(page).toContain(repo);
    expect(page).not.toContain("Moving to another");
    expect(await studio.gitStatus()).toMatchObject({ connected: true });

    writeFileSync(join(checkout, "second.md"), "Second\n");
    const { revision } = await studio.view();
    expect((await studio.call(on("disconnect", revision))).ok).toBe(true);
    await until(async () => (await studio.pending()) > 0);
    expect(await remoteHead(deployed)).toBe(kept);
    expect(await studio.work()).toBeUndefined();
    expect(await remoteHead(deployed)).toBe(await localHead());
    expect(await localHead()).not.toBe(kept);
  });

  it("moves from one connected repository to another, with a token of its own", async () => {
    const other = "example/other";
    await github.create(other);
    const studio = await start([repo, other]);
    await studio.call(save);
    await studio.work();
    const kept = await remoteHead();
    const revision = async (): Promise<number> =>
      (await studio.view()).revision;
    const change = async (
      values: Record<string, unknown>,
    ): Promise<Response> => {
      const { token: _token, ...rest } = input;
      return studio.call({
        ...on("save", await revision()),
        input: { ...rest, ...values },
      });
    };

    const withoutToken = await change({ repo: other });
    expect(withoutToken.status).toBe(422);
    expect(await withoutToken.text()).toContain("Enter a GitHub access token");
    const sameOne = await change({ branch: "other", token: TOKEN });
    expect(await sameOne.text()).toContain("already, on the branch main");

    expect((await change({ repo: other, token: TOKEN })).ok).toBe(true);
    // Thinking better of it needs no token again.
    expect((await change({})).ok).toBe(true);
    expect(await studio.view()).toMatchObject({
      instances: [{ status: { ok: true, text: "Connected" } }],
    });
    expect((await change({ repo: other, token: TOKEN })).ok).toBe(true);
    expect(await studio.work()).toBeUndefined();
    expect(await remoteHead(other)).toBe(await localHead());
    expect(await remoteHead()).toBe(kept);
    expect(await studio.view()).toMatchObject({
      instances: [
        {
          identity: `${other} · main`,
          status: { ok: true, text: "Connected" },
        },
      ],
    });
  });

  it("tells a team without a list that its operator decides about a move", async () => {
    const deployed = "operator/content";
    await github.create(deployed);
    rmSync(join(checkout, "first.md"));
    const studio = await start(null, "organization", deployed);
    expect(await studio.view()).toMatchObject({
      management: "refused",
      prerequisite: expect.stringContaining("operator can approve a list"),
    });
    expect((await studio.call(save)).status).toBe(422);
  });

  it("shows why the first sync failed, and connects at the next one", async () => {
    const studio = await start();
    await studio.call(save);
    github.reachable = false;
    expect(await studio.work()).toContain("GitHub could not be reached");
    expect(await studio.view()).toMatchObject({
      instances: [
        {
          status: { ok: false, text: expect.stringContaining("Failed.") },
        },
      ],
    });
    expect(await studio.contentSync()).toContain("Repository sync failed");

    github.reachable = true;
    // A change of the settings syncs again, as Sync now does.
    await studio.call({ ...on("save", 1), input });
    expect(await studio.work()).toBeUndefined();
    expect(await remoteHead()).toBe(await localHead());
  });

  it("does not connect to a checkout the brain did not make, and says why", async () => {
    await runGit(["init", "--initial-branch=main"], checkout);
    await runGit(["add", "-A"], checkout);
    await runGit(
      ["-c", "user.name=M", "-c", "user.email=m@x.io", "commit", "-m", "m"],
      checkout,
    );
    const studio = await start();
    expect((await studio.view()).prerequisite).toContain("did not make");
    expect((await studio.call(save)).status).toBe(422);
    expect(github.requests).toEqual([]);
    expect(await runGit(["remote"], checkout)).toBe("");
  });

  it("shows a saved connection that can't be read in Studio, status and health", async () => {
    const studio = await start();
    await studio.call(save);
    await studio.work();
    studio.loseKey();
    await studio.call({ ...on("save", 1), input });
    await studio.work();

    const reason = "The saved GitHub connection could not be read";
    await waitUntil(
      async () => (await studio.health()).status === "degraded",
      "the health check",
    );
    expect((await studio.health()).message).toContain(reason);
    expect(await studio.gitStatus()).toMatchObject({
      notSyncing: {
        state: "attention",
        reason: expect.stringContaining(reason),
      },
    });
    const page = await studio.contentSync();
    expect(page).toContain(reason);
    expect(page).toContain("Needs attention");
    expect(page).not.toContain(TOKEN);
    expect(existsSync(join(checkout, ".git"))).toBe(true);
  });
});
