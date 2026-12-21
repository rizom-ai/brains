import { DriveClient } from "@brains/vault-sync";
import { connectInBrowser } from "../lib/vault-connect";
import { loadLogin, type VaultLogin } from "../lib/vault-credentials";
import type { VaultDeps, VaultOptions } from "./vault-io";

/**
 * The app password: the environment's, the one kept, one the brain hands
 * over when the person confirms in the browser, or one the person types.
 * With `connect`, a new one is fetched even when one is kept.
 */
export async function login(
  key: string,
  brain: string,
  options: VaultOptions,
  deps: VaultDeps,
): Promise<VaultLogin | undefined> {
  const username = deps.env["BRAIN_VAULT_USERNAME"];
  const password = deps.env["BRAIN_VAULT_PASSWORD"];
  if (username && password) return { username, password };
  if (!options.connect) {
    const kept = await loadLogin(deps.credentialsFile, key);
    if (kept) return kept;
  }
  // A terminal, not an editor: an editor connects when the person asks it to.
  const terminal = deps.io.interactive && !deps.io.events;
  const { openUrl } = deps;
  const inBrowser =
    openUrl !== undefined &&
    (options.connect === true ||
      (terminal &&
        (await deps.io.confirm(
          "Connect in the browser? No: type an app password instead.",
          deps.signal,
          true,
        ))));
  if (inBrowser) {
    const connected = await connectInBrowser(brain, {
      openUrl,
      out: (line): void => deps.io.out(line),
      // Taken only when the brain takes it.
      verify: async (offered): Promise<boolean> => {
        try {
          await new DriveClient(
            { address: brain, ...offered },
            deps.fetch,
          ).list("");
          return true;
        } catch {
          // Refused, away or not a drive: not an app password to keep.
          return false;
        }
      },
      ...(deps.signal ? { signal: deps.signal } : {}),
    });
    if (connected) return connected;
  }
  if (!terminal || deps.signal?.aborted) return undefined;
  return deps.io.askLogin(brain);
}
