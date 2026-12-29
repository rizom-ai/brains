import { expect, test } from "bun:test";
import { getPackages } from "@manypkg/get-packages";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { z } from "@brains/utils/zod";

const root = join(import.meta.dir, "..");

const manifestSchema = z.looseObject({
  name: z.string(),
  private: z.boolean().optional(),
});

// npm packs a package's README.md whatever its `files` list says, and the
// registry page shows nothing else, so a published package without one has
// an empty page on npm.
test("every published package ships a README titled with its name", async () => {
  const { packages } = await getPackages(root);
  const published = packages.flatMap(({ dir, packageJson }) => {
    const manifest = manifestSchema.parse(packageJson);
    return manifest.private === true ? [] : [{ dir, name: manifest.name }];
  });

  expect(published.length).toBeGreaterThan(0);
  expect(
    published.flatMap(({ dir, name }) => {
      const readmePath = join(dir, "README.md");
      if (!existsSync(readmePath)) return [`${name} has no README.md`];
      const title = readFileSync(readmePath, "utf8").split("\n", 1)[0];
      return title === `# ${name}`
        ? []
        : [`${name}'s README.md opens with ${JSON.stringify(title)}`];
    }),
  ).toEqual([]);
});
