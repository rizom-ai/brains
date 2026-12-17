import { parsePrereleaseState } from "@brains/build-tools";
import { z } from "@brains/utils/zod";
import { packageIdentitySchema } from "./published-artifact";
import type { Git } from "./version-commit";

const stable = /^\d+\.\d+\.\d+$/u;
const tagsSchema = z.object({ latest: z.string().optional() });

/** A site-first graduation can fail after publishing just one lane. Later
 * commits must not version over that pair or publish it from different code. */
export async function verifyStableGraduation(
  git: Git,
  tags: (name: string) => Promise<unknown>,
): Promise<true> {
  const read = async (args: string[]): Promise<string> => {
    const { exitCode, stdout } = await git(args);
    if (exitCode !== 0 || !stdout)
      throw new Error("Missing stable release history");
    return stdout;
  };
  const revision = await read([
    "log",
    "--first-parent",
    "--diff-filter=D",
    "-1",
    "--format=%H",
    "--",
    ".changeset/pre.json",
  ]);
  const parent = await read(["show", `${revision}^:.changeset/pre.json`]);
  if (parsePrereleaseState(parent)?.mode !== "exit") {
    throw new Error(
      `${revision} removed prerelease state without a stable exit`,
    );
  }
  for (const directory of ["site", "brain-cli"]) {
    const text = await read([
      "show",
      `${revision}:packages/${directory}/package.json`,
    ]);
    const { name, version } = packageIdentitySchema.parse(JSON.parse(text));
    const { latest } = tagsSchema.parse(await tags(name));
    if (
      !stable.test(version) ||
      !latest ||
      !stable.test(latest) ||
      Bun.semver.order(latest, version) < 0
    ) {
      throw new Error(
        `Finish stable release ${revision} first: ${name}@latest must be ${version} or a later stable version, found ${latest ?? "no tag"}`,
      );
    }
  }
  return true;
}
