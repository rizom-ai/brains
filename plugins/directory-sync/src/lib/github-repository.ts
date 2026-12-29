import { z } from "@brains/utils/zod";
import { OwnerGitError, ownerRepository } from "./owner-git-policy";

/** Where GitHub is. Only a test names another place. */
export interface GitHubHost {
  api: string;
  git: string;
  /** The only transport Git may use for it. */
  protocol: string;
}

export const GITHUB: GitHubHost = {
  api: "https://api.github.com",
  git: "https://github.com",
  protocol: "https",
};

export function repositoryUrl(github: GitHubHost, repo: string): string {
  return `${github.git}/${repo}.git`;
}

const repositorySchema = z.object({
  id: z.number().int().positive(),
  full_name: z.string(),
  private: z.boolean(),
  visibility: z.string(),
  archived: z.boolean(),
  disabled: z.boolean(),
  fork: z.boolean(),
  permissions: z.object({ push: z.boolean() }).optional(),
});

const UNREACHABLE =
  "GitHub could not be reached, or the repository was renamed or moved.";

/**
 * Check the exact private repository, not just the token's identity, and
 * answer its numeric ID: a name alone could be transferred or reused. Never
 * follow a rename or redirect. What it refuses with is written here, and
 * holds nothing of GitHub's answer.
 */
export async function verifyOwnerGit(
  github: GitHubHost,
  repo: string,
  token: string,
  empty: boolean,
): Promise<number> {
  const url = `${github.api}/repos/${ownerRepository.parse(repo)}`;
  const signal = AbortSignal.timeout(10000);
  const get = async <T>(path: string, schema: z.ZodType<T>): Promise<T> => {
    const result = await fetch(url + path, {
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: "application/vnd.github+json",
      },
      signal,
      redirect: "error",
    }).catch(() => undefined);
    if (result?.status === 401)
      throw new OwnerGitError("GitHub did not accept the token.");
    if (result?.status === 403 || result?.status === 404)
      throw new OwnerGitError(
        "The token has no access to this repository, or the repository does not exist.",
      );
    const answer = result?.ok
      ? schema.safeParse(await result.json().catch(() => undefined))
      : undefined;
    if (!answer?.success) throw new OwnerGitError(UNREACHABLE);
    return answer.data;
  };
  const data = await get("", repositorySchema);
  if (data.full_name !== repo)
    throw new OwnerGitError(
      "The repository has another name on GitHub. Enter it exactly as GitHub shows it.",
    );
  if (!data.private || data.visibility !== "private")
    throw new OwnerGitError("The repository is not private.");
  if (data.archived || data.disabled)
    throw new OwnerGitError("The repository is archived or disabled.");
  if (data.fork) throw new OwnerGitError("The repository is a fork.");
  if (!data.permissions?.push)
    throw new OwnerGitError("The token cannot write to the repository.");
  if (
    empty &&
    (await get("/branches?per_page=1", z.array(z.unknown()))).length > 0
  )
    throw new OwnerGitError(
      "The repository is not empty. Use one without any content, also no README or license.",
    );
  return data.id;
}
