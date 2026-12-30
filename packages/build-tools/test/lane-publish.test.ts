import {
  chmod,
  mkdir,
  readFile,
  readdir,
  rename,
  writeFile,
} from "node:fs/promises";
import { join } from "node:path";
import { describe, expect, test } from "bun:test";
import { createTempDir } from "@brains/test-utils";
import { z } from "@brains/utils/zod";
import { runLanePublish } from "../src/lane-publish";
import type { ReleaseLane, WorkspacePackageLike } from "../src/release-lanes";

const repositoryRoot = join(import.meta.dir, "../../..");
const changesetBin = join(repositoryRoot, "node_modules/.bin/changeset");

/**
 * The registry as npm answered the alpha.650 Core Release. @rizom/brain and
 * @rizom/ops have only ever published alphas; @rizom/brain-ui, and the
 * thefourth site and theme, carry the 0.0.0-stage placeholder their
 * trusted-publishing bootstrap left.
 */
const registryEntrySchema = z.object({ versions: z.array(z.string()) });
const packageJsonSchema = z.object({
  name: z.string(),
  version: z.string(),
  private: z.boolean().default(false),
});

const registry: Record<string, unknown> = {
  "@rizom/brain": {
    versions: ["0.1.1-alpha.0", "0.2.0-alpha.649", "0.2.0-alpha.650"],
    "dist-tags": { alpha: "0.1.1-alpha.0", latest: "0.2.0-alpha.650" },
  },
  "@rizom/ops": {
    versions: ["0.2.0-alpha.0", "0.2.0-alpha.650"],
    "dist-tags": { alpha: "0.2.0-alpha.0", latest: "0.2.0-alpha.650" },
  },
  "@rizom/brain-ui": {
    versions: ["0.0.0-stage", "0.2.0-alpha.649", "0.2.0-alpha.650"],
    "dist-tags": { alpha: "0.2.0-alpha.650", latest: "0.2.0-alpha.649" },
  },
  "@rizom/site-thefourth": {
    versions: ["0.0.0-stage", "0.2.0-alpha.1", "0.2.0-alpha.12"],
    "dist-tags": { alpha: "0.2.0-alpha.12", latest: "0.2.0-alpha.1" },
  },
};

/**
 * The same registry after a stable 0.2.0 of every package, as it will be once
 * the prerelease line exits and a later one, such as 0.3.0-alpha, begins.
 */
const afterStable: Record<string, unknown> = Object.fromEntries(
  Object.entries(registry).map(([name, info]) => {
    const { versions } = registryEntrySchema.parse(info);
    return [
      name,
      {
        versions: [...versions, "0.2.0"],
        "dist-tags": { alpha: versions.at(-1), latest: "0.2.0" },
      },
    ];
  }),
);

const planSchema = z.object({
  version: z.literal(1),
  plan: z.array(
    z.array(
      z.looseObject({
        kind: z.string(),
        name: z.string(),
        tag: z.string().optional(),
      }),
    ),
  ),
});

/** A workspace in prerelease mode, as the repository is, with fake npm on PATH. */
async function createWorkspace(fakeRegistry = registry): Promise<{
  root: string;
  packages: WorkspacePackageLike[];
  env: Record<string, string>;
}> {
  const root = await createTempDir("lane-publish-");
  await writeFile(
    join(root, "package.json"),
    JSON.stringify({
      name: "release-fixture",
      private: true,
      workspaces: ["packages/*"],
    }),
  );
  // The lockfile marks the root an npm workspace, which is how the publish tool is chosen.
  await writeFile(
    join(root, "package-lock.json"),
    JSON.stringify({
      name: "release-fixture",
      lockfileVersion: 3,
      packages: {},
    }),
  );
  await mkdir(join(root, ".changeset"));
  await writeFile(
    join(root, ".changeset/config.json"),
    JSON.stringify({
      changelog: false,
      commit: false,
      fixed: [["@rizom/brain", "@rizom/brain-ui", "@rizom/ops"]],
      linked: [],
      access: "public",
      baseBranch: "main",
      updateInternalDependencies: "patch",
      ignore: [],
    }),
  );
  await writeFile(
    join(root, ".changeset/pre.json"),
    `${JSON.stringify({ mode: "pre", tag: "alpha" }, null, 2)}\n`,
  );

  const packages = await Promise.all(
    Object.keys(registry).map(async (name) => {
      const dir = join(root, "packages", name.replace("@rizom/", ""));
      const packageJson = { name, version: "0.2.0-alpha.651" };
      await mkdir(dir, { recursive: true });
      await writeFile(
        join(dir, "package.json"),
        JSON.stringify({ ...packageJson, publishConfig: { access: "public" } }),
      );
      return { dir, packageJson };
    }),
  );

  const bin = join(root, "bin");
  await mkdir(bin);
  await writeFile(join(bin, "registry.json"), JSON.stringify(fakeRegistry));
  await writeFile(
    join(bin, "npm"),
    [
      "#!/usr/bin/env bun",
      'const registry = await Bun.file(import.meta.dir + "/registry.json").json();',
      "const [command, name] = process.argv.slice(2);",
      'if (command === "--version") { console.log("11.6.1"); process.exit(0); }',
      'if (command !== "info") process.exit(1);',
      "const info = registry[name];",
      'if (info === undefined) { console.log(JSON.stringify({ error: { code: "E404" } })); process.exit(1); }',
      "console.log(JSON.stringify({ name, ...info }));",
      "",
    ].join("\n"),
  );
  await chmod(join(bin, "npm"), 0o755);
  return {
    root,
    packages,
    env: { PATH: `${bin}:${process.env["PATH"] ?? ""}` },
  };
}

/** The dist-tag the real changesets publish plan gives each package of a lane. */
async function plannedTags(
  root: string,
  env: Record<string, string>,
): Promise<Record<string, string>> {
  const output = join(root, "plan.json");
  const child = Bun.spawn([changesetBin, "publish-plan", "-o", output], {
    cwd: root,
    env: { ...process.env, ...env },
    stdout: "pipe",
    stderr: "pipe",
  });
  const [exitCode, stderr] = await Promise.all([
    child.exited,
    new Response(child.stderr).text(),
  ]);
  if (exitCode !== 0)
    throw new Error(`changeset publish-plan failed\n${stderr}`);
  const { plan } = planSchema.parse(JSON.parse(await readFile(output, "utf8")));
  return Object.fromEntries(
    plan
      .flat()
      .filter((release) => release.kind === "publish")
      .map((release) => [release.name, release.tag ?? ""]),
  );
}

/** What the fake registry has published of a package. */
function versionsIn(
  fakeRegistry: Record<string, unknown>,
): (name: string) => Promise<string[]> {
  return async (name) =>
    fakeRegistry[name] === undefined
      ? []
      : registryEntrySchema.parse(fakeRegistry[name]).versions;
}

async function laneTags(
  lane: ReleaseLane,
  fakeRegistry = registry,
): Promise<{
  unwrapped: Record<string, string>;
  published: Record<string, string>;
  preState: string;
}> {
  const { root, packages, env } = await createWorkspace(fakeRegistry);
  const preState = await readFile(join(root, ".changeset/pre.json"), "utf8");
  const unwrapped = await plannedTags(root, env);
  const published = await runLanePublish(
    {
      repositoryRoot: root,
      packages,
      lane,
      publishedVersions: versionsIn(fakeRegistry),
    },
    () => plannedTags(root, env),
  );
  expect(await readFile(join(root, ".changeset/pre.json"), "utf8")).toBe(
    preState,
  );
  return { unwrapped, published, preState };
}

/** The workspace's packages as they are on disk now, as a release reads them. */
async function workspacePackages(
  root: string,
): Promise<WorkspacePackageLike[]> {
  const dirs = await readdir(join(root, "packages"));
  return Promise.all(
    dirs.map(async (name) => {
      const dir = join(root, "packages", name);
      return {
        dir,
        packageJson: packageJsonSchema.parse(
          JSON.parse(await readFile(join(dir, "package.json"), "utf8")),
        ),
      };
    }),
  );
}

/** Publishes a lane in a process that is killed outright while publishing. */
async function killedPublish(root: string, lane: ReleaseLane): Promise<void> {
  const script = join(root, "killed-publish.ts");
  const source = join(import.meta.dir, "../src/lane-publish.ts");
  const options = {
    repositoryRoot: root,
    packages: await workspacePackages(root),
    lane,
  };
  await writeFile(
    script,
    `import { runLanePublish } from ${JSON.stringify(source)};
await runLanePublish(
  { ...${JSON.stringify(options)}, publishedVersions: async () => [] },
  async () => process.kill(process.pid, "SIGKILL"),
);
`,
  );
  const child = Bun.spawn([process.execPath, script], { stderr: "inherit" });
  await child.exited;
  expect(child.signalCode).toBe("SIGKILL");
}

async function manifestsAndBackups(root: string): Promise<string[]> {
  const files = await readdir(join(root, "packages"), { recursive: true });
  return files.filter((file) => file.includes("package.json")).sort();
}

describe("runLanePublish", () => {
  test("publishes every core package to latest, whatever the registry history", async () => {
    const { unwrapped, published } = await laneTags("core");

    // Changesets alone splits the core group by registry history.
    expect(unwrapped["@rizom/brain"]).toBe("latest");
    expect(unwrapped["@rizom/brain-ui"]).toBe("alpha");

    expect(published).toEqual({
      "@rizom/brain": "latest",
      "@rizom/brain-ui": "latest",
      "@rizom/ops": "latest",
    });
  }, 60_000);

  test("publishes every site package to latest too", async () => {
    const { unwrapped, published } = await laneTags("site");

    expect(unwrapped["@rizom/site-thefourth"]).toBe("alpha");
    expect(published).toEqual({ "@rizom/site-thefourth": "latest" });
  }, 60_000);

  test("keeps latest on the stable release once one exists", async () => {
    // A prerelease line after a stable release must not move what
    // `npm install` gives everyone onto an alpha.
    const { published } = await laneTags("core", afterStable);

    expect(published).toEqual({
      "@rizom/brain": "alpha",
      "@rizom/brain-ui": "alpha",
      "@rizom/ops": "alpha",
    });
  }, 60_000);

  test("refuses to publish when an earlier publish left the prerelease state aside", async () => {
    const { root, packages } = await createWorkspace();
    await writeFile(
      join(root, ".changeset/pre.json.publishing"),
      `${JSON.stringify({ mode: "pre", tag: "alpha" })}\n`,
    );
    let published = false;

    const failure = await runLanePublish(
      {
        repositoryRoot: root,
        packages,
        lane: "core",
        publishedVersions: versionsIn(registry),
      },
      async () => {
        published = true;
      },
    ).then(
      () => undefined,
      (error: unknown) => error,
    );

    expect(failure).toBeInstanceOf(Error);
    expect(published).toBe(false);
  });

  test("a killed publish does not leave the other lane out of the next one", async () => {
    const { root, env } = await createWorkspace();
    await killedPublish(root, "core");
    const site = join(root, "packages/site-thefourth/package.json");
    expect(JSON.parse(await readFile(site, "utf8"))).toMatchObject({
      private: true,
    });
    // The prerelease state is the operator's to put back; see above.
    await rename(
      join(root, ".changeset/pre.json.publishing"),
      join(root, ".changeset/pre.json"),
    );

    const published = await runLanePublish(
      {
        repositoryRoot: root,
        packages: await workspacePackages(root),
        lane: "site",
        publishedVersions: versionsIn(registry),
      },
      () => plannedTags(root, env),
    );

    expect(published).toEqual({ "@rizom/site-thefourth": "latest" });
    expect(await manifestsAndBackups(root)).toEqual(
      Object.keys(registry)
        .map((name) => `${name.replace("@rizom/", "")}/package.json`)
        .sort(),
    );
    expect(JSON.parse(await readFile(site, "utf8"))).not.toHaveProperty(
      "private",
    );
  }, 60_000);

  test("refuses to guess when a hidden package changed after a killed publish", async () => {
    const { root } = await createWorkspace();
    await killedPublish(root, "core");
    const site = join(root, "packages/site-thefourth/package.json");
    const changed = JSON.stringify({
      name: "@rizom/site-thefourth",
      version: "0.2.0-alpha.652",
      private: true,
    });
    await writeFile(site, changed);
    let published = false;

    const failure = await runLanePublish(
      {
        repositoryRoot: root,
        packages: await workspacePackages(root),
        lane: "site",
        publishedVersions: versionsIn(registry),
      },
      async () => {
        published = true;
      },
    ).then(
      () => "",
      (error: unknown) => String(error),
    );

    expect(published).toBe(false);
    expect(failure).toContain("package.json has changed since");
    expect(failure).toContain(`${site}.lane-backup`);
    expect(await readFile(site, "utf8")).toBe(changed);
  });

  test("restores the prerelease state when the publish fails", async () => {
    const { root, packages } = await createWorkspace();
    const preState = await readFile(join(root, ".changeset/pre.json"), "utf8");

    const failure = await runLanePublish(
      {
        repositoryRoot: root,
        packages,
        lane: "core",
        publishedVersions: versionsIn(registry),
      },
      async () => {
        throw new Error("publish failed");
      },
    ).then(
      () => undefined,
      (error: unknown) => error,
    );

    expect(failure).toBeInstanceOf(Error);
    expect(await readFile(join(root, ".changeset/pre.json"), "utf8")).toBe(
      preState,
    );
  });
});
