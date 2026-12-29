import { resolve } from "node:path";
import { RuntimeStateService } from "@brains/runtime-state";
import { ownerSettingsFor } from "@brains/plugins/internal/owner-setting";
import { createSealing } from "@brains/plugins/internal/sealing";
import {
  ownerGitSetting,
  ownerGitPolicy,
  checkoutBound,
  type ReadOwnerGit,
} from "@brains/directory-sync/owner-git-policy";
import { interpolateEnv } from "@brains/utils/string-utils";

export async function hasActiveGit(
  cwd: string,
  env: NodeJS.ProcessEnv,
  dir: string,
  delegation: unknown,
): Promise<boolean> {
  const policy = ownerGitPolicy.parse(interpolateEnv(delegation, env));
  try {
    const account = await gitOwnerReader(cwd, env)();
    if (!account || !policy.repositories.includes(account.repo)) return false;
    // Absence is expected on first activation. Refuse an existing unrelated checkout.
    await checkoutBound(dir, account);
    return true;
  } catch {
    // Leave the Studio routes available for recovery, never fall back to a different grant.
    return false;
  }
}

/** Read the same encrypted row as Studio, without booting a Brain or
 * transferring credentials over the checkout protocol. Never cache a grant. */
export function gitOwnerReader(
  cwd: string,
  env: NodeJS.ProcessEnv,
): ReadOwnerGit {
  const url = `file:${resolve(cwd, env["XDG_DATA_HOME"] ?? "./data", "runtime-state.db")}`;
  const sealing = createSealing(env["BRAIN_ENCRYPTION_KEY"]);
  return async () => {
    const db = RuntimeStateService.createFresh({ url });
    try {
      const store = ownerSettingsFor(db, sealing)(
        "connection.git",
        ownerGitSetting,
      );
      const account = (await store?.read())?.value;
      return account && !account.paused ? account.config : null;
    } catch {
      // Decryption and validation errors may carry secret inputs.
      throw new Error("Cannot read the saved Git connection");
    } finally {
      db.close();
    }
  };
}
