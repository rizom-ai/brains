import { simpleGit, type SimpleGit } from "simple-git";
import { ISOLATED_GIT_ENV, MANAGED_GIT_CONFIG_ARGS } from "./git-credentials";

/**
 * What `simple-git` takes from no environment it is handed: every `GIT_` name
 * and the programs Git would start. It leaves the same ones out of the
 * inherited environment by itself.
 */
const GUARDED = /^(?:GIT_.*|EDITOR|VISUAL|PAGER|PREFIX|SSH_ASKPASS)$/iu;

/** Local Git over a checkout, under the managed rules. */
export function managedGit(dataDir: string): SimpleGit {
  const inherited = Object.entries(process.env).filter(
    ([name]) => !GUARDED.test(name.trim()),
  );
  return simpleGit(dataDir, {
    config: MANAGED_GIT_CONFIG_ARGS,
    allowEnvironment: Object.keys(ISOLATED_GIT_ENV),
    unsafe: { allowUnsafeHooksPath: true, allowUnsafeConfigPaths: true },
  }).env({ ...Object.fromEntries(inherited), ...ISOLATED_GIT_ENV });
}
