import { simpleGit } from "simple-git";
import type { CheckoutExecutorOptions } from "./checkout-executor";
import {
  buildGitCredentialEnv,
  MANAGED_GIT_CONFIG_ARGS,
} from "./git-credentials";
import { getGitRemoteFingerprint } from "../git-options";
import {
  checkoutBound,
  sameTarget,
  verifyOwnerGit,
  type OwnerGitPolicy,
  type ReadOwnerGit,
  type OwnerGitTarget,
} from "../owner-git-policy";

/** The broker, not a socket client, chooses its approved remote. Only the
 * non-secret target lasts as long as the checkout. */
export async function approvedCheckout(
  base: Pick<CheckoutExecutorOptions, "dataDir" | "logger" | "timeoutMs">,
  policy: OwnerGitPolicy,
  read: ReadOwnerGit,
): Promise<CheckoutExecutorOptions | undefined> {
  const account = await read();
  if (!account || !policy.repositories.includes(account.repo)) return undefined;
  const { repo, branch, repositoryId } = account;
  const target = { repo, branch, repositoryId };
  const remoteUrl = `https://github.com/${repo}.git`;
  return {
    ...base,
    branch,
    remoteUrl,
    remoteFingerprint: getGitRemoteFingerprint(remoteUrl),
    authorName: "Brain",
    authorEmail: "brain@localhost",
    owner: {
      target,
      authorize: () => authorize(base.dataDir, remoteUrl, target, read),
    },
  };
}

async function authorize(
  dir: string,
  url: string,
  target: OwnerGitTarget,
  read: ReadOwnerGit,
): Promise<Record<string, string>> {
  try {
    const account = await read();
    if (
      !account ||
      !sameTarget(account, target) ||
      !(await checkoutBound(dir, target))
    )
      throw new Error();
    const git = simpleGit(dir, {
      config: MANAGED_GIT_CONFIG_ARGS,
      unsafe: { allowUnsafeHooksPath: true },
    });
    // Check both effective transports, including pushurl and insteadOf rules.
    for (const args of [[], ["--push"]]) {
      if (
        (
          await git.raw(["remote", "get-url", ...args, "--all", "origin"])
        ).trim() !== url
      )
        throw new Error();
    }
    if (
      (await git.raw(["symbolic-ref", "HEAD"])).trim() !==
      `refs/heads/${target.branch}`
    )
      throw new Error();
    const known = await git.raw([
      "for-each-ref",
      "--format=%(refname)",
      `refs/remotes/origin/${target.branch}`,
    ]);
    if (
      (await verifyOwnerGit(target.repo, account.token, !known.trim())) !==
      target.repositoryId
    )
      throw new Error();
    const latest = await read();
    if (
      !latest ||
      !sameTarget(latest, target) ||
      latest.token !== account.token
    )
      throw new Error();
    const env = buildGitCredentialEnv(url, account.token);
    const n = Number(env["GIT_CONFIG_COUNT"]);
    return {
      ...env,
      GIT_ALLOW_PROTOCOL: "https",
      GIT_CONFIG_NOSYSTEM: "1",
      GIT_CONFIG_GLOBAL: "/dev/null",
      GIT_CONFIG_COUNT: String(n + 1),
      [`GIT_CONFIG_KEY_${n}`]: "http.followRedirects",
      [`GIT_CONFIG_VALUE_${n}`]: "false",
    };
  } catch {
    // Never include a remote response, a credential or checkout configuration.
    throw new Error(
      "Git transfer blocked. Check the private repository and GitHub connection in Studio.",
    );
  }
}
