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
/** The operator's list, when there is one. */
export function repositoryPolicy(config: {
  ownerGit?: OwnerGitPolicy | false | undefined;
}): OwnerGitPolicy | undefined {
  return config.ownerGit === false ? undefined : config.ownerGit;
}
export interface OwnerGitTarget {
  repo: string;
  branch: string;
  repositoryId: number;
}
/** Somebody, as the question who may connect a repository sees them. */
export interface OwnerGitPerson {
  /** An active Admin. */
  admin: boolean;
  /** The person this brain belongs to. */
  owner: boolean;
  /** Whether it belongs to a person, not to a team or an organization. */
  personal: boolean;
}
const objections = ["admin", "repository", "operator", "owner"] as const;
export type OwnerGitObjection = (typeof objections)[number];
/** Why an approval no longer holds. */
export type OwnerGitLapse = OwnerGitObjection | "unrecorded";
const lapse: z.ZodType<OwnerGitLapse> = z.enum([...objections, "unrecorded"]);

/**
 * Why this person may not connect this repository, or any when none is named.
 * With the operator's list, any active Admin may connect one on it. Without
 * one, only the person the brain belongs to may, and chooses freely.
 */
export function ownerGitObjection(
  policy: OwnerGitPolicy | undefined,
  person: OwnerGitPerson,
  repo?: string,
): OwnerGitObjection | undefined {
  if (!person.admin) return "admin";
  if (policy)
    return repo === undefined || policy.repositories.includes(repo)
      ? undefined
      : "repository";
  if (!person.personal) return "operator";
  return person.owner ? undefined : "owner";
}

/** Who approved a connection, or why that no longer holds. */
export type OwnerGitApproval = { by: string } | { lapsed: OwnerGitLapse };
const approval: z.ZodType<OwnerGitApproval> = z.union([
  z.strictObject({ by: z.string().min(1) }),
  z.strictObject({ lapsed: lapse }),
]);
/**
 * The repository a move leaves, when Studio connected that one too. Its token
 * is there for the last syncs with it, unless it was disconnected before.
 */
export interface OwnerGitFormer extends OwnerGitTarget {
  token?: string | undefined;
}
export interface OwnerGitAccount extends OwnerGitTarget {
  token: string;
  interval: number;
  /** Only until the brain has moved from it. */
  from?: OwnerGitFormer | undefined;
  /** The brain left the repository in brain.yaml for this one. */
  moved?: true | undefined;
  /** Absent from a connection made before the brain kept it. */
  approval?: OwnerGitApproval | undefined;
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
  from: target.extend({ token: credentials.optional() }).optional(),
  moved: z.literal(true).optional(),
  approval: approval.optional(),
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
export interface SavedOwnerGit extends OwnerGitSetting {
  revision: number;
}

/**
 * What the broker asks of the brain's own sealed state, read anew for every
 * question. One that can't be answered is an error, never "nothing" or "no".
 */
export interface OwnerGitState {
  /** The setting as it stands now, or null when nothing is connected. */
  read(): Promise<SavedOwnerGit | null>;
  /**
   * Pause it until somebody approves it again. One that was changed in the
   * meantime is left alone.
   */
  lapse(saved: SavedOwnerGit, why: OwnerGitLapse): Promise<void>;
  /** The brain has moved to it: what the move needed is forgotten. */
  settled(saved: SavedOwnerGit): Promise<void>;
  /** What this user may do now. */
  person(userId: string): Promise<OwnerGitPerson>;
}

/** The sealed setting's store, as far as the broker needs it. */
export interface OwnerGitStore {
  read(): Promise<{ revision: number; value: OwnerGitSetting | null }>;
  /** Only over the revision it was read at. */
  replace(
    revision: number,
    actor: string,
    value: OwnerGitSetting,
  ): Promise<unknown>;
}

export function ownerGitState(source: {
  /** Open the store for one question; null when nothing was ever saved. */
  open<T>(use: (store: OwnerGitStore) => Promise<T>): Promise<T | null>;
  person: OwnerGitState["person"];
}): OwnerGitState {
  return {
    read: () =>
      source.open(async (store) => {
        const { revision, value } = await store.read();
        return value && { ...value, revision };
      }),
    lapse: async ({ revision, config }, lapsed): Promise<void> => {
      await source.open((store) =>
        store.replace(revision, "broker", {
          config: { ...config, approval: { lapsed } },
          paused: true,
        }),
      );
    },
    settled: async ({ revision, config, paused }): Promise<void> => {
      const { from: _from, ...rest } = config;
      await source.open((store) =>
        store.replace(revision, "broker", {
          config: { ...rest, moved: true },
          paused,
        }),
      );
    },
    person: source.person,
  };
}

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
/** What the checkout keeps about the repository it belongs to. */
export const bindingText = ({
  repo,
  repositoryId,
  branch,
}: OwnerGitTarget): string => JSON.stringify({ repo, repositoryId, branch });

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
 * Whether the checkout belongs to a repository from Studio, or is about to.
 * From then on that one counts, whatever brain.yaml names.
 */
export async function leftDeployment(dir: string): Promise<boolean> {
  return (
    (await checkoutState(dir)) === "attaching" ||
    (await pathExists(join(dir, ".git", bindingName)))
  );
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
  // One that is being attached is with neither yet, also when it leaves another.
  if (info.isDirectory() && (await checkoutState(dir)) === "attaching")
    return null;
  const file = join(path, bindingName);
  if (info.isDirectory() && (await pathExists(file))) {
    if ((await lstat(file)).isFile())
      return target.parse(JSON.parse(await readFile(file, "utf8")));
  } else if (info.isDirectory() && (await isLocalHistory(path))) {
    return null;
  }
  throw new OwnerGitError(
    "The content directory belongs to another Git repository. Ask the operator to check it.",
  );
}
