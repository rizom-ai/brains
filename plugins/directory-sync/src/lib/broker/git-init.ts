import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import type { SimpleGit } from "simple-git";
import { ATOMIC_WRITE_EXCLUDE_PATTERN } from "../atomic-write";
import type { Logger } from "@brains/utils/logger";
import { repositoryReached } from "../checkout-state";
import { checkoutGitBranch } from "../git-branch";
import { prepareGitRepository } from "./git-repository";
import { commitGitChanges, pushGitChanges } from "./git-commit";
import { KEEP_BRAIN_COMMIT } from "./git-first-contact";
import { hasCommits } from "./git-local-history";
import type { GitConnectRefusal } from "../../types/results";
import type { WhenBothHaveContent } from "../../types/config";
import type { OwnerGitTarget } from "../owner-git-policy";

export interface GitInitializeOptions {
  logger: Logger;
  dataDir: string;
  remoteUrl: string;
  ownerTarget?: OwnerGitTarget | undefined;
  /** Supplied to each Git child; never written to the checkout. */
  credentialEnv: Record<string, string>;
  branch: string;
  timeoutMs: number;
  /** See `git.whenBothHaveContent`; refuses when absent. */
  whenBothHaveContent?: WhenBothHaveContent | undefined;
  onProgress?: (() => void) | undefined;
  signal?: AbortSignal | undefined;
  authorName?: string | undefined;
  authorEmail?: string | undefined;
}

/**
 * Initialize git repository — clone, init, or update remote. A first
 * connection between a content directory and a repository that both hold
 * content is refused, with nothing changed, unless a choice is configured.
 */
export async function initializeGitRepository(
  options: GitInitializeOptions,
): Promise<{ git: SimpleGit } | GitConnectRefusal> {
  const {
    logger,
    dataDir,
    remoteUrl,
    credentialEnv,
    branch,
    timeoutMs,
    onProgress,
    signal,
    authorName,
    authorEmail,
  } = options;

  logger.debug("Initializing git repository", { gitUrl: remoteUrl });

  const prepared = await prepareGitRepository({
    ownerTarget: options.ownerTarget,
    logger,
    dataDir,
    remoteUrl,
    credentialEnv,
    branch,
    timeoutMs,
    ...(options.whenBothHaveContent
      ? { whenBothHaveContent: options.whenBothHaveContent }
      : {}),
    ...(onProgress ? { onProgress } : {}),
    ...(signal ? { signal } : {}),
  });
  if ("refused" in prepared) return prepared;
  const { git } = prepared;

  await excludeAtomicWrites(git, dataDir);
  await configureIdentity(git, authorName, authorEmail);
  await git.addConfig("pull.rebase", "false");

  if (options.ownerTarget) {
    // Every later broker generation must be able to reconcile a HEAD,
    // including a restart before the first push or with no local content.
    if (!(await git.raw(["for-each-ref", "--count=1", "refs/heads"])).trim()) {
      await git.raw([
        "commit",
        "--allow-empty",
        "-m",
        "Start private content history",
      ]);
    }
  } else if (!remoteUrl && (await hasCommits(git))) {
    // On its branch already. What changed since its last commit, or what an
    // interrupted merge left, becomes the next one.
    await commitGitChanges(git, logger);
  } else await checkoutGitBranch(git, dataDir, branch);

  if (prepared.adopted) {
    await commitGitChanges(git, logger, KEEP_BRAIN_COMMIT);
    await repositoryReached(dataDir);
    // The commit is what keeps the brain's content; a push that fails now is
    // made again by the next commit-and-push, and shows as commits ahead.
    try {
      await pushGitChanges(
        logger,
        branch,
        {
          baseDir: dataDir,
          timeoutMs,
          credentialEnv,
          ...(onProgress ? { onProgress } : {}),
        },
        signal,
      );
    } catch (error) {
      if (signal?.aborted) throw signal.reason;
      logger.warn("Pushing the brain's content to the repository failed", {
        gitUrl: remoteUrl,
        error,
      });
    }
  }

  return { git };
}

/**
 * Keep in-flight atomic writes out of every Git operation on this checkout,
 * including `add -A` while an export is mid-replace. The local exclude file
 * is never committed, so the content repository itself is unchanged.
 */
async function excludeAtomicWrites(
  git: SimpleGit,
  dataDir: string,
): Promise<void> {
  const excludePath = resolve(
    dataDir,
    (await git.revparse(["--git-path", "info/exclude"])).trim(),
  );
  const existing = await readFile(excludePath, "utf-8").catch(
    // A fresh repository may not have created info/exclude yet.
    () => "",
  );
  if (existing.split("\n").includes(ATOMIC_WRITE_EXCLUDE_PATTERN)) return;
  await mkdir(dirname(excludePath), { recursive: true });
  const separator = existing === "" || existing.endsWith("\n") ? "" : "\n";
  await writeFile(
    excludePath,
    `${existing}${separator}${ATOMIC_WRITE_EXCLUDE_PATTERN}\n`,
  );
}

async function configureIdentity(
  git: SimpleGit,
  authorName?: string,
  authorEmail?: string,
): Promise<void> {
  if (authorName) {
    await git.addConfig("user.name", authorName);
  }
  if (authorEmail) {
    await git.addConfig("user.email", authorEmail);
  }
}
