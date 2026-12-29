import { mkdtemp, rm } from "fs/promises";
import { tmpdir } from "os";
import { join } from "path";
import type { Logger } from "@brains/utils/logger";
import type {
  GitReconciliationCheckpoint,
  HistoryPurgeResult,
} from "../../types";
import { buildGitCredentialEnv } from "./git-credentials";
import { runGitCommandWithStallTimeout } from "./git-stall";
import type { GitNetwork } from "./git-stall";
import { pathExists } from "../fs-utils";
import { markHistoryRewritten } from "../checkout-state";
import { bindingName } from "../owner-git-policy";

/**
 * Taking deleted files out of a branch's whole history.
 *
 * A file deleted from the checkout stays in every commit that held it, and so
 * on the remote. This rewrites the branch without them, the way
 * `git filter-repo --invert-paths` would, with Git's own plumbing: the image
 * ships Git, not filter-repo or the Python it needs. Each commit keeps its
 * author, committer, dates and message; one that held none of the files and
 * whose parents are unchanged keeps its id.
 *
 * Batched by design. A rewrite makes every other clone diverge, so it runs
 * only once some file was deleted by `deletedBefore`, and then takes every
 * file deleted so far: a day's deletions are one rewrite.
 */

export interface HistoryPurgeOptions {
  logger: Logger;
  branch: string;
  /** The remote's network settings; absent for a checkout without one. */
  net: GitNetwork | undefined;
  directories: readonly string[];
  deletedBefore: number;
  checkpoint?: GitReconciliationCheckpoint | undefined;
  signal?: AbortSignal | undefined;
}

/** Local Git, with stdin and environment, under the managed rules. */
async function git(
  baseDir: string,
  args: readonly string[],
  options: { stdin?: Uint8Array; env?: Record<string, string> } = {},
): Promise<string> {
  const child = Bun.spawn(["git", "--literal-pathspecs", ...args], {
    cwd: baseDir,
    stdout: "pipe",
    stderr: "pipe",
    stdin: options.stdin ?? "ignore",
    env: {
      ...process.env,
      ...buildGitCredentialEnv("", undefined),
      ...options.env,
    },
  });
  const [out, err, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  if (code !== 0) {
    throw new Error(`git ${args[0] ?? ""} failed: ${err.trim()}`);
  }
  return out;
}

async function gitBytes(baseDir: string, args: string[]): Promise<Buffer> {
  const child = Bun.spawn(["git", ...args], {
    cwd: baseDir,
    stdout: "pipe",
    stderr: "pipe",
    env: { ...process.env, ...buildGitCredentialEnv("", undefined) },
  });
  const [out, err, code] = await Promise.all([
    new Response(child.stdout).arrayBuffer(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  if (code !== 0) throw new Error(`git ${args[0] ?? ""} failed: ${err.trim()}`);
  return Buffer.from(out);
}

const lines = (text: string): string[] =>
  text.split("\n").filter((line) => line.length > 0);

/** Paths in groups small enough for one command line each. */
function chunks<T>(items: readonly T[], size = 500): T[][] {
  return Array.from({ length: Math.ceil(items.length / size) }, (_, index) =>
    items.slice(index * size, index * size + size),
  );
}

async function resolve(baseDir: string, ref: string): Promise<string | null> {
  return git(baseDir, ["rev-parse", "--verify", "--quiet", `${ref}^{commit}`])
    .then((sha) => sha.trim() || null)
    .catch(() => null);
}

async function isAncestor(
  baseDir: string,
  ancestor: string,
  descendant: string,
): Promise<boolean> {
  return git(baseDir, ["merge-base", "--is-ancestor", ancestor, descendant])
    .then(() => true)
    .catch(() => false);
}

/**
 * The files deleted under the folders that no longer exist at HEAD, with when
 * each was last deleted (ms since the epoch).
 */
async function deletedFiles(
  baseDir: string,
  directories: readonly string[],
): Promise<Map<string, number>> {
  const log = await git(baseDir, [
    "log",
    // Names as they are: git quotes and escapes one with an accent otherwise.
    "-z",
    "--diff-filter=D",
    "--no-renames",
    "--name-only",
    "--format=%x00%ct",
    "HEAD",
    "--",
    ...directories,
  ]);
  const deleted = new Map<string, number>();
  // Newest first: the first time a path is seen is its last deletion.
  // Each commit opens with an empty field, then its time and its paths, the
  // first of them after a line break.
  for (const entry of `\0${log}`.split("\0\0").slice(1)) {
    const [time, first = "", ...rest] = entry.split("\0");
    const at = Number(time) * 1000;
    for (const path of [first.replace(/^\n/, ""), ...rest])
      if (path && !deleted.has(path)) deleted.set(path, at);
  }
  const present = new Set(
    (
      await git(baseDir, [
        "ls-tree",
        "-r",
        "-z",
        "--name-only",
        "--full-tree",
        "HEAD",
        "--",
        ...directories,
      ])
    ).split("\0"),
  );
  for (const path of present) deleted.delete(path);
  return deleted;
}

/** Commits from the root to HEAD, parents before children, with their parents. */
async function branchCommits(
  baseDir: string,
): Promise<Array<{ commit: string; parents: string[] }>> {
  return lines(
    await git(baseDir, [
      "rev-list",
      "--reverse",
      "--topo-order",
      "--parents",
      "HEAD",
    ]),
  ).map((line) => {
    const [commit = "", ...parents] = line.split(" ");
    return { commit, parents };
  });
}

/** Commits whose own change touches one of the paths. */
async function commitsTouching(
  baseDir: string,
  paths: readonly string[],
): Promise<Set<string>> {
  const touching = new Set<string>();
  for (const group of chunks(paths)) {
    const out = await git(baseDir, [
      "log",
      "--format=%H",
      "--full-history",
      "HEAD",
      "--",
      ...group,
    ]);
    for (const commit of lines(out)) touching.add(commit);
  }
  return touching;
}

/** The commit's tree without the paths, through a throwaway index. */
async function treeWithout(
  baseDir: string,
  indexFile: string,
  commit: string,
  paths: readonly string[],
): Promise<string> {
  const env = { GIT_INDEX_FILE: indexFile };
  await git(baseDir, ["read-tree", commit], { env });
  for (const group of chunks(paths)) {
    await git(
      baseDir,
      ["rm", "--cached", "--ignore-unmatch", "--quiet", "-r", "--", ...group],
      { env },
    );
  }
  return (await git(baseDir, ["write-tree"], { env })).trim();
}

/**
 * The same commit object with another tree and other parents.
 *
 * Header bytes are kept as they are, encoding included. A signature would no
 * longer match its content, so it is dropped.
 */
async function rewriteCommit(
  baseDir: string,
  commit: string,
  tree: string,
  parents: readonly string[],
): Promise<string> {
  const raw = await gitBytes(baseDir, ["cat-file", "commit", commit]);
  const split = raw.indexOf("\n\n");
  const header = raw.subarray(0, split === -1 ? raw.length : split);
  const body = split === -1 ? Buffer.alloc(0) : raw.subarray(split);
  const kept: string[] = [];
  let inSignature = false;
  for (const line of header.toString("latin1").split("\n")) {
    if (inSignature && line.startsWith(" ")) continue;
    inSignature = false;
    if (line.startsWith("tree ") || line.startsWith("parent ")) continue;
    if (line.startsWith("gpgsig") || line.startsWith("mergetag ")) {
      inSignature = true;
      continue;
    }
    kept.push(line);
  }
  const rebuilt = Buffer.concat([
    Buffer.from(
      [`tree ${tree}`, ...parents.map((p) => `parent ${p}`), ...kept].join(
        "\n",
      ),
      "latin1",
    ),
    body,
  ]);
  return (
    await git(baseDir, ["hash-object", "-t", "commit", "-w", "--stdin"], {
      stdin: rebuilt,
    })
  ).trim();
}

/** Old commit id to new, for every commit of the branch. */
async function rewriteBranch(
  baseDir: string,
  paths: readonly string[],
  signal: AbortSignal | undefined,
): Promise<Map<string, string>> {
  const touching = await commitsTouching(baseDir, paths);
  const scratch = await mkdtemp(join(tmpdir(), "brains-purge-"));
  const indexFile = join(scratch, "index");
  const map = new Map<string, string>();
  try {
    for (const { commit, parents } of await branchCommits(baseDir)) {
      signal?.throwIfAborted();
      const mapped = parents.map((parent) => map.get(parent) ?? parent);
      const parentsKept = mapped.every((parent, i) => parent === parents[i]);
      if (parentsKept && !touching.has(commit)) {
        map.set(commit, commit);
        continue;
      }
      const tree = await treeWithout(baseDir, indexFile, commit, paths);
      map.set(commit, await rewriteCommit(baseDir, commit, tree, mapped));
    }
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
  return map;
}

/** Forget every old commit: reflogs, leftover heads, unreachable objects. */
async function dropUnreachable(baseDir: string): Promise<void> {
  for (const head of ["ORIG_HEAD", "FETCH_HEAD"]) {
    await rm(join(baseDir, ".git", head), { force: true });
  }
  await git(baseDir, ["reflog", "expire", "--expire=now", "--all"]);
  await git(baseDir, ["gc", "--prune=now", "--quiet"]);
}

/**
 * What a removed remote last held is still referenced, and keeps the purged
 * files with it. The references go; that remote itself is not contacted, so
 * meeting it again must not merge the files back.
 */
async function forgetFormerRemote(baseDir: string): Promise<void> {
  const refs = lines(
    await git(baseDir, ["for-each-ref", "--format=%(refname)", "refs/remotes"]),
  );
  if (refs.length === 0) return;
  await markHistoryRewritten(baseDir);
  for (const ref of refs) {
    await git(baseDir, ["update-ref", "--no-deref", "-d", ref]);
  }
  // Nor does the checkout belong to a disconnected Studio repository any
  // more: this is local history again, which an empty one can receive.
  const binding = join(baseDir, ".git", bindingName);
  if (!(await pathExists(binding))) return;
  await git(baseDir, ["remote", "remove", "origin"]);
  await rm(binding);
}

function mapCheckpoint(
  checkpoint: GitReconciliationCheckpoint | undefined,
  map: ReadonlyMap<string, string>,
): GitReconciliationCheckpoint | null {
  if (!checkpoint) return null;
  const local = map.get(checkpoint.lastReconciledGitHead);
  if (!local) return null;
  const remote = checkpoint.lastObservedRemoteHead;
  if (remote === undefined)
    return { ...checkpoint, lastReconciledGitHead: local };
  const mappedRemote = map.get(remote);
  if (!mappedRemote) return null;
  return {
    ...checkpoint,
    lastReconciledGitHead: local,
    lastObservedRemoteHead: mappedRemote,
  };
}

export async function purgeDeletedHistory(
  baseDir: string,
  options: HistoryPurgeOptions,
): Promise<HistoryPurgeResult> {
  const { logger, branch, net, directories, deletedBefore, signal } = options;
  const unchanged = (
    skipped?: HistoryPurgeResult["skipped"],
  ): HistoryPurgeResult => ({
    purged: [],
    checkpoint: options.checkpoint ?? null,
    ...(skipped ? { skipped } : {}),
  });

  const head = await resolve(baseDir, "HEAD");
  if (!head) return unchanged();
  const deleted = await deletedFiles(baseDir, directories);
  if (deleted.size === 0) return unchanged();
  if (![...deleted.values()].some((at) => at <= deletedBefore)) {
    return unchanged("not-due");
  }
  if (await pathExists(join(baseDir, ".git", "MERGE_HEAD"))) {
    return unchanged("merge-in-progress");
  }
  const remoteRef = `refs/remotes/origin/${branch}`;
  const remoteHead = net ? await resolve(baseDir, remoteRef) : null;
  // Pushing over commits this checkout never merged would lose them.
  if (remoteHead && !(await isAncestor(baseDir, remoteHead, head))) {
    return unchanged("remote-not-merged");
  }

  const paths = [...deleted.keys()].sort();
  const map = await rewriteBranch(baseDir, paths, signal);
  const newHead = map.get(head) ?? head;
  const branchRef = `refs/heads/${branch}`;
  await git(baseDir, ["update-ref", branchRef, newHead, head]);

  if (net) {
    try {
      // Only over the remote head this checkout has merged: a push that
      // landed since is refused rather than overwritten.
      await runGitCommandWithStallTimeout(
        net,
        [
          "push",
          `--force-with-lease=${branchRef}:${remoteHead ?? ""}`,
          "origin",
          `${branchRef}:${branchRef}`,
        ],
        signal,
      );
    } catch (error) {
      await git(baseDir, ["update-ref", branchRef, head, newHead]);
      throw error;
    }
    await git(baseDir, ["update-ref", remoteRef, newHead]);
  } else {
    await forgetFormerRemote(baseDir);
  }

  await dropUnreachable(baseDir);
  logger.info("Purged deleted files from history", {
    files: paths.length,
    pushed: net !== undefined,
  });
  return { purged: paths, checkpoint: mapCheckpoint(options.checkpoint, map) };
}
