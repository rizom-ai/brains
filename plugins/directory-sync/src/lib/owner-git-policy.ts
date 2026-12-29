import { lstat, readFile } from "node:fs/promises";
import { join } from "node:path";
import { z } from "@brains/utils/zod";
import { AWAITING_REPOSITORY } from "./local-checkout";
import { checkoutState } from "./checkout-state";
import { pathExists } from "./fs-utils";

const repository = z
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
  repositories: z.array(repository).min(1).max(4),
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
  repo: repository,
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
  repo: repository,
  branch,
  token: credentials.optional(),
  interval: z
    .string()
    .regex(/^[1-9]\d{0,3}$/)
    .refine((n) => Number(n) <= 1440),
  confirm: z.literal(true),
});
export const ownerGitSetting: z.ZodType<{
  config: OwnerGitAccount;
  paused: boolean;
}> = z.strictObject({ config: ownerGitAccount, paused: z.boolean() });
export type ReadOwnerGit = () => Promise<OwnerGitAccount | null>;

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

/** Only a checkout this broker created for this exact repository may be reused,
 * or one it was still attaching, which has transferred nothing yet and is
 * finished as if it were not there. No marker (including an operator's
 * existing clone) is not permission to adopt it. */
export async function checkoutTarget(
  dir: string,
): Promise<OwnerGitTarget | null> {
  const path = join(dir, ".git");
  const info = await lstat(path).catch((error: NodeJS.ErrnoException) => {
    if (error.code === "ENOENT") return null;
    throw error;
  });
  if (!info) return null;
  if (info.isDirectory()) {
    const file = join(path, bindingName);
    if (
      !(await pathExists(file)) &&
      ((await checkoutState(dir)) === "attaching" ||
        (await isLocalHistory(path)))
    )
      return null;
    if ((await lstat(file)).isFile())
      return target.parse(JSON.parse(await readFile(file, "utf8")));
  }
  throw new Error("Cannot attach an existing checkout");
}

export async function checkoutBound(
  dir: string,
  expected: OwnerGitTarget,
): Promise<boolean> {
  const bound = await checkoutTarget(dir);
  if (!bound) return false;
  if (!sameTarget(bound, expected))
    throw new Error("Content directory already belongs to another checkout");
  return true;
}

/** Check the exact private repository, not just the token's identity. A name
 * alone could be transferred or reused. Never follow a rename or redirect. */
export async function verifyOwnerGit(
  repo: string,
  token: string,
  empty: boolean,
): Promise<number> {
  const url = `https://api.github.com/repos/${repository.parse(repo)}`;
  const signal = AbortSignal.timeout(10000);
  const get = async (path: string): Promise<unknown> => {
    const result = await fetch(url + path, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
      },
      signal,
      redirect: "error",
    });
    if (!result.ok) throw new Error("Cannot verify repository");
    return result.json();
  };
  const data = z
    .object({
      id: z.number().int().positive(),
      full_name: z.literal(repo),
      private: z.literal(true),
      visibility: z.literal("private"),
      archived: z.literal(false),
      disabled: z.literal(false),
      fork: z.literal(false),
      permissions: z.object({ push: z.literal(true) }),
    })
    .parse(await get(""));
  if (empty)
    z.array(z.unknown())
      .max(0)
      .parse(await get("/branches?per_page=1"));
  return data.id;
}
