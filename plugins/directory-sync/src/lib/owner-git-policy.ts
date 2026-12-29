import { lstat, readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "@brains/utils/zod";
import { AWAITING_REPOSITORY } from "./local-checkout";
import { checkoutState } from "./checkout-state";
import { pathExists } from "./fs-utils";

export const ownerRepository: z.ZodType<string> = z
  .string()
  .max(140)
  .regex(/^[a-zA-Z0-9][a-zA-Z0-9-]{0,38}\/[a-zA-Z0-9_-][a-zA-Z0-9_.-]{0,99}$/)
  .refine((name) => !name.toLowerCase().endsWith(".git"));
const branch = z
  .string()
  .max(80)
  .regex(/^[a-zA-Z0-9_][a-zA-Z0-9_.-]*$/)
  .refine(
    (name) =>
      name !== "HEAD" &&
      !name.includes("..") &&
      !name.endsWith(".") &&
      !name.endsWith(".lock"),
  );
export interface OwnerGitPolicy {
  repositories: string[];
}
export const ownerGitPolicy: z.ZodType<OwnerGitPolicy> = z.strictObject({
  repositories: z.array(ownerRepository).min(1).max(4),
});
export interface OwnerGitTarget {
  repo: string;
  branch: string;
  repositoryId: number;
}
export interface OwnerGitAccount extends OwnerGitTarget {
  token: string;
  interval: number;
}
const credentials = z
  .string()
  .trim()
  .min(1)
  .max(512)
  .regex(/^[a-zA-Z0-9_]+$/);
const target = z.strictObject({
  repo: ownerRepository,
  branch,
  repositoryId: z.number().int().positive(),
});
export const ownerGitAccount: z.ZodType<OwnerGitAccount> = target.extend({
  token: credentials,
  interval: z.number().int().min(1).max(1440),
});
export const ownerGitInput: z.ZodType<{
  repo: string;
  branch: string;
  token?: string | undefined;
  interval: string;
  confirm: true;
}> = z.strictObject({
  repo: ownerRepository,
  branch,
  token: credentials.optional(),
  interval: z
    .string()
    .regex(/^[1-9]\d{0,3}$/)
    .refine((n) => Number(n) <= 1440),
  confirm: z.literal(true),
});
/** The sealed setting, as Studio keeps it. */
export interface OwnerGitSetting {
  config: OwnerGitAccount;
  paused: boolean;
}
export const ownerGitSetting: z.ZodType<OwnerGitSetting> = z.strictObject({
  config: ownerGitAccount,
  paused: z.boolean(),
});
/** The setting as it stands now, or null when nothing is connected. */
export type ReadOwnerGit = () => Promise<OwnerGitSetting | null>;

/** A refusal in words written for the owner: never a secret, nor what GitHub answered. */
export class OwnerGitError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "OwnerGitError";
  }
}

export function sameTarget(a: OwnerGitTarget, b: OwnerGitTarget): boolean {
  return (
    a.repo === b.repo &&
    a.branch === b.branch &&
    a.repositoryId === b.repositoryId
  );
}

export const bindingName = "rizom-owner-git.json";

/**
 * The history this brain kept without a remote: marked as having reached no
 * repository, and naming none. Connecting takes it along.
 */
async function isLocalHistory(gitDir: string): Promise<boolean> {
  if (!(await pathExists(join(gitDir, AWAITING_REPOSITORY)))) return false;
  const config = await readFile(join(gitDir, "config"), "utf8");
  return !/^\s*\[remote\b/m.test(config);
}

/**
 * The repository this checkout belongs to: the one its history was pushed to
 * from Studio. None while the brain only has local history, or is still
 * attaching a repository that has not received it. Any other checkout, such
 * as an operator's own clone, is not ours to attach.
 */
export async function checkoutTarget(
  dir: string,
): Promise<OwnerGitTarget | null> {
  const path = join(dir, ".git");
  const info = await lstat(path).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  if (!info) return null;
  const file = join(path, bindingName);
  if (info.isDirectory() && (await pathExists(file))) {
    if ((await lstat(file)).isFile())
      return target.parse(JSON.parse(await readFile(file, "utf8")));
  } else if (
    info.isDirectory() &&
    ((await checkoutState(dir)) === "attaching" || (await isLocalHistory(path)))
  ) {
    return null;
  }
  throw new OwnerGitError(
    "The content directory belongs to another Git repository. Ask the operator to check it.",
  );
}
