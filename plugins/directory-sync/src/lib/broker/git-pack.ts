import { buildGitCredentialEnv } from "./git-credentials";
import { runGitCommandWithStallTimeout } from "./git-stall";

/** How often a brain looks whether its history wants packing. */
export const PACK_EVERY_MS: number = 60 * 60 * 1000;

/** Below this, packing gains nothing. */
const looseObjects = 1_000;

/** 450,000 files took up to four minutes in a small container. */
const packTimeoutMs = 20 * 60 * 1000;

/**
 * Join the files each commit left behind into a pack; false when there are
 * few. Managed Git never maintains itself, so nothing else does it.
 *
 * `repack` rather than `gc`: it takes no lock on a branch or its log, so one
 * killed halfway cannot leave a checkout that refuses the next commit. What
 * it leaves is a temporary pack, and every file it was going to replace.
 */
export async function packHistory(baseDir: string): Promise<boolean> {
  const git = (timeoutMs: number, args: string[]): Promise<string> =>
    runGitCommandWithStallTimeout(
      {
        baseDir,
        timeoutMs,
        credentialEnv: buildGitCredentialEnv("", undefined),
      },
      args,
    );
  const loose = Number.parseInt(await git(60_000, ["count-objects"]), 10);
  if (loose < looseObjects) return false;
  await git(packTimeoutMs, [
    // One small server also serves the brain meanwhile.
    "-c",
    "pack.threads=1",
    "-c",
    "pack.windowMemory=64m",
    "repack",
    // Joins small packs too, so they do not pile up in turn.
    "--geometric=2",
    "-d",
    "--quiet",
  ]);
  return true;
}
