import { afterEach, expect, test } from "bun:test";
import assembleReleasePlan from "@changesets/assemble-release-plan";
import { readConfig } from "@changesets/config";
import { getPackages } from "@manypkg/get-packages";
import { migratePrereleaseHistory } from "@brains/build-tools";
import {
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises";
import { tmpdir } from "node:os";
import { delimiter, join } from "node:path";
import { readReleaseLine } from "./lib/release-line";

const repositoryRoot = join(import.meta.dir, "..");
const fixtures: string[] = [];
afterEach(async () => {
  await Promise.all(
    fixtures
      .splice(0)
      .map((root) => rm(root, { recursive: true, force: true })),
  );
});

async function fixture(): Promise<string> {
  const root = await mkdtemp(join(tmpdir(), "release-lane-cli-test-"));
  fixtures.push(root);
  await mkdir(join(root, ".changeset"));
  await mkdir(join(root, "home"));
  await symlink(
    join(repositoryRoot, "node_modules"),
    join(root, "node_modules"),
  );
  await writeFile(
    join(root, "package.json"),
    JSON.stringify({
      name: "release-lane-cli-fixture",
      private: true,
      workspaces: ["packages/*"],
      packageManager: "bun@1.5.0",
      scripts: {
        "changeset:version:raw": `node ${join(repositoryRoot, "node_modules/@changesets/cli/bin.js")} version`,
        "changeset:publish:raw": "bun record-scope.ts",
      },
    }),
  );
  const definitions = [
    {
      dir: "core",
      name: "@brains/core",
      version: "0.2.0-alpha.7",
      private: true,
    },
    { dir: "brain", name: "@rizom/brain", version: "0.2.0-alpha.7" },
    { dir: "ops", name: "@rizom/ops", version: "0.2.0-alpha.7" },
    { dir: "site", name: "@rizom/site-fixture", version: "0.2.0-alpha.7" },
    { dir: "lib", name: "peer-lib", version: "1.0.0" },
    {
      dir: "client",
      name: "peer-client",
      version: "1.0.0",
      peerDependencies: { "peer-lib": "^1.0.0" },
    },
  ];
  for (const { dir, ...definition } of definitions) {
    await mkdir(join(root, "packages", dir), { recursive: true });
    await writeFile(
      join(root, "packages", dir, "package.json"),
      JSON.stringify(definition),
    );
  }
  await writeFile(
    join(root, "bun.lock"),
    JSON.stringify({
      lockfileVersion: 3,
      workspaces: { "": { name: "release-lane-cli-fixture" } },
      packages: {},
    }),
  );
  await writeFile(
    join(root, ".changeset", "config.json"),
    JSON.stringify({
      changelog: false,
      commit: false,
      fixed: [["@brains/*", "@rizom/brain", "@rizom/ops"]],
      linked: [],
      access: "public",
      baseBranch: "main",
      updateInternalDependencies: "patch",
      ignore: [],
      privatePackages: { version: true, tag: false },
    }),
  );
  await writeFile(
    join(root, ".syncpackrc.json"),
    JSON.stringify({ versionGroups: [], semverGroups: [] }),
  );
  await writeFile(
    join(root, ".changeset", "pre.json"),
    JSON.stringify({
      mode: "pre",
      tag: "alpha",
      initialVersions: {
        "@brains/core": "0.2.0",
        "@rizom/brain": "0.2.0",
        "@rizom/ops": "0.2.0",
        "@rizom/site-fixture": "0.2.0",
      },
      changesets: ["core--past", "site--past"],
    }),
  );
  for (const name of [
    "core--past",
    "site--past",
    "core--fresh",
    "site--fresh",
  ]) {
    await writeFile(
      join(root, ".changeset", `${name}.md`),
      `---\n"@rizom/${name.startsWith("site") ? "site-fixture" : "brain"}": patch\n---\n\nExact ${name} source.\n`,
    );
  }
  return root;
}

async function run(
  root: string,
  script: string,
  ...args: string[]
): Promise<{ exit: number; output: string }> {
  const child = Bun.spawn(
    [process.execPath, join(repositoryRoot, "scripts", script), ...args],
    {
      cwd: root,
      env: {
        PATH: [join(root, "bin"), process.env["PATH"] ?? "/usr/bin:/bin"].join(
          delimiter,
        ),
        HOME: join(root, "home"),
        CI: "true",
        NO_COLOR: "1",
        GIT_CONFIG_NOSYSTEM: "1",
      },
      stdout: "pipe",
      stderr: "pipe",
      timeout: 30000,
    },
  );
  const [exit, stdout, stderr] = await Promise.all([
    child.exited,
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
  ]);
  return { exit, output: stdout + stderr };
}

async function lockedVersion(root: string, dir: string): Promise<string> {
  const lock: unknown = Bun.JSONC.parse(
    await readFile(join(root, "bun.lock"), "utf8"),
  );
  const workspaces =
    typeof lock === "object" && lock !== null && "workspaces" in lock
      ? lock.workspaces
      : undefined;
  const entry =
    typeof workspaces === "object" && workspaces !== null
      ? Object.entries(workspaces).find(
          ([path]) => path === `packages/${dir}`,
        )?.[1]
      : undefined;
  if (typeof entry !== "object" || entry === null || !("version" in entry)) {
    throw new Error(`bun.lock has no workspace packages/${dir}`);
  }
  return String(entry.version);
}

async function version(root: string, name: string): Promise<string> {
  const manifest: { version: string } = JSON.parse(
    await readFile(join(root, "packages", name, "package.json"), "utf8"),
  );
  return manifest.version;
}

test("first core CLI3 version archives old history without bumping the stashed site lane", async () => {
  const root = await fixture();
  const siteSource = await readFile(
    join(root, ".changeset", "site--fresh.md"),
    "utf8",
  );
  const check = await run(root, "release-lane.ts", "check");
  expect(check.exit).toBe(0);
  expect(await readdir(join(root, ".changeset"))).not.toContain("pre");
  const result = await run(root, "release-lane.ts", "version", "core");
  expect(result).toMatchObject({ exit: 0 });
  expect(await version(root, "core")).toBe("0.2.0-alpha.8");
  expect(await version(root, "brain")).toBe("0.2.0-alpha.8");
  expect(await version(root, "ops")).toBe("0.2.0-alpha.8");
  expect(await version(root, "site")).toBe("0.2.0-alpha.7");
  // The version commit stages bun.lock too, so it must name the new versions.
  expect(await lockedVersion(root, "brain")).toBe("0.2.0-alpha.8");
  expect(await lockedVersion(root, "site")).toBe("0.2.0-alpha.7");
  expect(
    await readFile(join(root, ".changeset", "site--fresh.md"), "utf8"),
  ).toBe(siteSource);
  expect(await readdir(join(root, ".changeset", "pre"))).toEqual(
    expect.arrayContaining([
      "core--past.md",
      "site--past.md",
      "core--fresh.md",
    ]),
  );
  expect((await run(root, "release-lane.ts", "version", "site")).exit).toBe(0);
  expect(await version(root, "site")).toBe("0.2.0-alpha.8");
  expect(await version(root, "brain")).toBe("0.2.0-alpha.8");
});

test("first site CLI3 version leaves the pending core lane byte-identical", async () => {
  const root = await fixture();
  const coreSource = await readFile(
    join(root, ".changeset", "core--fresh.md"),
    "utf8",
  );
  expect((await run(root, "release-lane.ts", "version", "site")).exit).toBe(0);
  expect(await version(root, "site")).toBe("0.2.0-alpha.8");
  expect(await version(root, "brain")).toBe("0.2.0-alpha.7");
  expect(await version(root, "core")).toBe("0.2.0-alpha.7");
  expect(await lockedVersion(root, "site")).toBe("0.2.0-alpha.8");
  expect(await lockedVersion(root, "brain")).toBe("0.2.0-alpha.7");
  expect(
    await readFile(join(root, ".changeset", "core--fresh.md"), "utf8"),
  ).toBe(coreSource);
});

test.each(["core", "site"])(
  "%s rejects a pending changeset that would overwrite an archived release note",
  async (lane) => {
    const root = await fixture();
    await migratePrereleaseHistory(root);
    const name = `${lane}--past.md`;
    const archive = join(root, ".changeset", "pre", name);
    const pending = join(root, ".changeset", name);
    const original = await readFile(archive, "utf8");
    const replacement = `${original}\nAnother release note.\n`;
    await writeFile(pending, replacement);

    for (const args of [["check"], ["version", lane]]) {
      const result = await run(root, "release-lane.ts", ...args);
      expect(result.exit).not.toBe(0);
      expect(result.output).toContain(`Duplicate prerelease history: ${name}`);
      expect(await readFile(archive, "utf8")).toBe(original);
      expect(await readFile(pending, "utf8")).toBe(replacement);
    }
  },
);

test("new archive stale references fail the real check before any version operation", async () => {
  const root = await fixture();
  await migratePrereleaseHistory(root);
  await writeFile(
    join(root, ".changeset", "pre", "core--retired.md"),
    '---\n"retired-package-fixture": patch\n---\n\nMust reject.\n',
  );
  const result = await run(root, "release-lane.ts", "check");
  expect(result.exit).not.toBe(0);
  expect(result.output).toContain(
    "pre/core--retired.md: retired-package-fixture",
  );
  expect(await version(root, "brain")).toBe("0.2.0-alpha.7");
});

test("stable exit remains a single coordinated core operation; site defers without mutating history", async () => {
  const root = await fixture();
  const state: Record<string, unknown> = JSON.parse(
    await readFile(join(root, ".changeset", "pre.json"), "utf8"),
  );
  state["mode"] = "exit";
  const text = JSON.stringify(state);
  await writeFile(join(root, ".changeset", "pre.json"), text);
  await writeFile(join(root, ".changeset", "stable-candidate.json"), "{}\n");
  const site = await run(root, "release-lane.ts", "version", "site");
  expect(site.exit).toBe(0);
  expect(site.output).toContain("deferred");
  expect(await readFile(join(root, ".changeset", "pre.json"), "utf8")).toBe(
    text,
  );
  expect(await readdir(join(root, ".changeset"))).not.toContain("pre");
  const core = await run(root, "release-lane.ts", "version", "core");
  expect(core).toMatchObject({ exit: 0 });
  for (const name of ["core", "brain", "ops", "site"]) {
    expect(await version(root, name)).toBe("0.2.0");
    expect(await lockedVersion(root, name)).toBe("0.2.0");
  }
  expect(await readdir(join(root, ".changeset"))).not.toContain("pre.json");
  expect(await readdir(join(root, ".changeset"))).not.toContain("pre");
  // The exit's version commit consumes the nomination, so no later stable
  // release finds one.
  expect(await readdir(join(root, ".changeset"))).not.toContain(
    "stable-candidate.json",
  );
});

test("an alpha version neither needs nor touches a nomination", async () => {
  const root = await fixture();
  expect((await run(root, "release-lane.ts", "version", "core")).exit).toBe(0);
  expect(await version(root, "brain")).toBe("0.2.0-alpha.8");
  expect(await readdir(join(root, ".changeset"))).not.toContain(
    "stable-candidate.json",
  );
});

test("failed raw version restores the opposite queue and retains exact migrated history", async () => {
  const root = await fixture();
  const manifest: { scripts: Record<string, string> } = JSON.parse(
    await readFile(join(root, "package.json"), "utf8"),
  );
  manifest.scripts["changeset:version:raw"] = "bun fail-version.ts";
  await writeFile(join(root, "package.json"), JSON.stringify(manifest));
  await writeFile(join(root, "fail-version.ts"), "process.exit(23);\n");
  const source = await readFile(
    join(root, ".changeset", "site--fresh.md"),
    "utf8",
  );
  expect((await run(root, "release-lane.ts", "version", "core")).exit).toBe(23);
  expect(
    await readFile(join(root, ".changeset", "site--fresh.md"), "utf8"),
  ).toBe(source);
  expect(await version(root, "brain")).toBe("0.2.0-alpha.7");
  expect((await run(root, "release-lane.ts", "check")).exit).toBe(0);
  expect(
    (await readdir(root)).filter((name) =>
      name.startsWith(".release-lane-stash-"),
    ),
  ).toEqual([]);
});

test.each(["core", "site"])(
  "%s publication callback scopes packages and restores all manifests (no publisher invoked)",
  async (lane) => {
    const root = await fixture();
    const originals = await Promise.all(
      ["brain", "ops", "site", "core", "lib", "client"].map((name) =>
        readFile(join(root, "packages", name, "package.json"), "utf8"),
      ),
    );
    await writeFile(
      join(root, "record-scope.ts"),
      `import { getPackages } from "@manypkg/get-packages"; const p = await getPackages(process.cwd()); await Bun.write("scope.json", JSON.stringify(p.packages.filter(x => !x.packageJson.private).map(x => x.packageJson.name).sort()));\n`,
    );
    // Exercise the real CLI and registry arguments, not the public registry.
    const bin = join(root, "bin");
    await mkdir(bin);
    await writeFile(
      join(bin, "npm"),
      `#!/bin/sh
set -eu
[ "$#" -eq 4 ] && [ "$1" = view ] && [ "$3" = versions ] && [ "$4" = --json ] || exit 1
printf '%s\\n' "$2" >> registry-queries
printf '%s\\n' '["0.2.0-alpha.6","0.2.0-alpha.7"]'
`,
      { mode: 0o755 },
    );
    expect((await run(root, "publish-packages.ts", lane)).exit).toBe(0);
    const selected: string[] = JSON.parse(
      await readFile(join(root, "scope.json"), "utf8"),
    );
    expect(selected).toEqual(
      lane === "site"
        ? ["@rizom/site-fixture"]
        : ["@rizom/brain", "@rizom/ops", "peer-client", "peer-lib"],
    );
    const queries = await readFile(join(root, "registry-queries"), "utf8");
    expect(queries.trim().split("\n").sort()).toEqual(selected);
    expect(
      await Promise.all(
        ["brain", "ops", "site", "core", "lib", "client"].map((name) =>
          readFile(join(root, "packages", name, "package.json"), "utf8"),
        ),
      ),
    ).toEqual(originals);
  },
);

test("actual Node CLI uses the policy patch, not merely the Bun planner", async () => {
  const root = await fixture();
  await rm(join(root, ".changeset", "pre.json"));
  for (const name of [
    "core--past",
    "site--past",
    "core--fresh",
    "site--fresh",
  ]) {
    await rm(join(root, ".changeset", `${name}.md`));
  }
  await writeFile(
    join(root, ".changeset", "core--peer.md"),
    '---\n"peer-lib": minor\n---\n\nKeep the reviewed peer bump policy.\n',
  );
  // Private, so the intended release line does not hold them.
  for (const dir of ["lib", "client"]) {
    const path = join(root, "packages", dir, "package.json");
    const manifest: Record<string, unknown> = JSON.parse(
      await readFile(path, "utf8"),
    );
    await writeFile(path, JSON.stringify({ ...manifest, private: true }));
  }
  await writeFile(
    join(root, ".changeset", "release-line.json"),
    '{ "line": "0.2" }',
  );
  expect((await run(root, "release-lane.ts", "version", "core")).exit).toBe(0);
  expect(await version(root, "lib")).toBe("1.1.0");
  expect(await version(root, "client")).toBe("2.0.0");
});

test.each([true, false])(
  "legacy out-of-range option=%s retains its peer behavior",
  async (onlyOutOfRange) => {
    const root = await fixture();
    const packages = await getPackages(root);
    const result = await readConfig(root, packages);
    if (result.config === undefined) throw new Error(result.errors.join("\n"));
    result.config.___experimentalUnsafeOptions_WILL_CHANGE_IN_PATCH.onlyUpdatePeerDependentsWhenOutOfRange =
      onlyOutOfRange;
    const plan = assembleReleasePlan(
      [
        {
          id: "peer-option",
          summary: "Existing option semantics.",
          releases: [{ name: "peer-lib", type: "minor" }],
        },
      ],
      packages,
      result.config,
      undefined,
    );
    expect(
      plan.releases.find((release) => release.name === "peer-client")?.type,
    ).toBe(onlyOutOfRange ? undefined : "major");
  },
);

test.each(["patch", "minor", "major"] as const)(
  "installed policy patch preserves the legacy %s peer-dependent bump",
  async (type) => {
    const root = await fixture();
    const packages = await getPackages(root);
    const result = await readConfig(root, packages);
    if (result.config === undefined) throw new Error(result.errors.join("\n"));
    const plan = assembleReleasePlan(
      [
        {
          id: "policy-control",
          summary: "Legacy peer bump policy.",
          releases: [{ name: "peer-lib", type }],
        },
      ],
      packages,
      result.config,
      undefined,
    );
    const client = plan.releases.find(
      (release) => release.name === "peer-client",
    );
    expect(client?.type).toBe(type === "patch" ? undefined : "major");
    if (type !== "patch") expect(client?.newVersion).toBe("2.0.0");
  },
);

/** The fixture after its stable exit: no prerelease state, 0.2.0 published. */
async function stableFixture(
  changesets: Record<string, string>,
  line = '{ "line": "0.2" }',
): Promise<string> {
  const root = await fixture();
  await rm(join(root, ".changeset", "pre.json"));
  for (const name of [
    "core--past",
    "site--past",
    "core--fresh",
    "site--fresh",
  ]) {
    await rm(join(root, ".changeset", `${name}.md`));
  }
  for (const dir of ["core", "brain", "ops", "site"]) {
    const path = join(root, "packages", dir, "package.json");
    const manifest: Record<string, unknown> = JSON.parse(
      await readFile(path, "utf8"),
    );
    await writeFile(path, JSON.stringify({ ...manifest, version: "0.2.0" }));
  }
  for (const [name, frontMatter] of Object.entries(changesets)) {
    await writeFile(
      join(root, ".changeset", `${name}.md`),
      `---\n${frontMatter}\n---\n\nWhat changed.\n`,
    );
  }
  await writeFile(join(root, ".changeset", "release-line.json"), line);
  return root;
}

test.each([
  ["core--new-field", "@rizom/brain", "minor", "0.3.0"],
  ["core--rewrite", "@rizom/ops", "major", "1.0.0"],
  // Private, and the public Brain follows it.
  ["core--private", "@brains/core", "minor", "0.3.0"],
  ["site--new-section", "@rizom/site-fixture", "minor", "0.3.0"],
])(
  "after the stable exit, %s (%s: %s) is refused before it can publish %s",
  async (name, packageName, bump, leaving) => {
    const root = await stableFixture({
      "core--fix": '"@rizom/brain": patch',
      [name]: `"${packageName}": ${bump}`,
    });
    const lane = name.startsWith("site") ? "site" : "core";
    for (const args of [["check"], ["check", lane], ["version", lane]]) {
      const refused = await run(root, "release-lane.ts", ...args);
      expect(refused.exit).not.toBe(0);
      expect(refused.output).toContain(
        `@rizom/${lane === "site" ? "site-fixture" : "brain"} ${leaving}`,
      );
      expect(refused.output).toContain(
        `more than a patch: .changeset/${name}.md\n`,
      );
      expect(refused.output).toContain("0.2 release line");
      expect(refused.output).toContain(".changeset/release-line.json");
    }
    expect(await version(root, "brain")).toBe("0.2.0");
    expect(await version(root, "site")).toBe("0.2.0");
  },
);

test("after the stable exit, a patch stays on the line and versions", async () => {
  const root = await stableFixture({ "core--fix": '"@rizom/brain": patch' });
  expect((await run(root, "release-lane.ts", "check")).exit).toBe(0);
  expect((await run(root, "release-lane.ts", "version", "core")).exit).toBe(0);
  expect(await version(root, "brain")).toBe("0.2.1");
});

test("raising the stated line lets the minor through, and patches until then", async () => {
  const raised = '{ "line": "0.3" }';
  const root = await stableFixture(
    {
      "core--new-field": '"@rizom/brain": minor',
      "site--fix": '"@rizom/site-fixture": patch',
    },
    raised,
  );
  expect((await run(root, "release-lane.ts", "check")).exit).toBe(0);
  expect((await run(root, "release-lane.ts", "version", "core")).exit).toBe(0);
  expect(await version(root, "brain")).toBe("0.3.0");
});

test.each([
  ["missing", undefined],
  ["malformed", '{ "line": "0.2.0" }'],
])("a stable release with a %s line is refused", async (_state, line) => {
  const root = await stableFixture({ "core--fix": '"@rizom/brain": patch' });
  const path = join(root, ".changeset", "release-line.json");
  if (line === undefined) await rm(path);
  else await writeFile(path, line);
  const refused = await run(root, "release-lane.ts", "check");
  expect(refused.exit).not.toBe(0);
  expect(refused.output).toContain("release-line.json");
});

test("while alphas ship, a minor passes and no line is read", async () => {
  const root = await fixture();
  await writeFile(
    join(root, ".changeset", "core--new-field.md"),
    '---\n"@rizom/brain": minor\n---\n\nA new field.\n',
  );
  expect((await run(root, "release-lane.ts", "check")).exit).toBe(0);
});

test("this repository states its release line", async () => {
  expect(await readReleaseLine(repositoryRoot)).toMatch(/^\d+\.\d+$/u);
});

test("a summary of more than one paragraph leaves formatted changelogs", async () => {
  const root = await fixture();
  const configPath = join(root, ".changeset", "config.json");
  const config: Record<string, unknown> = JSON.parse(
    await readFile(configPath, "utf8"),
  );
  await writeFile(
    configPath,
    JSON.stringify({ ...config, changelog: "@changesets/cli/changelog" }),
  );
  await writeFile(
    join(root, ".changeset", "core--fresh.md"),
    `---\n"@rizom/brain": patch\n---\n\nFirst paragraph.\n\nSecond paragraph.\n`,
  );
  const result = await run(root, "release-lane.ts", "version", "core");
  expect(result).toMatchObject({ exit: 0 });
  const changelog = await readFile(
    join(root, "packages", "brain", "CHANGELOG.md"),
    "utf8",
  );
  expect(changelog).toContain("Second paragraph.");
  expect(changelog.split("\n").filter((line) => /^\s+$/.test(line))).toEqual(
    [],
  );
});
