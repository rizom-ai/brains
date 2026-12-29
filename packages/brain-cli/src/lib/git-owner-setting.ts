import { resolve } from "node:path";
import { RuntimeStateService } from "@brains/runtime-state";
import {
  hasOwnerSetting,
  ownerSettingsFor,
} from "@brains/plugins/internal/owner-setting";
import { createSealing } from "@brains/plugins/internal/sealing";
import {
  ownerGitSetting,
  type ReadOwnerGit,
} from "@brains/directory-sync/owner-git-policy";

const SETTING = "connection.git";

/** Read the same encrypted row as Studio, without booting a Brain or
 * transferring credentials over the checkout protocol. Never cache a grant.
 * One that is saved and can't be read is an error, not a missing connection. */
export function gitOwnerReader(
  cwd: string,
  env: NodeJS.ProcessEnv,
): ReadOwnerGit {
  const url = `file:${resolve(cwd, env["XDG_DATA_HOME"] ?? "./data", "runtime-state.db")}`;
  const sealing = createSealing(env["BRAIN_ENCRYPTION_KEY"]);
  return async () => {
    const db = RuntimeStateService.createFresh({ url });
    try {
      const store = ownerSettingsFor(db, sealing)(SETTING, ownerGitSetting);
      if (store) return (await store.read()).value;
      if (await hasOwnerSetting(db, SETTING)) throw new Error("No key");
      return null;
    } catch {
      // Decryption and validation errors may carry secret inputs.
      throw new Error("Cannot read the saved Git connection");
    } finally {
      db.close();
    }
  };
}
