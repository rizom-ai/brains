import { describe, expect, it } from "bun:test";
import { join } from "node:path";
import { z } from "@brains/utils/zod";
import { publicRepoFiles, releaseOf } from "../scripts/public-repo";

const root = join(import.meta.dir, "..");

/**
 * Neovim's plugin managers install a plugin from its own public repository:
 * `lua/`, `plugin/` and `doc/` at the root, a release by its tag. These are
 * what is published there from this package.
 */
describe("what is published as the Neovim plugin's repository", () => {
  it("has the plugin's runtime files, its help, a README and the license", async () => {
    const files = await publicRepoFiles(root);
    const names = Object.keys(files).sort();

    expect(names).toContain("lua/rizom-brain/init.lua");
    expect(names).toContain("plugin/rizom-brain.lua");
    expect(names).toContain("doc/rizom-brain.txt");
    expect(names).toContain("README.md");
    expect(names).toContain("LICENSE");
    // Nothing of the brains repository's own: tests, scripts, package files.
    expect(
      names.every((name) =>
        /^(lua|plugin|doc)\/|^README\.md$|^LICENSE$/.test(name),
      ),
    ).toBe(true);
    expect(files["LICENSE"]).toContain("GNU AFFERO GENERAL PUBLIC LICENSE");
  });

  it("carries the plugin's files as they are here", async () => {
    const files = await publicRepoFiles(root);

    expect(files["lua/rizom-brain/init.lua"]).toBe(
      await Bun.file(join(root, "lua/rizom-brain/init.lua")).text(),
    );
  });

  it("has a version of its own, and says which brain and brain command it needs", async () => {
    const release = await releaseOf(root);
    const readme = (await publicRepoFiles(root))["README.md"] ?? "";

    expect(release.version).toMatch(/^\d+\.\d+\.\d+$/);
    expect(readme).toContain(
      `\`@rizom/brain\` ${release.minBrainCli} or later`,
    );
    expect(readme).toContain(`brain at version ${release.minBrain} or later`);
    expect(readme).toContain(`needs ${release.minBrainForConnect} or later`);
    expect(readme).toContain('"rizom-ai/rizom-brain.nvim"');
  });

  it("checks the brain command against the version its release names", async () => {
    const release = await releaseOf(root);
    const files = await publicRepoFiles(root);

    // release.json is not published: the plugin carries the version itself.
    expect(files["lua/rizom-brain/version.lua"]).toContain(
      `M.min_brain_cli = "${release.minBrainCli}"`,
    );
  });

  it("needs a brain command that has what the plugin uses", async () => {
    const release = await releaseOf(root);
    const brainCli = z
      .object({ version: z.string() })
      .parse(
        await Bun.file(join(root, "..", "brain-cli", "package.json")).json(),
      );

    // The command it names is no newer than the one here, which has --json,
    // conflicts and Connect.
    expect(meetsFloor(brainCli.version, release.minBrainCli)).toBe(true);
  });

  it.each([
    ["0.2.0-alpha.1122", true],
    ["0.2.0-alpha.819", true],
    ["0.2.0-alpha.818", false],
    ["0.2.0", true],
    ["0.2.1", true],
    ["0.1.9", false],
  ])(
    "counts brain %s as meeting a 0.2.0-alpha.819 floor: %p",
    (version, ok) => {
      expect(meetsFloor(version, "0.2.0-alpha.819")).toBe(ok);
    },
  );
});

/** Semver order: a stable release is newer than its own prereleases. */
function meetsFloor(version: string, floor: string): boolean {
  return Bun.semver.order(version, floor) >= 0;
}
