import { describe, expect, test } from "bun:test";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { getPackages } from "@manypkg/get-packages";
import { parseYamlDocument } from "@brains/utils/yaml";
import { z } from "@brains/utils/zod";

/**
 * One Bun version for the whole repository: the root `packageManager`. The
 * minimum every package, document and preflight states, the version CI and
 * the images install, and the one the runtime locks are resolved with all
 * follow it, so raising it in one place and not another fails here.
 */

const repositoryRoot = join(import.meta.dir, "..");

function read(path: string): string {
  return readFileSync(join(repositoryRoot, path), "utf8");
}

const rootManifestSchema = z.looseObject({
  packageManager: z.string().regex(/^bun@\d+\.\d+\.\d+$/u),
  engines: z.looseObject({ bun: z.string() }),
});

const bunVersion = rootManifestSchema
  .parse(JSON.parse(read("package.json")))
  .packageManager.slice("bun@".length);

/** `1.5` and `1.5.0` state the same minimum. */
function normalized(version: string): string {
  return version.split(".").length === 2 ? `${version}.0` : version;
}

/** The literal a source file assigns to a constant. */
function constant(path: string, name: string): string | undefined {
  return read(path).match(new RegExp(`const ${name} = "([^"]+)";`, "u"))?.[1];
}

describe("the Bun version", () => {
  test("the root states its own pin as the minimum", () => {
    const { engines } = rootManifestSchema.parse(
      JSON.parse(read("package.json")),
    );
    expect(engines.bun).toBe(`>=${bunVersion}`);
  });

  test("every workspace package that states a minimum states the pin", async () => {
    const { packages } = await getPackages(repositoryRoot);
    const stated = packages.flatMap((pkg) => {
      const engines = z
        .looseObject({ engines: z.record(z.string(), z.string()).optional() })
        .parse(pkg.packageJson).engines;
      return engines?.["bun"] === undefined
        ? []
        : [[pkg.packageJson.name, engines["bun"]] as const];
    });

    expect(stated.length).toBeGreaterThan(0);
    expect(stated.filter(([, range]) => range !== `>=${bunVersion}`)).toEqual(
      [],
    );
  });

  test("the CLI preflight refuses anything older than the pin", () => {
    expect(
      constant("packages/brain-cli/src/lib/preflight.ts", "MIN_BUN_VERSION"),
    ).toBe(bunVersion);
  });

  test("images run the pin, and runtime locks are resolved with it", () => {
    expect(read("shared/deploy-support/src/Dockerfile")).toContain(
      `ARG BUN_VERSION=${bunVersion}\n`,
    );
    expect(
      constant(
        "packages/brains-ops/src/runtime-image-lock.ts",
        "RUNTIME_BUN_VERSION",
      ),
    ).toBe(bunVersion);
    expect(
      read(
        "packages/brains-ops/templates/rover-pilot/.github/workflows/build.yml",
      ),
    ).toContain(`bun-version: ${bunVersion}\n`);
  });

  test("every workflow installs Bun from the root package.json", () => {
    const stepSchema = z.looseObject({
      id: z.string().optional(),
      uses: z.string().optional(),
      run: z.string().optional(),
      with: z.record(z.string(), z.unknown()).optional(),
    });
    const workflowSchema = z.looseObject({
      jobs: z.record(
        z.string(),
        z.looseObject({ steps: z.array(stepSchema).default([]) }),
      ),
    });
    const workflowDir = join(repositoryRoot, ".github/workflows");
    const setups = readdirSync(workflowDir)
      .filter((fileName) => fileName.endsWith(".yml"))
      .flatMap((fileName) => {
        const parsed = parseYamlDocument(
          readFileSync(join(workflowDir, fileName), "utf8"),
          workflowSchema,
        );
        if (!parsed.ok) throw new Error(`Invalid ${fileName}: ${parsed.error}`);
        return Object.values(parsed.data.jobs).flatMap(({ steps }) =>
          steps
            .filter((step) => step.uses?.startsWith("oven-sh/setup-bun@"))
            .map((step) => ({ fileName, step, steps })),
        );
      });

    expect(setups.length).toBeGreaterThan(0);
    const unpinned = setups.filter(({ step, steps }) => {
      if (step.with?.["bun-version-file"] === "package.json") return false;
      // Windows downloads the x64 build by URL, so it reads the version from
      // packageManager itself.
      const reader = steps.find(({ id }) => id === "bun");
      return !(
        String(step.with?.["bun-download-url"]).includes(
          "${{ steps.bun.outputs.version }}",
        ) && reader?.run?.includes("packageManager")
      );
    });
    expect(unpinned.map(({ fileName }) => fileName)).toEqual([]);
  });

  test("every document that states a minimum states the pin", () => {
    const listed = Bun.spawnSync(["git", "ls-files", "-z", "*.md"], {
      cwd: repositoryRoot,
    });
    const documents = listed.stdout
      .toString()
      .split("\0")
      .filter(
        (path) =>
          path !== "" &&
          !path.endsWith("CHANGELOG.md") &&
          !path.startsWith(".changeset/"),
      );
    // "Bun 1.5+", "Bun 1.5.0 or later", "[Bun](…) 1.5.0 or newer",
    // "**Bun**: >=1.5.0", "| Bun | `>= 1.5.0` |", "**Bun** ≥ 1.5.0".
    const minimum =
      /\bBun\b[^\n\d]{0,40}?(>=|≥)?\s*`?(\d+\.\d+(?:\.\d+)?)`?(\+| or (?:later|newer))?/gu;
    const statements = documents.flatMap((path) =>
      [...read(path).matchAll(minimum)]
        .filter((match) => match[1] !== undefined || match[3] !== undefined)
        .map((match) => ({ path, version: normalized(match[2] ?? "") })),
    );

    expect(statements.map(({ path }) => path)).toEqual(
      expect.arrayContaining([
        "README.md",
        "docs/package-quickstart.md",
        "docs/tech-stack.md",
        "packages/brain-cli/docs/getting-started.md",
        "packages/site/README.md",
      ]),
    );
    expect(statements.filter(({ version }) => version !== bunVersion)).toEqual(
      [],
    );
  });
});
