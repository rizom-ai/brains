import { z } from "@brains/utils/zod";
import type { Git, GitResult } from "./version-commit";

/** A published package of the lane, as the checked-out commit declares it. */
export interface TaggedPackage {
  name: string;
  version: string;
  /** Its package.json, relative to the repository root. */
  manifest: string;
}

export interface ReleaseTagResult {
  /** Tags this run created or pushed. */
  pushed: string[];
  /** Tags origin already had on the release commit. */
  existing: string[];
}

const manifestSchema = z.looseObject({ version: z.string() });

/**
 * Gives every package version the checked-out release commit introduced its
 * Changesets tag, `name@version`, annotated, on that commit, on origin.
 *
 * A version the commit introduced is one its first parent does not declare:
 * the version commit bumps it. A package the commit left alone keeps the tag
 * of the commit that released it, so it is not tagged again here.
 *
 * Reruns are safe: a tag origin already has on this commit is left alone, and
 * a local one on this commit (`changeset publish` writes one for every
 * package it published) is pushed as it is. A tag on any other commit means
 * that version was released from different source, so this refuses, naming
 * every such tag, before it creates or pushes any.
 */
export async function pushReleaseTags(options: {
  git: Git;
  packages: readonly TaggedPackage[];
  log?: (line: string) => void;
}): Promise<ReleaseTagResult> {
  const { git, packages } = options;
  const log = options.log ?? console.log;
  const head = await succeed(git, ["rev-parse", "HEAD^{commit}"]);

  const introduced = await Promise.all(
    packages.map(async (pkg) =>
      (await parentVersion(git, pkg.manifest)) === pkg.version
        ? []
        : [`${pkg.name}@${pkg.version}`],
    ),
  );
  const tags = introduced.flat().sort();
  if (tags.length === 0) {
    log("This commit introduces no package version; nothing to tag.");
    return { pushed: [], existing: [] };
  }

  const remote = remoteTagCommits(
    await succeed(git, ["ls-remote", "--tags", "origin"]),
  );
  const states = await Promise.all(
    tags.map(async (tag) => ({
      tag,
      remote: remote.get(tag),
      local: await localTag(git, tag),
    })),
  );

  const conflicts = states.flatMap(({ tag, remote: onOrigin, local }) => {
    if (onOrigin !== undefined && onOrigin !== head)
      return [`${tag} is on ${onOrigin} on origin`];
    if (onOrigin === undefined && local && local.commit !== head)
      return [`${tag} is on ${local.commit} locally`];
    return [];
  });
  if (conflicts.length > 0)
    throw new Error(
      `Release tags already name other commits than ${head}:\n${conflicts
        .map((line) => `- ${line}`)
        .join("\n")}`,
    );

  const existing = states.filter(({ remote: onOrigin }) => onOrigin === head);
  const missing = states.filter(
    ({ remote: onOrigin }) => onOrigin === undefined,
  );
  await missing.reduce<Promise<void>>(async (previous, { tag, local }) => {
    await previous;
    if (local?.annotated) return;
    // A lightweight tag on this commit becomes the annotated one.
    await succeed(git, ["tag", "--force", "--annotate", tag, "-m", tag, head]);
  }, Promise.resolve());
  if (missing.length > 0)
    await succeed(git, [
      "push",
      "--atomic",
      "origin",
      ...missing.map(({ tag }) => `refs/tags/${tag}:refs/tags/${tag}`),
    ]);

  const pushed = missing.map(({ tag }) => tag);
  pushed.forEach((tag) => log(`Tagged ${tag} at ${head}.`));
  existing.forEach(({ tag }) => log(`${tag} is already tagged at ${head}.`));
  return { pushed, existing: existing.map(({ tag }) => tag) };
}

/** The version the first parent declares; none for a new package or a root commit. */
async function parentVersion(
  git: Git,
  manifest: string,
): Promise<string | undefined> {
  const shown = await git(["show", `HEAD^:${manifest}`]);
  if (shown.exitCode !== 0) return undefined;
  return manifestSchema.parse(JSON.parse(shown.stdout)).version;
}

/** Each tag's commit on origin: the peeled line for an annotated tag. */
function remoteTagCommits(listing: string): Map<string, string> {
  const lines = listing
    .split("\n")
    .filter((line) => line !== "")
    .map((line) => {
      const [sha = "", ref = ""] = line.split("\t");
      return { sha, ref: ref.replace(/^refs\/tags\//u, "") };
    });
  const direct = lines.filter(({ ref }) => !ref.endsWith("^{}"));
  const peeled = new Map(
    lines
      .filter(({ ref }) => ref.endsWith("^{}"))
      .map(({ sha, ref }) => [ref.slice(0, -"^{}".length), sha]),
  );
  return new Map(
    direct.map(({ sha, ref }) => [ref, peeled.get(ref) ?? sha] as const),
  );
}

async function localTag(
  git: Git,
  tag: string,
): Promise<{ commit: string; annotated: boolean } | undefined> {
  const commit = await git([
    "rev-parse",
    "--quiet",
    "--verify",
    `refs/tags/${tag}^{commit}`,
  ]);
  if (commit.exitCode !== 0) return undefined;
  const type = await succeed(git, ["cat-file", "-t", `refs/tags/${tag}`]);
  return { commit: commit.stdout, annotated: type === "tag" };
}

async function succeed(git: Git, args: readonly string[]): Promise<string> {
  const result = await git(args);
  if (result.exitCode !== 0) throw failure(`git ${args[0]}`, result);
  return result.stdout;
}

function failure(command: string, result: GitResult): Error {
  return new Error(`${command} failed (${result.exitCode}): ${result.stderr}`);
}
