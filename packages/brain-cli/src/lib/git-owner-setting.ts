import { resolve } from "node:path";
import { RuntimeStateService } from "@brains/runtime-state";
import { ownerSettingsFor } from "@brains/plugins/internal/owner-setting";
import { createSealing } from "@brains/plugins/internal/sealing";
import {
  ownerGitSetting,
  type ReadOwnerGit,
} from "@brains/directory-sync/owner-git-policy";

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
