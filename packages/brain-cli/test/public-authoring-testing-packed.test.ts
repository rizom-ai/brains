import { describe, expect, it as bunIt } from "bun:test";
import { cp, mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { authoringExamples } from "./helpers/authoring-examples";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  buildAndPackFixturePackage,
  combinedOutput,
  packedCompatibilityEvidenceEnabled,
  packPackages,
  runCommand,
} from "./helpers/packed-consumer";

const packageDirectory = join(import.meta.dir, "..");
const remindersFixture = join(
  import.meta.dir,
  "fixtures",
  "public-authoring",
  "reminders",
);

const it = bunIt.skipIf(!packedCompatibilityEvidenceEnabled());

describe("public authoring testing entry packed", () => {
  it("builds, packs and tests all four standalone package starters", async () => {
    const root = await mkdtemp(join(tmpdir(), "public-authoring-starters-"));
    try {
      const destination = join(root, "tarballs");
      const tarballs = await packPackages(
        [packageDirectory, join(packageDirectory, "../site")],
        destination,
      );
      for (const family of ["service", "entity", "interface", "site"]) {
        const id = `my-${family}`;
        const name = family === "site" ? `@example/${id}` : id;
        await runCommand(
          [
            "bun",
            join(packageDirectory, "dist/brain.js"),
            "package",
            "create",
            family,
            name,
          ],
          root,
        );
        const staging = join(root, "build");
        const [, tarball] = await buildAndPackFixturePackage(
          join(root, id),
          staging,
          destination,
          tarballs,
        );
        const files = combinedOutput(
          await runCommand(["tar", "-tzf", tarball], root),
        );
        expect(files).toContain("package/dist/index.d.ts");
        expect(files).toContain("package/dist/index.js");
        const project = join(staging, name.replaceAll("/", "__"));
        if (family === "site") {
          // A non-React brain can import site types with no JSX setting.
          await runCommand(
            [
              "bun",
              "run",
              "tsc",
              "--ignoreConfig",
              "--noEmit",
              "--strict",
              "--types",
              "",
              "--module",
              "nodenext",
              "--target",
              "es2022",
              "dist/index.d.ts",
            ],
            project,
          );
        }
        await runCommand(["bun", "run", "check"], project);
        const result = await runCommand(["bun", "test"], project, {
          timeoutMs: 120_000,
        });
        expect(combinedOutput(result)).toContain(" 1 pass");
        expect(files).not.toContain("dist/test/");
        if (family === "service") {
          await writeFile(
            join(project, "test", "invalid.ts"),
            "export const name: string = 42;\n",
          );
          await expect(
            runCommand(["bun", "run", "check"], project),
          ).rejects.toThrow(/test\/invalid\.ts.*TS2322/);
        }
      }
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }, 300_000);

  it("builds and runs the documented memo service from a generated starter against the packed SDK", async () => {
    const root = await mkdtemp(join(tmpdir(), "public-authoring-memos-"));
    try {
      const cli = ["bun", join(packageDirectory, "dist/brain.js"), "package"];
      const guide = await runCommand([...cli, "api", "capabilities"], root);
      expect(guide.stdout).toContain("analytics.report");
      await runCommand([...cli, "create", "service", "@example/memos"], root);
      const source = join(root, "memos");
      const path = join(packageDirectory, "../../docs/package-quickstart.md");
      const examples = authoringExamples(await readFile(path, "utf8"), path);
      await rm(join(source, "test/index.test.ts"));
      for (const file of ["src/index.ts", "test/memos.test.ts"]) {
        const example = examples.find((entry) => entry.file === file);
        if (!example) throw new Error(`Missing quickstart file: ${file}`);
        await writeFile(join(source, file), `${example.code}\n`);
      }
      const destination = join(root, "tarballs");
      const tarballs = await packPackages([packageDirectory], destination);
      const staging = join(root, "build");
      await buildAndPackFixturePackage(source, staging, destination, tarballs);
      const project = join(staging, "@example__memos");
      await runCommand(["bun", "run", "check"], project);
      const result = await runCommand(["bun", "test"], project, {
        timeoutMs: 120_000,
      });
      expect(combinedOutput(result)).toContain(" 1 pass");
    } finally {
      await rm(root, { recursive: true, force: true });
    }
  }, 300_000);

  it("runs the reminders package's own test on the packed testing entry", async () => {
    const temporaryDirectory = await mkdtemp(
      join(tmpdir(), "public-authoring-testing-"),
    );
    try {
      const tarballDirectory = join(temporaryDirectory, "tarballs");
      const tarballs = await packPackages([packageDirectory], tarballDirectory);
      const stagingDirectory = join(temporaryDirectory, "build");
      // The package is built as its author builds it, with the packed Brain
      // installed as its development dependency.
      await buildAndPackFixturePackage(
        remindersFixture,
        stagingDirectory,
        tarballDirectory,
        tarballs,
      );
      const remindersDirectory = join(stagingDirectory, "@fixture__reminders");
      await cp(
        join(remindersDirectory, "test/reminders.exercise.ts"),
        join(remindersDirectory, "test/reminders.test.ts"),
      );

      // The test and its canary typecheck against the packed declarations.
      await runCommand(
        ["bun", "x", "tsc", "-p", "tsconfig.test.json"],
        remindersDirectory,
        { timeoutMs: 120_000 },
      );
      const tested = combinedOutput(
        await runCommand(
          [
            "bun",
            "test",
            // Each test boots a brain.
            "--timeout=60000",
            "./test/reminders.test.ts",
            "./test/due-work.exercise.ts",
          ],
          remindersDirectory,
          { timeoutMs: 120_000 },
        ),
      );
      expect(tested).toContain(" 6 pass");
      expect(tested).toContain(" 0 fail");
    } finally {
      await rm(temporaryDirectory, { recursive: true, force: true });
    }
  }, 300_000);
});
