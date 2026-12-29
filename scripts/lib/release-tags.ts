import type { Git, GitResult } from "./version-commit";

/** A published package of the lane, as the checked-out commit declares it. */
export interface TaggedPackage {
  name: string;
  version: string;
}

/** The commit npm records as a published version's source, if any. */
export type PublishedFrom = (
  name: string,
  version: string,
) => Promise<string | undefined>;

export interface ReleaseTagResult {
  /** Tags this run created or pushed. */
  pushed: string[];
  /** Tags origin already had on their version commit. */
  existing: string[];
}

/**
 * Gives each package version the lane declares its Changesets tag,
 * `name@version`, annotated, on origin, on the commit npm records as the
 * version's source: the version commit the release published, also when
 * the checkout is a rerun's new version commit or a later main.
 *
 * Only versions published from `epoch` or a descendant are tagged, the
 * commit that introduced this tagging: older versions stay untagged. A
 * version npm does not have is not tagged.
 *
 * Reruns finish what a failed run left: a tag origin already has on its
 * version commit is left alone, and a local one there (`changeset publish`
 * writes one for every package it published) is pushed as it is. A tag on
 * any other commit means that version was released from different source, so
 * this refuses, naming every such tag, before it creates or pushes any.
 */
export async function pushReleaseTags(options: {
  git: Git;
  packages: readonly TaggedPackage[];
  publishedFrom: PublishedFrom;
  epoch: string;
  log?: (line: string) => void;
}): Promise<ReleaseTagResult> {
  const { git, packages, publishedFrom, epoch } = options;
  const log = options.log ?? console.log;

  const sources = await Promise.all(
    packages.map(async ({ name, version }) => {
      const tag = `${name}@${version}`;
      const source = await publishedFrom(name, version);
      if (source === undefined) {
        log(`${tag} is not on npm; nothing to tag.`);
        return [];
      }
      const present = await git(["cat-file", "-e", `${source}^{commit}`]);
      if (present.exitCode !== 0)
        throw new Error(
          `npm records ${tag} as published from ${source}, which this clone does not have.`,
        );
      const since = await git(["merge-base", "--is-ancestor", epoch, source]);
      if (since.exitCode === 1) return [];
      if (since.exitCode !== 0) throw failure("git merge-base", since);
      return [{ tag, source }];
    }),
  );
  const wanted = sources.flat().sort((a, b) => a.tag.localeCompare(b.tag));
  if (wanted.length === 0) {
    log("No version published since tagging began; nothing to tag.");
    return { pushed: [], existing: [] };
  }

  const remote = remoteTagCommits(
    await succeed(git, ["ls-remote", "--tags", "origin"]),
  );
  const states = await Promise.all(
    wanted.map(async ({ tag, source }) => ({
      tag,
      source,
      remote: remote.get(tag),
      local: await localTag(git, tag),
    })),
  );

  const conflicts = states.flatMap(
    ({ tag, source, remote: onOrigin, local }) => {
      if (onOrigin !== undefined && onOrigin !== source)
        return [`${tag} is on ${onOrigin} on origin, not ${source}`];
      if (onOrigin === undefined && local && local.commit !== source)
        return [`${tag} is on ${local.commit} locally, not ${source}`];
      return [];
    },
  );
  if (conflicts.length > 0)
    throw new Error(
      `Release tags already name other commits than the versions were published from:\n${conflicts
        .map((line) => `- ${line}`)
        .join("\n")}`,
    );

  const existing = states.filter(
    ({ source, remote: onOrigin }) => onOrigin === source,
  );
  const missing = states.filter(
    ({ remote: onOrigin }) => onOrigin === undefined,
  );
  await missing.reduce<Promise<void>>(
    async (previous, { tag, source, local }) => {
      await previous;
      if (local?.annotated) return;
      // A lightweight tag on the version commit becomes the annotated one.
      await succeed(git, [
        "tag",
        "--force",
        "--annotate",
        tag,
        "-m",
        tag,
        source,
      ]);
    },
    Promise.resolve(),
  );
  if (missing.length > 0)
    await succeed(git, [
      "push",
      "--atomic",
      "origin",
      ...missing.map(({ tag }) => `refs/tags/${tag}:refs/tags/${tag}`),
    ]);

  missing.forEach(({ tag, source }) => log(`Tagged ${tag} at ${source}.`));
  existing.forEach(({ tag, source }) =>
    log(`${tag} is already tagged at ${source}.`),
  );
  return {
    pushed: missing.map(({ tag }) => tag),
    existing: existing.map(({ tag }) => tag),
  };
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
