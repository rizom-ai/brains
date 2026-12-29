import { resolve } from "node:path";
import { RuntimeStateService } from "@brains/runtime-state";
import {
  hasOwnerSetting,
  ownerSettingsFor,
} from "@brains/plugins/internal/owner-setting";
import { createSealing } from "@brains/plugins/internal/sealing";
import { readPersonStanding } from "@brains/auth-service/standing";
import {
  ownerGitSetting,
  ownerGitState,
  type OwnerGitState,
  type OwnerGitStore,
} from "@brains/directory-sync/owner-git-policy";

const SETTING = "connection.git";

/** Read the same encrypted row as Studio, and who approved it from the auth
 * database, without booting a Brain or transferring credentials over the
 * checkout protocol. Never cache a grant. One that is saved and can't be read
 * is an error, not a missing connection. */
export function gitOwnerState(
  cwd: string,
  env: NodeJS.ProcessEnv,
  authStorageDir = "./data/auth",
): OwnerGitState {
  const url = `file:${resolve(cwd, env["XDG_DATA_HOME"] ?? "./data", "runtime-state.db")}`;
  const sealing = createSealing(env["BRAIN_ENCRYPTION_KEY"]);
  const open = async <T>(
    use: (store: OwnerGitStore) => Promise<T>,
  ): Promise<T | null> => {
    const db = RuntimeStateService.createFresh({ url });
    try {
      const store = ownerSettingsFor(db, sealing)(SETTING, ownerGitSetting);
      if (store) return await use(store);
      if (await hasOwnerSetting(db, SETTING)) throw new Error("No key");
      return null;
    } catch {
      // Decryption and validation errors may carry secret inputs.
      throw new Error("Cannot read the saved Git connection");
    } finally {
      db.close();
    }
  };
  return ownerGitState({
    open,
    person: (userId) =>
      readPersonStanding(resolve(cwd, authStorageDir), userId),
  });
}
