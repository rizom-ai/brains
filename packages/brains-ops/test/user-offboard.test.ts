import { createTempDir } from "@brains/test-utils";
import { describe, expect, it } from "bun:test";
import { execFile } from "node:child_process";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { promisify } from "node:util";
import {
  createPilotOffboardDriver,
  offboardPilotUsers,
  type PilotOffboardDriver,
  type PilotOffboardServer,
  type PilotOffboardTarget,
} from "../src/user-offboard";
import {
  pruneOffboardBackups,
  type OffboardBackup,
  type OffboardBackupStore,
} from "../src/offboard-backup";

const pin = {
  instance: "rover-bob",
  serverId: 42,
  project: "pilot",
  state: "revoked",
  key: "ssh-ed25519 AAAAC3NzaC1lZDI1NTE5AAAAIAcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcHBwcH",
  method: "verified",
  approvedBy: "operator",
};
const pinPath = "deploy/hosts/rover-bob.json";
const env = {
  CF_ZONE_ID: "zone",
  HCLOUD_PROJECT: "pilot",
  GH_TOKEN: "fixture",
  GITHUB_REPOSITORY: "example/pilot",
  GITHUB_RUN_ID: "7",
};
const apply = {
  handles: ["bob"],
  dryRun: false,
  confirmation: "sunset:pilot:bob=42",
  env,
  fetchImpl: async (): Promise<Response> =>
    Response.json({
      workflow_runs: [{ id: 7, path: ".github/workflows/offboard.yml" }],
    }),
  logger: (): void => undefined,
  sleep: async (): Promise<void> => undefined,
  now: (): Date => new Date("2026-12-20T08:00:00Z"),
};
interface Fixture {
  root: string;
  git: (...args: string[]) => Promise<void>;
  writes: string[];
  driver: PilotOffboardDriver;
  backups: OffboardBackupStore;
  stateful: {
    server: PilotOffboardServer | undefined;
    records: string[];
    archived: boolean;
    backups: OffboardBackup[];
    /** Backups taken before the server was last used. */
    outdated: string[];
  };
}
async function fixture(state = "revoked"): Promise<Fixture> {
  const root = await createTempDir("brains-ops-user-offboard-");
  const files: Record<string, string> = {
    [pinPath]: JSON.stringify({ ...pin, state }),
    "pilot.yaml": `brainVersion: 0.2.0-alpha.1
bundleContract: capability-bundles-v1
githubOrg: rizom-ai
contentRepoPrefix: rover-
domainSuffix: .rizom.ai
bundles:
  - core
openaiApiKey: OPENAI_API_KEY
gitSyncToken: GIT_SYNC_TOKEN
contentRepoAdminToken: CONTENT_REPO_ADMIN_TOKEN
agePublicKey: age1qqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqc8247j
`,
    "cohorts/cohort-1.yaml": `# personal users
members:
  - alice
  - bob
brainVersionOverride: 0.2.0-alpha.2
`,
    "users/alice.yaml": "handle: alice\ndiscord:\n  enabled: false\n",
    "users/bob.yaml": "handle: bob\ndiscord:\n  enabled: false\n",
    "users/bob.secrets.yaml.age": "encrypted",
    "users/bob/brain.yaml": "generated",
    "views/users.md": "stale\n",
  };
  for (const [relativePath, content] of Object.entries(files)) {
    const path = join(root, relativePath);
    await mkdir(dirname(path), { recursive: true });
    await writeFile(path, content);
  }
  const git = async (...args: string[]): Promise<void> => {
    await promisify(execFile)(
      "git",
      [
        "-c",
        "user.name=Fixture",
        "-c",
        "user.email=fixture@example.test",
        ...args,
      ],
      { cwd: root },
    );
  };
  await git("init", "-b", "main");
  await git("config", "protocol.allow", "never");
  await git("config", "protocol.file.allow", "always");
  await git(
    "config",
    `url.${root}/.git.insteadOf`,
    "https://github.com/example/pilot.git",
  );
  await git("remote", "add", "origin", "https://github.com/example/pilot.git");
  await git("add", ".");
  await git("commit", "-m", "fixture");
  const writes: string[] = [];
  const stateful: Fixture["stateful"] = {
    server: { id: 42, name: "rover-bob", ip: "192.0.2.10" },
    records: ["bob.rizom.ai", "bob-preview.rizom.ai"],
    archived: false,
    backups: [],
    outdated: [],
  };
  const driver: PilotOffboardDriver = {
    async inspect() {
      return {
        server: stateful.server,
        dnsRecords: stateful.records.map((name) => ({
          id: name,
          name,
          type: "A",
          content: "192.0.2.10",
        })),
        contentRepoArchived: stateful.archived,
      };
    },
    async archiveContentRepo(target) {
      writes.push(`archive:${target.contentRepo}`);
      stateful.archived = true;
    },
    async deleteDnsRecord(_target, record) {
      writes.push(`dns:${record.name}`);
      stateful.records = stateful.records.filter(
        (name) => name !== record.name,
      );
    },
    async deleteServer(_target, server) {
      writes.push(`server:${server.id}`);
      stateful.server = undefined;
    },
  };
  let captures = 0;
  const backups: OffboardBackupStore = {
    kind: "Hetzner image",
    async find(subject) {
      // Like the Hetzner store: the image of this server taken last.
      return [...stateful.backups]
        .reverse()
        .filter(
          (backup) =>
            backup.serverId === subject.serverId &&
            backup.handle === subject.handle,
        )
        .sort((left, right) =>
          right.deleteAfter.localeCompare(left.deleteAfter),
        )[0];
    },
    async capture(subject, deleteAfter) {
      writes.push(`backup:${subject.serverId}`);
      captures += 1;
      const backup = {
        id: `img-${captures}`,
        handle: subject.handle,
        serverId: subject.serverId,
        deleteAfter,
        location: `Hetzner image img-${captures}`,
      };
      stateful.backups.push(backup);
      return backup;
    },
    async ranSince(_subject, backup) {
      return stateful.outdated.includes(backup.id);
    },
    async expired(today) {
      return stateful.backups.filter((backup) => backup.deleteAfter <= today);
    },
    async remove(backup) {
      writes.push(`prune:${backup.id}`);
      stateful.backups = stateful.backups.filter(
        (held) => held.id !== backup.id,
      );
    },
  };
  return { root, git, writes, driver, backups, stateful };
}

describe("offboardPilotUsers", () => {
  it("previews an active binding without mutating or authorizing it", async () => {
    const { root, driver, backups, writes } = await fixture("active");
    const result = await offboardPilotUsers(root, {
      handles: ["bob"],
      driver,
      backups,
      env,
      logger: apply.logger,
    });
    expect(result.dryRun).toBe(true);
    expect(result.confirmation).toBe("sunset:pilot:bob=42");
    expect(result.plans[0]?.target).toMatchObject({
      instanceName: "rover-bob",
      serverId: 42,
      project: "pilot",
      domain: "bob.rizom.ai",
      previewDomain: "bob-preview.rizom.ai",
      contentRepo: "rizom-ai/rover-bob-content",
    });
    await expect(
      offboardPilotUsers(root, { ...apply, driver, backups }),
    ).rejects.toThrow("revoked");
    expect(writes).toEqual([]);
  });

  it("requires the exact project, server and confirmation before any mutation", async () => {
    const { root, driver, backups, writes, stateful } = await fixture();
    for (const confirmation of [
      "sunset:bob",
      "sunset:pilot:alice=42",
      "sunset:pilot:bob=43",
    ]) {
      await expect(
        offboardPilotUsers(root, { ...apply, driver, backups, confirmation }),
      ).rejects.toThrow("Exact confirmation");
    }
    await expect(
      offboardPilotUsers(root, {
        ...apply,
        driver,
        backups,
        env: { ...env, HCLOUD_PROJECT: "other" },
      }),
    ).rejects.toThrow("binding");
    stateful.server = { id: 43, name: "rover-bob", ip: "192.0.2.10" };
    await expect(
      offboardPilotUsers(root, { ...apply, driver, backups }),
    ).rejects.toThrow("differs");
    stateful.server = undefined;
    await expect(
      offboardPilotUsers(root, { ...apply, driver, backups }),
    ).rejects.toThrow("missing server");
    expect(writes).toEqual([]);
  });

  it("does not accept uncommitted or stale revocation, active jobs or a failed drain check", async () => {
    const { root, git, driver, backups, writes } = await fixture();
    const run = { id: 8, path: ".github/workflows/deploy.yml" };
    for (const response of [
      Response.json({ workflow_runs: [run] }),
      Response.json({}),
      new Response(null, { status: 403 }),
    ]) {
      await expect(
        offboardPilotUsers(root, {
          ...apply,
          driver,
          backups,
          fetchImpl: async () => response,
        }),
      ).rejects.toThrow("workflows");
    }
    await writeFile(
      join(root, pinPath),
      JSON.stringify({ ...pin, approvedBy: "not reviewed" }),
    );
    await expect(
      offboardPilotUsers(root, { ...apply, driver, backups }),
    ).rejects.toThrow("current origin/main");
    await git("commit", "-am", "newer decision");
    await git("checkout", "--detach", "HEAD~");
    await expect(
      offboardPilotUsers(root, { ...apply, driver, backups }),
    ).rejects.toThrow("current origin/main");
    expect(writes).toEqual([]);
  });

  it("resumes after a lost delete response without deleting twice or removing the revoked binding", async () => {
    const { root, driver, backups, writes } = await fixture();
    const remove = driver.deleteServer;
    driver.deleteServer = async (target, server): Promise<void> => {
      await remove(target, server);
      throw new Error("interrupted");
    };
    await expect(
      offboardPilotUsers(root, { ...apply, driver, backups }),
    ).rejects.toThrow("interrupted");
    expect(await Bun.file(join(root, "users/bob.yaml")).exists()).toBe(true);
    const result = await offboardPilotUsers(root, {
      ...apply,
      driver,
      backups,
    });
    expect(result.dryRun).toBe(false);
    expect(writes).toEqual([
      "backup:42",
      "archive:rizom-ai/rover-bob-content",
      "dns:bob.rizom.ai",
      "dns:bob-preview.rizom.ai",
      "server:42",
    ]);
    expect(await Bun.file(join(root, pinPath)).json()).toEqual(pin);
    for (const path of [
      "users/bob.yaml",
      "users/bob.secrets.yaml.age",
      "users/bob/brain.yaml",
    ])
      expect(await Bun.file(join(root, path)).exists()).toBe(false);
    expect(await readFile(join(root, "cohorts/cohort-1.yaml"), "utf8"))
      .toBe(`# personal users
members:
  - alice
brainVersionOverride: 0.2.0-alpha.2
`);
    const view = await readFile(join(root, "views/users.md"), "utf8");
    expect(view).toContain("| alice |");
    expect(view).not.toContain("| bob |");
    await expect(
      offboardPilotUsers(root, { ...apply, driver, backups }),
    ).rejects.toThrow("Missing desired state");
    expect(writes).toHaveLength(5);
  });

  it("stops before another write when main changes during retirement", async () => {
    const { root, git, driver, backups, writes } = await fixture();
    const archive = driver.archiveContentRepo;
    driver.archiveContentRepo = async (target): Promise<void> => {
      await archive(target);
      await writeFile(
        join(root, pinPath),
        JSON.stringify({ ...pin, state: "active" }),
      );
      await git("commit", "-am", "intervening change");
    };
    await expect(
      offboardPilotUsers(root, { ...apply, driver, backups }),
    ).rejects.toThrow("current origin/main");
    expect(writes).toEqual(["backup:42", "archive:rizom-ai/rover-bob-content"]);
  });

  it("takes the final backup before destroying anything and says where it is, when it goes and how to restore it", async () => {
    const { root, driver, backups, writes } = await fixture();
    const lines: string[] = [];
    await offboardPilotUsers(root, {
      ...apply,
      driver,
      backups,
      logger: (line) => lines.push(line),
    });
    expect(writes[0]).toBe("backup:42");
    expect(lines).toContain(
      "[bob] backed up to Hetzner image img-1; it will be deleted after 2027-01-19. Restore it only without public networking or behind a deny-all firewall: the brain starts on boot.",
    );
  });

  it("destroys nothing when the backup fails", async () => {
    const { root, driver, backups, writes } = await fixture();
    backups.capture = async (): Promise<OffboardBackup> => {
      throw new Error("Hetzner image creation failed (422)");
    };
    await expect(
      offboardPilotUsers(root, { ...apply, driver, backups }),
    ).rejects.toThrow("Hetzner image creation failed");
    expect(writes).toEqual([]);
    expect(await Bun.file(join(root, "users/bob.yaml")).exists()).toBe(true);
  });

  it("reuses the backup a previous run took of the same server", async () => {
    const { root, driver, backups, writes, stateful } = await fixture();
    stateful.backups.push({
      id: "img-0",
      handle: "bob",
      serverId: 42,
      deleteAfter: "2027-01-18",
      location: "Hetzner image img-0",
    });
    const lines: string[] = [];
    await offboardPilotUsers(root, {
      ...apply,
      driver,
      backups,
      logger: (line) => lines.push(line),
    });
    expect(writes).not.toContain("backup:42");
    expect(lines).toContain(
      "[bob] keeping Hetzner image img-0 from an earlier run; it will be deleted after 2027-01-18. Restore it only without public networking or behind a deny-all firewall: the brain starts on boot.",
    );
    expect(lines).toContain(
      "[bob] confirmed Hetzner image img-0 before deleting rover-bob; it will be deleted after 2027-01-18",
    );
  });

  it("does not back up twice when a rerun finds the earlier backup still current", async () => {
    const { root, driver, backups, writes } = await fixture();
    const archive = driver.archiveContentRepo;
    driver.archiveContentRepo = async (): Promise<void> => {
      throw new Error("GitHub repository archive failed (502)");
    };
    await expect(
      offboardPilotUsers(root, { ...apply, driver, backups }),
    ).rejects.toThrow("archive failed");
    driver.archiveContentRepo = archive;
    await offboardPilotUsers(root, {
      ...apply,
      driver,
      backups,
      now: (): Date => new Date("2027-01-18T08:00:00Z"),
    });
    expect(writes).toEqual([
      "backup:42",
      "archive:rizom-ai/rover-bob-content",
      "dns:bob.rizom.ai",
      "dns:bob-preview.rizom.ai",
      "server:42",
    ]);
  });

  it("takes a fresh backup when a rerun finds the earlier one due for deletion", async () => {
    const { root, driver, backups, writes, stateful } = await fixture();
    const archive = driver.archiveContentRepo;
    driver.archiveContentRepo = async (): Promise<void> => {
      throw new Error("GitHub repository archive failed (502)");
    };
    await expect(
      offboardPilotUsers(root, {
        ...apply,
        driver,
        backups,
        now: (): Date => new Date("2026-11-20T08:00:00Z"),
      }),
    ).rejects.toThrow("archive failed");
    expect(stateful.backups).toMatchObject([
      { id: "img-1", deleteAfter: "2026-12-20" },
    ]);
    driver.archiveContentRepo = archive;
    const preview: string[] = [];
    await offboardPilotUsers(root, {
      handles: ["bob"],
      driver,
      backups,
      env,
      now: apply.now,
      logger: (line) => preview.push(line),
    });
    expect(preview.join("\n")).toContain(
      "backup: Hetzner image of rover-bob before deletion, deleted after 2027-01-19, replacing Hetzner image img-1 due 2026-12-20",
    );
    const remove = driver.deleteServer;
    const heldAtDeletion: string[] = [];
    driver.deleteServer = async (target, server): Promise<void> => {
      heldAtDeletion.push(
        ...stateful.backups
          .filter(
            (backup) =>
              backup.serverId === server.id &&
              backup.deleteAfter > "2026-12-20",
          )
          .map((backup) => backup.id),
      );
      await remove(target, server);
    };
    const lines: string[] = [];
    await offboardPilotUsers(root, {
      ...apply,
      driver,
      backups,
      logger: (line) => lines.push(line),
    });
    expect(writes).toEqual([
      "backup:42",
      "backup:42",
      "archive:rizom-ai/rover-bob-content",
      "dns:bob.rizom.ai",
      "dns:bob-preview.rizom.ai",
      "server:42",
    ]);
    expect(heldAtDeletion).toEqual(["img-2"]);
    expect(lines).toContain(
      "[bob] Hetzner image img-1 is due for deletion on 2026-12-20; taking a fresh backup",
    );
    expect(lines.join("\n")).toContain(
      "[bob] backed up to Hetzner image img-2; it will be deleted after 2027-01-19.",
    );
    // The scheduled prune removes the expired image once its server is gone.
    await pruneOffboardBackups({
      backups,
      now: apply.now,
      logger: apply.logger,
    });
    expect(stateful.backups.map((backup) => backup.id)).toEqual(["img-2"]);
  });

  it("takes a fresh backup when the server was used again since the earlier one", async () => {
    const { root, driver, backups, writes, stateful } = await fixture();
    const archive = driver.archiveContentRepo;
    driver.archiveContentRepo = async (): Promise<void> => {
      throw new Error("GitHub repository archive failed (502)");
    };
    await expect(
      offboardPilotUsers(root, { ...apply, driver, backups }),
    ).rejects.toThrow("archive failed");
    driver.archiveContentRepo = archive;
    // Somebody started the brain again meanwhile, and wrote to it.
    stateful.outdated = ["img-1"];
    const preview: string[] = [];
    await offboardPilotUsers(root, {
      handles: ["bob"],
      driver,
      backups,
      env,
      now: apply.now,
      logger: (line) => preview.push(line),
    });
    const lines: string[] = [];
    await offboardPilotUsers(root, {
      ...apply,
      driver,
      backups,
      logger: (line) => lines.push(line),
    });

    expect(writes).toEqual([
      "backup:42",
      "backup:42",
      "archive:rizom-ai/rover-bob-content",
      "dns:bob.rizom.ai",
      "dns:bob-preview.rizom.ai",
      "server:42",
    ]);
    expect(lines).toContain(
      "[bob] confirmed Hetzner image img-2 before deleting rover-bob; it will be deleted after 2027-01-19",
    );
    expect(preview.join("\n")).toContain(
      "replacing Hetzner image img-1, taken before the server was last used",
    );
  });

  it("deletes nothing when it cannot tell whether the server was used since", async () => {
    const { root, driver, backups, writes } = await fixture();
    backups.ranSince = async (): Promise<boolean> => {
      throw new Error("Hetzner action lookup failed (503)");
    };
    await expect(
      offboardPilotUsers(root, { ...apply, driver, backups }),
    ).rejects.toThrow("action lookup failed");
    expect(writes).not.toContain("server:42");
  });

  it("changes nothing when the backup cannot be confirmed", async () => {
    const { root, driver, backups, writes } = await fixture();
    // The plan's lookup succeeds; the lookup right before any change fails.
    let lookups = 0;
    backups.find = async (): Promise<undefined> => {
      lookups += 1;
      if (lookups > 1) throw new Error("Hetzner image lookup failed (503)");
      return undefined;
    };
    await expect(
      offboardPilotUsers(root, { ...apply, driver, backups }),
    ).rejects.toThrow("image lookup failed");
    const capture = backups.capture;
    backups.find = async (): Promise<undefined> => undefined;
    backups.capture = async (
      subject,
      deleteAfter,
    ): Promise<OffboardBackup> => ({
      ...(await capture(subject, deleteAfter)),
      serverId: 43,
    });
    await expect(
      offboardPilotUsers(root, { ...apply, driver, backups }),
    ).rejects.toThrow("not a current backup of rover-bob");
    expect(writes).toEqual(["backup:42"]);
  });

  it("backs up again right before deleting the server when the backup is gone, and deletes nothing if it cannot", async () => {
    const { root, driver, backups, writes, stateful } = await fixture();
    const remove = driver.deleteDnsRecord;
    driver.deleteDnsRecord = async (target, record): Promise<void> => {
      await remove(target, record);
      stateful.backups = [];
    };
    const capture = backups.capture;
    backups.capture = async (subject, deleteAfter): Promise<OffboardBackup> => {
      if (stateful.records.length === 0)
        throw new Error("Hetzner image creation failed (422)");
      return capture(subject, deleteAfter);
    };
    await expect(
      offboardPilotUsers(root, { ...apply, driver, backups }),
    ).rejects.toThrow("image creation failed");
    expect(writes).not.toContain("server:42");
    expect(stateful.server).toBeDefined();
    backups.capture = capture;
    await offboardPilotUsers(root, { ...apply, driver, backups });
    expect(writes).toEqual([
      "backup:42",
      "archive:rizom-ai/rover-bob-content",
      "dns:bob.rizom.ai",
      "dns:bob-preview.rizom.ai",
      "backup:42",
      "server:42",
    ]);
    expect(stateful.backups.map((backup) => backup.id)).toEqual(["img-2"]);
  });

  it("previews the backup without taking or deleting one", async () => {
    const { root, driver, backups, writes, stateful } = await fixture("active");
    stateful.backups.push({
      id: "img-old",
      handle: "alice",
      serverId: 7,
      deleteAfter: "2026-12-19",
      location: "Hetzner image img-old",
    });
    const lines: string[] = [];
    await offboardPilotUsers(root, {
      handles: ["bob"],
      driver,
      backups,
      env,
      now: apply.now,
      logger: (line) => lines.push(line),
    });
    expect(writes).toEqual([]);
    expect(lines.join("\n")).toContain(
      "backup: Hetzner image of rover-bob before deletion, deleted after 2027-01-19",
    );
  });

  it("leaves expired backups to the scheduled prune", async () => {
    const { root, driver, backups, writes, stateful } = await fixture();
    stateful.backups.push({
      id: "img-old",
      handle: "alice",
      serverId: 7,
      deleteAfter: "2026-12-20",
      location: "Hetzner image img-old",
    });
    await offboardPilotUsers(root, { ...apply, driver, backups });
    expect(writes.some((write) => write.startsWith("prune:"))).toBe(false);
    expect(stateful.backups.map((backup) => backup.id)).toEqual([
      "img-old",
      "img-1",
    ]);
  });

  it("stops on substitution after archive and before server deletion", async () => {
    const { root, driver, backups, writes, stateful } = await fixture();
    const remove = driver.deleteDnsRecord;
    driver.deleteDnsRecord = async (target, record): Promise<void> => {
      await remove(target, record);
      if (!stateful.records.length)
        stateful.server = { id: 43, name: "rover-bob" };
    };
    await expect(
      offboardPilotUsers(root, { ...apply, driver, backups }),
    ).rejects.toThrow("differs");
    expect(writes).toHaveLength(4);
    expect(await Bun.file(join(root, "users/bob.yaml")).exists()).toBe(true);
  });
});

it("has no repository to look up or archive for a user without one", async () => {
  const driver = createPilotOffboardDriver({
    env: {
      ...env,
      HCLOUD_TOKEN: "mock",
      CF_API_TOKEN: "mock",
      CONTENT_REPO_ADMIN_TOKEN: "mock",
    },
    contentRepoTokenName: "CONTENT_REPO_ADMIN_TOKEN",
    fetchImpl: async (input) => {
      const url = new URL(String(input));
      if (url.pathname === "/v1/servers") return Response.json({ servers: [] });
      if (url.pathname === "/v1/servers/42")
        return Response.json({ error: { code: "not_found" } }, { status: 404 });
      if (url.hostname === "api.cloudflare.com")
        return Response.json({ success: true, result: [] });
      throw new Error(`unexpected URL: ${url.hostname}`);
    },
  });
  const target: PilotOffboardTarget = {
    handle: "bob",
    instanceName: "rover-bob",
    serverId: 42,
    project: "pilot",
    domain: "bob.rizom.ai",
    previewDomain: "bob-preview.rizom.ai",
    cloudflareZoneId: "zone",
  };
  expect((await driver.inspect(target)).contentRepoArchived).toBe(true);
  await driver.archiveContentRepo(target);
});

it("requires the exact provider label and ID, and direct not_found evidence before treating a server as absent", async () => {
  const target: PilotOffboardTarget = {
    handle: "bob",
    instanceName: "rover-bob",
    serverId: 42,
    project: "pilot",
    domain: "bob.rizom.ai",
    previewDomain: "bob-preview.rizom.ai",
    contentRepo: "example/bob",
    cloudflareZoneId: "zone",
  };
  const server = { id: 42, name: "rover-bob", labels: { brain: "rover-bob" } };
  let servers = [server],
    missing = false;
  const driver = createPilotOffboardDriver({
    env: {
      ...env,
      HCLOUD_TOKEN: "mock",
      CF_API_TOKEN: "mock",
      CONTENT_REPO_ADMIN_TOKEN: "mock",
    },
    contentRepoTokenName: "CONTENT_REPO_ADMIN_TOKEN",
    fetchImpl: async (input, init) => {
      const url = new URL(String(input));
      if (init?.method && init.method !== "GET")
        throw new Error("unexpected write");
      if (url.pathname === "/v1/servers") return Response.json({ servers });
      if (url.pathname === "/v1/servers/42")
        return missing
          ? Response.json({ error: { code: "not_found" } }, { status: 404 })
          : Response.json({ server });
      if (url.hostname === "api.github.com")
        return Response.json({ archived: true });
      if (url.hostname === "api.cloudflare.com")
        return Response.json({ success: true, result: [] });
      throw new Error("unexpected URL");
    },
  });
  expect((await driver.inspect(target)).server?.id).toBe(42);
  for (const rows of [
    [{ ...server, id: 43 }],
    [server, server],
    [{ ...server, labels: { brain: "other" } }],
  ]) {
    servers = rows;
    await expect(driver.inspect(target)).rejects.toThrow("bound server");
  }
  servers = [];
  await expect(driver.inspect(target)).rejects.toThrow("confirm deletion");
  missing = true;
  expect((await driver.inspect(target)).server).toBeUndefined();
});
